import { Client, type Room } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { HYPERSPACE_MOTION } from '@/engine/navigation/HyperspaceController';
import { neutralInput } from '@/engine/network/InputQueue';
import {
  PROTOCOL_VERSION,
  ROOM_NAME,
  snapshotSchema,
  type TravelPermit,
  type WorldSnapshot,
} from '@/engine/network/protocol';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { stormCellsAt } from '@/engine/planetary/stormCells';
import { terrainHeight } from '@/engine/planetary/terrain';
import { MAIN_REALM_ID, type RealmId } from '@/engine/realms/realmDirectory';
import { FUEL_CONFIG, MAX_SUBLIGHT_THROTTLE, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import type { FlightMode } from '@/engine/simulation/flightTypes';
import { portPose } from '@/engine/stations/stationGeometry';
import { NetworkSession } from '@/features/multiplayer/NetworkSession';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';

let game: Awaited<ReturnType<typeof createGameServer>>;
const clients: Room<unknown>[] = [];
const activeTimers = new Set<ReturnType<typeof setInterval>>();
function activePilot(
  client: Room<unknown>,
  flightMode: FlightMode = 'travel',
  initialSequence = 0,
) {
  let sequence = initialSequence;
  const send = (input: Partial<ReturnType<typeof neutralInput>> = {}) => {
    const seq = ++sequence;
    client.send('input', { ...neutralInput(seq), paused: false, flightMode, ...input, seq });
    return seq;
  };
  send();
  const timer = setInterval(send, 50);
  activeTimers.add(timer);
  return {
    send,
    stop: () => {
      clearInterval(timer);
      activeTimers.delete(timer);
    },
  };
}
function until<T>(
  room: Room<unknown>,
  type: string,
  test: (value: T) => boolean = () => true,
  timeout = 3000,
) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      remove();
      reject(new Error(`Timed out waiting for ${type}`));
    }, timeout);
    const remove = room.onMessage<T>(type, (value) => {
      if (test(value)) {
        clearTimeout(timer);
        remove();
        resolve(value);
      }
    });
  });
}
async function join(
  name: string,
  systemId = 'solara',
  ticket?: string,
  realmId: RealmId = MAIN_REALM_ID,
  instanceId = 'public',
  walking = false,
) {
  const room = await new Client(`ws://127.0.0.1:${game.port}`).joinOrCreate<unknown>(ROOM_NAME, {
    v: PROTOCOL_VERSION,
    name,
    systemId,
    ...(walking ? { walking: true } : {}),
    instanceId,
    realmId,
    ...(ticket ? { ticket } : {}),
  });
  clients.push(room);
  room.onMessage('welcome', () => {});
  room.onMessage('error', () => {});
  room.onMessage('pong', () => {});
  room.onMessage('snapshot', () => {});
  return room;
}
beforeAll(async () => {
  game = await createGameServer(
    { ...serverConfig({ SERVER_TEST_REALMS: 'true' }), grace: 2, capacity: 2 },
    0,
  );
});
afterAll(async () => {
  for (const timer of activeTimers) clearInterval(timer);
  await Promise.all(clients.map((c) => c.leave().catch(() => {})));
  await game.close();
});
describe('real authoritative room protocol', () => {
  it('counts the binary snapshot frames queued for a guest', async () => {
    const client = await join('Telemetry', 'vesper');
    try {
      const first = await until<WorldSnapshot>(client, 'snapshot');
      const room = [...game.rooms].find((r) => r.roomId === client.roomId);
      const peer = room?.clients[0];
      if (!room || !peer) throw Error('Missing guest');
      const { snapshots, bytes } = room.metrics;
      const queued = vi.spyOn(peer, 'enqueueRaw');
      try {
        const next = await until<WorldSnapshot>(client, 'snapshot', (s) => s.tick > first.tick + 3);
        expect(snapshotSchema.parse(next).playerId).toBe(first.playerId);
        const frames = queued.mock.calls;
        expect(frames.length).toBeGreaterThan(0);
        expect(room.metrics.snapshots - snapshots).toBe(frames.length);
        expect(room.metrics.bytes - bytes).toBe(
          frames.reduce((total, [frame]) => total + frame.byteLength, 0),
        );
      } finally {
        queued.mockRestore();
      }
    } finally {
      await client.leave();
    }
  });

  it('shares an occupied hangar, blocks takeoff and restores its walking owner on reconnect', async () => {
    const owner = await join('Walker', 'solara', undefined, MAIN_REALM_ID, 'public', true);
    const other = await join('Observer', 'solara', undefined, MAIN_REALM_ID, 'public', true);
    const initial = await until<WorldSnapshot>(owner, 'snapshot');
    const room = [...game.rooms].find((candidate) => candidate.roomId === owner.roomId);
    if (!room) throw Error('Missing room');
    const id = initial.playerId;
    const pilot = room.world.pilots.get(id);
    if (!pilot) throw Error('Missing owner');
    const stations = room.world.simulation.stations;
    expect(stations?.restorePadLanding(id, 'solara-orbital', 'hangar-1')).toBe(true);
    const own = (s: WorldSnapshot) => s.ships.find((ship) => ship.id === id);
    owner.send('action', { kind: 'pilot', op: 'exit' });
    await until<WorldSnapshot>(owner, 'snapshot', (s) => own(s)?.walk?.mode === 'exiting');
    const refusal = until<{ code: string }>(owner, 'error');
    owner.send('action', { kind: 'takeoff' });
    expect((await refusal).code).toBe('WALKING');
    // Put the observer beside the hangar, outside the occupied pad.
    const observer = [...room.world.pilots.values()].find((p) => p.id !== id);
    if (!observer) throw Error('Missing observer');
    observer.ship.controller.relocate(
      pilot.ship.position.clone().add({ x: 0, y: 300, z: 0 }),
      new Quaternion(),
    );
    observer.ship.sync();
    const shared = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.mode === 'walking',
      14000,
    );
    const first = own(snapshotSchema.parse(shared))?.walk?.actor?.pose;
    expect(first).toBeDefined();
    owner.send('input', {
      ...neutralInput(1),
      paused: false,
      walk: { ...neutralWalk, forward: 1 },
    });
    await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => (own(s)?.walk?.actor?.pose.travel ?? 0) > (first?.travel ?? 0),
    );
    const intent = (
      seq: number,
      weapon?:
        | 'fire'
        | 'reload'
        | 'rifle'
        | 'melee'
        | 'pistol'
        | 'adrenaline'
        | 'carry-scout'
        | 'carry-wasp'
        | 'ready-smoke'
        | 'carry-nova'
        | 'release',
    ) => ({
      ...neutralInput(seq),
      paused: false,
      walk: { ...neutralWalk, aim: true, weapon },
    });
    owner.send('input', intent(2));
    await until<WorldSnapshot>(owner, 'snapshot', (s) => own(s)?.walk?.pistol?.state === 'ready');
    owner.send('input', intent(3, 'fire'));
    const hit = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.shots === 1,
    );
    expect(own(snapshotSchema.parse(hit))?.walk?.pistol?.loaded).toBe(11);
    owner.send('input', intent(4, 'reload'));
    await until<WorldSnapshot>(
      owner,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.state === 'reloading',
    );
    const reconnectWalker = async (client: Room<unknown>) => {
      const token = client.reconnectionToken;
      client.reconnection.enabled = false;
      client.connection.close();
      await new Promise<void>((resolve) => setTimeout(resolve, 100));
      const next = await new Client(`ws://127.0.0.1:${game.port}`).reconnect<unknown>(token);
      clients.push(next);
      next.onMessage('welcome', () => {});
      next.onMessage('error', () => {});
      return next;
    };
    const restored = await reconnectWalker(owner);
    const resumed = await until<WorldSnapshot>(restored, 'snapshot');
    expect(resumed.playerId).toBe(id);
    expect(own(resumed)?.walk?.mode).toBe('walking');
    expect(own(resumed)?.walk?.pistol?.shots).toBe(1);
    const reloaded = await until<WorldSnapshot>(
      restored,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.reserve === 47,
    );
    expect(own(reloaded)?.walk?.pistol?.loaded).toBe(12);
    restored.send('input', intent(5, 'rifle'));
    await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.active === 'rifle' && own(s)?.walk?.pistol?.state === 'ready',
    );
    restored.send('input', intent(6, 'fire'));
    restored.send('input', intent(6, 'fire'));
    const rifleShot = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.shots === 2,
    );
    expect(own(snapshotSchema.parse(rifleShot))?.walk?.pistol).toMatchObject({
      loaded: 12,
      reserve: 47,
      rifleLoaded: 4,
      rifleReserve: 25,
    });
    restored.send('input', intent(7, 'reload'));
    await until<WorldSnapshot>(
      restored,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.state === 'reloading',
    );
    restored.send('input', intent(8, 'melee'));
    restored.send('input', intent(9, 'pistol'));
    const back = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.active === 'pistol' && own(s)?.walk?.pistol?.state === 'ready',
    );
    expect(own(back)?.walk?.pistol).toMatchObject({
      shots: 2,
      loaded: 12,
      reserve: 47,
      rifleLoaded: 4,
      rifleReserve: 25,
    });
    restored.send('input', intent(10, 'carry-scout'));
    const changed = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) =>
        own(s)?.walk?.pistol?.inventory.carried.rifle === 'scout' &&
        own(s)?.walk?.pistol?.state === 'ready',
    );
    expect(own(snapshotSchema.parse(changed))?.walk?.pistol?.inventory.scout).toBe(12);
    restored.send('input', intent(11, 'adrenaline'));
    restored.send('input', intent(11, 'adrenaline'));
    const boosted = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => !!own(s)?.walk?.pistol?.inventory.boost,
    );
    expect(own(snapshotSchema.parse(boosted))?.walk?.pistol?.inventory.adrenaline.doses).toBe(2);
    const again = await reconnectWalker(restored);
    const after = await until<WorldSnapshot>(again, 'snapshot');
    expect(after.playerId).toBe(id);
    const gear = own(snapshotSchema.parse(after))?.walk?.pistol;
    expect(gear).toMatchObject({
      shots: 2,
      rifleLoaded: 4,
      rifleReserve: 25,
      inventory: { carried: { rifle: 'scout' }, scout: 12, adrenaline: { doses: 2 } },
    });
    expect(gear?.inventory.boost).toBeGreaterThan(0);
    expect(gear?.inventory.boost).toBeLessThan(own(boosted)?.walk?.pistol?.inventory.boost ?? 0);
    const held = (seq: number, weapon?: 'fire') => {
      const input = intent(seq, weapon);
      again.send('input', { ...input, walk: { ...input.walk, triggerHeld: true } });
    };
    let seq = 12;
    for (const id of ['nova', 'wasp'] as const) {
      again.send('input', intent(seq++, id === 'nova' ? 'carry-nova' : 'carry-wasp'));
      await until<WorldSnapshot>(
        other,
        'snapshot',
        (s) =>
          own(s)?.walk?.pistol?.inventory.carried.pistol === id &&
          own(s)?.walk?.pistol?.state === 'ready',
      );
      held(seq++, 'fire');
      const repeat = setInterval(() => held(seq++), 50);
      try {
        await until<WorldSnapshot>(other, 'snapshot', (s) =>
          id === 'nova'
            ? (own(s)?.walk?.pistol?.charge ?? 0) >= 0.42
            : (own(s)?.walk?.pistol?.shots ?? 0) >= 7,
        );
      } finally {
        clearInterval(repeat);
      }
      again.send('input', intent(seq++, 'release'));
      const fired = await until<WorldSnapshot>(
        other,
        'snapshot',
        (s) => own(s)?.walk?.pistol?.lastModel === id,
      );
      const gun = own(snapshotSchema.parse(fired))?.walk?.pistol;
      expect(gun?.inventory.nova).toBe(7);
      expect(gun?.inventory.wasp).toBe(30 - ((gun?.shots ?? 0) - 3));
    }
    again.send('input', intent(seq++, 'ready-smoke'));
    await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.throws?.ready === 'smoke',
    );
    held(seq++, 'fire');
    const cloud = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => !!own(s)?.walk?.pistol?.throws?.pool[0]?.active,
    );
    const confirmed = own(snapshotSchema.parse(cloud))?.walk?.pistol;
    expect(confirmed?.throws?.pool).toHaveLength(1);
    expect(confirmed?.inventory.grenades.smoke).toBe(2);
    expect(confirmed?.throws?.ready).toBeUndefined();
    const rejoined = await reconnectWalker(again);
    const ongoing = await until<WorldSnapshot>(rejoined, 'snapshot');
    const active = own(snapshotSchema.parse(ongoing))?.walk?.pistol;
    expect(active?.inventory.grenades.smoke).toBe(2);
    expect(active?.throws?.pool).toMatchObject([
      { serial: confirmed?.throws?.serial, kind: 'smoke', active: true },
    ]);
    rejoined.send('input', intent(seq++, 'ready-smoke'));
    await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.throws?.ready === 'smoke',
    );
    rejoined.send('input', intent(seq++, 'melee'));
    const interrupted = await until<WorldSnapshot>(
      other,
      'snapshot',
      (s) => own(s)?.walk?.pistol?.active === 'melee' && !own(s)?.walk?.pistol?.throws?.ready,
    );
    expect(own(interrupted)?.walk?.pistol?.inventory.grenades.smoke).toBe(2);
    const expired = (s: WorldSnapshot) => {
      const gun = own(s)?.walk?.pistol;
      return gun?.inventory.grenades.smoke === 2 && !gun.throws;
    };
    await Promise.all(
      [rejoined, other].map((client) => until<WorldSnapshot>(client, 'snapshot', expired, 15000)),
    );
    expect(stations?.occupancy.get('solara-orbital/hangar-1')).toBe(id);
    await rejoined.leave();
    await other.leave();
  }, 40000);

  it('plans autopilot on the authority and releases it on manual steering and pause', async () => {
    const client = await join('Autopilot test');
    try {
      const initial = await until<WorldSnapshot>(client, 'snapshot');
      const pilot = activePilot(client);
      pilot.stop();
      const flight = { ...neutralInput().flight, throttleAdjust: 0 };
      const autopilot = { kind: 'contact', id: 'pelagos', revision: 1 } as const;
      const seq = pilot.send({ flight, autopilot });
      const planned = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) => snapshot.ack >= seq && !!snapshot.autopilot,
      );
      expect(snapshotSchema.safeParse(planned).success).toBe(true);
      expect(planned.autopilot).toMatchObject({ revision: 1, phase: 'flying' });
      expect(planned.autopilot?.path.length).toBeGreaterThan(0);
      expect(planned.ships.find((ship) => ship.id === initial.playerId)?.flight.boosting).toBe(
        false,
      );
      const moving = pilot.send({ flight: { ...flight, throttleAdjust: -0.5 }, autopilot });
      const underway = await until<WorldSnapshot>(client, 'snapshot', (snapshot) => {
        const own = snapshot.ships.find((ship) => ship.id === initial.playerId);
        return snapshot.ack >= moving && !!own && own.flight.selectedThrottle < 1;
      });
      expect(underway.autopilot?.phase).toBe('flying');

      const manual = pilot.send({ flight: { ...flight, roll: 1 }, autopilot });
      expect(
        (await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack >= manual)).autopilot,
      ).toBeUndefined();

      const reengaged = pilot.send({ flight, autopilot: { ...autopilot, revision: 2 } });
      await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => s.ack >= reengaged && s.autopilot?.revision === 2,
      );
      const beforePause = await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack >= reengaged);
      const selectedThrottle = beforePause.ships.find((ship) => ship.id === initial.playerId)
        ?.flight.selectedThrottle;
      expect(selectedThrottle).toBeGreaterThanOrEqual(0);
      const pause = pilot.send({ flight, paused: true, autopilot });
      const paused = await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack >= pause);
      expect(paused.autopilot).toBeUndefined();
      const pausedFlight = paused.ships.find((ship) => ship.id === initial.playerId)?.flight;
      expect(pausedFlight?.selectedThrottle).toBeGreaterThanOrEqual(0);
      const later = await until<WorldSnapshot>(client, 'snapshot', (s) => s.tick > paused.tick + 3);
      expect(
        later.ships.find((ship) => ship.id === initial.playerId)?.flight.selectedThrottle,
      ).toBe(pausedFlight?.selectedThrottle);
    } finally {
      await client.leave();
    }
  });

  it('ignores retired max and mode changes over real sockets', async () => {
    const client = await join('Throttle shortcuts');
    const initial = await until<WorldSnapshot>(client, 'snapshot');
    const pilot = activePilot(client);
    const sendPreset = (throttlePreset: 'min' | 'max', flightMode: FlightMode = 'travel') => {
      const seq = pilot.send({
        flight: { ...neutralInput().flight, throttleAdjust: 0, throttlePreset },
        flightMode,
      });
      return until<WorldSnapshot>(client, 'snapshot', (snapshot) => snapshot.ack >= seq);
    };
    const ownFlight = (snapshot: WorldSnapshot) =>
      snapshot.ships.find((ship) => ship.id === initial.playerId)?.flight;
    try {
      pilot.stop();
      expect(ownFlight(await sendPreset('max'))).toMatchObject({
        selectedThrottle: 0,
        boosting: false,
      });
      expect(ownFlight(await sendPreset('min'))?.selectedThrottle).toBe(0);
      expect(ownFlight(await sendPreset('max', 'combat'))).toMatchObject({
        flightMode: 'travel',
        selectedThrottle: 0,
      });
    } finally {
      await client.leave();
    }
  });

  it('isolates overlapping systems and test instances and rejects cross-scope room admission', async () => {
    const main = await join('Main only');
    const first = await join('Lab leader', 'solara', undefined, 'transition-range', 'alpha');
    const second = await join('Lab wing', 'solara', undefined, 'transition-range', 'alpha');
    const separate = await join('Lab separate', 'solara', undefined, 'transition-range', 'beta');
    try {
      expect(second.roomId).toBe(first.roomId);
      expect(new Set([main.roomId, first.roomId, separate.roomId]).size).toBe(3);
      const read = (room: Room<unknown>) => until<WorldSnapshot>(room, 'snapshot');
      const [mainState, labState, separateState] = await Promise.all([
        read(main),
        read(first),
        read(separate),
      ]);
      expect(mainState).toMatchObject({ realmId: MAIN_REALM_ID, poolId: 'public', players: 1 });
      expect(labState).toMatchObject({ realmId: 'transition-range', poolId: 'alpha', players: 2 });
      expect(separateState).toMatchObject({ poolId: 'beta', players: 1 });
      expect(labState.ships.some((ship) => ship.id === mainState.playerId)).toBe(false);

      const sdk = new Client(`ws://127.0.0.1:${game.port}`);
      const options = { v: PROTOCOL_VERSION, name: 'Foreign', systemId: 'solara' };
      await expect(
        sdk.joinById(separate.roomId, {
          ...options,
          realmId: 'transition-range',
          instanceId: 'alpha',
        }),
      ).rejects.toThrow('Room identity mismatch');
      await expect(
        sdk.joinById(separate.roomId, {
          ...options,
          realmId: MAIN_REALM_ID,
          instanceId: 'public',
        }),
      ).rejects.toThrow('Room identity mismatch');
      await expect(
        sdk.joinOrCreate(ROOM_NAME, {
          ...options,
          realmId: 'planetary-lab',
          instanceId: 'public',
        }),
      ).rejects.toThrow();

      const refused = until<{ code: string }>(first, 'error');
      first.send('action', { kind: 'travel', destination: 'vesper', contactId: 'pelagos' });
      expect((await refused).code).toBe('TRAVEL');
      const request = until<TravelPermit>(first, 'travel');
      first.send('action', { kind: 'travel', destination: 'vesper', contactId: 'rime-regional-0' });
      const { ticket } = await request;
      await expect(join('Foreign realm', 'vesper', ticket)).rejects.toThrow();
      await expect(
        join('Foreign instance', 'vesper', ticket, 'transition-range', 'beta'),
      ).rejects.toThrow();
      const destination = await join('Lab leader', 'vesper', ticket, 'transition-range', 'alpha');
      const arrived = await read(destination);
      expect(arrived).toMatchObject({
        playerId: labState.playerId,
        realmId: 'transition-range',
        poolId: 'alpha',
      });
      const receiver = [...game.rooms].find((room) => room.roomId === destination.roomId);
      const center = receiver?.world.system.positions.get('rime');
      const own = arrived.ships.find((ship) => ship.id === arrived.playerId);
      if (!center || !own) throw new Error('Missing Rime arrival');
      const separation = new Vector3().fromArray(own.flight.position).sub(center);
      expect(separation.length()).toBeGreaterThan(900_000);
      expect(separation.length()).toBeLessThan(1_200_000);
      expect(Math.hypot(...own.flight.velocity)).toBeCloseTo(SUBLIGHT_CONFIG.boostMaxSpeed);
      expect(separation.dot(new Vector3().fromArray(own.flight.velocity))).toBeLessThan(0);
      await destination.leave();
      expect((await read(main)).playerId).toBe(mainState.playerId);
    } finally {
      await Promise.all([main, first, second, separate].map((room) => room.leave()));
    }
  });
  it('replicates W/S, reverse, strafe and fuel with signed speed snapshots', async () => {
    const client = await join('Throttle pilot');
    const initial = await until<WorldSnapshot>(client, 'snapshot');
    const room = [...game.rooms].find((candidate) => candidate.roomId === client.roomId);
    const pilot = room?.world.pilots.get(initial.playerId);
    if (!pilot) throw new Error('Pilot authority');
    pilot.ship.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion());
    pilot.ship.sync();
    const flight = { ...neutralInput().flight, throttleAdjust: 1 };
    let seq = 0;
    const timer = setInterval(
      () => client.send('input', { ...neutralInput(++seq), paused: false, flight }),
      33,
    );
    const own = (s: WorldSnapshot) => s.ships.find((ship) => ship.id === initial.playerId)?.flight;
    try {
      const forward = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => (own(s)?.velocity[2] ?? 0) < -20,
      );
      expect(own(forward)?.fuel).toBeLessThan(1);
      flight.throttleAdjust = 0;
      const held = await until<WorldSnapshot>(client, 'snapshot', (s) => s.tick > forward.tick + 8);
      expect(own(held)?.selectedThrottle).toBeGreaterThan(0);
      flight.throttleAdjust = -1;
      const stopped = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => Math.abs(own(s)?.velocity[2] ?? 1) < 0.1,
      );
      expect(own(stopped)?.selectedThrottle).toBeGreaterThanOrEqual(0);
      flight.reverse = true;
      const reverse = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => (own(s)?.velocity[2] ?? 0) > 10,
      );
      expect(snapshotSchema.safeParse(reverse).success).toBe(true);
      expect(own(reverse)?.selectedThrottle).toBeLessThan(0);
      flight.throttleAdjust = 0;
      flight.reverse = false;
      flight.strafe = 1;
      const strafe = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => (own(s)?.velocity[0] ?? 0) > 20,
      );
      expect(own(strafe)?.flightMode).toBe('travel');
    } finally {
      clearInterval(timer);
      await client.leave();
    }
  });

  it('preserves fitted maximum speed after W release and through pause over real sockets', async () => {
    const client = await join('Sublight booster');
    const initial = await until<WorldSnapshot>(client, 'snapshot');
    const room = [...game.rooms].find((candidate) => candidate.roomId === client.roomId);
    const pilot = room?.world.pilots.get(initial.playerId);
    if (!pilot) throw new Error('Pilot authority');
    const boostSpeed = SUBLIGHT_CONFIG.boostMaxSpeed;
    pilot.ship.controller.relocate(
      new Vector3(0, 1_500_000, 0),
      new Quaternion(),
      // Exercise the final acceleration over the socket without waiting for a full run from cruise.
      boostSpeed - 1_000,
      'travel',
    );
    pilot.inputs.clear('travel', false);
    pilot.ship.sync();
    const own = (s: WorldSnapshot) => s.ships.find((ship) => ship.id === initial.playerId)?.flight;
    let throttleAdjust = 1;
    let seq = 0;
    const timer = setInterval(() => {
      const input = neutralInput(++seq);
      client.send('input', {
        ...input,
        paused: false,
        flight: { ...input.flight, throttleAdjust },
      });
    }, 33);
    try {
      const boosted = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => !own(s)?.boosting && own(s)?.selectedThrottle === MAX_SUBLIGHT_THROTTLE,
        40000,
      );
      expect(snapshotSchema.safeParse(boosted).success).toBe(true);
      expect(own(boosted)).toMatchObject({
        flightMode: 'travel',
        selectedThrottle: MAX_SUBLIGHT_THROTTLE,
      });
      expect(own(boosted)?.fuel).toBeGreaterThan(0.996);
      expect(own(boosted)?.fuel).toBeLessThan(1);
      expect(own(boosted)?.velocity[2]).toBeCloseTo(-boostSpeed, 0);
      throttleAdjust = 0;
      const held = await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack >= boosted.ack + 4);
      expect(own(held)).toMatchObject({ boosting: false, selectedThrottle: MAX_SUBLIGHT_THROTTLE });
      expect(own(held)?.velocity[2]).toBeCloseTo(-boostSpeed, 0);
      expect((own(boosted)?.fuel ?? 0) - (own(held)?.fuel ?? 0)).toBeCloseTo(
        ((held.tick - boosted.tick) / held.tickRate) * FUEL_CONFIG.maxBoostBurn,
        5,
      );

      clearInterval(timer);
      const pauseSeq = ++seq;
      client.send('input', neutralInput(pauseSeq));
      const paused = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => s.ack === pauseSeq && s.tick >= held.tick + 18,
      );
      expect(own(paused)?.selectedThrottle).toBe(MAX_SUBLIGHT_THROTTLE);
      expect(own(paused)?.velocity[2]).toBeCloseTo(-boostSpeed, 0);
      expect(own(paused)?.position[2]).toBeLessThan(own(held)?.position[2] ?? -Infinity);

      const resumeSeq = ++seq;
      client.send('input', {
        ...neutralInput(resumeSeq),
        paused: false,
        flight: { ...neutralInput().flight, throttleAdjust: 0 },
      });
      const resumed = await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack === resumeSeq);
      expect(own(resumed)?.selectedThrottle).toBe(MAX_SUBLIGHT_THROTTLE);
      expect(own(resumed)?.velocity[2]).toBeCloseTo(-boostSpeed, 0);
    } finally {
      clearInterval(timer);
      await client.leave();
    }
  }, 45000);

  it('joins a shared room, rejects forged state, fires centrally, respawns and transfers a stable guest', async () => {
    const a = await join('Alpha'),
      b = await join('Bravo');
    expect(a.roomId).toBe(b.roomId);
    const overflow = await join('Overflow');
    expect(overflow.roomId).not.toBe(a.roomId);
    const overflowState = await until<WorldSnapshot>(overflow, 'snapshot');
    expect(overflowState.instanceId).toBe(overflow.roomId);
    await overflow.leave();
    const snapA = await until<WorldSnapshot>(a, 'snapshot', (s) => s.players === 2);
    const snapB = await until<WorldSnapshot>(b, 'snapshot', (s) => s.players === 2);
    const room = [...game.rooms].find((r) => r.roomId === a.roomId);
    if (!room) throw new Error('room');
    const pilotA = room.world.pilots.get(snapA.playerId),
      pilotB = room.world.pilots.get(snapB.playerId);
    if (!pilotA || !pilotB) throw new Error('pilots');
    const before = pilotA.ship.controller.snapshot();
    a.send('input', { ...neutralInput(1), position: [999, 999, 999] });
    await until<WorldSnapshot>(a, 'snapshot', (s) => s.tick > snapB.tick + 1);
    expect(pilotA.inputs.ack).toBe(0);
    expect(
      new Vector3()
        .fromArray(pilotA.ship.controller.snapshot().position)
        .distanceTo(new Vector3().fromArray(before.position)),
    ).toBeLessThan(1);
    // Fixture positioning belongs to server, never to a client message.
    pilotB.ship.controller.relocate(
      pilotA.ship.position.clone().add({ x: 0, y: 0, z: -180 }),
      pilotA.ship.orientation,
    );
    pilotB.ship.health.invulnerability = 0;
    pilotA.ship.health.invulnerability = 0;
    let seq = 1;
    const firing = setInterval(
      () =>
        a.send('input', {
          ...neutralInput(seq++),
          paused: false,
          flightMode: 'combat',
          fire: true,
          targetId: pilotB.id,
        }),
      33,
    );
    try {
      await until<WorldSnapshot>(
        b,
        'snapshot',
        (s) => s.ships.some((ship) => ship.id === pilotB.id && ship.hull === 0),
        6000,
      );
    } finally {
      clearInterval(firing);
    }
    expect(pilotB.ship.health.destroyed).toBe(true);
    expect(pilotA.kills).toBe(1);
    const respawn = until<WorldSnapshot>(b, 'snapshot', (s) =>
      s.ships.some((ship) => ship.id === pilotB.id && ship.hull === 100),
    );
    b.send('action', { kind: 'respawn' });
    await respawn;
    for (const practice of [false, true]) {
      const denial = until<{ code: string }>(a, 'error');
      a.send('action', { kind: 'encounter', practice });
      expect((await denial).code).toBe('ACTION');
      expect(room.world.encounter.mode).toBe('dormant');
    }
    const encounter = until<WorldSnapshot>(a, 'snapshot', (s) =>
      s.ships.some((ship) => !ship.player),
    );
    // Only the test fixture may seed a shared target.
    room.world.encounter.begin(true);
    const enemies = await encounter;
    const shared = await until<WorldSnapshot>(b, 'snapshot', (s) =>
      s.ships.some((ship) => !ship.player),
    );
    expect(enemies.ships.find((s) => !s.player)?.id).toBe(shared.ships.find((s) => !s.player)?.id);
    const enemyId = enemies.ships.find((s) => !s.player)?.id;
    const enemy = enemyId && room.world.simulation.ships.get(enemyId);
    const partner = room.world.pilots.get(pilotB.id);
    if (!enemy || !partner) throw new Error('Shared enemy missing.');
    partner.ship.controller.relocate(
      enemy.position.clone().add({ x: 50, y: 0, z: 180 }),
      new Quaternion().setFromUnitVectors(
        new Vector3(0, 0, -1),
        new Vector3(-50, 0, -180).normalize(),
      ),
    );
    let partnerSeq = 1;
    const fireTogether = setInterval(() => {
      a.send('input', {
        ...neutralInput(seq++),
        paused: false,
        flightMode: 'combat',
        fire: true,
        targetId: enemy.id,
      });
      b.send('input', {
        ...neutralInput(partnerSeq++),
        paused: false,
        flightMode: 'combat',
        fire: true,
        targetId: enemy.id,
      });
    }, 33);
    const deadForA = until<WorldSnapshot>(
      a,
      'snapshot',
      (s) => s.events.some((e) => e.kind === 'destroyed' && e.shipId === enemy.id),
      6000,
    );
    const deadForB = until<WorldSnapshot>(
      b,
      'snapshot',
      (s) => s.events.some((e) => e.kind === 'destroyed' && e.shipId === enemy.id),
      6000,
    );
    try {
      await Promise.all([deadForA, deadForB]);
    } finally {
      clearInterval(fireTogether);
      a.send('input', { ...neutralInput(seq++), flightMode: 'combat' });
      b.send('input', { ...neutralInput(partnerSeq++), flightMode: 'combat' });
    }
    const sources = room.world.simulation.events
      .filter((e) => e.kind === 'damage' && e.shipId === enemy.id)
      .map((e) => (e.kind === 'damage' ? e.sourceId : null));
    expect(sources).toContain(pilotA.id);
    expect(sources).toContain(pilotB.id);
    expect(
      room.world.simulation.events.filter((e) => e.kind === 'destroyed' && e.shipId === enemy.id),
    ).toHaveLength(1);
    const permitPromise = until<TravelPermit>(a, 'travel');
    a.send('action', { kind: 'travel', destination: 'vesper' });
    const permit = await permitPromise;
    const destination = await join('Alpha', 'vesper', permit.ticket);
    const arrived = await until<WorldSnapshot>(destination, 'snapshot');
    expect(arrived.playerId).toBe(pilotA.id);
    expect(arrived.systemId).toBe('vesper');
    expect(arrived.instanceId).toBe(destination.roomId);
    expect(arrived.instanceId).not.toBe(snapA.instanceId);
    const arrival = arrived.ships.find((s) => s.id === pilotA.id);
    expect(arrival?.transferring).toBe(true);
    expect(arrival?.flight).toMatchObject({
      flightMode: 'travel',
      selectedThrottle: MAX_SUBLIGHT_THROTTLE,
      boosting: false,
      fuel: pilotA.ship.controller.snapshot().fuel,
    });
    expect(Math.hypot(...(arrival?.flight.velocity ?? []))).toBeCloseTo(
      HYPERSPACE_MOTION.resumeSpeedMps,
    );
    const resumed = until<WorldSnapshot>(destination, 'snapshot', (s) =>
      s.ships.some((ship) => ship.id === pilotA.id && !ship.transferring),
    );
    destination.send('action', { kind: 'ready' });
    const resumedFlight = (await resumed).ships.find((ship) => ship.id === pilotA.id)?.flight;
    expect(resumedFlight).toMatchObject({
      flightMode: 'travel',
      selectedThrottle: MAX_SUBLIGHT_THROTTLE,
    });
    expect(Math.hypot(...(resumedFlight?.velocity ?? []))).toBeCloseTo(
      SUBLIGHT_CONFIG.boostMaxSpeed,
      0,
    );
    expect(room.world.pilots.has(pilotA.id)).toBe(false);
    const source = await until<WorldSnapshot>(b, 'snapshot', (s) => s.players === 1);
    expect(source.systemId).toBe('solara');
    await expect(join('Impostor', 'vesper', permit.ticket)).rejects.toThrow();
    const partnerPermit = until<TravelPermit>(b, 'travel');
    b.send('action', { kind: 'travel', destination: 'vesper' });
    const partnerDestination = await join('Bravo', 'vesper', (await partnerPermit).ticket);
    // At full boost Alpha can already be outside the 6 km relevance radius.
    // Wait for the next snapshot that includes distant ships.
    const together = await until<WorldSnapshot>(
      partnerDestination,
      'snapshot',
      (s) => s.players === 2 && s.ships.some((ship) => ship.id === pilotA.id),
    );
    expect(together.playerId).toBe(pilotB.id);
    expect(together.instanceId).toBe(destination.roomId);
    partnerDestination.send('action', { kind: 'ready' });
    await a.leave();
    await b.leave();
    await destination.leave();
    await partnerDestination.leave();
  }, 15000);

  it('synchronizes two planetary landings and exclusive station services over real sockets', async () => {
    const a = await join('Surface Alpha'),
      b = await join('Surface Bravo');
    const initial = await until<WorldSnapshot>(a, 'snapshot', (s) => s.players === 2);
    const room = [...game.rooms].find((r) => r.roomId === a.roomId);
    if (!room) throw new Error('room');
    const pilotA = room.world.pilots.get(initial.playerId);
    const second = await until<WorldSnapshot>(b, 'snapshot');
    const pilotB = room.world.pilots.get(second.playerId);
    const body = room.world.system.definition.bodies.find((p) => p.id === 'pelagos'),
      station = room.world.system.definition.stations?.[0];
    const zone = body?.landingZones?.[0],
      center = body && room.world.system.positions.get(body.id),
      port = station?.ports[0];
    if (!pilotA || !pilotB || !body || !zone || !center || !station || !port)
      throw new Error('fixtures');
    const up = surfaceDirection(zone.latitude, zone.longitude);
    const east = new Vector3(1, 0, 0).applyQuaternion(tangentFrame(up));
    const place = (pilot: typeof pilotA, point: Vector3, orientation: Quaternion) => {
      pilot.ship.controller.relocate(point, orientation);
      pilot.ship.sync();
      pilot.ship.previous.copy(point);
      pilot.ship.previousOrientation.copy(orientation);
    };
    for (const [pilot, client, offset] of [
      [pilotA, a, 0],
      [pilotB, b, 80],
    ] as const) {
      const localUp = up
        .clone()
        .multiplyScalar(body.radius)
        .addScaledVector(east, offset)
        .normalize();
      const altitude = body.radius + terrainHeight(body, localUp) + 5.3;
      place(pilot, center.clone().addScaledVector(localUp, altitude), tangentFrame(localUp));
      pilot.ship.controller.setFlightMode('travel');
      pilot.inputs.clear('travel');
      client.send('input', {
        ...neutralInput(1),
        flightMode: 'combat',
        paused: false,
        flight: { ...neutralInput().flight, lift: -1 },
      });
    }
    const landedA = await until<WorldSnapshot>(a, 'snapshot', (s) =>
      s.ships.filter((ship) => ship.player).every((ship) => ship.flight.surface.phase === 'landed'),
    );
    const landedB = await until<WorldSnapshot>(b, 'snapshot', (s) =>
      s.ships.filter((ship) => ship.player).every((ship) => ship.flight.surface.phase === 'landed'),
    );
    expect(landedA.ships.map((ship) => ship.flight.surface.bodyId)).toEqual(
      landedB.ships.map((ship) => ship.flight.surface.bodyId),
    );
    a.send('action', { kind: 'takeoff' });
    b.send('action', { kind: 'takeoff' });
    await until<WorldSnapshot>(
      a,
      'snapshot',
      (s) => s.ships.every((ship) => ship.flight.surface.phase === 'flying'),
      6000,
    );
    const berth = portPose(room.world.system, station, port);
    place(pilotA, berth.approach, berth.orientation);
    place(pilotB, berth.approach.clone().add(new Vector3(80, 0, 0)), berth.orientation);
    const activeA = activePilot(a, 'combat', 1),
      activeB = activePilot(b, 'combat', 1);
    await until<WorldSnapshot>(a, 'snapshot', (s) => s.ack >= 2);
    a.send('action', { kind: 'dock', stationId: station.id, portId: port.id });
    await until<WorldSnapshot>(b, 'snapshot', (s) =>
      s.ports.some((p) => p.portId === port.id && p.occupant === pilotA.id),
    );
    const denied = until<{ code: string; message: string }>(b, 'error');
    b.send('action', { kind: 'dock', stationId: station.id, portId: port.id });
    expect((await denied).message).toMatch(/occupied/);
    // A station-only request must still work while the preferred hangar is leased.
    b.send('action', { kind: 'dock', stationId: station.id });
    await until<WorldSnapshot>(
      a,
      'snapshot',
      (s) =>
        s.ports.some(
          (p) => p.stationId === station.id && p.portId !== port.id && p.occupant === pilotB.id,
        ) && s.ports.some((p) => p.portId === port.id && p.occupant === pilotA.id),
    );
    b.send('action', { kind: 'cancel-docking' });
    await until<WorldSnapshot>(
      a,
      'snapshot',
      (s) => !s.ports.some((p) => p.occupant === pilotB.id),
    );
    place(pilotA, berth.position.clone().add(new Vector3(0, 20, 0)), berth.orientation);
    a.send('action', { kind: 'capture' });
    await until<WorldSnapshot>(
      b,
      'snapshot',
      (s) =>
        s.ships.some(
          (ship) =>
            ship.id === pilotA.id &&
            ship.flight.surface.phase === 'landed' &&
            ship.docking.portId === port.id,
        ),
      12000,
    );
    pilotA.ship.health.hull = 40;
    pilotA.ship.health.shields = 10;
    a.send('action', { kind: 'service', service: 'repair' });
    await until<WorldSnapshot>(a, 'snapshot', (s) =>
      s.ships.some((ship) => ship.id === pilotA.id && ship.hull === 100),
    );
    expect(pilotA.ship.controller.flightLocked).toBe(true);
    const sequence = activeA.send({
      fire: true,
      flight: { ...neutralInput().flight, throttleAdjust: 1 },
    });
    await until<WorldSnapshot>(a, 'snapshot', (s) => s.ack >= sequence);
    expect(
      room.world.simulation.projectiles.filter((shot) => shot.owner === pilotA.id),
    ).toHaveLength(0);
    a.send('action', { kind: 'takeoff' });
    await until<WorldSnapshot>(
      b,
      'snapshot',
      (s) => s.ports.some((p) => p.portId === port.id && p.occupant === null),
      6000,
    );
    place(pilotA, berth.approach.clone().add(new Vector3(0, 100, 0)), berth.orientation);
    b.send('action', { kind: 'dock', stationId: station.id, portId: port.id });
    await until<WorldSnapshot>(a, 'snapshot', (s) =>
      s.ports.some((p) => p.portId === port.id && p.occupant === pilotB.id),
    );
    activeB.send({ paused: true });
    activeB.stop();
    await until<WorldSnapshot>(a, 'snapshot', (s) =>
      s.ports.some((p) => p.portId === port.id && p.occupant === null),
    );
    activeA.stop();
    await a.leave();
    await b.leave();
  }, 32000);
  it('rejects retired landing actions and replicates manually piloted touchdown', async () => {
    const pilotClient = await join('Descent pilot'),
      observer = await join('Descent observer');
    try {
      const initial = await until<WorldSnapshot>(pilotClient, 'snapshot', (s) => s.players === 2);
      const room = [...game.rooms].find((candidate) => candidate.roomId === pilotClient.roomId);
      const pilot = room?.world.pilots.get(initial.playerId);
      const body = room?.world.system.definition.bodies.find((candidate) => candidate.landable);
      const zone = body?.landingZones?.[0];
      const center = body && room?.world.system.positions.get(body.id);
      if (!room || !pilot || !body || !zone || !center) throw new Error('Touchdown fixture');
      for (const retired of [
        { kind: 'landing-gear', enabled: true },
        { kind: 'landing-assist', zoneId: zone.id },
      ]) {
        const denied = until<{ code: string }>(pilotClient, 'error');
        pilotClient.send('action', retired);
        expect((await denied).code).toBe('ACTION');
      }
      const up = surfaceDirection(zone.latitude, zone.longitude);
      const point = center.clone().addScaledVector(up, body.radius + zone.elevation + 5.3);
      pilot.ship.controller.relocate(point, tangentFrame(up));
      pilot.ship.sync();
      pilot.ship.previous.copy(point);
      const touchdown = until<WorldSnapshot>(observer, 'snapshot', (s) =>
        s.ships.some((ship) => ship.id === pilot.id && ship.flight.surface.phase === 'landed'),
      );
      pilotClient.send('input', {
        ...neutralInput(1),
        paused: false,
        flight: { ...neutralInput().flight, lift: -1 },
      });
      const ship = (await touchdown).ships.find((ship) => ship.id === pilot.id);
      expect(ship?.flight.surface.bodyId).toBe(body.id);
      expect(ship?.flight.surface.anchor).not.toBeNull();
      expect(ship?.hull).toBe(100);
      expect(ship?.flight).not.toHaveProperty('landingGear');
      expect(ship?.flight).not.toHaveProperty('landingAssist');
    } finally {
      await pilotClient.leave();
      await observer.leave();
    }
  });

  it('replicates released surface coasting across ignored legacy mode inputs and explicit braking', async () => {
    const a = await join('Coast Alpha'),
      b = await join('Coast Bravo');
    const initial = await until<WorldSnapshot>(a, 'snapshot', (s) => s.players === 2);
    let seq = 1,
      lift = -1,
      mode: 'travel' | 'combat' = 'travel',
      brake = false;
    const commands = setInterval(
      () =>
        a.send('input', {
          ...neutralInput(seq++),
          paused: false,
          flightMode: mode,
          flight: { ...neutralInput().flight, lift, brake, reverse: brake },
        }),
      33,
    );
    const own = (s: WorldSnapshot) => s.ships.find((ship) => ship.id === initial.playerId);
    try {
      await until<WorldSnapshot>(
        b,
        'snapshot',
        (s) => {
          const ship = own(s);
          return ship?.flight.travelMode === 'surface' && Math.hypot(...ship.flight.velocity) > 400;
        },
        6500,
      );
      lift = 0;
      mode = 'combat';
      const released = await until<WorldSnapshot>(
        a,
        'snapshot',
        (s) => own(s)?.flight.flightMode === 'travel' && own(s)?.flight.assistance === true,
      );
      const coast = await until<WorldSnapshot>(b, 'snapshot', (s) => s.tick > released.tick + 10);
      expect(own(coast)?.flight.travelMode).toBe('surface');
      expect(Math.hypot(...(own(coast)?.flight.velocity ?? [0, 0, 0]))).toBeGreaterThan(350);
      mode = 'travel';
      const stabilized = await until<WorldSnapshot>(
        b,
        'snapshot',
        (s) =>
          s.tick > coast.tick + 10 &&
          own(s)?.flight.flightMode === 'travel' &&
          own(s)?.flight.assistance === true,
      );
      expect(own(stabilized)?.flight.travelMode).toBe('surface');
      expect(Math.hypot(...(own(stabilized)?.flight.velocity ?? [0, 0, 0]))).toBeGreaterThan(350);
      brake = true;
      await until<WorldSnapshot>(b, 'snapshot', (s) => own(s)?.flight.travelMode === 'transit');
    } finally {
      clearInterval(commands);
      await a.leave();
      await b.leave();
    }
  }, 10000);

  it('waits for a fresh destination snapshot before releasing an interrupted arrival', async () => {
    const network = new NetworkSession(() => {}, `ws://127.0.0.1:${game.port}`, 'transition-range');
    try {
      await network.connect('Arrival', 'solara', 'arrival-recovery');
      if (!network.room) throw new Error('Missing source room');
      await until<WorldSnapshot>(network.room, 'snapshot');
      await network.transfer(await network.travel('vesper', 'rime-regional-0'));
      const destination = network.room;
      const player = network.latest?.playerId;
      expect(network.latest?.ships.find((ship) => ship.id === player)?.transferring).toBe(true);
      destination.reconnection.minUptime = 0;
      destination.reconnection.minDelay = 50;
      destination.reconnection.maxDelay = 100;
      const dropped = new Promise<void>((resolve) => destination.onDrop(() => resolve()));
      const reconnected = new Promise<boolean>((resolve) =>
        destination.onReconnect(() => resolve(network.active)),
      );
      destination.connection.close();
      await dropped;
      network.ready();
      expect(network.active).toBe(false);
      expect(network.latest).toBeNull();
      expect(await reconnected).toBe(false);
      const restored = await until<WorldSnapshot>(destination, 'snapshot');
      expect(restored.playerId).toBe(player);
      expect(restored.ships.find((ship) => ship.id === player)?.transferring).toBe(true);
      expect(network.active).toBe(true);
      network.ready();
      await until<WorldSnapshot>(destination, 'snapshot', (snapshot) =>
        snapshot.ships.some((ship) => ship.id === player && !ship.transferring),
      );
    } finally {
      network.disconnect();
    }
  });

  it('reconnects within grace without creating a duplicate and recovers cancelled transfers', async () => {
    const a = await join('Reconnect');
    const initial = await until<WorldSnapshot>(a, 'snapshot');
    const token = a.reconnectionToken;
    a.reconnection.enabled = false;
    a.connection.close();
    await new Promise<void>((resolve) => setTimeout(resolve, 80));
    const reconnected = await new Client(`ws://127.0.0.1:${game.port}`).reconnect<unknown>(token);
    clients.push(reconnected);
    reconnected.onMessage('welcome', () => {});
    reconnected.onMessage('error', () => {});
    const state = await until<WorldSnapshot>(reconnected, 'snapshot');
    expect(state.playerId).toBe(initial.playerId);
    expect(state.players).toBe(1);
    const room = [...game.rooms].find((candidate) => candidate.roomId === reconnected.roomId);
    const body = room?.world.system.definition.bodies.find((b) => b.id === 'pelagos');
    if (!body) throw new Error('Missing authoritative Pelagos');
    const late = await join('Storm observer');
    expect(late.roomId).toBe(reconnected.roomId);
    const joined = await until<WorldSnapshot>(late, 'snapshot');
    const pilotBody = structuredClone(body);
    const observerBody = structuredClone(body);
    const original = stormCellsAt(pilotBody, initial.time).map((cell) => cell.path.id);
    for (const time of [state.time, joined.time]) {
      const expected = stormCellsAt(body, time);
      const cell = expected.find((c) => original.includes(c.path.id));
      if (!cell) throw new Error('Missing storm after reconnect');
      const point = new Vector3().copy(cell.center);
      for (const clientBody of [pilotBody, observerBody]) {
        expect(stormCellsAt(clientBody, time)).toEqual(expected);
        expect(weatherAt(clientBody, time, point)).toEqual(weatherAt(body, time, point));
      }
    }
    await late.leave();
    await expect(
      new Client(`ws://127.0.0.1:${game.port}`).reconnect<unknown>(token),
    ).rejects.toThrow();
    const permit = until<TravelPermit>(reconnected, 'travel');
    reconnected.send('action', { kind: 'travel', destination: 'aether' });
    await permit;
    reconnected.send('action', { kind: 'cancel-travel' });
    const restored = await until<WorldSnapshot>(reconnected, 'snapshot', (s) =>
      s.ships.some((ship) => ship.id === initial.playerId && !ship.transferring),
    );
    expect(restored.systemId).toBe('solara');
    await reconnected.leave();
  });
  it('expires dropped guests, cleans the empty room and permits a clean join', async () => {
    const a = await join('Expires', 'aether');
    const initial = await until<WorldSnapshot>(a, 'snapshot');
    const token = a.reconnectionToken,
      roomId = a.roomId;
    a.reconnection.enabled = false;
    a.connection.close();
    await new Promise<void>((resolve) => setTimeout(resolve, 3600));
    expect([...game.rooms].some((room) => room.roomId === roomId)).toBe(false);
    await expect(
      new Client(`ws://127.0.0.1:${game.port}`).reconnect<unknown>(token),
    ).rejects.toThrow();
    const fresh = await join('Expires', 'aether');
    const state = await until<WorldSnapshot>(fresh, 'snapshot');
    expect(state.playerId).not.toBe(initial.playerId);
    expect(state.players).toBe(1);
    await fresh.leave();
  });
});

