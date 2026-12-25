import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as pathJoin } from 'node:path';
import { Client, type Room } from '@colyseus/sdk';
import { expect, it } from 'vitest';
import type { FleetCommand, FleetReply } from '@/engine/fleet/fleetTypes';
import { activeShip } from '@/engine/fleet/shipFit';
import { PROTOCOL_VERSION, ROOM_NAME, type WorldSnapshot } from '@/engine/network/protocol';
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
    expect(world.simulation.stations?.restoreDocked(shipId, 'solara-orbital')).toBe(true);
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
      docking: { phase: 'docked' },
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
      docking: { phase: 'docked' },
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
