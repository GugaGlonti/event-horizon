import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { type CollisionContact, forecastCollision } from '@/engine/simulation/collisionForecast';
import { FLIGHT_STEP_CONFIG, KESTREL_FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { ManeuverForecast, maneuverPointAt } from '@/engine/simulation/ManeuverForecast';
import { ManeuverClearance } from '@/engine/simulation/maneuverClearance';
import { stationPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const cruise = { ...createFlightInput(), throttleAdjust: 0 };

function fixture() {
  const definition = SYSTEMS[0];
  if (!definition) throw new Error('Solara');
  const world = new SystemRuntime(definition);
  const environment = new PlanetaryEnvironment(world);
  const ship = new FlightController(KESTREL_FLIGHT_CONFIG);
  ship.environment = environment;
  const origin = new Vector3(12_000_000, 10_000_000, 12_000_000);
  ship.relocate(origin, new Quaternion(), 250, 'travel');
  const rock: CollisionContact = {
    id: 'rock',
    kind: 'asteroid',
    name: 'Asteroid',
    radius: 25,
    position: origin.clone().add(new Vector3(0, 0, -600)),
    velocity: new Vector3(),
  };
  const preview = new ManeuverForecast(ship);
  const sample = (input = cruise, contacts = [rock]) => {
    const position = new Vector3();
    ship.copyTransform(position, new Quaternion());
    const velocity = ship.copyVelocity(new Vector3());
    const forecast = forecastCollision(position, velocity, 5, environment, contacts);
    return preview.update(forecast, input, environment, contacts, 5, 0.1);
  };
  return { world, environment, ship, origin, rock, sample };
}

describe('collision maneuver guidance', () => {
  it('reserves the critical warning for when even the best turn and braking hit soon', () => {
    const { ship, origin, rock, sample } = fixture();
    ship.relocate(origin, new Quaternion(), 500, 'travel');
    const approach = (gap: number) =>
      sample(cruise, [
        {
          ...rock,
          radius: 3000,
          position: origin.clone().add(new Vector3(0, 0, -(3005 + gap))),
        },
      ]);

    // The fitted Kestrel can now clear the old 730 m case by braking into
    // the turn. Coarse integration incorrectly reported 590 m as clear too.
    const blocked = approach(590);
    expect(blocked?.critical).toBe(true);
    expect(blocked?.best.obstruction?.name).toBe(rock.name);
    expect(blocked?.action).toBeNull();

    const combined = approach(730);
    expect(combined?.critical).toBe(false);
    expect(combined?.best.obstruction).toBeNull();
    const evasion = approach(790);
    expect(evasion?.critical).toBe(false);
    expect(evasion?.best.obstruction).toBeNull();

    // Braking buys time before it has enough clearance for a brake hint.
    for (const gap of [768, 772]) {
      const maneuver = approach(gap);
      expect(maneuver?.best.obstruction?.name).toBe(rock.name);
      expect(maneuver?.action).toBeNull();
      expect(maneuver?.critical).toBe(false);
    }
    const stop = ship.getTelemetry().brakingDistance;
    expect(approach(stop + 2)?.action).toBeNull();
    expect(approach(stop + 12)?.action).toBe('brake');
  });

  it('matches a full-rate braking turn on either side of the critical gap', () => {
    const { ship, origin, rock, sample } = fixture();
    const rotation = new Quaternion();
    ship.relocate(origin, rotation, 500, 'travel');
    const obstacle = (gap: number) => ({
      ...rock,
      radius: 3000,
      position: origin.clone().add(new Vector3(0, 0, -(3005 + gap))),
    });
    const close = obstacle(590);
    const far = obstacle(730);
    const blocked = sample(cruise, [close]);
    const clear = sample(cruise, [far]);
    const position = new Vector3();
    const brake = { ...cruise, throttleAdjust: -1 };
    const turn = { ...brake, pitch: 1, lift: 1 };
    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    let closeGap = Infinity;
    let farGap = Infinity;
    for (let tick = 0; tick < 4 / dt; tick++) {
      ship.step(tick < 0.8 / dt ? turn : brake, dt);
      ship.copyTransform(position, rotation);
      closeGap = Math.min(closeGap, position.distanceTo(close.position) - close.radius - 5);
      farGap = Math.min(farGap, position.distanceTo(far.position) - far.radius - 5);
    }
    expect(closeGap).toBeLessThan(0);
    expect(farGap).toBeGreaterThan(0);
    expect(blocked?.critical).toBe(true);
    expect(clear?.best.obstruction).toBeNull();
  });

  it('finds room to turn or brake while predicting the motion from held controls', () => {
    const { world, ship, origin, sample } = fixture();
    const state = ship.snapshot();
    const straight = sample();
    expect(straight?.held.obstruction?.name).toBe('Asteroid');
    expect(straight?.action).toBe('brake');
    expect(straight?.critical).toBe(false);
    expect(straight?.best.obstruction).toBeNull();
    expect(straight?.best.clearance).toBeGreaterThan(30);
    expect(straight?.availableCourseRate).toBeGreaterThan(1);
    expect(straight?.courseRate).toBe(0);

    const right = { ...cruise, yaw: 1 };
    const turning = sample(right);
    expect(turning?.held.obstruction).toBeNull();
    expect(turning?.held.comparisonPoint?.x).toBeGreaterThan(origin.x + 30);
    expect(turning?.held.clearance).toBeGreaterThan(10);
    expect(ship.snapshot()).toEqual(state);
    expect(world.time).toBe(0);

    // The preview moves as soon as the controls change. The measured rate follows actual velocity.
    for (let tick = 0; tick < 12; tick++) ship.step(right, FLIGHT_STEP_CONFIG.fixedStep);
    expect(sample(right)?.courseRate).toBeGreaterThan(0);
  });

  it('identifies traffic crossing the held escape path before marking it clear', () => {
    const { rock, sample } = fixture();
    const right = { ...cruise, yaw: 1 };
    const turning = sample(right);
    if (!turning) throw new Error('Expected an evasion preview');
    const crossingPoint = maneuverPointAt(turning.held.points, 1.5, new Vector3());
    const crossing: CollisionContact = {
      id: 'crossing',
      kind: 'ship',
      name: 'Crossing pilot',
      radius: 7,
      position: crossingPoint.add(new Vector3(0, 150, 0)),
      velocity: new Vector3(0, -100, 0),
    };
    const blocked = sample(right, [rock, crossing]);
    expect(blocked?.held.obstruction?.name).toBe('Crossing pilot');
    expect(blocked?.held.obstruction?.seconds).toBeLessThan(1.5);
    expect(blocked?.best.obstruction).toBeNull();
  });

  it('shows a lower turning limit when the main drive and jets have no fuel', () => {
    const { ship, origin, sample } = fixture();
    const turn = { ...cruise, yaw: 1, strafe: 1 };
    const powered = sample(turn);
    ship.restore({ ...ship.snapshot(), fuel: 0 });
    const coasting = sample(turn);
    expect(coasting?.availableCourseRate).toBeCloseTo(0);
    expect(coasting?.held.comparisonPoint?.x).toBeCloseTo(origin.x);
    expect(powered?.availableCourseRate).toBeGreaterThan(0);
  });

  it('uses the moving station hull across successive pieces of a curved path', () => {
    const { world, environment } = fixture();
    const station = world.definition.stations?.find(({ id }) => id === 'solara-orbital');
    if (!station) throw new Error('Solara Orbital');
    const { position, orientation, velocity } = stationPose(world, station);
    const scan = (middleY: number) => {
      const points = [
        new Vector3(0, 78, 400),
        new Vector3(0, middleY, 280),
        new Vector3(0, middleY, 82),
      ].map((point, index) => ({
        position: point
          .applyQuaternion(orientation)
          .add(position)
          .addScaledVector(velocity, index * 2),
        seconds: index * 2,
      }));
      return new ManeuverClearance(environment, 5, [], 4).scan(points);
    };
    expect(scan(78).obstruction?.name).toBe(station.name);
    // The round opening clears the centreline, with a solid upper shoulder.
    expect(scan(100).obstruction?.name).toBe(station.name);
    expect(scan(0).obstruction).toBeNull();
    const above = scan(161);
    expect(above.obstruction).toBeNull();
    expect(above.clearance).toBeGreaterThan(8);
  });
});