it('transfers one stable guest through all seven expanded systems over real sockets', async () => {
  let client = await join('Galaxy Survey');
  let state = await until<WorldSnapshot>(client, 'snapshot');
  const id = state.playerId;
  for (const destination of [
    'meridian',
    'kharon',
    'nivalis',
    'pelagia',
    'ignis',
    'elysion',
    'umbra-system',
  ]) {
    const source = [...game.rooms].find((room) => room.roomId === client.roomId);
    const pilot = source?.world.pilots.get(id);
    if (!source || !pilot) throw new Error('Missing transfer fixture');
    // Test-only clearance/cooldown fixture; clients still send only validated intentions.
    pilot.travelCooldown = 0;
    pilot.ship.controller.relocate(new Vector3(0, 2400000, 0), new Quaternion());
    pilot.ship.health.hull = 65;
    pilot.ship.sync();
    const transfer = until<TravelPermit>(client, 'travel');
    client.send('action', { kind: 'travel', destination });
    const permit = await transfer;
    const next = await join('Galaxy Survey', destination, permit.ticket);
    state = await until<WorldSnapshot>(next, 'snapshot');
    expect(state.playerId).toBe(id);
    expect(state.systemId).toBe(destination);
    expect(state.ships.find((ship) => ship.id === id)?.hull).toBe(65);
    expect(state.roster).toEqual([id]);
    next.send('action', { kind: 'ready' });
    await until<WorldSnapshot>(next, 'snapshot', (s) =>
      s.ships.some((ship) => ship.id === id && !ship.transferring),
    );
    expect(source.world.pilots.has(id)).toBe(false);
    await client.leave();
    client = next;
  }
  await client.leave();
}, 15000);

