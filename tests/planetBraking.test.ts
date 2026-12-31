import { describe, expect, it } from 'vitest';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { forecastCollision } from '@/engine/simulation/collisionForecast';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { planetBraking } from '@/engine/simulation/planetBraking';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const solara = SYSTEMS.find((system) => system.id === 'solara');
if (!solara) throw Error('Missing Solara');
const world = new SystemRuntime(solara, 30);
const environment = new PlanetaryEnvironment(world);
const speed = 100_000;
const velocity = new Vector3(-speed, 0, 0);
const kestrel = new FlightController(PLAYER_SHIP.flight);
kestrel.relocate(new Vector3(), new Quaternion(), speed, 'travel');
const stop = kestrel.getTelemetry().brakingDistance;

function forecast(position: Vector3, motion = velocity, id = 'pelagos') {
  return planetBraking(environment, id, position, motion, PLAYER_SHIP.radius, stop);
}

function above(id: string, distance: number) {
  const center = world.positions.get(id);
  const body = world.definition.bodies.find((b) => b.id === id);
  if (!center || !body) throw Error('Missing test planet');
  return center.clone().add(new Vector3(body.radius + distance, 0, 0));
}

describe('Manual planet braking guidance', () => {
  it('matches a full stop from cruise and halfway through braking without changing motion', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const input = { ...createFlightInput(), brake: true };
    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    const before = ship.snapshot();
    expect(stop).toBeCloseTo(601636, -1);
    expect(ship.getTelemetry().brakingDistance).toBe(stop);
    expect(ship.snapshot()).toEqual(before);
    for (let i = 0; i < 10 / dt; i++) ship.step(input, dt);
    const mid = ship.getTelemetry();
    for (let i = 0; i < 20 / dt && ship.speed; i++) ship.step(input, dt);
    expect(ship.speed).toBe(0);
    expect(ship.getTelemetry().distance).toBeCloseTo(stop, 1);
    expect(mid.distance + mid.brakingDistance).toBeCloseTo(stop, 1);
  });

  it('counts down to brake onset before the short collision horizon and detects overshoot', () => {
    for (const seconds of [40, 5, 2, -1]) {
      const p = above('cairn', stop + speed * seconds);
      const cue = forecast(p, velocity, 'cairn');
      expect(cue?.path).toBe('approach');
      expect(cue?.brakeIn).toBeCloseTo(seconds, 1);
      expect(cue?.surfaceDistance).toBeCloseTo(stop + speed * seconds, -4);
    }
    const p = above('aureole', stop + speed);
    expect(forecast(p, velocity, 'aureole')?.brakeIn).toBeCloseTo(1, 3);
    expect(forecast(p, velocity, 'pelagos-survey')).toBeNull();
    expect(forecast(p, velocity, 'solara-star')).toBeNull();
  });

  it('distinguishes a close miss inside the terrain bounds from a grazing collision', () => {
    const center = world.positions.get('pelagos');
    if (!center) throw Error('Missing Pelagos');
    const p = above('pelagos', 500).sub(center);
    p.set(700000, p.x, 0).add(center);
    const collision = () => forecastCollision(p, velocity, PLAYER_SHIP.radius, environment, []);
    expect(collision().warning).toBeNull();
    expect(forecast(p)).toMatchObject({ path: 'flyby', brakeIn: null });
    p.y -= 400;
    const cue = forecast(p);
    expect(collision().warning?.bodyId).toBe('pelagos');
    expect(collision().warning?.seconds).toBeCloseTo((cue?.brakeIn ?? 0) + stop / speed, 2);
    expect(cue?.brakeIn).toBeGreaterThan(0.7);
    expect(cue?.brakeIn).toBeLessThan(1);
    expect(cue?.surfaceDistance).toBeLessThan(stop);
    expect(cue?.contactDistance).toBeGreaterThan(stop);
    expect(cue?.contactDistance).toBeCloseTo((collision().warning?.seconds ?? 0) * speed, -1);
    expect(forecast(p, velocity.clone().multiplyScalar(-1))).toMatchObject({
      path: 'receding',
      brakeIn: null,
    });
    expect(forecast(p, new Vector3())).toMatchObject({ path: 'stationary', brakeIn: null });
  });

  it('keeps the authored 100 km/s Pelagos flyby quiet through closest approach and departure', () => {
    const start = resolveRealm('flight-range', true)?.scenarios.find(
      (s) => s.id === 'solara-approach',
    );
    if (!start) throw Error('Missing flyby');
    const pose = scenarioPose(world, start.location);
    const p = new Vector3().fromArray(pose.position);
    const v = new Vector3(0, 0, -speed).applyQuaternion(
      new Quaternion().fromArray(pose.orientation),
    );
    expect(forecast(p, v)?.path).toBe('flyby');
    for (let i = 0; i < 240; i++) {
      expect(forecast(p, v)?.brakeIn).toBeNull();
      expect(forecast(p, v)?.contactDistance).toBeNull();
      p.addScaledVector(v, 0.1);
    }
    expect(forecast(p, v)?.path).toBe('receding');
    expect(world.time).toBe(30);
  });
});
