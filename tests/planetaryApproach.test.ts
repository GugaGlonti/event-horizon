import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { Prediction, predict } from '@/engine/network/Prediction';
import { descentEta, descentSpeedLimit } from '@/engine/planetary/approach';
import { PLANETARY_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { FLIGHT_CONFIG, FUEL_CONFIG, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import {
  cockpitSurfaceCue,
  descentTape,
  formatVerticalSpeed,
  landingAttitudeCue,
  surfaceInstruments,
} from '@/features/planets/descentTape';

function fixture(altitude: number, calm = false) {
  const definition = SYSTEMS[0];
  if (!definition) throw new Error('Solara');
  const world = new SystemRuntime(
      calm
        ? {
            ...definition,
            bodies: definition.bodies.map((b) =>
              b.climate ? { ...b, climate: { ...b.climate, windSpeed: 0 } } : b,
            ),
          }
        : definition,
    ),
    body = definition.bodies.find((p) => p.landable),
    zone = body?.landingZones?.[0],
    center = body && world.positions.get(body.id);
  if (!body || !zone || !center) throw new Error('Pelagos');
  const up = surfaceDirection(zone.latitude, zone.longitude),
    point = center.clone().addScaledVector(up, body.radius + zone.elevation + altitude);
  const controller = new FlightController(FLIGHT_CONFIG);
  controller.setFlightMode('travel');
  controller.environment = new PlanetaryEnvironment(world);
  controller.relocate(point, tangentFrame(up));
  return { controller, world, up, point, body, zone };
}

it('reports mean-radius altitude independently of terrain clearance', () => {
  const { controller, zone } = fixture(120);
  const readout = planetaryTelemetry(controller);
  expect(readout.altitude).toBeCloseTo(120);
  expect(readout.referenceAltitude).toBeCloseTo(zone.elevation + 120);
  expect(readout.clearance).toBeLessThan(readout.altitude);
});

describe('descent tape', () => {
  it('distinguishes climbing from descending too quickly over a rotating landing zone', () => {
    const { controller, point, up } = fixture(35);
    const sample = new SurfaceSample();
    planetaryTelemetry(controller, sample);
    for (const speed of [15, -15]) {
      controller.resolveMotion(point, sample.velocity.clone().addScaledVector(up, speed));
      const data = planetaryTelemetry(controller);
      expect(data.verticalSpeed).toBeCloseTo(speed);
      expect(data.guidance).toBe(speed > 0 ? 'Moving away from ground' : 'Reduce descent rate');
    }
  });

  it('keeps ordinary atmospheric flight on the dash and preserves landing and hazard cues', () => {
    const sample = planetaryTelemetry(fixture(1800).controller);
    if (!sample.weather) throw new Error('Expected atmospheric weather');
    const air = { ...sample, weather: { ...sample.weather, intensity: 0 }, restricted: null };
    expect(cockpitSurfaceCue({ ...air, weather: { ...air.weather, intensity: 0.8 } }, true)).toBe(
      true,
    );
    expect(cockpitSurfaceCue(air, false)).toBe(false);
    expect(cockpitSurfaceCue({ ...air, brakeNow: true }, false)).toBe(true);
    expect(cockpitSurfaceCue({ ...air, brakeNow: true }, true)).toBe(false);
    expect(cockpitSurfaceCue({ ...air, altitude: 230 }, true)).toBe(true);
    expect(cockpitSurfaceCue({ ...air, phase: 'taking-off' }, false)).toBe(true);
    expect(cockpitSurfaceCue({ ...air, phase: 'landed' }, false)).toBe(true);
    expect(cockpitSurfaceCue({ ...air, approachStage: 'FINAL APPROACH' }, false)).toBe(true);
  });

  it('keeps quiet orbit and clear passes distinct from descent and touchdown', () => {
    const orbit = planetaryTelemetry(fixture(22000).controller);
    expect(surfaceInstruments(orbit, false)).toBe('hidden');
    const falling = { ...orbit, verticalSpeed: -950, brakeNow: true };
    expect(surfaceInstruments(falling, false)).toBe('flight');
    expect(surfaceInstruments(falling, true)).toBe('hidden');
    const drift = { ...orbit, verticalSpeed: -30 };
    expect(surfaceInstruments(drift, false)).toBe('flight');
    expect(surfaceInstruments(drift, false, true)).toBe('hidden');
    expect(surfaceInstruments(falling, false, true)).toBe('flight');
    expect(surfaceInstruments({ ...orbit, travelMode: 'surface' }, false)).toBe('landing');
    const low = planetaryTelemetry(fixture(80).controller);
    expect(surfaceInstruments(low, true)).toBe('landing');
    expect(surfaceInstruments({ ...low, phase: 'landed' }, false)).toBe('parked');
    expect(surfaceInstruments({ ...low, phase: 'taking-off' }, true)).toBe('landing');
  });

  it('keeps high-speed values compact and preserves touchdown precision', () => {
    expect(formatVerticalSpeed(-800.02)).toBe('-800');
    expect(formatVerticalSpeed(-2.2)).toBe('-2.2');
    expect(formatVerticalSpeed(4.5)).toBe('4.5');
    expect(formatVerticalSpeed(-0.02)).toBe('0.0');
  });

  it.each([
    [new Vector3(0, 0, 1), Math.PI / 2, '→', 'Roll right 90°'],
    [new Vector3(0, 0, 1), -Math.PI / 2, '←', 'Roll left 90°'],
    [new Vector3(1, 0, 0), Math.PI / 3, '↑', 'Pitch down 60°'],
    [new Vector3(1, 0, 0), -Math.PI / 2, '↓', 'Pitch up 90°'],
  ] as const)(
    'guides a misaligned ship back toward the landing normal',
    (axis, angle, key, text) => {
      const { controller, point, up } = fixture(120);
      const level = tangentFrame(up);
      const tilt = new Quaternion().setFromAxisAngle(axis, angle);
      controller.relocate(point, level.clone().multiply(tilt));
      const { landingCorrection, safe } = planetaryTelemetry(controller);
      expect(safe).toBe(false);
      expect(landingCorrection && landingAttitudeCue(landingCorrection)).toEqual({ key, text });
      controller.relocate(point, level);
      expect(planetaryTelemetry(controller).landingCorrection).toBeNull();
    },
  );

  it('separates climb, permitted descent and overspeed on the same live scale', () => {
    expect(descentTape(4, 8).needle).toBeLessThan(50);
    expect(descentTape(0, 8).needle).toBe(50);
    const safe = descentTape(-4, 8);
    expect(safe.needle).toBeLessThan(safe.limit);
    const atLimit = descentTape(-8, 8);
    expect(atLimit.needle).toBeCloseTo(atLimit.limit);
    const fast = descentTape(-120, 8);
    expect(fast.needle).toBeGreaterThan(fast.limit);
    expect(fast.needle).toBeLessThan(100);
  });
});

describe('Sublight planetary approach', () => {
  it('allows a fast atmospheric impact despite drag', () => {
    const f = fixture(500);
    const towardGround = f.up.clone().negate();
    const orientation = new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), towardGround);
    f.controller.relocate(f.point, orientation, SUBLIGHT_CONFIG.maxSpeed);
    const command = { ...createFlightInput(), throttleAdjust: 0 };
    for (let tick = 0; tick < 120; tick++) {
      f.controller.step(command, 1 / 120);
      if (f.controller.impactSpeed) break;
      expect(f.controller.speed).toBeGreaterThanOrEqual(SUBLIGHT_CONFIG.maxSpeed * 0.9);
      expect(f.controller.getTelemetry().sublightLimit).toBe(f.controller.travelMaxSpeed);
    }
    expect(f.controller.impactSpeed).toBeGreaterThan(SUBLIGHT_CONFIG.maxSpeed * 0.9);
    expect(f.controller.surface.phase).not.toBe('landed');
  });

  it('accelerates against drag at low altitude without switching limits', () => {
    const f = fixture(500);
    // The test route follows the open southern approach below Western Ridge.
    f.controller.relocate(f.point, tangentFrame(f.up, Math.PI));
    expect(planetaryTelemetry(f.controller).density).toBeGreaterThan(0.5);
    for (let i = 0; i < 25 * 120; i++)
      f.controller.step({ ...createFlightInput(), throttleAdjust: 1 }, 1 / 120);
    expect(f.controller.speed).toBeGreaterThan(350);
    expect(f.controller.speed).toBeLessThan(1000);
    expect(f.controller.getTelemetry().sublightLimit).toBe(f.controller.travelMaxSpeed);
  });

  it('can change heading near the surface at full Sublight cruise', () => {
    const f = fixture(500);
    const start = tangentFrame(f.up);
    const orientation = new Quaternion();
    f.controller.relocate(f.point, start, SUBLIGHT_CONFIG.maxSpeed);
    expect(planetaryTelemetry(f.controller).density).toBeGreaterThan(0.5);
    const input = { ...createFlightInput(), yaw: 1, throttleAdjust: 0 };
    for (let tick = 0; tick < 120; tick++) f.controller.step(input, 1 / 120);
    f.controller.copyTransform(new Vector3(), orientation);
    const yaw = (start.angleTo(orientation) * 180) / Math.PI;
    expect(yaw).toBeGreaterThan(6);
    expect(yaw).toBeLessThan(25);
  });
});

