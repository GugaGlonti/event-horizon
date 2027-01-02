import { Quaternion as ThreeQuaternion, Vector3 as ThreeVector } from 'three';
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { HYPERSPACE_MOTION } from '@/engine/navigation/HyperspaceController';
import { departureObstruction, travelDirection } from '@/engine/navigation/hyperspaceRoute';
import { InputQueue, neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction, predict } from '@/engine/network/Prediction';
import {
  actionSchema,
  inputSchema,
  joinSchema,
  PROTOCOL_VERSION,
  snapshotSchema,
} from '@/engine/network/protocol';
import { SnapshotBuffer } from '@/engine/network/SnapshotBuffer';
import { MAIN_REALM_ID } from '@/engine/realms/realmDirectory';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { FLIGHT_CONFIG, MAX_SUBLIGHT_THROTTLE, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { SYSTEMS } from '@/engine/world/systems';
import { serverConfig, snapshotScope } from '../server/config';

const moving = (seq: number) => ({
  ...neutralInput(seq),
  paused: false,
  flightMode: 'combat' as const,
  flight: { ...neutralInput().flight, throttleAdjust: 1 },
});
describe('shared multiplayer rules', () => {
  it('spreads sixteen guests across ticks while preserving per-guest snapshot rates', () => {
    const config = serverConfig({});
    const ticks = Array.from({ length: config.tickRate }, (_, i) => i + 1);
    const guests = Array.from({ length: 16 }, (_, i) => i);
    const counts = ticks.map(
      (tick) => guests.filter((offset) => snapshotScope(tick, offset, config)).length,
    );
    expect(Math.min(...counts)).toBe(10);
    expect(Math.max(...counts)).toBe(11);
    for (const tickRate of [10, 30, 37, 60]) {
      for (const snapshotRate of [1, Math.floor((tickRate * 2) / 3), tickRate]) {
        const rates = { ...config, tickRate, snapshotRate };
        for (const offset of guests) {
          const scopes = Array.from({ length: tickRate }, (_, i) =>
            snapshotScope(17 + i, offset, rates),
          );
          expect(scopes.filter(Boolean)).toHaveLength(snapshotRate);
          expect(scopes.filter((s) => s === 'all')).toHaveLength(1);
        }
      }
    }
  });
  it('carries exact shield depletion and missile contacts through validated Main snapshots', () => {
    const world = new MultiplayerWorld('solara');
    const { ship } = world.addPlayer('one', 'One');
    const { simulation } = world;
    ship.health.invulnerability = 0;
    simulation.damage(ship, 35, 'enemy');
    simulation.damage(ship, 65, 'enemy');
    simulation.damage(ship, 10, 'enemy');
    const snapshot = world.snapshot('one', 6000);
    const { events } = snapshotSchema.parse(snapshot);
    const hits = events.filter((event) => event.kind === 'damage');
    expect(hits.map((hit) => [hit.shields, hit.hull, !!hit.shieldCollapsed])).toEqual([
      [35, 0, false],
      [65, 0, true],
      [0, 10, false],
    ]);
    snapshot.events.push({
      id: 100,
      kind: 'impact',
      missile: true,
      sourceId: 'enemy',
      targetId: ship.id,
      shipId: 'enemy',
      position: [0, 0, 0],
      time: 0,
    });
    expect(snapshotSchema.parse(snapshot).events.at(-1)).toMatchObject({ missile: true });
    expect(
      snapshotSchema.safeParse({
        ...snapshot,
        events: [{ ...hits[1], shieldCollapsed: 'yes' }],
      }).success,
    ).toBe(false);
  });
  it('matches renderer quaternion/vector conventions without loading renderer math in simulation', () => {
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 1.2);
    const three = new ThreeQuaternion().setFromAxisAngle(new ThreeVector(1, 2, 3).normalize(), 1.2);
    const v = new Vector3(2, 3, -4).applyQuaternion(q);
    const reference = new ThreeVector(2, 3, -4).applyQuaternion(three);
    expect(v.toArray()).toEqual(reference.toArray());
    expect(new Vector3().lerpVectors(v, v, 0.5).toArray()).toEqual(v.toArray());
    expect(new Quaternion().slerpQuaternions(q, q.clone().invert(), 0.3).toArray()).toEqual(
      new ThreeQuaternion().slerpQuaternions(three, three.clone().invert(), 0.3).toArray(),
    );
  });
  it('validates versions, finite bounded axes and rejects arbitrary state', () => {
    expect(joinSchema.safeParse({ v: 99, name: 'Pilot', systemId: 'solara' }).success).toBe(false);
    const join = {
      v: PROTOCOL_VERSION,
      name: 'Pilot',
      systemId: 'solara',
      realmId: 'event-horizon',
      instanceId: 'public',
    };
    expect(joinSchema.safeParse(join).success).toBe(true);
    expect(joinSchema.safeParse({ ...join, v: PROTOCOL_VERSION - 1 }).success).toBe(false);
    for (const invalid of [
      { ...moving(1), position: [0, 0, 0] },
      { ...moving(1), travelMode: 'surface' },
      { ...moving(1), flight: { ...moving(1).flight, yaw: Infinity } },
      { ...moving(1), flight: { ...moving(1).flight, throttlePreset: 'medium' } },
      { ...moving(1), weapon: 5 },
      { ...moving(1), seq: -1 },
    ])
      expect(inputSchema.safeParse(invalid).success).toBe(false);
  });
  it('rejects the retired cooling service and heat fields at the wire boundary', () => {
    expect(actionSchema.safeParse({ kind: 'service', service: 'weapons' }).success).toBe(false);
    const world = new MultiplayerWorld('solara');
    world.addPlayer('one', 'One');
    const snapshot = world.snapshot('one', 6000);
    expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
    for (const ship of snapshot.ships) {
      expect(ship).not.toHaveProperty('heat');
      expect(ship).not.toHaveProperty('overheated');
    }
    const ships = snapshot.ships.map((ship) => ({ ...ship, heat: 0.5, overheated: false }));
    expect(snapshotSchema.safeParse({ ...snapshot, ships }).success).toBe(false);
  });
  it('rejects duplicate/out of order commands and bounds bursts without advancing physics', () => {
    const queue = new InputQueue();
    expect(queue.accept(moving(2))).toBe(true);
    expect(queue.accept(moving(1))).toBe(false);
    expect(queue.accept(moving(2))).toBe(false);
    expect(queue.ack).toBe(0);
    expect(queue.step(1 / 30).seq).toBe(2);
    for (let i = 3; i < 50; i++) queue.accept(moving(i));
    expect(queue.rejected).toBeGreaterThan(30);
    for (let i = 0; i < 40; i++) queue.step(1 / 30);
    expect(queue.step(1 / 30).fire).toBe(false);
    expect(queue.step(1 / 30).paused).toBe(true);
  });
  it('absorbs repeated route bursts without acknowledging ahead of the tick or skipping steering', () => {
    const queue = new InputQueue();
    const route = (seq: number) => ({
      ...neutralInput(seq),
      paused: false,
      autopilot: { kind: 'contact', id: 'pelagos', revision: 1 },
    });
    for (let seq = 1; seq <= 12; seq++) expect(queue.accept(route(seq))).toBe(true);
    expect(queue.rejected).toBe(0);
    expect(queue.ack).toBe(0);
    const turn = route(13);
    turn.flight.yaw = 1;
    expect(queue.accept(turn)).toBe(true);
    const next = route(14);
    next.autopilot.revision++;
    expect(queue.accept(next)).toBe(true);
    expect(queue.step(1 / 30).seq).toBe(1);
    expect(queue.step(1 / 30).seq).toBe(2);
    expect(queue.step(1 / 30).seq).toBe(12);
    expect(queue.ack).toBe(12);
    expect(queue.step(1 / 30).flight.yaw).toBe(1);
    expect(queue.step(1 / 30).autopilot?.revision).toBe(2);
    expect(queue.accept(route(12))).toBe(false);
  });

  it('absorbs walking bursts while preserving jump, recenter and direction changes', () => {
    const queue = new InputQueue();
    const walk = {
      forward: 1,
      right: 0,
      orbit: 0,
      pitch: 0,
      run: false,
      jump: false,
      recenter: false,
    };
    const step = (seq: number, patch: Partial<typeof walk> = {}) =>
      queue.accept({ ...neutralInput(seq), paused: false, walk: { ...walk, ...patch } });
    for (let seq = 1; seq <= 12; seq++) expect(step(seq)).toBe(true);
    expect(step(13, { jump: true })).toBe(true);
    expect(step(14, { forward: -1 })).toBe(true);
    expect(step(15, { recenter: true })).toBe(true);
    expect(step(16, { forward: 0 })).toBe(true);
    for (let tick = 0; tick < 3; tick++) queue.step(1 / 30);
    expect(queue.ack).toBe(12);
    expect(queue.step(1 / 30).walk?.jump).toBe(true);
    expect(queue.step(1 / 30).walk?.forward).toBe(-1);
    expect(queue.step(1 / 30).walk?.recenter).toBe(true);
    expect(queue.step(1 / 30).walk?.forward).toBe(0);
  });

  it('restores boost and angular state and replays only unacknowledged flight inputs', () => {
    const authority = new FlightController(FLIGHT_CONFIG),
      local = new FlightController(FLIGHT_CONFIG);
    const prediction = new Prediction(local);
    const first = { ...moving(1), flight: { ...moving(1).flight, boost: true, pitch: 0.4 } };
    prediction.apply(first);
    predict(authority, first, 30);
    prediction.apply(moving(2));
    prediction.reconcile(authority.snapshot(), 1);
    predict(authority, moving(2), 30);
    expect(local.snapshot()).toEqual(authority.snapshot());
    expect(prediction.pending).toBe(1);
    for (let i = 3; i < 200; i++) prediction.apply(moving(i));
    expect(prediction.pending).toBe(120);
  });
  it('replays pending steering at pad release and resumes detecting real flight errors', () => {
    const local = new FlightController(FLIGHT_CONFIG);
    const server = new FlightController(FLIGHT_CONFIG);
    const prediction = new Prediction(local);
    server.relocate(new Vector3(1, 0, 0), new Quaternion(), 0, 'travel');
    prediction.reconcile(server.snapshot(), 0);
    expect(prediction.corrections).toBe(1);
    expect(prediction.visualOffset.length()).toBeCloseTo(1);

    server.lockPose(new Vector3(10, 0, 0), new Quaternion());
    prediction.reconcile(server.snapshot(), 0);
    expect(prediction.visualOffset.length()).toBe(0);
    const steer = { ...moving(2), flightMode: 'travel' as const };
    prediction.apply(moving(1));
    prediction.apply(steer);
    server.lockPose(new Vector3(15, 0, 0), new Quaternion());
    prediction.reconcile(server.snapshot(), 1);
    expect(local.snapshot()).toEqual(server.snapshot());
    expect(prediction.pending).toBe(1);

    server.releaseSurface();
    prediction.reconcile(server.snapshot(), 1);
    predict(server, steer, prediction.tickRate);
    expect(local.snapshot()).toEqual(server.snapshot());
    expect(prediction.visualOffset.length()).toBe(0);
    expect(prediction.corrections).toBe(1);
    const corrected = server.snapshot();
    corrected.position[0] += 0.11;
    prediction.reconcile(corrected, 2);
    expect(prediction.corrections).toBe(2);
    expect(prediction.visualOffset.x).toBeCloseTo(-0.11);
    expect(prediction.pending).toBe(0);
  });
  it('interpolates orientation, bounds extrapolation and snaps teleports', () => {
    const world = new MultiplayerWorld('solara');
    world.addPlayer('one', 'One');
    const buffer = new SnapshotBuffer();
    buffer.delay = 0;
    const a = world.snapshot('one', 6000);
    a.time = 1;
    a.tick = 1;
    const b = structuredClone(a);
    b.tick = 2;
    b.time = 2;
    const ship = b.ships[0];
    if (!ship) throw new Error('ship');
    ship.flight.position[0] += 10;
    ship.flight.velocity = [20, 0, 0];
    buffer.push(a, 0);
    buffer.push(b, 1);
    const p = new Vector3(),
      q = new Quaternion();
    buffer.sample('one', 1.2, p, q);
    expect(p.x).toBeCloseTo(ship.flight.position[0] + 3);
    buffer.sampleAt('one', 2.4, p, q);
    expect(p.x).toBeCloseTo(ship.flight.position[0] + 8);
    buffer.sampleAt('one', 3, p, q);
    expect(p.x).toBeCloseTo(ship.flight.position[0] + 10);
    expect(buffer.push(a, 2)).toBe(false);
    const c = structuredClone(b);
    c.tick++;
    c.time = 3;
    const teleported = c.ships[0];
    if (!teleported) throw new Error('ship');
    teleported.flight.position[0] += 1000;
    buffer.push(c, 2);
    buffer.sample('one', 2, p, q);
    expect(p.x).toBe(teleported.flight.position[0]);
  });
  it('shares one AI encounter and isolates independent system worlds', () => {
    const a = new MultiplayerWorld('solara'),
      b = new MultiplayerWorld('vesper');
    a.addPlayer('one', 'One');
    a.addPlayer('two', 'Two');
    b.addPlayer('other', 'Other');
    expect(a.startEncounter(true)).toBe(false);
    expect(a.startEncounter(false)).toBe(false);
    expect(a.encounter.mode).toBe('dormant');
    a.encounter.begin(true);
    for (let i = 0; i < 10; i++) a.step();
    const left = a.snapshot('one', 6000),
      right = a.snapshot('two', 6000);
    expect(left.ships.filter((s) => !s.player)).toEqual(right.ships.filter((s) => !s.player));
    expect(b.snapshot('other', 6000).ships).toHaveLength(1);
    expect(snapshotSchema.safeParse(left).success).toBe(true);
  });
  it('retains destroyed pilots for respawn, credits one kill and blocks travel damage', () => {
    const world = new MultiplayerWorld('solara'),
      one = world.addPlayer('one', 'One'),
      two = world.addPlayer('two', 'Two');
    two.ship.health.invulnerability = 0;
    world.simulation.damage(two.ship, 200, 'one');
    world.simulation.damage(two.ship, 200, 'one');
    world.step();
    expect(two.deaths).toBe(1);
    expect(one.kills).toBe(1);
    expect(world.respawn('two')).toBe(true);
    expect(world.respawn('two')).toBe(false);
    one.ship.transferring = true;
    one.ship.health.invulnerability = 0;
    world.simulation.damage(one.ship, 300, 'two');
    expect(one.ship.health.hull).toBe(100);
    world.removePlayer('one');
    expect(world.simulation.ships.has('one')).toBe(false);
  });
});

