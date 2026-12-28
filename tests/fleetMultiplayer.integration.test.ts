import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pathJoin } from 'node:path';
import { Client, type Room } from '@colyseus/sdk';
import { expect, it } from 'vitest';
import type { FleetCommand, FleetReply } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';
import {
  PROTOCOL_VERSION,
  ROOM_NAME,
  snapshotSchema,
  type TravelPermit,
  type WorldSnapshot,
} from '@/engine/network/protocol';
import type { Directory } from '@/engine/network/social';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';

function waitMessage<T>(
  room: Room<unknown>,
  type: string,
  match: (value: T) => boolean,
  timeout = 3500,
) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error(`Timed out waiting for ${type}.`));
    }, timeout);
    const unsubscribe = room.onMessage<T>(type, (value) => {
      if (!match(value)) return;
      clearTimeout(timer);
      unsubscribe();
      resolve(value);
    });
  });
}

it('replicates authoritative refits and restores purchases and the berth after restarting the server', async () => {
  const temp = mkdtempSync(pathJoin(tmpdir(), 'event-horizon-authority-'));
  const config = serverConfig({
    SERVER_FLEET_DB: pathJoin(temp, 'fleet.sqlite'),
    SERVER_TEST_REALMS: 'true',
  });
  let game: Awaited<ReturnType<typeof createGameServer>> | undefined;
  const rooms = new Set<Room<unknown>>();

  async function stop() {
    await Promise.all([...rooms].map((room) => room.leave()));
    rooms.clear();
    const running = game;
    game = undefined;
    await running?.close();
  }

  async function connect(name: string, fleet = false, token?: string) {
    if (!game) throw new Error('Authority is unavailable.');
    const client = new Client(`ws://127.0.0.1:${game.port}`);
    const room = await client.joinOrCreate<unknown>(ROOM_NAME, {
      v: PROTOCOL_VERSION,
      realmId: 'event-horizon',
      systemId: 'solara',
      instanceId: 'public',
      name,
      ...(fleet ? { fleet: true } : {}),
      ...(token ? { fleetToken: token } : {}),
    });
    rooms.add(room);
    for (const type of ['welcome', 'snapshot', 'fleet', 'error']) room.onMessage(type, () => {});
    return room;
  }

  function view(room: Room<unknown>) {
    const response = waitMessage<FleetReply>(room, 'fleet', (value) => !value.requestId);
    room.send('action', { kind: 'fleet-view' });
    return response;
  }

  function submit(
    room: Room<unknown>,
    revision: number,
    command: FleetCommand,
    requestId = randomUUID(),
  ) {
    const response = waitMessage<FleetReply>(
      room,
      'fleet',
      (value) => value.requestId === requestId,
    );
    room.send('action', { kind: 'fleet', request: { requestId, revision, command } });
    return response;
  }

  try {
    game = await createGameServer(config, 0);
    const owner = await connect('Orbit owner', true);
    const observer = await connect('Observer');
    const initial = await view(owner);
    if (!initial.token) throw new Error('Initial fleet credential is missing.');
    const ownSnapshot = await waitMessage<WorldSnapshot>(owner, 'snapshot', () => true);
    const world = [...game.rooms][0]?.world;
    if (!world) throw new Error('Server fixture is unavailable.');
    const shipId = ownSnapshot.playerId;
    const rejected = await submit(owner, initial.profile.revision, {
      kind: 'buy-ship',
      model: 'mule',
    });
    expect(rejected.ok).toBe(false);
    // Fixture only stages the berth. All mutations below traverse the production protocol.
    expect(world.simulation.stations?.restorePadLanding(shipId, 'solara-orbital')).toBe(true);
    const orderId = randomUUID();
    const order = { kind: 'buy-ship', model: 'mule' } as const;
    const bought = await submit(owner, initial.profile.revision, order, orderId);
    const duplicate = await submit(owner, initial.profile.revision, order, orderId);
    expect(bought.ok).toBe(true);
    expect(duplicate.profile).toEqual(bought.profile);
    expect(bought.profile.credits).toBe(4400);
    const stored = bought.profile.ships.find((ship) => ship.model === 'mule');
    if (!stored) throw new Error('Owned freighter was not stored.');
    const paint = await submit(owner, bought.profile.revision, {
      kind: 'customize',
      ship: stored.id,
      name: 'Ridge Observer',
      registration: 'RG-42',
      appearance: [4, 2, 1],
    });
    const retrieve = await submit(owner, paint.profile.revision, {
      kind: 'retrieve',
      ship: stored.id,
    });
    expect(retrieve.ok).toBe(true);
    const remote = await waitMessage<WorldSnapshot>(observer, 'snapshot', (value) =>
      value.ships.some((ship) => ship.id === shipId && ship.fit?.model === 'mule'),
    );
    expect(remote.ships.find((ship) => ship.id === shipId)).toMatchObject({
      fit: { name: 'Ridge Observer', model: 'mule', registration: 'RG-42', appearance: [4, 2, 1] },
      flight: { surface: { phase: 'landed' } },
      docking: { phase: 'docked', stationId: 'solara-orbital' },
    });
    await stop();

    game = await createGameServer(config, 0);
    const restored = await connect('Orbit owner', true, initial.token);
    const saved = await view(restored);
    expect(saved.token).toBeUndefined();
    expect(saved.profile.credits).toBe(4400);
    expect(activeShip(saved.profile)).toMatchObject({
      id: stored.id,
      appearance: [4, 2, 1],
      site: { stationId: 'solara-orbital' },
    });
    const landed = await waitMessage<WorldSnapshot>(restored, 'snapshot', () => true);
    const deployed = landed.ships.find(({ id }) => id === landed.playerId);
    expect(deployed).toMatchObject({
      fit: { model: 'mule' },
      flight: { surface: { phase: 'landed' } },
      docking: { phase: 'docked', stationId: 'solara-orbital' },
      hull: 162,
    });

    const authority = [...game.rooms][0]?.world.pilots.get(landed.playerId);
    if (!authority) throw new Error('Restored pilot is absent.');
    authority.ship.health.hull = 0;
    await waitMessage<WorldSnapshot>(restored, 'snapshot', (value) =>
      value.ships.some((ship) => ship.id === value.playerId && ship.hull === 0),
    );
    const claim = await submit(restored, saved.profile.revision, { kind: 'recover' });
    expect(claim.ok).toBe(true);
    expect(activeShip(claim.profile)).toMatchObject({ id: stored.id, status: 'deployed', hull: 1 });
    expect(claim.profile.credits).toBe(3340);
    expect((await submit(restored, claim.profile.revision, { kind: 'recover' })).ok).toBe(false);
  } finally {
    await stop();
    rmSync(temp, { recursive: true, force: true });
  }
}, 18_000);

