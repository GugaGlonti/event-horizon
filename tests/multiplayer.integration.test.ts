import { Client, type Room } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
import { terrainHeight } from '@/engine/planetary/terrain';
import { MAIN_REALM_ID, type RealmId } from '@/engine/realms/realmDirectory';
import {
  FLIGHT_CONFIG,
  FUEL_CONFIG,
  MAX_SUBLIGHT_THROTTLE,
  SUBLIGHT_CONFIG,
} from '@/engine/simulation/config';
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
    const token = owner.reconnectionToken;
    owner.reconnection.enabled = false;
    owner.connection.close();
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
    const restored = await new Client(`ws://127.0.0.1:${game.port}`).reconnect<unknown>(token);
    clients.push(restored);
    restored.onMessage('welcome', () => {});
    restored.onMessage('error', () => {});
    const resumed = await until<WorldSnapshot>(restored, 'snapshot');
    expect(resumed.playerId).toBe(id);
    expect(own(resumed)?.walk?.mode).toBe('walking');
    expect(stations?.occupancy.get('solara-orbital/hangar-1')).toBe(id);
    await restored.leave();
    await other.leave();
  }, 20000);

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
      expect(
        planned.ships.find((ship) => ship.id === initial.playerId)?.flight.selectedThrottle,
      ).toBe(1);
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
      expect(selectedThrottle).toBeGreaterThan(0);
      const pause = pilot.send({ flight, paused: true, autopilot });
      const paused = await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack >= pause);
      expect(paused.autopilot).toBeUndefined();
      expect(
        paused.ships.find((ship) => ship.id === initial.playerId)?.flight.selectedThrottle,
      ).toBe(selectedThrottle);
    } finally {
      await client.leave();
    }
  });

  it('applies Sublight throttle shortcuts and ignores them in Combat over real sockets', async () => {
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
        selectedThrottle: 1,
        boosting: false,
      });
      expect(ownFlight(await sendPreset('min'))?.selectedThrottle).toBe(0);
      expect(ownFlight(await sendPreset('max', 'combat'))).toMatchObject({
        flightMode: 'combat',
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
      expect(separation.length()).toBeLessThan(1_100_000);
      expect(Math.hypot(...own.flight.velocity)).toBeCloseTo(SUBLIGHT_CONFIG.boostMaxSpeed);
      expect(separation.dot(new Vector3().fromArray(own.flight.velocity))).toBeLessThan(0);
      await destination.leave();
      expect((await read(main)).playerId).toBe(mainState.playerId);
    } finally {
      await Promise.all([main, first, second, separate].map((room) => room.leave()));
    }
  });
  it('replicates Combat thrust, reverse and strafe, Sublight throttle and fuel burn over real sockets', async () => {
    const client = await join('Mode pilot');
    const initial = await until<WorldSnapshot>(client, 'snapshot');
    expect(initial.ships.find((ship) => ship.id === initial.playerId)?.flight.flightMode).toBe(
      'travel',
    );
    const room = [...game.rooms].find((candidate) => candidate.roomId === client.roomId);
    const pilot = room?.world.pilots.get(initial.playerId);
    if (!room || !pilot) throw new Error('Pilot authority');
    let seq = 1;
    pilot.ship.controller.relocate(new Vector3(0, 1_500_000, 0), new Quaternion());
    pilot.ship.sync();
    let mode: 'travel' | 'combat' = 'combat';
    let strafe = 1;
    let throttleAdjust = 0;
    let boost = false;
    const timer = setInterval(
      () =>
        client.send('input', {
          ...neutralInput(seq++),
          paused: false,
          flightMode: mode,
          fire: strafe === 0,
          flight: { ...neutralInput().flight, throttleAdjust, boost, strafe },
        }),
      33,
    );
    const own = (snapshot: WorldSnapshot) =>
      snapshot.ships.find((ship) => ship.id === initial.playerId);
    try {
      const maneuvered = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) => (own(snapshot)?.flight.velocity[0] ?? 0) > 119,
      );
      expect(own(maneuvered)?.flight.velocity[0]).toBeCloseTo(120, 0);
      strafe = 0;
      mode = 'travel';
      const travel = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) => snapshot.ack >= 3 && own(snapshot)?.flight.flightMode === 'travel',
      );
      expect(own(travel)?.firing).toBe(false);
      expect(own(travel)?.flight.selectedThrottle).toBe(0);
      expect(
        travel.events.some((event) => event.shipId === pilot.id && event.kind === 'fired'),
      ).toBe(false);
      pilot.ship.health.invulnerability = 0;
      room.world.simulation.damage(pilot.ship, 10);
      expect(pilot.ship.health.hull).toBe(90);
      expect(pilot.ship.health.shields).toBe(100);
      throttleAdjust = 1;
      const cruising = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) => Math.hypot(...(own(snapshot)?.flight.velocity ?? [])) > 400,
      );
      expect(own(cruising)?.flight.fuel).toBeLessThan(1);
      expect(own(cruising)?.firing).toBe(false);
      throttleAdjust = 0;
      mode = 'combat';
      const braking = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) =>
          own(snapshot)?.flight.flightMode === 'combat' &&
          Math.hypot(...(own(snapshot)?.flight.velocity ?? [])) > FLIGHT_CONFIG.boostMaxSpeed + 1,
      );
      expect(own(braking)?.firing).toBe(false);
      expect(pilot.ship.controller.shieldsEnabled).toBe(false);
      const combat = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) =>
          own(snapshot)?.flight.flightMode === 'combat' &&
          snapshot.projectiles.some((shot) => shot.owner === pilot.id),
      );
      expect(own(combat)?.flight.assistance).toBe(true);
      expect(own(combat)?.flight.fuel).toBe(own(braking)?.flight.fuel);
      expect(snapshotSchema.safeParse(combat).success).toBe(true);
      room.world.simulation.damage(pilot.ship, 10);
      expect(pilot.ship.health.hull).toBe(90);
      expect(pilot.ship.health.shields).toBe(90);
      throttleAdjust = 1;
      boost = true;
      const boosted = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) =>
          Boolean(own(snapshot)?.flight.boosting) &&
          -(own(snapshot)?.flight.velocity[2] ?? 0) > FLIGHT_CONFIG.boostMaxSpeed - 0.5,
        5000,
      );
      expect(Math.hypot(...(own(boosted)?.flight.velocity ?? []))).toBeLessThanOrEqual(
        FLIGHT_CONFIG.boostMaxSpeed + 1,
      );
      expect(own(boosted)?.flight.selectedThrottle).toBe(0);
      const sustainedBoost = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) => snapshot.tick >= boosted.tick + 12,
      );
      const boostSeconds = (sustainedBoost.tick - boosted.tick) / sustainedBoost.tickRate;
      const boostFuelUsed =
        (own(boosted)?.flight.fuel ?? 0) - (own(sustainedBoost)?.flight.fuel ?? 0);
      expect(boostFuelUsed / boostSeconds).toBeCloseTo(0.0000995, 6);
      const boostedForward = -(own(boosted)?.flight.velocity[2] ?? 0);
      throttleAdjust = 0;
      boost = false;
      await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) =>
          !own(snapshot)?.flight.boosting &&
          -(own(snapshot)?.flight.velocity[2] ?? 0) < boostedForward - 10,
      );
      throttleAdjust = -1;
      const reversed = await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) =>
          (own(snapshot)?.flight.velocity[2] ?? 0) > FLIGHT_CONFIG.reverseMaxSpeed - 0.5,
        5500,
      );
      expect(own(reversed)?.flight.velocity[2]).toBeCloseTo(FLIGHT_CONFIG.reverseMaxSpeed, 0);
      throttleAdjust = 0;
      await until<WorldSnapshot>(
        client,
        'snapshot',
        (snapshot) => Math.abs(own(snapshot)?.flight.velocity[2] ?? Infinity) < 0.1,
        6000,
      );
    } finally {
      clearInterval(timer);
      await client.leave();
    }
  }, 20000);

  it('preserves the Sublight boost setting after Shift release and through pause over real sockets', async () => {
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
    let boost = true;
    let seq = 0;
    const timer = setInterval(() => {
      const input = neutralInput(++seq);
      client.send('input', {
        ...input,
        paused: false,
        flight: { ...input.flight, boost, throttleAdjust: 0 },
      });
    }, 33);
    try {
      const boosted = await until<WorldSnapshot>(
        client,
        'snapshot',
        (s) => Boolean(own(s)?.boosting) && -(own(s)?.velocity[2] ?? 0) > boostSpeed - 0.5,
        40000,
      );
      expect(snapshotSchema.safeParse(boosted).success).toBe(true);
      expect(own(boosted)).toMatchObject({
        flightMode: 'travel',
        selectedThrottle: MAX_SUBLIGHT_THROTTLE,
      });
      expect(own(boosted)?.fuel).toBeGreaterThan(0.996);
      expect(own(boosted)?.fuel).toBeLessThan(0.997);
      expect(own(boosted)?.velocity[2]).toBeCloseTo(-boostSpeed, 0);
      boost = false;
      const held = await until<WorldSnapshot>(client, 'snapshot', (s) => s.ack >= boosted.ack + 4);
      expect(own(held)).toMatchObject({ boosting: true, selectedThrottle: MAX_SUBLIGHT_THROTTLE });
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
      boosting: true,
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
      pilot.ship.controller.setFlightMode('combat');
      pilot.inputs.clear('combat');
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
      flight: { ...neutralInput().flight, throttle: 1, boost: true },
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

  it('replicates released surface coasting across Travel/Combat changes and explicit braking', async () => {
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
        (s) => own(s)?.flight.flightMode === 'combat' && own(s)?.flight.assistance === true,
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
