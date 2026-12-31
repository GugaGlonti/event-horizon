import { describe, expect, it } from 'vitest';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { resolveRealm, validateRealm } from '@/engine/realms/realmWorlds';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput, type FlightInput } from '@/engine/simulation/flightTypes';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const dt = FLIGHT_STEP_CONFIG.fixedStep;
function kestrel(speed = 0) {
  const ship = new FlightController(PLAYER_SHIP.flight);
  ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
  return ship;
}

function fly(ship: FlightController, seconds: number, controls: Partial<FlightInput> = {}) {
  const input = { ...createFlightInput(), throttleAdjust: 0, ...controls };
  for (let i = 0; i < Math.round(seconds / dt); i++) ship.step(input, dt);
  return ship.speed;
}

describe('Continuous manual flight', () => {
  it('keeps the original course and disallows trial starts outside the offline range', () => {
    const range = resolveRealm('flight-range', true);
    const arena = resolveRealm('combat-arena', true);
    if (!range || !arena) throw Error('Missing test realms');
    expect(range.scenarios[0]?.continuousStart).toBe(0);
    expect(range.scenarios.find((s) => s.id === 'course')?.continuousStart).toBeUndefined();
    for (const [realm, speed] of [
      [range, 100001],
      [range, -1],
      [range, NaN],
      [arena, 0],
    ] as const) {
      expect(() =>
        validateRealm({
          ...realm,
          scenarios: realm.scenarios.map((s) => ({ ...s, continuousStart: speed })),
        }),
      ).toThrow(/continuous flight/);
    }
    const original = new FlightController(PLAYER_SHIP.flight);
    original.setFlightMode('travel');
    expect(fly(original, 25, { throttleAdjust: 1 })).toBeGreaterThan(5000);
    expect(original.weaponsEnabled).toBe(true);
  });

  it('uses the entire Solara catalogue and gives the Cairn departure a clear line past the sun', () => {
    const range = resolveRealm('flight-range', true);
    const start = range?.scenarios.find((s) => s.id === 'solara');
    const system = range?.systems.find((s) => s.id === start?.systemId);
    if (!range || !start || !system) throw Error('Missing Solara departure');
    expect(system).toBe(SYSTEMS.find((s) => s.id === 'solara'));
    expect(range.metadata).toMatchObject({
      multiplayer: false,
      hyperspace: false,
      persistence: 'DISPOSABLE',
    });
    expect(start.initialTarget).toBe('cairn');
    expect(start.continuousStart).toBe(0);
    expect(() =>
      validateRealm({ ...range, scenarios: [{ ...start, initialTarget: 'vesper' }] }),
    ).toThrow(/navigation target/);
    const world = new SystemRuntime(system, start.time);
    const pose = scenarioPose(world, start.location);
    const origin = new Vector3().fromArray(pose.position);
    const forward = new Vector3(0, 0, -1).applyQuaternion(
      new Quaternion().fromArray(pose.orientation),
    );
    const star = system.bodies.find((body) => body.kind === 'star');
    const sun = star && world.positions.get(star.id);
    const cairn = world.positions.get('cairn');
    if (!sun || !star || !cairn) throw Error('Missing Solara bodies');
    const nearest = (point: Vector3) => {
      const along = new Vector3().subVectors(point, origin).dot(forward);
      return origin.clone().addScaledVector(forward, Math.max(0, along)).distanceTo(point);
    };
    expect(nearest(cairn)).toBeLessThan(100);
    expect(nearest(sun) - star.radius).toBeGreaterThan(100_000);
  });

  it('makes short taps precise, holds the achieved speed and uses W alone to reach the ceiling', () => {
    const ship = kestrel();
    const speed = fly(ship, 0.1, { throttleAdjust: 1 });
    expect(speed).toBeGreaterThan(0);
    expect(speed).toBeLessThan(3);
    expect(fly(ship, 2, { boost: true, throttlePreset: 'max' })).toBeCloseTo(speed);
    expect(fly(ship, 55, { throttleAdjust: 1 })).toBe(100000);
    expect(ship.getTelemetry()).toMatchObject({ boosting: false, boostReady: false });
    expect(ship.weaponsEnabled && ship.shieldsEnabled).toBe(true);
    expect(ship.fuelFraction).toBeLessThan(1);
    ship.setFuel(0);
    expect(fly(ship, 1, { throttleAdjust: 1 })).toBeLessThan(100000);
  });

  it.each([100, 5000, 75000])('applies 1.5× to the fitted drive and brakes at %i m/s', (speed) => {
    for (const throttleAdjust of [1, -1]) {
      const normal = kestrel(speed);
      const shifted = kestrel(speed);
      const change = fly(normal, dt, { throttleAdjust }) - speed;
      const faster = fly(shifted, dt, { throttleAdjust, boost: true }) - speed;
      expect(Math.sign(change)).toBe(throttleAdjust);
      expect(faster / change).toBeCloseTo(1.5, 8);
      expect(fly(shifted, 0.5)).toBeCloseTo(speed + faster);
    }
  });

  it('keeps the fitted ceiling and reverse independent of Shift', () => {
    const ship = kestrel();
    ship.configure({ ...PLAYER_SHIP.flight, travelMaxSpeed: 42000, travelAccelerationScale: 0.8 });
    expect(fly(ship, 45, { throttleAdjust: 1, boost: true })).toBe(42000);
    expect(fly(ship, 1, { throttleAdjust: 1 })).toBe(42000);
    const reverse = { throttleAdjust: -1, reverse: true };
    expect(fly(kestrel(), 0.5, { ...reverse, boost: true })).toBe(fly(kestrel(), 0.5, reverse));
  });

  it('uses the same braking curve for automatic and manual fast stops', () => {
    const automatic = { throttlePreset: 'min' as const, boost: true };
    const manual = { throttleAdjust: -1, boost: true };
    expect(fly(kestrel(5000), 2, automatic)).toBeCloseTo(fly(kestrel(5000), 2, manual));
  });

  it('predicts a held Shift+S stop and restores normal braking when Shift is released', () => {
    const ship = kestrel(100000);
    const input = { ...createFlightInput(), throttleAdjust: -1, boost: true };
    fly(ship, 1, input);
    const forecast = ship.getTelemetry(input);
    const standard = ship.getTelemetry({ ...input, boost: false });
    expect(forecast.brakingDistance).toBeLessThan(standard.brakingDistance);
    expect(fly(ship, 30, input)).toBe(0);
    expect(ship.getTelemetry().distance - forecast.distance).toBeCloseTo(forecast.brakingDistance);
  });

  it.each([0, 4950, 5100, 75000])(
    'brakes on the first tick after sustained thrust from %i',
    (start) => {
      const ship = kestrel(start);
      const speed = fly(ship, 2, { throttleAdjust: 1 });
      expect(fly(ship, dt, { throttleAdjust: -1 })).toBeLessThan(speed);
      const reduced = fly(ship, 0.15, { throttleAdjust: -1 });
      expect(fly(ship, 1)).toBeCloseTo(reduced);
    },
  );

  it('stops monotonically across the old boost boundary and estimates vacuum stops', () => {
    let lastSeconds = 0;
    let lastDistance = 0;
    for (const speed of [100, 1000, 5000, 10000, 100000]) {
      const ship = kestrel(speed);
      const forecast = ship.getTelemetry();
      const input = createFlightInput();
      input.throttlePreset = 'min';
      let ticks = 0;
      while (ship.speed > 0 && ticks < 35 / dt) {
        const before = ship.speed;
        ship.step(input, dt);
        expect(ship.speed).toBeLessThan(before);
        input.throttlePreset = null;
        ticks++;
      }
      const distance = ship.getTelemetry().distance;
      expect(ship.speed).toBe(0);
      expect(ticks * dt).toBeGreaterThan(lastSeconds);
      expect(distance).toBeGreaterThan(lastDistance);
      expect(Math.abs((forecast.continuousDrive?.stopSeconds ?? 0) - ticks * dt)).toBeLessThan(0.5);
      expect(Math.abs(forecast.brakingDistance - distance)).toBeLessThan(10 + distance * 0.03);
      lastDistance = distance;
      lastSeconds = ticks * dt;
    }
  });

  it('requires explicit reverse at rest and holds bounded reverse until stopped', () => {
    const ship = kestrel(100);
    expect(fly(ship, 4, { throttleAdjust: -1 })).toBe(0);
    expect(fly(ship, 4, { throttleAdjust: -1, reverse: true })).toBe(
      PLAYER_SHIP.flight.reverseMaxSpeed,
    );
    fly(ship, 1);
    expect(ship.getTelemetry().continuousDrive?.reversing).toBe(true);
    expect(fly(ship, 2, { brake: true })).toBe(0);
  });

  it('retains more yaw and lateral control at combat speeds than during a fast pass', () => {
    const slow = kestrel(180);
    const fast = kestrel(30000);
    fly(slow, 0.5, { yaw: 1 });
    fly(fast, 0.5, { yaw: 1 });
    expect(Math.abs(slow.snapshot().angularVelocity[1])).toBeGreaterThan(
      Math.abs(fast.snapshot().angularVelocity[1]),
    );
    const strafe = (speed: number) => {
      const ship = kestrel(speed);
      fly(ship, 1, { strafe: 1 });
      return ship.snapshot().velocity[0];
    };
    expect(strafe(180)).toBeGreaterThan(strafe(30000));
    expect(strafe(30000)).toBeGreaterThan(0);
  });

  it('keeps the forecast finite for residual motion and matches a detached preview', () => {
    const ship = kestrel(1e-15);
    expect(Number.isFinite(ship.getTelemetry().brakingDistance)).toBe(true);
    ship.relocate(new Vector3(), new Quaternion(), 5000, 'travel');
    const preview = ship.createMotionPreview();
    preview.restore(ship.snapshot());
    const input = { ...createFlightInput(), throttleAdjust: 1 };
    const air = new SurfaceSample();
    for (let tick = 0; tick < 120; tick++) {
      ship.step(input, dt);
      preview.previewMotion(input, dt, air);
    }
    expect(preview.speed).toBeCloseTo(ship.speed);
  });

  it('uses air-relative velocity and density, leaving vacuum alone', () => {
    function speed(density: number, wind: number) {
      const ship = kestrel(1000);
      const air = new SurfaceSample();
      air.density = density;
      air.wind.z = -wind;
      ship.previewMotion(createFlightInput(), dt, air);
      return ship.speed;
    }
    expect(speed(0, 0)).toBe(1000);
    expect(speed(1, 1000)).toBe(1000);
    expect(speed(1, 0)).toBeLessThan(speed(0.5, 0));
    expect(speed(1, 0)).toBeLessThan(speed(1, 500));
  });
});