it('replicates exclusive capital pads, capture, repair and departure to two real clients', async () => {
  const a = await join('Capital Alpha', 'meridian'),
    b = await join('Capital Bravo', 'meridian');
  const initial = await until<WorldSnapshot>(a, 'snapshot', (s) => s.players === 2);
  const partner = await until<WorldSnapshot>(b, 'snapshot');
  const room = [...game.rooms].find((r) => r.roomId === a.roomId);
  const pilot = room?.world.pilots.get(initial.playerId),
    other = room?.world.pilots.get(partner.playerId);
  const station = room?.world.system.definition.stations?.find((s) => s.type === 'surface'),
    port = station?.ports[0];
  if (!room || !pilot || !other || !station || !port) throw new Error('Missing capital fixtures');
  const place = (
    ship: typeof pilot.ship,
    point: Vector3,
    orientation: Quaternion,
    velocity: Vector3,
  ) => {
    ship.controller.relocate(point, orientation);
    ship.controller.resolveMotion(point, velocity);
    ship.sync();
    ship.previous.copy(point);
    ship.previousOrientation.copy(orientation);
  };
  let pose = portPose(room.world.system, station, port);
  place(pilot.ship, pose.approach, pose.orientation, pose.velocity);
  place(
    other.ship,
    pose.approach.clone().add(new Vector3(100, 0, 0).applyQuaternion(pose.orientation)),
    pose.orientation,
    pose.velocity,
  );
  const activeA = activePilot(a),
    activeB = activePilot(b);
  await until<WorldSnapshot>(a, 'snapshot', (s) => s.ack >= 1);
  const withTraffic = await until<WorldSnapshot>(b, 'snapshot', (s) =>
    s.ships.some((ship) => ship.id.startsWith('traffic-')),
  );
  const courier = withTraffic.ships.find((ship) => ship.id.startsWith('traffic-'));
  if (!courier) throw new Error('Missing replicated courier.');
  const courierStart = new Vector3().fromArray(courier.flight.position);
  const moving = await until<WorldSnapshot>(a, 'snapshot', (s) =>
    s.ships.some(
      (ship) =>
        ship.id === courier.id &&
        new Vector3().fromArray(ship.flight.position).distanceTo(courierStart) > 5,
    ),
  );
  expect(moving.players).toBe(2);
  expect(moving.ships.find((ship) => ship.id === courier.id)?.firing).toBe(false);
  a.send('action', { kind: 'dock', stationId: station.id, portId: port.id });
  await until<WorldSnapshot>(b, 'snapshot', (s) =>
    s.ports.some(
      (p) => p.stationId === station.id && p.portId === port.id && p.occupant === pilot.id,
    ),
  );
  const denied = until<{ message: string }>(b, 'error');
  b.send('action', { kind: 'dock', stationId: station.id, portId: port.id });
  expect((await denied).message).toMatch(/occupied/);
  pose = portPose(room.world.system, station, port);
  place(
    pilot.ship,
    pose.position.clone().add(new Vector3(0, 20, 0).applyQuaternion(pose.orientation)),
    pose.orientation,
    pose.velocity,
  );
  a.send('action', { kind: 'capture' });
  await until<WorldSnapshot>(
    b,
    'snapshot',
    (s) =>
      s.ships.some(
        (ship) =>
          ship.id === pilot.id &&
          ship.flight.surface.phase === 'landed' &&
          ship.docking.portId === port.id,
      ),
    12000,
  );
  pilot.ship.health.hull = 45;
  a.send('action', { kind: 'service', service: 'repair' });
  await until<WorldSnapshot>(a, 'snapshot', (s) =>
    s.ships.some((ship) => ship.id === pilot.id && ship.hull === 100),
  );
  a.send('action', { kind: 'takeoff' });
  await until<WorldSnapshot>(
    b,
    'snapshot',
    (s) =>
      s.ports.some(
        (p) => p.stationId === station.id && p.portId === port.id && p.occupant === null,
      ),
    6000,
  );
  expect(pilot.ship.controller.flightLocked).toBe(false);

  place(pilot.ship, new Vector3(0, 2400000, 0), new Quaternion(), new Vector3());
  pose = portPose(room.world.system, station, port);
  place(
    other.ship,
    pose.position.clone().add(new Vector3(0, 20, 0).applyQuaternion(pose.orientation)),
    pose.orientation,
    pose.velocity,
  );
  b.send('action', { kind: 'dock', stationId: station.id, portId: port.id });
  await until<WorldSnapshot>(b, 'snapshot', (s) =>
    s.ports.some(
      (p) => p.stationId === station.id && p.portId === port.id && p.occupant === other.id,
    ),
  );
  // The second pilot flies the final 20 m automatically. A manual capture after
  // the lease snapshot can arrive while the ship is still accelerating.
  await until<WorldSnapshot>(
    b,
    'snapshot',
    (s) => s.ships.some((ship) => ship.id === other.id && ship.flight.surface.phase === 'landing'),
    9000,
  );
  await until<WorldSnapshot>(
    b,
    'snapshot',
    (s) =>
      s.ships.some(
        (ship) =>
          ship.id === other.id &&
          ship.flight.surface.phase === 'landed' &&
          ship.docking.portId === port.id,
      ),
    12000,
  );
  b.send('action', { kind: 'takeoff' });
  await until<WorldSnapshot>(
    b,
    'snapshot',
    (s) =>
      s.ships.some(
        (ship) =>
          ship.id === other.id &&
          ship.flight.surface.phase === 'flying' &&
          ship.docking.portId === null,
      ),
    6000,
  );
  place(other.ship, new Vector3(0, 2400000, 500), new Quaternion(), new Vector3());
  const cleared = await until<WorldSnapshot>(a, 'snapshot', (s) =>
    s.roster.every((id) => !id.startsWith('traffic-')),
  );
  expect(cleared.roster).toEqual(expect.arrayContaining([pilot.id, other.id]));
  activeA.stop();
  activeB.stop();
  await a.leave();
  await b.leave();
}, 35000);