describe('authority and delayed prediction regressions', () => {
  it('reconciles delayed acknowledgements to the same flight result as the server', () => {
    const world = new MultiplayerWorld('solara');
    const pilot = world.addPlayer('pilot', 'Pilot');
    const local = new FlightController(FLIGHT_CONFIG);
    local.restore(pilot.ship.controller.snapshot());
    const prediction = new Prediction(local);
    const delayed: { state: ReturnType<FlightController['snapshot']>; ack: number }[] = [];
    for (let i = 1; i <= 120; i++) {
      const command = {
        ...moving(i),
        flight: { ...moving(i).flight, yaw: Math.sin(i / 30) * 0.3, boost: i < 40 },
      };
      prediction.apply(command);
      pilot.inputs.accept(command);
      world.step();
      delayed.push({ state: pilot.ship.controller.snapshot(), ack: pilot.inputs.ack });
      if (delayed.length > 4) {
        const old = delayed.shift();
        if (old) prediction.reconcile(old.state, old.ack);
      }
    }
    prediction.reconcile(pilot.ship.controller.snapshot(), pilot.inputs.ack);
    expect(local.snapshot()).toEqual(pilot.ship.controller.snapshot());
    expect(prediction.pending).toBe(0);
  });
  it('preserves input sequencing across respawn and neutralizes paused fire', () => {
    const world = new MultiplayerWorld('solara'),
      pilot = world.addPlayer('pilot', 'Pilot');
    pilot.inputs.accept({ ...moving(250), fire: true });
    world.step();
    pilot.ship.health.invulnerability = 0;
    world.simulation.damage(pilot.ship, 300);
    world.step();
    world.respawn(pilot.id);
    const replacement = world.pilots.get(pilot.id);
    if (!replacement) throw new Error('pilot');
    expect(replacement.inputs.ack).toBe(250);
    expect(replacement.ship.controller.flightMode).toBe('travel');
    expect(
      replacement.inputs.accept({ ...neutralInput(251), flightMode: 'combat', fire: true }),
    ).toBe(true);
    world.step();
    expect(replacement.ship.command.fire).toBe(false);
  });
  it('uses nearest alive player as AI target and does not multiply enemies on client join', () => {
    const world = new MultiplayerWorld('solara'),
      a = world.addPlayer('a', 'A'),
      b = world.addPlayer('b', 'B');
    world.encounter.begin(false);
    world.step();
    world.step();
    const enemy = [...world.simulation.ships.values()].find((s) => s.team === 'hostile');
    if (!enemy) throw new Error('enemy');
    b.ship.controller.relocate(
      enemy.position.clone().add({ x: 100, y: 0, z: 0 }),
      b.ship.orientation,
    );
    a.ship.controller.relocate(
      enemy.position.clone().add({ x: 2000, y: 0, z: 0 }),
      a.ship.orientation,
    );
    world.step();
    expect(enemy.targetId).toBe('b');
    b.ship.health.hull = 0;
    world.step();
    expect(enemy.targetId).toBe('a');
    world.addPlayer('c', 'C');
    expect([...world.simulation.ships.values()].filter((s) => s.team === 'hostile')).toHaveLength(
      5,
    );
  });
  it('shares one snapshot frame without leaking distant shots, effects or acknowledgements', () => {
    const world = new MultiplayerWorld('solara');
    const a = world.addPlayer('a', 'A');
    const b = world.addPlayer('b', 'B');
    b.ship.controller.relocate(
      a.ship.position.clone().add({ x: 20000, y: 0, z: 0 }),
      b.ship.orientation,
    );
    b.ship.sync();
    expect(a.inputs.accept({ ...neutralInput(1), paused: false, fire: true })).toBe(true);
    world.step();
    const shared = world.snapshotFrame();
    const local = world.snapshot('a', 6000, false, 0, true, true, shared);
    const remote = world.snapshot('b', 6000, false, 0, true, true, shared);
    expect(local).toEqual(world.snapshot('a', 6000));
    expect(remote).toEqual(world.snapshot('b', 6000));
    expect(local.ack).toBe(1);
    expect(local.projectiles.length).toBeGreaterThan(0);
    expect(local.effects.length).toBeGreaterThan(0);
    expect(remote).toMatchObject({ ack: 0, projectiles: [], effects: [] });
    const previous = structuredClone(local.projectiles);
    world.step();
    expect(world.snapshot('a', 6000).projectiles).not.toEqual(previous);
    expect(local.projectiles).toEqual(previous);
  });
  it('reduces distant state frequency while retaining combat targets and a removal roster', () => {
    const world = new MultiplayerWorld('solara'),
      a = world.addPlayer('a', 'A'),
      b = world.addPlayer('b', 'B');
    b.ship.controller.relocate(
      a.ship.position.clone().add({ x: 20000, y: 0, z: 0 }),
      b.ship.orientation,
    );
    b.ship.sync();
    expect(world.snapshot('a', 6000).ships).toHaveLength(1);
    expect(world.snapshot('a', 6000).roster).toContain('b');
    expect(world.snapshot('a', 6000, true).ships).toHaveLength(2);
    b.ship.targetId = 'a';
    expect(world.snapshot('a', 6000).ships).toHaveLength(2);
    b.ship.health.invulnerability = 0;
    world.simulation.damage(b.ship, 1, null);
    expect(world.snapshot('a', 6000).events).toHaveLength(0);
    world.simulation.damage(b.ship, 1, 'a');
    expect(world.snapshot('a', 6000).events).toHaveLength(1);
    expect(world.snapshot('b', 6000).events).toHaveLength(2);
    world.removePlayer('b');
    expect(world.snapshot('a', 6000).roster).not.toContain('b');
  });
  it.each([
    [MAIN_REALM_ID, false],
    ['transition-range', true],
  ] as const)('respects the arrival patrol policy in %s with active controls', (id, automatic) => {
    const realm = resolveRealm(id, true);
    if (!realm) throw new Error('Missing multiplayer realm');
    const world = new MultiplayerWorld('solara', 'public', 30, realm);
    const pilot = world.addPlayer('p', 'P');
    for (let i = 0; i < 300; i++) world.step();
    expect(world.simulation.ships.size).toBe(1);
    for (let i = 1; i <= 250; i++) {
      pilot.inputs.accept({ ...moving(i), flight: createFlightInput() });
      world.step();
    }
    if (!automatic) {
      expect(world.simulation.ships.size).toBe(1);
      expect(world.simulation.obstacles.some((body) => body.kind === 'asteroid')).toBe(false);
      expect(world.startEncounter(false)).toBe(false);
      expect(world.encounter.mode).toBe('dormant');
      return;
    }
    const enemies = [...world.simulation.ships.values()].filter((s) => s.team === 'hostile');
    expect(enemies).toHaveLength(5);
    expect(enemies.every((enemy) => enemy.id.startsWith('solara:patrol-'))).toBe(true);
  });
});

