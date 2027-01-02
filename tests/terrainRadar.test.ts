import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { factoryPayload, flightRangeShip } from '@/engine/realms/realmWorlds';
import {
  forecastCollision,
  sameHazard,
  terrainProfile,
} from '@/engine/simulation/collisionForecast';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { ManeuverForecast, maneuverPointAt } from '@/engine/simulation/ManeuverForecast';
import { ManeuverClearance } from '@/engine/simulation/maneuverClearance';
import { planetBraking } from '@/engine/simulation/planetBraking';
import { scanTerrain } from '@/engine/simulation/terrainRadar';
import { heliosStation } from '@/engine/stations/helios';
import { stationPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { rimeRidge } from '../scripts/planetaryFixtures';

function ridge({
  altitude = rimeRidge.altitude,
  speed = rimeRidge.speed,
  heading = rimeRidge.heading,
  loaded = false,
  sideways = false,
  offset = 0,
} = {}) {
  const definition = SYSTEMS.find((s) => s.id === 'vesper');
  const body = definition?.bodies.find((b) => b.id === 'rime');
  if (!definition || !body) throw Error('Missing Rime');
  const world = new SystemRuntime(definition, 242);
  const center = world.positions.get(body.id);
  if (!center) throw Error('Missing centre');
  const env = new PlanetaryEnvironment(world);
  const up = surfaceDirection(rimeRidge.latitude, rimeRidge.longitude);
  if (offset) {
    const along = new Vector3(0, 0, -1).applyQuaternion(tangentFrame(up, heading));
    up.multiplyScalar(body.radius).addScaledVector(along, offset).normalize();
  }
  const spin = bodyRotation(body, world.time);
  const position = up
    .clone()
    .multiplyScalar(body.radius + surfaceHeight(body, up) + altitude)
    .applyQuaternion(spin)
    .add(center);
  const orientation = spin.clone().multiply(tangentFrame(up, sideways ? 0 : heading));
  const config = loaded
    ? flightRangeShip('mule', factoryPayload('mule'))
    : flightRangeShip('peregrine');
  const ship = new FlightController(config.flight, config.planetary);
  ship.environment = env;
  ship.relocate(position, orientation, sideways ? 0 : speed, 'travel');
  const sample = env.sample(position, new SurfaceSample());
  const velocity = new Vector3(0, 0, -speed)
    .applyQuaternion(spin.multiply(tangentFrame(up, heading)))
    .add(sample.velocity);
  ship.resolveMotion(position, velocity);
  const scan = () => {
    ship.copyTransform(position, orientation);
    ship.copyVelocity(velocity);
    env.sample(position, sample);
    const radar = scanTerrain(world, sample, ship, position, velocity, config.radius);
    const forecast = forecastCollision(
      position,
      velocity,
      config.radius,
      env,
      [],
      undefined,
      radar,
    );
    return { radar, forecast, clearance: sample.altitude - ship.terrainClearance(sample.normal) };
  };
  return { world, body, scan, ship, sample, position, orientation, velocity, env, config };
}

function fly(options: Parameters<typeof ridge>[0], response: 'none' | 'lift' | 'brake' = 'none') {
  const { world, scan, ship } = ridge(options);
  const input = createFlightInput();
  if (options?.sideways) input.strafe = 1;
  let minimum = Infinity,
    warnings = 0;
  for (let tick = 0; tick < 13 * 120; tick++) {
    if (tick % 12 === 0) {
      const { forecast, clearance } = scan();
      minimum = Math.min(minimum, clearance);
      if (forecast.warning) warnings++;
    }
    if (tick === 4 * 120) {
      if (response === 'lift') input.lift = 1;
      if (response === 'brake') input.throttleAdjust = -1;
    }
    ship.step(input, 1 / 120);
    if (ship.impactSpeed > 0) return { hit: tick / 120, minimum, warnings };
    world.update(world.time + 1 / 120);
  }
  return { hit: null, minimum, warnings };
}

describe('terrain radar', () => {
  it('warns beyond the eight-second centre sweep in a whiteout and allows a lift recovery', () => {
    const { ship, world, body, sample, scan } = ridge();
    const before = ship.snapshot();
    const { radar, forecast } = scan();
    expect(ship.snapshot()).toEqual(before);
    expect(world.time).toBe(242);
    expect(weatherAt(body, world.time, sample.local, 200).kind).toBe('blizzard');
    expect(radar?.closest?.clearance).toBeLessThan(-250);
    expect(forecast.warning?.seconds).toBeGreaterThan(9);
    expect(forecast.warning?.recovery?.brakeIn).toBeGreaterThan(8);
    expect(forecast.warning?.bodyId).toBe('rime');
    const coast = fly({});
    expect(coast.hit).toBeGreaterThan(9);
    expect(coast.hit).toBeLessThan(10);
    const climb = fly({}, 'lift');
    expect(climb.hit).toBeNull();
    expect(climb.minimum).toBeGreaterThan(160);
    expect(climb.warnings).toBeLessThan(48);
  });
  it('tracks a sideways drift into the cliff and rejects an expired scan', () => {
    const { world, position, velocity, env, config, scan } = ridge({ sideways: true });
    const { radar, forecast } = scan();
    expect(forecast.warning?.seconds).toBeCloseTo(9.2, 1);
    expect(radar?.speed).toBeCloseTo(185);
    world.update(world.time + 1);
    expect(
      forecastCollision(position, velocity, config.radius, env, [], null, radar).warning,
    ).toBeNull();
  });
  it('warns during a sustained lateral strafe into the near face', () => {
    const options = { altitude: 65, speed: 85, sideways: true, offset: 1900 };
    const initial = ridge(options).scan();
    expect(initial.forecast.warning?.seconds).toBeCloseTo(1.39, 1);
    expect(initial.radar?.closest?.clearance).toBeLessThan(-120);
    const drift = fly(options);
    expect(drift.hit).toBeCloseTo(1.28, 1);
    expect(drift.warnings).toBeGreaterThan(10);
  });
  it('budgets more braking distance for a full Mule and allows a stop before impact', () => {
    const loaded = ridge({ loaded: true }).scan();
    const light = ridge().scan();
    expect(loaded.radar?.stopDistance).toBeGreaterThan(light.radar?.stopDistance ?? Infinity);
    expect(loaded.forecast.warning?.recovery?.brakeIn).toBeLessThan(8);
    const brake = fly({ loaded: true }, 'brake');
    expect(brake.hit).toBeNull();
    expect(brake.minimum).toBeGreaterThan(130);
    expect(brake.warnings).toBeLessThan(72);
  });
  it.each([
    { altitude: 700, minimum: 200 },
    { heading: Math.PI / 2, minimum: 190 },
    { altitude: 1350, speed: 850, minimum: 850 },
  ])('keeps clear passes quiet with $minimum m to spare', (options) => {
    const run = fly(options);
    expect(run.warnings).toBe(0);
    expect(run.minimum).toBeGreaterThan(options.minimum);
    expect(run.hit).toBeNull();
  });
  it('bounds the query and distinguishes missing terrain from zero motion', () => {
    const { world, position, velocity, ship, sample, scan } = ridge({ speed: 10000 });
    const { radar } = scan();
    expect(radar?.coverage).toBe('limited');
    expect(radar?.returns.length).toBeLessThanOrEqual(49);
    expect(radar?.returns.at(-1)?.distance).toBeCloseTo(6000);
    expect(scanTerrain(world, sample, ship, position, sample.velocity, 5)?.coverage).toBe(
      'stationary',
    );
    sample.body = world.definition.bodies.find((b) => !b.terrain) ?? null;
    expect(scanTerrain(world, sample, ship, position, velocity, 5)?.coverage).toBe('unknown');
  });
  it('ranks a surface facility ahead of later terrain and keeps a nearer ship first', () => {
    const definition = SYSTEMS.find((s) => s.id === 'solara');
    const station = definition?.stations?.find((s) => s.id === heliosStation);
    if (!definition || !station) throw Error('Missing Port Helios');
    const tower = station.boxes.reduce((a, b) =>
      a.center[1] + a.size[1] / 2 > b.center[1] + b.size[1] / 2 ? a : b,
    );
    const world = new SystemRuntime(definition, 500);
    const env = new PlanetaryEnvironment(world);
    const pose = stationPose(world, station);
    const up = new Vector3(0, 1, 0).applyQuaternion(pose.orientation);
    const position = new Vector3()
      .fromArray(tower.center)
      .applyQuaternion(pose.orientation)
      .add(pose.position)
      .addScaledVector(up, tower.size[1] / 2 + 105);
    const sample = env.sample(position, new SurfaceSample());
    const velocity = sample.velocity.clone().addScaledVector(up, -10);
    const ship = new FlightController(flightRangeShip('peregrine').flight);
    ship.relocate(position, pose.orientation);
    const radar = scanTerrain(world, sample, ship, position, velocity, 5);
    const obstacle = forecastCollision(position, velocity, 5, env, [], null, radar);
    expect(obstacle.hazard?.kind).toBe('station');
    expect(obstacle.warning?.seconds).toBeGreaterThan(8);
    expect(obstacle.warning?.recovery?.distance).toBeCloseTo(100, 0);
    const profile = terrainProfile(radar, obstacle);
    expect(profile?.impact?.distance).toBe(obstacle.warning?.recovery?.distance);
    expect(profile?.stopDistance).toBe(obstacle.warning?.recovery?.stopDistance);
    const traffic = forecastCollision(
      position,
      velocity,
      5,
      env,
      [
        {
          kind: 'ship',
          id: 'ship',
          name: 'Courier',
          radius: 5,
          position: position.clone().addScaledVector(up, -30),
          velocity: sample.velocity,
        },
      ],
      null,
      radar,
    );
    expect(traffic.warning).toMatchObject({ name: 'Courier', seconds: expect.closeTo(2, 3) });
    expect(terrainProfile(radar, traffic)).toMatchObject({
      impact: null,
      stopDistance: profile?.stopDistance,
    });
  });
  it('agrees with the future height under a straight pass over orbiting, tilted Lyra', () => {
    const definition = SYSTEMS.find((s) => s.id === 'solara');
    const body = definition?.bodies.find((b) => b.id === 'lyra');
    if (!definition || !body) throw Error('Missing Lyra');
    const world = new SystemRuntime(definition, 7230);
    const center = world.positions.get(body.id);
    if (!center) throw Error('Missing centre');
    const env = new PlanetaryEnvironment(world);
    const up = surfaceDirection(0.23, -0.91).applyQuaternion(bodyRotation(body, world.time));
    const position = center.clone().addScaledVector(up, body.radius + 3200);
    const ship = new FlightController(flightRangeShip('peregrine').flight);
    ship.relocate(position, tangentFrame(up));
    const initial = env.sample(position, new SurfaceSample());
    const velocity = new Vector3(150, 0, -10)
      .applyQuaternion(tangentFrame(up))
      .add(initial.velocity);
    const radar = scanTerrain(world, initial, ship, position, velocity, 0);
    const end = env.sample(
      position.clone().addScaledVector(velocity, 12),
      new SurfaceSample(),
      world.time + 12,
    );
    expect(radar?.returns.at(-1)?.clearance).toBeCloseTo(
      end.altitude - ship.terrainClearance(initial.normal),
      5,
    );
    expect(world.time).toBe(7230);
  });
  it('uses the same fitted hull for the profile, sweep, maneuver and selected planet', () => {
    const definition = SYSTEMS.find((s) => s.id === 'solara');
    const body = definition?.bodies.find((b) => b.id === 'pelagos');
    const zone = body?.landingZones?.[0];
    if (!definition || !body || !zone) throw Error('Missing Pelagos');
    const world = new SystemRuntime(definition);
    const center = world.positions.get(body.id);
    if (!center) throw Error('Missing centre');
    const env = new PlanetaryEnvironment(world);
    for (const liquid of [true, false]) {
      const up = liquid
        ? surfaceDirection(0.0259, 2.2764)
        : surfaceDirection(zone.latitude, zone.longitude);
      const position = center
        .clone()
        .addScaledVector(up, body.radius + surfaceHeight(body, up) + 12);
      const ship = new FlightController(flightRangeShip('peregrine').flight);
      const sample = env.sample(position, new SurfaceSample());
      expect(sample.liquid).toBe(liquid);
      const velocity = sample.velocity.clone().addScaledVector(up, -2);
      for (const bank of [0, Math.PI / 4]) {
        ship.relocate(
          position,
          tangentFrame(up).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), bank)),
        );
        const approach = ship.terrainApproach(sample.normal);
        const radar = scanTerrain(world, sample, ship, position, velocity, 5);
        const forecast = forecastCollision(position, velocity, 5, env, [], null, radar);
        const sweep = forecastCollision(position, velocity, 5, env, [], null, null, approach);
        const at = (seconds: number) => position.clone().addScaledVector(velocity, seconds);
        const points = Array.from({ length: 65 }, (_, index) => ({
          position: at(index / 8),
          seconds: index / 8,
          approach,
        }));
        const path = new ManeuverClearance(env, 5, [], 8).scan(points);
        // Trace the very same straight course at physics cadence, without gravity or thrust.
        let contact = Infinity;
        for (let tick = 0; tick < 8 * 120; tick++) {
          const fraction = env.trace(
            at(tick / 120),
            at((tick + 1) / 120),
            approach.hull,
            tick / 120,
          );
          if (fraction !== null) {
            contact = (tick + fraction) / 120;
            break;
          }
        }
        expect(contact).toBeLessThan(8);
        if (!liquid && !bank) {
          expect(radar?.impact).toBeNull();
          expect(forecast.warning).toBeNull();
          expect(sweep.warning).toBeNull();
          expect(path.obstruction).toBeNull();
          continue;
        }
        const warning = forecast.warning;
        if (!warning || !radar?.impact || !path.obstruction || !sweep.warning)
          throw Error('Missing contact');
        expect(radar.impact.water).toBe(liquid);
        expect(warning.name).toBe(liquid ? 'Pelagos water' : 'Pelagos terrain');
        expect(sameHazard(forecast.hazard, path.obstruction)).toBe(true);
        for (const time of [
          radar.impact.seconds,
          warning.seconds,
          sweep.warning.seconds,
          path.obstruction.seconds,
        ])
          expect(Math.abs(time - contact)).toBeLessThan(0.02);
        const selected = planetBraking(env, body.id, position, velocity, 5, 100, approach, warning);
        expect(selected?.brakeIn).toBe(warning.recovery?.brakeIn);
        expect(selected?.stopDistance).toBe(radar.stopDistance);
        expect(selected?.contactDistance).toBe(warning.recovery?.distance);
        expect(selected?.contactSeconds).toBe(warning.seconds);
      }
    }
  });

  it('withdraws a climb into traffic and gives a nearer ship priority over the ridge', () => {
    const { scan, position, velocity, env, ship, config } = ridge({ offset: 700 });
    const { radar, forecast } = scan();
    const search = new ManeuverForecast(ship);
    const clear = search.update(forecast, createFlightInput(), env, [], config.radius, 0.1);
    expect(clear?.action).toBe('climb');
    if (!clear) throw Error('Missing lift path');
    const traffic = {
      id: 'crossing',
      kind: 'ship' as const,
      name: 'Courier',
      radius: 8,
      position: maneuverPointAt(clear.best.points, 1.5, new Vector3()),
      velocity: new Vector3(),
    };
    const blocked = forecastCollision(
      position,
      velocity,
      config.radius,
      env,
      [traffic],
      forecast.hazard,
      radar,
    );
    expect(blocked.hazard?.kind).toBe('terrain');
    expect(
      search.update(blocked, createFlightInput(), env, [traffic], config.radius, 0.1)?.action,
    ).not.toBe('climb');
    traffic.position.copy(position).addScaledVector(velocity, 1.5);
    const inbound = forecastCollision(
      position,
      velocity,
      config.radius,
      env,
      [traffic],
      blocked.hazard,
      radar,
    );
    expect(inbound.hazard?.id).toBe('crossing');
    expect(terrainProfile(radar, inbound)?.impact).toBeNull();
    expect(terrainProfile(radar, inbound)?.closest).toBe(radar?.closest);
    expect(
      planetBraking(
        env,
        'rime',
        position,
        velocity,
        config.radius,
        100,
        radar?.approach,
        inbound.warning,
      ),
    ).toBeNull();
    const resumed = forecastCollision(
      position,
      velocity,
      config.radius,
      env,
      [],
      inbound.hazard,
      radar,
    );
    expect(terrainProfile(radar, resumed)?.impact?.distance).toBe(
      forecast.warning?.recovery?.distance,
    );
    expect(sameHazard(forecast.hazard, resumed.hazard)).toBe(true);
  });
});
