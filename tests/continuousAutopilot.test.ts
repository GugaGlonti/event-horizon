import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { createFleet } from '@/engine/fleet/fleetOperations';
import { deriveShip, factoryFit } from '@/engine/fleet/shipFit';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { Autopilot, type AutopilotRequest } from '@/engine/navigation/Autopilot';
import { lateralSpeedLimit, routeSpeed, routeStop } from '@/engine/navigation/autopilotSpeed';
import { HYPERSPACE_MOTION } from '@/engine/navigation/HyperspaceController';
import { departureObstruction } from '@/engine/navigation/hyperspaceRoute';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import {
  flightRangeShip,
  resolveRealm,
  validateRealm,
  withTrialShip,
} from '@/engine/realms/realmWorlds';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import {
  FLIGHT_STEP_CONFIG,
  MAX_SUBLIGHT_THROTTLE,
  SUBLIGHT_CONFIG,
} from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { fuelRangeAtSetting } from '@/features/flight/flightInstruments';
import { readTestLink, testFields, testUrl } from '@/features/realms/testLinks';

const dt = FLIGHT_STEP_CONFIG.fixedStep;
function departure(model?: ShipModelId, id = 'solara') {
  const realm = resolveRealm('flight-range', true);
  const preset = withTrialShip(
    realm?.scenarios.find((s) => s.id === id),
    model,
  );
  const system = realm?.systems.find((s) => s.id === preset?.systemId);
  if (!realm || !system || !preset?.initialTarget) throw Error('Missing departure');
  const world = new SystemRuntime(system, preset.time);
  const pose = scenarioPose(world, preset.location);
  const hull = flightRangeShip(preset.trialShip);
  const ship = new FlightController(hull.flight, hull.planetary);
  const speed = preset.continuousStart === 'max' ? ship.travelMaxSpeed : preset.continuousStart;
  ship.relocate(
    new Vector3().fromArray(pose.position),
    new Quaternion().fromArray(pose.orientation),
    speed,
    'travel',
  );
  ship.environment = new PlanetaryEnvironment(world);
  const nav = new Autopilot();
  const input = createFlightInput();
  let request: AutopilotRequest = { kind: 'contact', id: preset.initialTarget, revision: 1 };
  const systems = realm.systems;
  function guide() {
    world.update(world.time + dt);
    const guidance = nav.guide(request, world, systems, ship, input, hull.radius);
    ship.step(guidance ?? input, dt);
  }
  function advance(seconds: number, throttleAdjust = 0) {
    input.throttleAdjust = throttleAdjust;
    for (let i = 0; i < Math.round(seconds / dt); i++) guide();
  }
  function hold(value: boolean) {
    request = { ...request, hold: value, revision: request.revision + 1 };
  }
  return { ship, nav, input, guide, advance, hold };
}