describe('authoritative arrival handoff', () => {
  it('checks the full configured exit corridor and resumes at the shared flight speed', () => {
    const source = SYSTEMS.find((system) => system.id === 'solara');
    if (!source) throw new Error('Missing source.');
    const destination = new MultiplayerWorld('ignis');
    const pilot = destination.addPlayer('p', 'Pilot', undefined, source.id);
    const direction = travelDirection(source, destination.system.definition);
    expect(
      departureObstruction(
        destination.system,
        pilot.ship.position.clone().addScaledVector(direction, -HYPERSPACE_MOTION.exitDistanceM),
        direction,
        HYPERSPACE_MOTION.exitDistanceM + 1000,
      ),
    ).toBeNull();
    expect(pilot.ship.controller.speed).toBeCloseTo(HYPERSPACE_MOTION.resumeSpeedMps);
  });

  it('preserves fuel and rechecks occupancy before releasing a Sublight arrival', () => {
    const source = new MultiplayerWorld('solara'),
      pilot = source.addPlayer('p', 'Pilot');
    pilot.ship.controller.step({ ...createFlightInput(), throttleAdjust: 1 }, 0.1);
    const flight = pilot.ship.controller.snapshot();
    const destination = new MultiplayerWorld('vesper');
    const arrived = destination.addPlayer(
      'p',
      'Pilot',
      { shields: 72, hull: 84, kills: 2, deaths: 1, flight },
      'solara',
    );
    expect(arrived.ship.controller.snapshot()).toMatchObject({
      flightMode: 'travel',
      selectedThrottle: MAX_SUBLIGHT_THROTTLE,
      boosting: false,
      fuel: flight.fuel,
    });
    expect(arrived.ship.controller.snapshot().distance).toBe(flight.distance);
    expect(arrived.ship.controller.speed).toBeCloseTo(SUBLIGHT_CONFIG.boostMaxSpeed);
    expect(arrived.ship.health.hull).toBe(84);
    expect(arrived.ship.health.shields).toBe(72);
    arrived.ship.transferring = true;
    const blocker = destination.addPlayer('blocker', 'Blocker');
    blocker.ship.controller.relocate(arrived.ship.position, arrived.ship.orientation);
    blocker.ship.sync();
    expect(destination.releasePlayer('p')).toBe(true);
    expect(arrived.ship.position.distanceTo(blocker.ship.position)).toBeGreaterThan(80);
    expect(arrived.ship.transferring).toBe(false);
  });
});

