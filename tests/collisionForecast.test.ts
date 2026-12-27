import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { type CollisionContact, forecastCollision } from '@/engine/simulation/collisionForecast';
import { stationPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

function fixture() {
  const definition = SYSTEMS[0];
  if (!definition) throw new Error('Solara');
  const world = new SystemRuntime(definition);
  return { world, environment: new PlanetaryEnvironment(world) };
}

describe('collision forecast', () => {
  it('uses relative velocity and returns the first inbound contact, even from standstill', () => {
    const { environment } = fixture();
    const position = new Vector3(12_000_000, 10_000_000, 12_000_000);
    const velocity = new Vector3();
    const contact = (name: string, distance: number, x: number, offset = 0): CollisionContact => ({
      id: name,
      kind: 'ship',
      name,
      radius: 5,
      position: position.clone().add(new Vector3(distance, offset, 0)),
      velocity: new Vector3(x, 0, 0),
    });
    const farther = contact('Farther', 650, -100);
    const inbound = contact('Inbound', 410, -100);
    const nearMiss = contact('Near miss', 110, -100, 11);
    const receding = contact('Receding', 110, 100);
    const steady = contact('Steady', 110, 0);
    const tooFar = contact('Out of range', 1000, -100);
    expect(
      forecastCollision(position, velocity, 5, environment, [farther, nearMiss, inbound]).warning,
    ).toEqual({
      name: inbound.name,
      seconds: 4,
    });
    const clear = forecastCollision(position, velocity, 5, environment, [
      nearMiss,
      receding,
      steady,
      tooFar,
    ]);
    expect(clear.warning).toBeNull();
    expect(clear.traffic.map(({ id }) => id)).toEqual([nearMiss.id]);
  });

  it('uses the celestial sphere when a body has no terrain', () => {
    const { world, environment } = fixture();
    const star = world.definition.bodies.find((body) => body.kind === 'star');
    const center = star && world.positions.get(star.id);
    if (!star || !center) throw new Error('Solara star');
    const position = center.clone().add(new Vector3(0, star.radius + 1005, 0));
    expect(
      forecastCollision(position, new Vector3(0, -500, 0), 5, environment, []).warning,
    ).toEqual({
      name: star.name,
      seconds: 2,
    });
  });

  it('keeps the same hazard during a narrow evasion and clears it with enough room', () => {
    const { environment } = fixture();
    const position = new Vector3(12_000_000, 10_000_000, 12_000_000);
    const asteroid: CollisionContact = {
      id: 'asteroid-1',
      kind: 'asteroid',
      name: 'Asteroid',
      position: position.clone().add(new Vector3(0, 0, -500)),
      velocity: new Vector3(),
      radius: 20,
    };
    const forecast = (sideways: number, tracked?: ReturnType<typeof forecastCollision>['hazard']) =>
      forecastCollision(
        position,
        new Vector3(sideways, 0, -100),
        5,
        environment,
        [asteroid],
        tracked,
      );
    const inbound = forecast(0);
    expect(inbound.warning).toEqual({ name: asteroid.name, seconds: 4.75 });
    expect(inbound.hazard?.id).toBe(asteroid.id);
    expect(forecast(5.3).hazard).toBeNull();
    const evading = forecast(5.3, inbound.hazard);
    expect(evading.warning).toBeNull();
    expect(evading.hazard).toEqual(inbound.hazard);
    expect(forecast(0, evading.hazard).warning).toEqual(inbound.warning);
    expect(forecast(15, evading.hazard).hazard).toBeNull();
  });

  it('uses actual terrain clearance and keeps a low-speed touchdown quiet', () => {
    const { world, environment } = fixture();
    const body = world.definition.bodies.find(({ id }) => id === 'pelagos');
    const zone = body?.landingZones?.[0];
    const center = body && world.positions.get(body.id);
    if (!body || !center || !zone) throw new Error('Pelagos landing zone');
    const up = surfaceDirection(zone.latitude, zone.longitude);
    const ground = center
      .clone()
      .addScaledVector(
        up,
        body.radius + surfaceHeight(body, up) + SURFACE_FLIGHT_CONFIG.contactClearance,
      );
    const drop = forecastCollision(
      ground.clone().addScaledVector(up, 2000),
      up.clone().multiplyScalar(-1000),
      5,
      environment,
      [],
    );
    expect(drop.warning?.name).toBe('Pelagos surface');
    expect(drop.warning?.seconds).toBeCloseTo(2);
    const landing = ground.clone().addScaledVector(up, 8);
    expect(
      forecastCollision(landing, up.clone().multiplyScalar(-2), 5, environment, []).warning,
    ).toBeNull();
    expect(
      forecastCollision(landing, up.clone().multiplyScalar(100), 5, environment, []).warning,
    ).toBeNull();
    const climbing = up.clone().multiplyScalar(100);
    const evading = forecastCollision(landing, climbing, 5, environment, [], drop.hazard);
    expect(evading.warning).toBeNull();
    expect(evading.hazard).toEqual(drop.hazard);
    expect(
      forecastCollision(
        landing.clone().addScaledVector(up, 40),
        climbing,
        5,
        environment,
        [],
        evading.hazard,
      ).hazard,
    ).toBeNull();
  });

  it('detects the station hull while keeping a clear hangar approach quiet', () => {
    const { world, environment } = fixture();
    const station = world.definition.stations?.find(({ id }) => id === 'solara-orbital');
    if (!station) throw new Error('Solara Orbital');
    const { position, velocity, orientation } = stationPose(world, station);
    const approach = (
      height: number,
      climb = 0,
      tracked?: ReturnType<typeof forecastCollision>['hazard'],
    ) =>
      forecastCollision(
        new Vector3(0, height, 400).applyQuaternion(orientation).add(position),
        new Vector3(0, climb, -43.75).applyQuaternion(orientation).add(velocity),
        5,
        environment,
        [],
        tracked,
      );
    const inbound = approach(78);
    expect(inbound.warning?.name).toBe(station.name);
    expect(inbound.hazard?.id).toBe(station.id);
    // Clearing the lintel alone leaves the ship on course for the habitat rim.
    expect(approach(78, 4, inbound.hazard).warning?.name).toBe(station.name);
    const evading = approach(78, 12, inbound.hazard);
    expect(evading.warning).toBeNull();
    expect(evading.hazard).toEqual(inbound.hazard);
    expect(approach(78, 16, evading.hazard).hazard).toBeNull();
    expect(approach(-25).warning).toBeNull();
    expect(approach(-25).hazard).toBeNull();
  });

  it('ends the path at the first impact and ranks only close passes before it', () => {
    const { environment } = fixture();
    const position = new Vector3(12_000_000, 10_000_000, 12_000_000);
    const velocity = new Vector3(0, 0, -100);
    const contact = (id: string, x: number, depth: number, speed = 0): CollisionContact => ({
      id,
      name: id,
      kind: 'ship',
      radius: 5,
      position: position.clone().add(new Vector3(x, 0, -depth)),
      velocity: new Vector3(speed, 0, 0),
    });
    const pass = contact('crossing', 35, 185, -5);
    const obstacle = { ...contact('wall', 0, 410), kind: 'asteroid' } as const;
    const forecast = forecastCollision(position, velocity, 5, environment, [
      contact('wide pass', 90, 200),
      pass,
      contact('second pass', 45, 320),
      contact('behind first impact', 11, 610),
      obstacle,
    ]);
    expect(forecast.warning).toEqual({ name: 'wall', seconds: 4 });
    expect(forecast.end.distanceTo(position)).toBeCloseTo(400);
    expect(forecast.traffic.map(({ id }) => id)).toEqual(['crossing', 'second pass']);
    const crossing = forecast.traffic[0];
    expect(crossing?.seconds).toBeCloseTo(1.86, 2);
    expect(crossing?.clearance).toBeCloseTo(15.72, 1);
    const clear = forecastCollision(position, velocity, 5, environment, []);
    expect(clear.warning).toBeNull();
    expect(clear.end.distanceTo(position)).toBeCloseTo(800);
  });
});