describe('stabilization and speed modes', () => {
  it.each([
    ['combat', FUEL_CONFIG.combatBurn],
    ['travel', FUEL_CONFIG.sublightBurn],
  ] as const)('charges %s surface jets proportionally and coasts for free', (mode, normalBurn) => {
    const { controller, up } = fixture(30000);
    controller.setFlightMode(mode);
    const liftAndStrafe = { ...createFlightInput(), lift: 0.3, strafe: -0.4 };
    const dt = 1 / 120;
    for (let tick = 0; tick < 120; tick++) controller.step(liftAndStrafe, dt);
    expect(controller.travelMode).toBe('surface');
    expect(controller.copyVelocity(new Vector3()).dot(up)).toBeGreaterThan(50);
    const fuel = controller.getTelemetry().fuel;
    expect(fuel).toBeCloseTo(1 - 0.5 * normalBurn, 8);
    for (let tick = 0; tick < 120; tick++) controller.step(createFlightInput(), dt);
    expect(controller.travelMode).toBe('surface');
    expect(controller.getTelemetry().fuel).toBe(fuel);
  });

  it('limits the final surface jet impulse to the fuel remaining in the tick', () => {
    const { controller, up } = fixture(30000);
    const full = fixture(30000).controller;
    const dt = 1 / 120;
    controller.restore({ ...controller.snapshot(), fuel: 0.25 * FUEL_CONFIG.sublightBurn * dt });
    const input = { ...createFlightInput(), lift: 1 };
    controller.step(input, dt);
    full.step(input, dt);
    expect(controller.getTelemetry().fuel).toBe(0);
    const climb = controller.copyVelocity(new Vector3()).dot(up);
    expect(climb).toBeLessThan(full.copyVelocity(new Vector3()).dot(up));
    controller.step(input, dt);
    expect(controller.travelMode).toBe('transit');
    expect(controller.copyVelocity(new Vector3()).dot(up)).toBeLessThan(climb);
  });

  it.each([-1, 1])(
    'retains %s radial travel after V/R release across low-level damping changes',
    (lift) => {
      const f = fixture(30000);
      for (let i = 0; i < 1020; i++) f.controller.step({ ...createFlightInput(), lift }, 1 / 120);
      expect(f.controller.travelMode).toBe('surface');
      for (const assisted of [false, true]) {
        f.controller.setAssistance(assisted);
        for (let i = 0; i < 240; i++) f.controller.step(createFlightInput(), 1 / 120);
        expect(f.controller.copyVelocity(new Vector3()).dot(f.up) * lift).toBeGreaterThan(750);
        expect(f.controller.travelMode).toBe('surface');
      }
    },
  );
  it.each([true, false])(
    'keeps the altitude-based descent profile with stabilization %s',
    (stabilized) => {
      // Isolate the descent governor. An unassisted ship drifts in a crosswind.
      const f = fixture(12000, true);
      f.controller.setAssistance(stabilized);
      // Start over the pad with zero ground speed. Advance the rotating pad too.
      const surface = new PlanetaryEnvironment(f.world).sample(f.point, new SurfaceSample());
      f.controller.resolveMotion(f.point, surface.velocity);
      for (let i = 0; i < 1020; i++) {
        f.world.update((i + 1) / 120);
        f.controller.step({ ...createFlightInput(), lift: -1 }, 1 / 120);
      }
      expect(f.controller.speed).toBeGreaterThan(700);
      let time = 0,
        impact = 0;
      while (time < 90 && f.controller.surface.phase !== 'landed') {
        f.world.update(1020 / 120 + time + 1 / 120);
        f.controller.step(createFlightInput(), 1 / 120);
        impact = Math.max(impact, f.controller.impactSpeed);
        time += 1 / 120;
      }
      expect(f.controller.surface.phase).toBe('landed');
      expect(impact).toBe(0);
      expect(f.controller.travelMode).toBe('normal');
    },
  );
  it('retains full cruise speed when stabilization is toggled', () => {
    const f = fixture(30000);
    f.controller.relocate(f.point, tangentFrame(f.up), SUBLIGHT_CONFIG.maxSpeed);
    for (const stabilized of [false, true]) {
      f.controller.setAssistance(stabilized);
      for (let i = 0; i < 240; i++)
        f.controller.step({ ...createFlightInput(), throttleAdjust: 0 }, 1 / 120);
      expect(f.controller.speed).toBeCloseTo(SUBLIGHT_CONFIG.maxSpeed, 0);
      expect(f.controller.travelMode).toBe('transit');
    }
  });
  it.each([{ throttle: 1 }, { brake: true, reverse: true }])(
    'leaves coasting only on an explicit forward/brake command %j',
    (control) => {
      const f = fixture(30000);
      for (let i = 0; i < 900; i++)
        f.controller.step({ ...createFlightInput(), lift: -1 }, 1 / 120);
      const speed = f.controller.speed;
      f.controller.step({ ...createFlightInput(), ...control }, 1 / 120);
      expect(f.controller.travelMode).toBe('transit');
      expect(f.controller.speed).toBeGreaterThan(speed * 0.95);
      expect(f.controller.speed).toBeLessThan(speed);
    },
  );
  it('clears surface coasting on reference handoffs', () => {
    const f = fixture(61000);
    f.controller.travelMode = 'surface';
    f.controller.step(createFlightInput(), 1 / 120);
    expect(f.controller.travelMode).toBe('transit');
    f.controller.travelMode = 'surface';
    f.controller.reset();
    expect(f.controller.travelMode).toBe('transit');
    f.controller.travelMode = 'surface';
    f.controller.relocate(f.point, tangentFrame(f.up));
    expect(f.controller.travelMode).toBe('transit');
  });
  it('restores the selected mode before delayed prediction replays released controls', () => {
    const a = fixture(30000),
      b = fixture(30000),
      prediction = new Prediction(b.controller);
    const delayed: { state: ReturnType<FlightController['snapshot']>; ack: number }[] = [];
    for (let seq = 1; seq <= 180; seq++) {
      const command = {
        ...neutralInput(seq),
        paused: false,
        flightMode: seq < 100 ? ('travel' as const) : ('combat' as const),
        flight: { ...createFlightInput(), lift: seq <= 90 ? -1 : 0 },
      };
      predict(a.controller, command, 30);
      prediction.apply(command);
      delayed.push({ state: a.controller.snapshot(), ack: seq });
      if (delayed.length > 4) {
        const snapshot = delayed.shift();
        if (snapshot) prediction.reconcile(snapshot.state, snapshot.ack);
      }
    }
    prediction.reconcile(a.controller.snapshot(), 180);
    expect(b.controller.snapshot()).toEqual(a.controller.snapshot());
    expect(b.controller.travelMode).toBe('surface');
    predict(b.controller, { ...neutralInput(181), paused: true }, 30);
    expect(b.controller.travelMode).toBe('surface');
    expect(b.controller.speed).toBeGreaterThan(250);
  });
});