it('retains the Sublight ceiling with a station and another ship directly ahead', () => {
  const world = new MultiplayerWorld('solara');
  const pilot = world.addPlayer('pilot', 'Pilot');
  const other = world.addPlayer('other', 'Other');
  const station = world.system.positions.get('solara-orbital');
  if (!station) throw new Error('Missing Solara Orbital.');
  const orientation = new Quaternion();
  pilot.ship.controller.relocate(
    station.clone().add(new Vector3(0, 0, 1700)),
    orientation,
    SUBLIGHT_CONFIG.maxSpeed,
  );
  other.ship.controller.relocate(station.clone().add(new Vector3(0, 0, 1250)), orientation);
  pilot.ship.sync();
  other.ship.sync();
  pilot.inputs.clear('travel', false);
  world.step();
  expect(pilot.ship.controller.getTelemetry().sublightLimit).toBe(
    pilot.ship.controller.travelMaxSpeed,
  );
  expect(pilot.ship.controller.speed).toBeCloseTo(SUBLIGHT_CONFIG.maxSpeed, 0);
});

it('releases queued steering and fire on pause, even with a full input queue', () => {
  const queue = new InputQueue();
  for (let seq = 1; seq <= 8; seq++)
    expect(
      queue.accept({
        ...moving(seq),
        flight: { ...moving(seq).flight, throttlePreset: 'max' },
        fire: true,
      }),
    ).toBe(true);
  expect(queue.accept({ ...moving(8), paused: true })).toBe(false);
  expect(queue.accept({ ...moving(9), paused: true })).toBe(true);
  expect(queue.accept(moving(8))).toBe(false);
  expect(queue.step(1 / 30)).toMatchObject({
    seq: 9,
    paused: true,
    flightMode: 'combat',
    fire: false,
    flight: { throttleAdjust: 0, throttle: 0, throttlePreset: null },
  });
  expect(queue.ack).toBe(9);
});

