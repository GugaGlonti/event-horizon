import { Client, type Room } from '@colyseus/sdk';
import { expect, it, vi } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { rimeLiftHeight, rimeLiftX, rimeLiftZ } from '@/engine/characters/rimeLift';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import {
  PROTOCOL_VERSION,
  ROOM_NAME,
  snapshotSchema,
  type WorldSnapshot,
} from '@/engine/network/protocol';
import { MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { rimeSurveyStarts } from '@/engine/realms/rimeSurvey';
import { rime } from '@/engine/stations/rime';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';

const { system, station, ports } = walkingPorts.rime;

function observe(client: Room<unknown>) {
  let latest: WorldSnapshot | undefined;
  const errors: string[] = [];
  client.onMessage('welcome', () => {});
  client.onMessage('error', ({ code }: { code: string }) => errors.push(code));
  client.onMessage<WorldSnapshot>('snapshot', (s) => {
    latest = s;
  });
  return {
    client,
    errors,
    snapshot: () => snapshotSchema.parse(latest),
    walk: (id: string) => latest?.ships.find((s) => s.id === id)?.walk,
  };
}

it('shares Rime arrivals and the elevated relay over loopback and retains both leases on reconnect', async () => {
  const game = await createGameServer(serverConfig({ SERVER_RECONNECT_SECONDS: '4' }), 0);
  const endpoint = `ws://127.0.0.1:${game.port}`;
  const clients = new Set<Room<unknown>>();
  const connect = async (name: string, token?: string) => {
    const sdk = new Client(endpoint);
    const client = token
      ? await sdk.reconnect<unknown>(token)
      : await sdk.joinOrCreate<unknown>(ROOM_NAME, {
          name,
          v: PROTOCOL_VERSION,
          walking: true,
          systemId: system,
          realmId: MAIN_REALM_ID,
          instanceId: 'public',
        });
    clients.add(client);
    const view = observe(client);
    await vi.waitFor(() => expect(view.snapshot().playerId).toBeTruthy(), { timeout: 3000 });
    return view;
  };
  try {
    const owner = await connect('Relay');
    const observer = await connect('Arrivals');
    const room = [...game.rooms].find((r) => r.roomId === owner.client.roomId);
    if (!room) throw Error('Missing Vesper room');
    expect(observer.client.roomId).toBe(room.roomId);
    const { world } = room;
    const stations = world.simulation.stations;
    const first = owner.snapshot().playerId;
    const second = observer.snapshot().playerId;
    // Server-side fixture only. Each pilot uses the same collision-checked pose
    // as the lab, expressed in the local frame of their own occupied pad.
    for (const [id, pad, view] of [
      [first, 0, 'relay'],
      [second, 1, 'hall'],
    ] as const) {
      const anchor = rimeSurveyStarts.find((s) => s.id === `rime-survey-${view}`)?.walkingStart;
      if (!anchor) throw Error('Missing walking start');
      expect(stations?.restorePadLanding(id, station, ports[pad])).toBe(true);
      expect(world.pilotAction(id, { kind: 'suit', suit: 'flight' })).toBe(true);
      expect(
        world.pilots.get(id)?.walk?.access.restore({
          ...anchor,
          x: anchor.x + rime.padX[0] - rime.padX[pad],
        }),
      ).toBe(true);
    }
    await vi.waitFor(() => {
      expect(observer.walk(first)?.actor).toMatchObject({
        body: 'rime',
        rotating: true,
        grounded: true,
      });
      expect(owner.walk(second)?.actor?.grounded).toBe(true);
    });
    expect(observer.walk(first)?.actor?.pose.position[1]).toBeCloseTo(surveyDeckY + rime.upper);
    expect(owner.walk(second)?.actor?.pose.position[1]).toBeCloseTo(surveyDeckY);
    owner.client.send('action', { kind: 'takeoff' });
    owner.client.send('input', {
      ...neutralInput(1),
      paused: false,
      walk: { ...neutralWalk, forward: 1 },
    });
    await vi.waitFor(() => {
      expect(owner.errors).toEqual(['WALKING']);
      expect(observer.walk(first)?.actor?.pose.travel).toBeGreaterThan(0);
    });
    owner.client.send('input', { ...neutralInput(2), paused: false });
    await vi.waitFor(() => expect(observer.walk(first)?.actor?.pose.speed).toBe(0));
    const position = observer.walk(first)?.actor?.pose.position;
    const token = owner.client.reconnectionToken;
    owner.client.reconnection.enabled = false;
    owner.client.connection.close();
    clients.delete(owner.client);
    await vi.waitFor(() => expect(world.pilots.get(first)?.connected).toBe(false));
    expect(stations?.occupancy.get(`${station}/${ports[0]}`)).toBe(first);
    const resumed = await connect('Relay', token);
    expect(resumed.snapshot().playerId).toBe(first);
    expect(resumed.walk(first)).toMatchObject({
      mode: 'walking',
      health: 100,
      actor: { pose: { position } },
    });
    expect(world.pilots.size).toBe(2);
    expect(stations?.occupancy.get(`${station}/${ports[0]}`)).toBe(first);
    expect(stations?.occupancy.get(`${station}/${ports[1]}`)).toBe(second);
  } finally {
    await Promise.all([...clients].map((client) => client.leave()));
    await game.close();
  }
}, 12000);

it('carries both pilots through a lift cycle while one loses input', () => {
  const world = new MultiplayerWorld(system);
  const visitors = [world.addPlayer('west', 'West'), world.addPlayer('east', 'East')];
  for (const [i, p] of visitors.entries()) {
    const pad = i === 0 ? 0 : 1;
    expect(world.simulation.stations?.restorePadLanding(p.id, station, ports[pad])).toBe(true);
    expect(world.pilotAction(p.id, { kind: 'suit', suit: 'expedition' })).toBe(true);
    expect(
      p.walk?.access.restore({
        x: rimeLiftX - rime.padX[pad],
        z: rimeLiftZ,
        yaw: 0,
        orbit: 0,
        pitch: 0.2,
      }),
    ).toBe(true);
  }
  const first = visitors[0];
  if (!first) throw Error('Missing visitor');
  let lowest = Infinity,
    highest = -Infinity;
  for (let i = 0; i < world.tickRate * 28; i++) {
    first.connected = i < world.tickRate * 9 || i > world.tickRate * 13;
    world.step();
    if (i % 5 !== 0) continue;
    for (const pilot of visitors) {
      const actor = pilot.walk?.snapshot().actor;
      if (!actor) throw Error('Missing passenger');
      expect(actor.grounded).toBe(true);
      const h = actor.pose.position[1] - surveyDeckY;
      expect(Math.abs(h - rimeLiftHeight(world.system.time))).toBeLessThan(0.11);
      lowest = Math.min(h, lowest);
      highest = Math.max(h, highest);
    }
  }
  expect(lowest).toBeCloseTo(0);
  expect(highest).toBeCloseTo(12);
  for (const [i, p] of visitors.entries())
    expect(world.simulation.stations?.occupancy.get(`${station}/${ports[i]}`)).toBe(p.id);
});