describe('planet-relative descent', () => {
  it('shows finite profile-based ETA only while descending and warns before an unsafe approach', () => {
    const f = fixture(20000);
    expect(descentEta(20000, 0, PLANETARY_FLIGHT_CONFIG)).toBeNull();
    expect(descentEta(Infinity, 100, PLANETARY_FLIGHT_CONFIG)).toBeNull();
    expect(descentEta(20000, 900, PLANETARY_FLIGHT_CONFIG)).toBeGreaterThan(20);
    expect(descentEta(20000, 900, PLANETARY_FLIGHT_CONFIG)).toBeLessThan(80);
    const high = planetaryTelemetry(f.controller);
    expect(high.descentEta).toBeNull();
    f.controller.resolveMotion(f.point, f.up.clone().multiplyScalar(-700));
    expect(planetaryTelemetry(f.controller).brakeNow).toBe(false);
    const low = fixture(100);
    low.controller.resolveMotion(low.point, low.up.clone().multiplyScalar(-300));
    const warning = planetaryTelemetry(low.controller);
    expect(warning.brakeNow).toBe(true);
    expect(warning.brakingDistance).toBeGreaterThan(warning.altitude);
    expect(warning.approachStage).toBe('FINAL APPROACH');
  });
  it('responds to manual descent and settles safely at contact', () => {
    const f = fixture(120);
    for (let i = 0; i < 120; i++) f.controller.step({ ...createFlightInput(), lift: -1 }, 1 / 120);
    expect(-f.controller.copyVelocity(new Vector3()).dot(f.up)).toBeGreaterThan(40);
    let seconds = 1;
    while (seconds < 20 && f.controller.surface.phase !== 'landed') {
      f.controller.step({ ...createFlightInput(), lift: -1 }, 1 / 120);
      seconds += 1 / 120;
    }
    expect(f.controller.surface.phase).toBe('landed');
    expect(f.controller.impactSpeed).toBe(0);
    expect(seconds).toBeLessThan(15);
  });
  it('changes continuously from entry speeds to safe touchdown speed', () => {
    const limit = (h: number) => descentSpeedLimit(h, PLANETARY_FLIGHT_CONFIG);
    expect(limit(22000)).toBe(800);
    expect(limit(100)).toBe(60);
    expect(limit(100.001) - limit(100)).toBeLessThan(0.01);
    expect(limit(4)).toBe(2.2);
    expect(limit(4.001) - limit(3.999)).toBeLessThan(0.01);
    expect(limit(1)).toBeLessThan(limit(4));
    expect(limit(0)).toBeCloseTo(0.32);
    expect(limit(5)).toBeLessThan(limit(20));
  });
  it('uses the planet up direction for V and R even when the nose is tilted', () => {
    for (const lift of [-1, 1]) {
      const f = fixture(20000);
      f.controller.relocate(f.point, new Quaternion());
      for (let i = 0; i < 600; i++) f.controller.step({ ...createFlightInput(), lift }, 1 / 120);
      const velocity = f.controller.copyVelocity(new Vector3());
      expect(velocity.dot(f.up) * lift).toBeGreaterThan(450);
      expect(planetaryTelemetry(f.controller).groundSpeed).toBeLessThan(1);
    }
  });
});