describe('Single-throttle autopilot', () => {
  it('hands off each Main fleet hull at its own ceiling and predicts braking from the released pose', () => {
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const world = new MultiplayerWorld('vesper');
      const pilot = world.addPlayer(
        'pilot',
        'Pilot',
        undefined,
        'solara',
        createFleet(randomUUID, id),
        'rime-regional-0',
      );
      const ship = pilot.ship;
      const fit = ship.config.fit;
      if (!fit) throw new Error('Missing replicated fit');
      const config = deriveShip(fit);
      const local = new FlightController(config.flight, config.planetary);
      const prediction = new Prediction(local, world.tickRate);
      const direction = new Vector3(0, 0, -1).applyQuaternion(ship.orientation);
      const coast = HYPERSPACE_MOTION.exitDistanceM;
      const start = ship.position.clone().addScaledVector(direction, -coast);
      const stop = routeStop(local, local.travelMaxSpeed);
      expect(departureObstruction(world.system, start, direction, coast + stop)).toBeNull();
      ship.transferring = true;
      world.step();
      expect(ship.controller.throttleSetting).toBeCloseTo(MAX_SUBLIGHT_THROTTLE);
      expect(ship.controller.speed).toBeCloseTo(local.travelMaxSpeed);
      expect(world.releasePlayer(pilot.id, true)).toBe(true);
      local.restore(ship.controller.snapshot());
      for (let seq = 1; seq <= 18; seq++) {
        const input = {
          ...neutralInput(seq),
          paused: false,
          flight: { ...createFlightInput(), throttleAdjust: seq < 10 ? -1 : 0 },
        };
        expect(pilot.inputs.accept(input)).toBe(true);
        prediction.apply(input);
        world.step();
        expect(local.speed).toBeCloseTo(ship.controller.speed, 5);
        expect(local.throttleSetting).toBeCloseTo(ship.controller.throttleSetting, 5);
        expect(local.fuelFraction).toBeCloseTo(ship.controller.fuelFraction, 8);
      }
      expect(local.speed).toBeLessThan(local.travelMaxSpeed);
    }
  });
  it('uses fitted limits, curve, fuel cost and stopping distances across the factory fleet', () => {
    const limits = [];
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const hull = deriveShip(factoryFit(id));
      const flight = hull.flight;
      const ship = new FlightController(flight);
      const maximum = ship.travelMaxSpeed;
      limits.push(maximum);
      expect(maximum).toBe(flight.travelMaxSpeed);
      expect(lateralSpeedLimit(1e8, ship)).toBeCloseTo(maximum);
      expect(routeSpeed(ship, 1e9)).toBeCloseTo(maximum);
      expect(() => ship.relocate(new Vector3(), new Quaternion(), maximum + 1, 'travel')).toThrow();
      ship.relocate(new Vector3(), new Quaternion(), maximum, 'travel');
      ship.step({ ...createFlightInput(), throttleAdjust: 1 }, dt);
      const telemetry = ship.getTelemetry();
      expect(telemetry.sublightLimit).toBe(maximum);
      expect(telemetry.speed).toBeCloseTo(maximum);
      expect(telemetry.boosting).toBe(false);
      expect(fuelRangeAtSetting(1, ship.throttleSetting, flight)).toBeCloseTo(
        maximum / (telemetry.fuelBurnRate ?? 0),
        2,
      );
      const stop = routeStop(ship, maximum);
      expect(stop).toBeGreaterThan(telemetry.brakingDistance);
      expect(stop).toBeLessThan(telemetry.brakingDistance * 1.15);
      const exit = ship.orbitalSpeed;
      expect(routeSpeed(ship, stop - routeStop(ship, exit), exit)).toBeCloseTo(maximum, 5);
    }
    expect(Math.max(...limits)).toBeGreaterThan(SUBLIGHT_CONFIG.boostMaxSpeed);
    expect(Math.min(...limits)).toBeLessThan(SUBLIGHT_CONFIG.boostMaxSpeed);
  });

  it('uses the engine and its condition in the same hull for the pilot speed ceiling', () => {
    const fit = factoryFit('swift');
    const fresh = deriveShip(fit);
    const worn = deriveShip({ ...fit, condition: [20, 100, 100] });
    expect(worn.flight.travelMaxSpeed).toBeLessThan(fresh.flight.travelMaxSpeed ?? 0);
    expect(worn.flight.travelAccelerationScale).toBeLessThan(
      fresh.flight.travelAccelerationScale ?? 0,
    );
    expect(new FlightController(worn.flight).travelMaxSpeed).toBe(worn.flight.travelMaxSpeed);
  });

  it.each(['swift', 'mule'] as const)(
    'cruises, brakes and lands the %s on Cairn from Pelagos',
    (model) => {
      const { nav, ship, guide } = departure(model);
      guide();
      const eta = nav.readout?.seconds;
      const brakeAt = nav.readout?.brakeIn;
      let peak = 0;
      let impact = 0;
      let braking = false;
      let approachAt = 0;
      for (let i = 1; i < 240 / dt && nav.readout?.phase === 'flying'; i++) {
        guide();
        peak = Math.max(peak, ship.speed);
        impact = Math.max(impact, ship.impactSpeed);
        if (nav.guidanceStage === 'Braking') braking = true;
        if (!approachAt && nav.guidanceStage === 'Landing') approachAt = i * dt;
      }
      expect(eta).toBeGreaterThan(60);
      expect(Math.abs((eta ?? 0) - approachAt)).toBeLessThan(15);
      expect(brakeAt).toBeGreaterThan(1e6);
      expect(peak).toBeGreaterThan(ship.travelMaxSpeed * 0.99);
      expect(peak).toBeLessThanOrEqual(ship.travelMaxSpeed + 1);
      expect(braking).toBe(true);
      expect(impact).toBe(0);
      expect(nav.guidanceStage).toBe('Landed');
      expect(ship.surface).toMatchObject({ phase: 'landed', bodyId: 'cairn' });
    },
    15000,
  );

  it('trims cruise with S and W, resumes the same limit and releases at achieved speed', () => {
    const { ship, nav, input, advance, hold } = departure();
    advance(10);
    const initial = ship.speed;
    advance(1, -1);
    advance(1);
    const slow = nav.continuousCruise ?? 0;
    expect(slow).toBeGreaterThan(0);
    expect(slow).toBeLessThan(initial);
    expect(Math.abs(ship.speed - slow)).toBeLessThan(1);
    advance(1, 1);
    advance(1);
    const selected = nav.continuousCruise;
    expect(selected).toBeGreaterThan(slow);
    hold(true);
    advance(9);
    expect(nav.guidanceStage).toBe('Position hold');
    expect(ship.speed).toBeLessThan(20);
    hold(false);
    advance(2);
    expect(nav.continuousCruise).toBe(selected);
    const atRelease = ship.speed;
    input.yaw = 0.1;
    advance(dt);
    input.yaw = 0;
    expect(nav.readout).toBeNull();
    ship.step(input, dt);
    expect(Math.abs(ship.speed - atRelease)).toBeLessThan(1);
    expect(ship.throttleSetting * ship.throttleSpeed).toBeCloseTo(atRelease, 1);
  });

  it('checks authored starts against the selected fit and preserves an existing cruise limit', () => {
    const range = resolveRealm('flight-range', true);
    const start = range?.scenarios.find((s) => s.id === 'solara');
    if (!range || !start) throw Error('Missing range');
    const begin = (trialShip: ShipModelId) =>
      validateRealm({
        ...range,
        scenarios: [{ ...start, trialShip, continuousStart: 110000 }],
      });
    expect(() => begin('swift')).not.toThrow();
    expect(() => begin('mule')).toThrow(/continuous flight/);
    const { ship, guide, nav } = departure('swift');
    const pose = ship.snapshot();
    ship.relocate(
      new Vector3().fromArray(pose.position),
      new Quaternion().fromArray(pose.orientation),
      8000,
      'travel',
    );
    guide();
    expect(nav.continuousCruise).toBeCloseTo(8000);
    expect(ship.speed).toBeCloseTo(8000, 0);
  });

  it('round-trips an independent Arena opponent and restricts it to live encounters', () => {
    const arena = resolveRealm('combat-arena', true);
    const duel = arena?.scenarios.find((s) => s.id === 'duel');
    const practice = arena?.scenarios.find((s) => s.id === 'practice');
    const selection = {
      kind: 'scenario',
      realmId: 'combat-arena',
      scenarioId: 'duel',
      setup: { trialShip: 'swift', opponentShip: 'mule' },
    } as const;
    expect(withTrialShip(duel, 'swift', 'combat-arena', 'mule')).toMatchObject(selection.setup);
    const url = testUrl(new URL('http://localhost'), testFields(selection) ?? {});
    expect(readTestLink(url.searchParams)).toEqual(selection);
    expect(() => withTrialShip(practice, undefined, 'combat-arena', 'swift')).toThrow();
    expect(() => withTrialShip(duel, undefined, 'combat-arena', '__proto__')).toThrow();
    expect(() => withTrialShip(duel, undefined, 'flight-range', 'swift')).toThrow();
  });

  it('only accepts catalogue hulls on single-throttle starts and round-trips the link', () => {
    const range = resolveRealm('flight-range', true);
    expect(() =>
      withTrialShip(
        range?.scenarios.find((s) => s.id === 'course'),
        'swift',
      ),
    ).toThrow();
    expect(() => withTrialShip(range?.scenarios[0], '__proto__')).toThrow();
    const selection = {
      kind: 'scenario',
      realmId: 'flight-range',
      scenarioId: 'solara',
      setup: { trialShip: 'swift' },
    } as const;
    const url = testUrl(new URL('http://localhost'), testFields(selection) ?? {});
    expect(readTestLink(url.searchParams)).toEqual(selection);
  });
});