it('carries signed-in pilots, squadron, survey and single settlement through travel and restart', async () => {
  const folder = mkdtempSync(pathJoin(tmpdir(), 'eh-operations-'));
  const config = serverConfig({ SERVER_FLEET_DB: pathJoin(folder, 'test.sqlite') });
  let server = await createGameServer(config, 0);
  const rooms = new Set<Room<unknown>>();
  async function open(
    systemId: string,
    access: { fleet: true; fleetToken?: string } | { ticket: string },
  ) {
    const client = new Client(`ws://127.0.0.1:${server.port}`);
    const room = await client.joinOrCreate<unknown>(ROOM_NAME, {
      v: PROTOCOL_VERSION,
      realmId: 'event-horizon',
      instanceId: 'public',
      systemId,
      name: 'Traveller',
      ...access,
    });
    rooms.add(room);
    for (const type of ['welcome', 'snapshot', 'error', 'fleet', 'directory', 'radio', 'travel'])
      room.onMessage(type, () => {});
    return room;
  }
  async function stop() {
    await Promise.all([...rooms].map((r) => r.leave()));
    rooms.clear();
    await server.close();
  }
  const view = async (room: Room<unknown>) => {
    const packet = waitMessage<FleetReply>(room, 'fleet', (r) => !r.requestId);
    room.send('action', { kind: 'fleet-view' });
    return packet;
  };
  const directory = async (room: Room<unknown>) => {
    const packet = waitMessage<Directory>(room, 'directory', () => true);
    room.send('action', { kind: 'directory' });
    return packet;
  };
  const cmd = async (
    room: Room<unknown>,
    revision: number,
    command: FleetCommand,
    requestId = randomUUID(),
  ) => {
    const packet = waitMessage<FleetReply>(room, 'fleet', (r) => r.requestId === requestId);
    room.send('action', { kind: 'fleet', request: { command, revision, requestId } });
    return packet;
  };
  try {
    const owner = await open('solara', { fleet: true });
    const witness = await open('solara', { fleet: true });
    const start = await view(owner);
    if (!start.token) throw new Error('No pilot token');
    await cmd(owner, 0, {
      kind: 'identity',
      name: 'Skipper',
      face: 'north',
      affiliation: 'survey',
    });
    const roster = await directory(owner);
    const created = waitMessage<Directory>(owner, 'directory', (v) => !!v.squad);
    owner.send('action', {
      kind: 'social',
      revision: roster.revision,
      request: { op: 'create', name: 'Test wing', tag: 'FOX' },
    });
    expect((await created).squad?.tag).toBe('FOX');
    const survey = await cmd(owner, 1, { kind: 'contract', job: 'survey' });
    expect(survey.ok).toBe(true);
    const battle = waitMessage<WorldSnapshot>(witness, 'snapshot', (v) =>
      v.ships.some((s) => s.id === 'dd-halberd'),
    );
    owner.send('action', { kind: 'sortie', count: 4 });
    const snapshot = await battle;
    expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.ships.filter((s) => s.sections)).toHaveLength(2);
    expect((await cmd(owner, 2, { kind: 'settle' })).ok).toBe(false);
    const ticket = waitMessage<TravelPermit>(owner, 'travel', () => true);
    owner.send('action', { kind: 'travel', destination: 'vesper' });
    const dest = await open('vesper', { ticket: (await ticket).ticket });
    dest.send('action', { kind: 'ready' });
    const after = await view(dest);
    expect(after.profile.career.contract?.progress).toBe(1);
    const id = randomUUID();
    const paid = await cmd(dest, 2, { kind: 'settle' }, id);
    expect(paid.ok).toBe(true);
    expect(paid.profile.credits).toBe(start.profile.credits + 900);
    const replay = await cmd(dest, 2, { kind: 'settle' }, id);
    expect(replay.profile.credits).toBe(paid.profile.credits);
    await stop();
    server = await createGameServer(config, 0);
    const returning = await open('vesper', { fleet: true, fleetToken: start.token });
    const saved = (await view(returning)).profile;
    expect(saved.career).toMatchObject({
      name: 'Skipper',
      face: 'north',
      completed: 1,
      jumps: 1,
      reputation: { survey: 1 },
      discoveries: ['vesper'],
    });
    expect(saved.credits).toBe(paid.profile.credits);
    const active = await directory(returning);
    expect(active.squad?.tag).toBe('FOX');
    expect(active.me).toBe(roster.me);
  } finally {
    await stop();
    rmSync(folder, { recursive: true, force: true });
  }
}, 20000);

