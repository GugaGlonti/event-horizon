import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { forecastCollision } from '@/engine/simulation/collisionForecast';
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
    const contact = (name: string, distance: number, x: number, offset = 0) => ({
      name,
      radius: 5,
      position: position.clone().add(new Vector3(distance, offset, 0)),
      velocity: new Vector3(x, 0, 0),
    });
    const farther = contact('Farther', 650, -100);
    const inbound = contact('Inbound', 410, -100);
    const nearMiss = contact('Near miss', 110, -100, 11);
    const receding = contact('Receding', 110, 100);
    const tooFar = contact('Out of range', 1000, -100);
    expect(
      forecastCollision(position, velocity, 5, environment, [farther, nearMiss, inbound]),
    ).toEqual({
      name: inbound.name,
      seconds: 4,
    });
    expect(
      forecastCollision(position, velocity, 5, environment, [nearMiss, receding, tooFar]),
    ).toBeNull();
  });

  it('uses the celestial sphere when a body has no terrain', () => {
    const { world, environment } = fixture();
    const star = world.definition.bodies.find((body) => body.kind === 'star');
    const center = star && world.positions.get(star.id);
    if (!star || !center) throw new Error('Solara star');
    const position = center.clone().add(new Vector3(0, star.radius + 1005, 0));
    expect(forecastCollision(position, new Vector3(0, -500, 0), 5, environment, [])).toEqual({
      name: star.name,
      seconds: 2,
    });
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
    expect(drop?.name).toBe('Pelagos surface');
    expect(drop?.seconds).toBeCloseTo(2);
    const landing = ground.clone().addScaledVector(up, 8);
    expect(
      forecastCollision(landing, up.clone().multiplyScalar(-2), 5, environment, []),
    ).toBeNull();
    expect(
      forecastCollision(landing, up.clone().multiplyScalar(100), 5, environment, []),
    ).toBeNull();
  });

  it('detects the station hull while keeping a clear hangar approach quiet', () => {
    const { world, environment } = fixture();
    const station = world.definition.stations?.find(({ id }) => id === 'solara-orbital');
    if (!station) throw new Error('Solara Orbital');
    const { position, velocity, orientation } = stationPose(world, station);
    const approach = (height: number) =>
      forecastCollision(
        new Vector3(0, height, 400).applyQuaternion(orientation).add(position),
        new Vector3(0, 0, -43.75).applyQuaternion(orientation).add(velocity),
        5,
        environment,
        [],
      );
    expect(approach(78)?.name).toBe(station.name);
    expect(approach(-25)).toBeNull();
  });
});
