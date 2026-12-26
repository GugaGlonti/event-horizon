import { describe, expect, it } from 'vitest';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt } from '@/engine/planetary/environment';
import { stationPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import {
  adaptExposure,
  sampleStarlight,
  stellarUniforms,
} from '@/features/planets/rendering/stellarLighting';

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing Solara fixture');
  return value;
}
const system = required(SYSTEMS.find((s) => s.id === 'solara'));
const body = required(system.bodies.find((b) => b.id === 'pelagos'));
const city = required(body.settlements?.find((c) => c.name === 'Port Helios'));
const station = required(system.stations?.find((s) => s.id === `${city.id}-spaceport`));

describe('Pelagos night flight', () => {
  it('moves the port with its daylight cycle and reports the actual ground velocity', () => {
    const world = new SystemRuntime(system);
    const up = surfaceDirection(city.latitude, city.longitude);
    const day = daylightAt(world, body, up);
    const start = stationPose(world, station);
    expect(day).toBeGreaterThan(0.1);
    world.update(38000);
    expect(daylightAt(world, body, up)).toBeLessThan(-0.2);
    const night = stationPose(world, station);
    expect(night.velocity.length()).toBeGreaterThan(1);
    world.update(38000.01);
    const velocity = stationPose(world, station).position.sub(night.position).multiplyScalar(100);
    expect(velocity.distanceTo(night.velocity)).toBeLessThan(0.001);
    world.update((Math.PI * 2) / body.rotation.speed);
    expect(daylightAt(world, body, up)).toBeCloseTo(day);
    expect(stationPose(world, station).position.distanceTo(start.position)).toBeLessThan(0.001);
  });
  it('distinguishes a lit moon from one between the planet and star', () => {
    const world = new SystemRuntime(system);
    const star = required(system.bodies.find((b) => b.kind === 'star'));
    const u = stellarUniforms(star);
    const center = required(world.positions.get(body.id));
    const moon = required(world.positions.get('lyra'));
    const toward = required(world.positions.get(star.id)).clone().sub(center).normalize();
    moon.copy(center).addScaledVector(toward, -700000);
    sampleStarlight(world, star, center, body, u);
    expect(u.uBounce.value.w).toBeGreaterThan(0);
    expect(u.uBounce.value.w).toBeLessThanOrEqual(0.29);
    moon.copy(center).addScaledVector(toward, 700000);
    sampleStarlight(world, star, center, body, u);
    expect(u.uBounce.value.w).toBeCloseTo(0);
    expect(u.uOcculter.value.w).toBeGreaterThan(0);
  });
  it('puts a ship in planet shadow while still allowing light from a visible moon', () => {
    const world = new SystemRuntime(system);
    const star = required(system.bodies.find((b) => b.kind === 'star'));
    const u = stellarUniforms(star);
    const center = required(world.positions.get(body.id));
    const axis = required(world.positions.get(star.id)).clone().sub(center).normalize();
    const moon = required(world.positions.get('lyra'));
    moon.copy(center).addScaledVector(axis, -600000);
    const ship = center.clone().addScaledVector(axis, -body.radius - 100);
    sampleStarlight(world, star, ship, null, u, body);
    expect(u.uLightData.value.z).toBeCloseTo(1);
    expect(u.uLightData.value.x).toBeCloseTo(0);
    expect(u.uBounce.value.w).toBeGreaterThan(0);
    ship.copy(center).addScaledVector(axis, body.radius + 100);
    sampleStarlight(world, star, ship, null, u, body);
    expect(u.uLightData.value.z).toBeCloseTo(0);
    expect(u.uLightData.value.x).toBeGreaterThan(0);
  });
  it('adapts continuously and recovers from dark to bright more quickly', () => {
    expect(adaptExposure(1, 1, 0)).toBe(1);
    expect(adaptExposure(1, 1, 100)).toBeCloseTo(1.32);
    expect(adaptExposure(adaptExposure(1, 1, 0.25), 1, 0.25)).toBeCloseTo(
      adaptExposure(1, 1, 0.5),
      8,
    );
    expect(1.32 - adaptExposure(1.32, 0, 0.5)).toBeGreaterThan(adaptExposure(1, 1, 0.5) - 1);
  });
});