it('denies repairs on foot and bills a seated pilot once at the same Manta berth', async () => {
  const game = await createGameServer(serverConfig({ SERVER_FLEET_DB: ':memory:' }), 0);
  let owner: Room<unknown> | undefined;
  try {
    const client = new Client(`ws://127.0.0.1:${game.port}`);
    const room = await client.joinOrCreate<unknown>(ROOM_NAME, {
      v: PROTOCOL_VERSION,
      realmId: 'event-horizon',
      systemId: 'solara',
      instanceId: 'public',
      name: 'Repair pilot',
      fleet: true,
      walking: true,
    });
    owner = room;
    for (const type of ['welcome', 'snapshot', 'error', 'fleet']) room.onMessage(type, () => {});
    const { playerId } = await waitMessage<WorldSnapshot>(room, 'snapshot', () => true);
    const world = [...game.rooms][0]?.world;
    const pilot = world?.pilots.get(playerId);
    if (!world || !pilot) throw Error('Missing repair pilot');
    const station = world.simulation.stations;
    // The fixture only sets the damage and berth. Use protocol actions for the entire visit.
    pilot.ship.health.hull = pilot.ship.config.defense.hull / 2;
    const damaged = waitMessage<FleetReply>(
      room,
      'fleet',
      (r) => activeShip(r.profile).hull === 0.5,
    );
    expect(station?.restorePadLanding(playerId, 'solara-orbital', 'hangar-1')).toBe(true);
    const { profile } = await damaged;
    const request = {
      requestId: randomUUID(),
      revision: profile.revision,
      command: { kind: 'service', service: 'repair' },
    };
    const mode = (mode: string) =>
      waitMessage<WorldSnapshot>(
        room,
        'snapshot',
        (s) => s.ships.find((p) => p.id === playerId)?.walk?.mode === mode,
        14000,
      );
    room.send('action', { kind: 'pilot', op: 'exit' });
    await mode('walking');
    const refusal = waitMessage<{ code: string }>(room, 'error', () => true);
    room.send('action', { kind: 'fleet', request });
    expect((await refusal).code).toBe('WALKING');
    expect(pilot.ship.health.hull).toBe(pilot.ship.config.defense.hull / 2);
    room.send('action', { kind: 'pilot', op: 'board' });
    await mode('seated');
    const repair = () => {
      const reply = waitMessage<FleetReply>(
        room,
        'fleet',
        (value) => value.requestId === request.requestId,
      );
      room.send('action', { kind: 'fleet', request });
      return reply;
    };
    const paid = await repair();
    expect(paid.ok).toBe(true);
    expect(paid.profile.credits).toBeLessThan(profile.credits);
    expect(activeShip(paid.profile).hull).toBe(1);
    expect(pilot.ship.health.hull).toBe(pilot.ship.config.defense.hull);
    expect((await repair()).profile).toEqual(paid.profile);
    expect(station?.occupancy.get('solara-orbital/hangar-1')).toBe(playerId);
  } finally {
    await owner?.leave();
    await game.close();
  }
}, 35000);
