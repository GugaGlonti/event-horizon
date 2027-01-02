import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { AI_CONFIG, PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import { actionSchema, decodeShipAction, encodeShipAction } from '@/engine/network/protocol';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { performGameplayAction } from '@/engine/simulation/shipActions';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { type StationReadout, stationTelemetry } from '@/engine/stations/telemetry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { instrumentDisplay, instrumentMode, spaceDisplay } from '@/features/flight/instrumentModes';
import { placeBlindArrival } from '../scripts/planetaryFixtures';

type Route = Parameters<typeof placeBlindArrival>[2];
function setup(route: Route, time = route === 'ridge' ? 76280 : 30) {
  const world = new MultiplayerWorld(route === 'ridge' ? 'vesper' : 'solara');
  world.time = time;
  world.system.update(time);
  const pilot = world.addPlayer('pilot', 'Pilot');
  const { id, ship } = pilot;
  const stationId = placeBlindArrival(world.simulation, id, route);
  const ops = world.simulation.stations;
  if (!ops) throw Error('Missing operations');
  const read = () => stationTelemetry(world.simulation, id, stationId);
  return { world, ops, ship, id, pilot, stationId, read };
}
function axes(cue: StationReadout['approach']) {
  const input = createFlightInput();
  if (cue?.manual && cue.translation) {
    const [x, y, z] = cue.translation;
    input.strafe = Math.abs(x) > 0.4 ? Math.sign(x) : 0;
    input.lift = Math.abs(y) > 0.4 || cue.leg === 'Final' ? Math.sign(y) : 0;
    input.throttleAdjust = Math.abs(z) > 0.4 ? -Math.sign(z) : 0;
  }
  return input;
}
describe('Main blind flight', () => {
  it.each(['ridge', 'behind', 'offset'] as const)(
    'keeps solo flight and room authority together on %s through four control transfers',
    (route) => {
      const { world, ops, ship, id, pilot, stationId, read } = setup(route);
      const solo = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
      const system = new SystemRuntime(world.system.definition, world.time);
      solo.environment = new PlanetaryEnvironment(system);
      solo.stations = new StationSimulation(system, solo.ships);
      placeBlindArrival(solo, 'player', route);
      const station = ops.facility(stationId),
        port = station?.ports[0];
      if (!station || !port) throw Error('Missing pad');
      const gate = portPose(system, station, port).approach;
      if (route === 'ridge')
        expect(solo.environment.trace(ship.position, gate, ship.radius)).not.toBeNull();
      if (route === 'behind')
        expect(traceStation(system, ship.position, gate, ship.radius)).not.toBeNull();
      expect(ops.request(id, stationId, undefined, true)).toBeNull();
      expect(solo.stations.request('player', stationId, undefined, true)).toBeNull();
      const lease = ops.leases.get(id);
      if (!lease) throw Error('Missing clearance');
      const portId = lease.portId;
      if (route !== 'offset') expect(lease.turns?.length).toBeGreaterThan(0);
      const preview = ship.controller.createMotionPreview();
      preview.restore(ship.controller.snapshot());
      preview.environment = new PlanetaryEnvironment(
        new SystemRuntime(system.definition, world.time),
      );
      const prediction = new Prediction(preview, world.tickRate);
      const changes: string[] = [];
      let maxPrediction = 0,
        maxError = 0,
        flight = createFlightInput();
      for (let seq = 1; seq <= 1800; seq++) {
        const info = read(),
          cue = info.approach;
        if (info.phase === 'landed') break;
        if (
          cue &&
          ((changes.length === 0 && seq === 25) ||
            (changes.length === 1 && seq === 43) ||
            (changes.length === 2 && cue.leg === 'Final' && cue.height < 28) ||
            (changes.length === 3 && cue.leg === 'Final' && cue.height < 16))
        ) {
          const manual = !cue.manual;
          const action = { kind: 'approach-control', stationId, portId, manual } as const;
          const wire = encodeShipAction(action);
          expect(actionSchema.safeParse({ ...wire, position: [0, 0, 0] }).success).toBe(false);
          const before = ship.controller.snapshot();
          expect(performGameplayAction(world.simulation, id, decodeShipAction(wire))).toBeNull();
          expect(performGameplayAction(solo, 'player', action)).toBeNull();
          expect(read().approach).toEqual({ ...cue, manual });
          expect(ops.leases.get(id)).toBe(lease);
          expect(ship.controller.snapshot()).toEqual({ ...before, flightLocked: !manual });
          expect(performGameplayAction(world.simulation, id, action)).toMatch(/unavailable/);
          preview.restore(ship.controller.snapshot());
          changes.push(cue.leg);
          flight = createFlightInput();
        } else if (seq % 3 === 1) flight = axes(cue);
        const input = { ...neutralInput(seq), paused: false, flight };
        if (!pilot.inputs.accept(input)) throw Error('Command rejected');
        const guidance = ops.manualControls(ship, flight);
        prediction.setTraffic(undefined, world.time, ship.radius);
        prediction.apply(input, guidance ?? undefined);
        world.step();
        for (let i = 0; i < 4; i++) {
          system.update(system.time + 1 / 120);
          solo.step({ flight, fire: false }, 1 / 120);
        }
        const truth = ship.controller.snapshot();
        if (guidance && !truth.flightLocked)
          maxPrediction = Math.max(
            maxPrediction,
            new Vector3().fromArray(preview.snapshot().position).distanceTo(ship.position),
          );
        prediction.reconcile(truth, seq);
        maxError = Math.max(maxError, ship.position.distanceTo(solo.player.position));
        if (seq % 30 === 0) {
          const a = read().approach,
            b = stationTelemetry(solo, 'player', null).approach;
          expect(a?.leg).toBe(b?.leg);
          expect(a?.ready).toBe(b?.ready);
          expect(a?.recommended ?? 0).toBeCloseTo(b?.recommended ?? 0, 4);
          if (route === 'ridge')
            expect(planetaryTelemetry(ship.controller).weather?.visibility).toBeLessThan(21);
        }
      }
      expect(changes).toEqual(['Intercept', 'Intercept', 'Final', 'Final']);
      expect(maxError).toBeLessThan(0.001);
      expect(maxPrediction).toBeLessThan(0.05);
      expect(read().phase).toBe('landed');
      expect(ops.occupancy.get(`${stationId}/${portId}`)).toBe(id);
      expect(ship.health.hull).toBe(100);
    },
    30000,
  );
  it.each(['ridge', 'behind'] as const)(
    'flies a manual missed approach and a cleared second final from %s',
    (route) => {
      const { world, ops, pilot, ship, id, stationId, read } = setup(route);
      expect(ops.request(id, stationId, undefined, true)).toBeNull();
      let wentAround = false,
        retried = false;
      for (let seq = 1; seq <= 3000; seq++) {
        const { phase, approach: cue } = read();
        if (phase === 'landed') break;
        const flight = axes(cue);
        if (!wentAround && cue?.leg === 'Final' && cue.height < 30) {
          flight.strafe = 1;
          flight.lift = 0;
        }
        if (cue && !cue.cleared) {
          if (!wentAround) expect(cue.leg).toBe(route === 'ridge' ? 'Go around' : 'Withdraw');
          wentAround = true;
          if (cue.leg === 'Hold') {
            expect(ops.leases.has(id)).toBe(false);
            expect(ops.request(id, stationId, undefined, true)).toBeNull();
            retried = true;
          }
        }
        pilot.inputs.accept({ ...neutralInput(seq), paused: false, flight });
        world.step();
      }
      expect(retried).toBe(true);
      expect(read().phase).toBe('landed');
      expect(ship.health.hull).toBe(100);
    },
    20000,
  );
});

it('flies the same Rime intercept in daylight, clear night and a night whiteout', () => {
  const flights = [76280, 76680, 985800].map((time) => {
    const { world, ops, ship, id, pilot, stationId, read } = setup('ridge', time);
    expect(ops.request(id, stationId)).toBeNull();
    const turns = ops.leases.get(id)?.turns?.map((turn) => turn.map(Math.round));
    let lowest = Infinity,
      highest = 0;
    for (let seq = 1; seq <= 1800 && read().phase !== 'landed'; seq++) {
      pilot.inputs.accept({ ...neutralInput(seq), paused: false });
      world.step();
      if (seq % 15 === 0) {
        const weather = planetaryTelemetry(ship.controller);
        const vis = weather.weather?.visibility ?? 0;
        if (time !== 985800) expect(weather.solarElevation).toBeLessThan(0);
        else expect(weather.solarElevation).toBeGreaterThan(0);
        lowest = Math.min(lowest, vis);
        highest = Math.max(highest, vis);
      }
    }
    expect(read().phase).toBe('landed');
    return { turns, lowest, highest };
  });
  expect(flights[0]?.turns).toEqual(flights[1]?.turns);
  expect(flights[0]?.highest).toBeLessThan(21);
  expect(flights[0]?.turns).toEqual(flights[2]?.turns);
  for (const flight of flights.slice(1)) expect(flight.lowest).toBeGreaterThan(10000);
});

it('retires old inputs and rejects stale sequence numbers on handover', () => {
  const { pilot } = setup('offset');
  const inputs = pilot.inputs;
  const flight = { ...createFlightInput(), strafe: 1 };
  const packet = { ...neutralInput(1), paused: false, flight, fire: true };
  inputs.accept(packet);
  inputs.accept({ ...packet, seq: 2 });
  inputs.releaseApproachControls();
  expect(inputs.ack).toBe(2);
  expect(inputs.accept(packet)).toBe(false);
  expect(inputs.step(1 / 30)).toMatchObject({ paused: false, flight: { strafe: 0 }, fire: false });
});

it('lands on unprepared ground and sheds the surface display on climb to space', () => {
  const world = new MultiplayerWorld('solara');
  const pilot = world.addPlayer('free', 'Free');
  const { ship, id } = pilot;
  const location = scenarioPose(world.system, {
    kind: 'surface',
    body: 'lyra',
    latitude: 0.3,
    longitude: 0.4,
    altitude: 48,
  });
  const point = new Vector3().fromArray(location.position);
  ship.controller.relocate(point, new Quaternion().fromArray(location.orientation), 0, 'travel');
  ship.controller.resolveMotion(point, new Vector3().fromArray(location.velocity));
  ship.sync();
  let display = spaceDisplay;
  let launched = false;
  const modes = new Set<string>();
  for (let seq = 1; seq <= 7500; seq++) {
    const flight = createFlightInput();
    flight.lift = launched ? 1 : -1;
    pilot.inputs.accept({ ...neutralInput(seq), flight, paused: false });
    world.step();
    if (seq % 3) continue;
    const read = stationTelemetry(world.simulation, id, null);
    const surface = planetaryTelemetry(ship.controller);
    if (read.approach || read.surfacePad || surface.zoneId) throw Error('Unexpected assigned site');
    display = instrumentDisplay(display, surface, read, null, false);
    modes.add(instrumentMode(display));
    if (!launched && surface.phase === 'landed') {
      expect(performGameplayAction(world.simulation, id, { kind: 'takeoff' })).toBeNull();
      launched = true;
    }
    if (launched && display === spaceDisplay) break;
  }
  expect(launched).toBe(true);
  expect(modes.has('Landing')).toBe(true);
  expect(display).toBe(spaceDisplay);
  expect(ship.health.hull).toBe(100);
}, 15000);
