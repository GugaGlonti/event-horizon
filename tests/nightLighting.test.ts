import { describe, expect, it } from 'vitest';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import {
  applyCityChange,
  cityOperations,
  initialCityState,
  survivingStructures,
} from '@/engine/planetary/cityState';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt } from '@/engine/planetary/environment';
import { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { stationPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import {
  cityLights,
  gridDrill,
  gridSupply,
  LIGHT_STRIDE,
  MAX_CITY_LIGHTS,
} from '@/features/planets/rendering/cityCircuits';
import { citySources, citySpill, cityUniforms } from '@/features/planets/rendering/cityGlow';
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
const layout = generateCityLayout(city);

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

describe('Port Helios power', () => {
  it('uses the intact generation capacity through destruction and repair', () => {
    let state = initialCityState(layout);
    const plants = layout.buildings.filter((b) => b.use === 'power');
    expect(plants.length).toBeGreaterThan(0);
    for (const [index, b] of plants.entries()) {
      state = applyCityChange(layout, state, { type: 'damage', buildingId: b.id, points: 100 });
      expect(gridSupply(layout, state)).toBeCloseTo(1 - (index + 1) / plants.length);
    }
    expect(cityOperations(layout, state).power).toBe(false);
    const survivors = survivingStructures(layout, state);
    expect(cityLights(city, { ...layout, ...survivors }).length).toBeLessThan(
      cityLights(city, layout).length,
    );
    for (const b of plants)
      state = applyCityChange(layout, state, { type: 'repair', buildingId: b.id, points: 100 });
    expect(gridSupply(layout, state)).toBe(1);
  });
  it('keeps bounded, repeatable lamp positions with independent approach lights', () => {
    const bank = new FixtureBank(city.id);
    const lamps = cityLights(city, layout, bank);
    // Each street source must refer to an emitted point with the same circuit.
    const records = new Set<string>();
    for (let i = 0; i < lamps.length; i += LIGHT_STRIDE) records.add(lamps.slice(i, i + 4).join());
    expect(bank.lamps.length).toBeGreaterThan(0);
    expect(bank.lamps.length).toBeLessThan(lamps.length / LIGHT_STRIDE);
    expect(
      bank.lamps.every(
        ({ at, circuit }) =>
          circuit !== undefined && records.has(new Float32Array([...at, circuit]).join()),
      ),
    ).toBe(true);
    expect(lamps.length / LIGHT_STRIDE).toBeLessThanOrEqual(MAX_CITY_LIGHTS);
    expect(lamps.every(Number.isFinite)).toBe(true);
    expect(lamps.some((value, i) => i % LIGHT_STRIDE === 3 && value === -5)).toBe(true);
    expect(lamps).toEqual(cityLights(city, generateCityLayout(structuredClone(city))));
    const source = required(citySources(system).get(city));
    expect(Math.hypot(source.x, source.y, source.z)).toBeCloseTo(1);
    expect(source.w).toBe(0);
  });
  it('shares district power with clouds, shore and ship lighting through the full outage', () => {
    const sources = citySources(system);
    const sky = cityUniforms(body, sources);
    const terrain = cityUniforms(body, sources);
    const index = required(body.settlements).indexOf(city);
    const source = required(sources.get(city));
    const light = (distance: number) => citySpill(city.radius, source.w, distance);
    for (const seconds of [0, 10.5, 13, 30]) {
      source.w = city.radius * gridDrill(seconds);
      expect(sky.uCities.value[index]?.w).toBe(source.w);
      expect(terrain.uCities.value[index]?.w).toBe(source.w);
      expect(light(0)).toBeCloseTo(gridDrill(seconds));
      expect(light(city.radius)).toBeLessThanOrEqual(light(0));
      expect(light(2 * city.radius)).toBe(0);
    }
  });
  it('runs the lab drill on simulated time with a sustained outage and gradual restart', () => {
    expect([0, 9, 10.5, 12, 23, 26, 29, 60].map(gridDrill)).toEqual([1, 1, 0.5, 0, 0, 0.5, 1, 1]);
  });
});