it('applies a throttle shortcut once while reusing held input between packets', () => {
  const queue = new InputQueue();
  expect(
    queue.accept({
      ...neutralInput(1),
      paused: false,
      flight: { ...createFlightInput(), throttleAdjust: -1, throttlePreset: 'max' },
    }),
  ).toBe(true);
  expect(queue.step(1 / 30).flight.throttlePreset).toBe('max');
  expect(queue.step(1 / 30)).toMatchObject({
    seq: 1,
    flight: { throttleAdjust: -1, throttlePreset: null },
  });
  expect(
    queue.accept({
      ...neutralInput(2),
      paused: false,
      flight: { ...createFlightInput(), throttlePreset: 'min' },
    }),
  ).toBe(true);
  expect(queue.step(1 / 30).flight.throttlePreset).toBe('min');
  expect(queue.step(1 / 30).flight).toMatchObject({ throttleAdjust: 0, throttlePreset: null });
});

it('matches paused Sublight prediction to authority and stops on a stale active command', () => {
  const world = new MultiplayerWorld('solara');
  const pilot = world.addPlayer('pilot', 'Pilot');
  const authority = pilot.ship.controller;
  const local = new FlightController(FLIGHT_CONFIG);
  const throttle = 0.4;
  const speed = throttle * SUBLIGHT_CONFIG.maxSpeed;
  local.environment = world.simulation.environment;
  authority.relocate(new Vector3(0, 1_500_000, 0), new Quaternion(), speed);
  pilot.ship.sync();
  local.restore(authority.snapshot());
  const pause = { ...neutralInput(1), fire: true, flight: { ...createFlightInput(), yaw: 1 } };
  expect(pilot.inputs.accept(pause)).toBe(true);
  for (let i = 0; i < 30; i++) {
    world.step();
    predict(local, pause, world.tickRate);
  }
  expect(local.snapshot()).toEqual(authority.snapshot());
  expect(authority.throttleSetting).toBe(throttle);
  expect(authority.speed).toBeCloseTo(speed);
  expect(pilot.ship.command.fire).toBe(false);

  const resume = {
    ...neutralInput(2),
    paused: false,
    flight: { ...createFlightInput(), throttleAdjust: 0 },
  };
  expect(pilot.inputs.accept(resume)).toBe(true);
  world.step();
  expect(authority.throttleSetting).toBe(throttle);
  for (let i = 0; i < 15; i++) world.step();
  expect(authority.flightMode).toBe('travel');
  expect(authority.throttleSetting).toBe(0);
  expect(authority.speed).toBeLessThan(speed);
});
