import { DataUtils, Vector3 as RenderVector } from 'three';
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { bodyRotation, surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { seasonalStrength, seasonalWarming } from '@/engine/planetary/seasons';
import {
  driftDepth,
  freshSnowAt,
  MAX_FRESH_CM,
  SNOW_GRID,
  snowDeposit,
} from '@/engine/planetary/snow';
import { describeSurface, surfaceTemperature } from '@/engine/planetary/surfaceDescription';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { surfaceHeight, terrainHeight, terrainNormal } from '@/engine/planetary/terrain';
import { buildTerrainPatch, cubeFaceIndex, cubeFaceUV } from '@/engine/planetary/terrainLod';
import { MAIN_REALM, resolveRealm } from '@/engine/realms/realmWorlds';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { RenderOrigin } from '@/engine/world/RenderOrigin';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { snowCover } from '@/features/planets/rendering/snowCover';
import {
  PLANET_VISUAL_BYTES,
  reserveVisualBytes,
  visualMetrics,
} from '@/features/planets/rendering/visualBudget';

function planet(id: string) {
  const match = MAIN_REALM.systems.flatMap((s) => s.bodies).find((b) => b.id === id);
  if (!match) throw Error(id);
  return match;
}
const rime = planet('rime');
const headwall = surfaceDirection(0.381, 2.906);

describe('fresh snow', () => {
  it('accumulates through a whiteout, settles after clearing and leaves the permanent surface intact', () => {
    const terrain = describeSurface(rime, headwall);
    const height = surfaceHeight(rime, headwall);
    const normal = terrainNormal(rime, headwall);
    const depth = (t: number) => freshSnowAt(rime, t, headwall);
    expect(terrain.cover[3]).toBeGreaterThan(0);
    expect(depth(21600)).toBe(0);
    expect(weatherAt(rime, 21800, headwall).kind).toBe('blizzard');
    expect(depth(21800)).toBeGreaterThan(3);
    expect(depth(21800)).toBeLessThan(depth(22050));
    expect(weatherAt(rime, 22050, headwall).intensity).toBe(0);
    expect(depth(22050)).toBeGreaterThan(7);
    expect(depth(21950)).toBeGreaterThan(depth(22050));
    expect(depth(22050 - 0.0001)).toBeCloseTo(depth(22050 + 0.0001), 4);
    expect(describeSurface(rime, headwall)).toEqual(terrain);
    expect(surfaceHeight(rime, headwall)).toBe(height);
    expect(terrainNormal(rime, headwall)).toEqual(normal);
  });

  it('reads depth below the ship in the rotating frame without changing its clearance', () => {
    const definition = MAIN_REALM.systems.find((s) => s.id === 'vesper');
    if (!definition) throw Error('Missing Vesper');
    const world = new SystemRuntime(definition);
    const pilot = new FlightController(FLIGHT_CONFIG);
    pilot.environment = new PlanetaryEnvironment(world);
    const height = terrainHeight(rime, headwall);
    const sample = (time: number) => {
      world.update(time);
      const center = world.positions.get(rime.id);
      if (!center) throw Error('Missing Rime');
      const spin = bodyRotation(rime, time);
      const position = headwall
        .clone()
        .multiplyScalar(rime.radius + height + 230)
        .applyQuaternion(spin)
        .add(center);
      pilot.relocate(position, spin);
      const readout = planetaryTelemetry(pilot);
      expect(readout.freshSnowCm).toBeCloseTo(freshSnowAt(rime, time, headwall), 6);
      return readout.clearance;
    };
    expect(sample(21600)).toBeCloseTo(sample(22050), 6);
  });

  it('scours the windward slope and piles up snow on the lee side of a Boreal ridge', () => {
    const body = planet('boreal');
    const windward = surfaceDirection(0.1, 2.455);
    const lee = surfaceDirection(0.101, 2.451);
    const deposit = snowDeposit(body, 3240, windward);
    expect(deposit.cm).toBeCloseTo(snowDeposit(body, 3240, lee).cm, 2);
    expect(terrainNormal(body, windward).dot(deposit.wind)).toBeLessThan(-0.2);
    expect(terrainNormal(body, lee).dot(deposit.wind)).toBeGreaterThan(0.2);
    expect(freshSnowAt(body, 3240, windward)).toBeLessThan(deposit.cm * 0.3);
    expect(freshSnowAt(body, 3240, lee)).toBeGreaterThan(deposit.cm * 2);
    expect(driftDepth(100, 1, 1)).toBe(MAX_FRESH_CM);
    expect(driftDepth(100, 1, 0.3)).toBe(0);
  });

  it('thaws on Verdant during spring while the cold control retains snow', () => {
    const body = planet('verdant');
    const up = surfaceDirection(0.42, -3.133927700232061);
    const temperature = (t: number) =>
      surfaceTemperature(body, up, 0) -
      273.15 +
      seasonalWarming(body, up.y * seasonalStrength(body, t));
    expect(temperature(43700)).toBeLessThan(0);
    expect(temperature(43900)).toBeGreaterThan(0);
    const control = surfaceDirection(0.1, 2.1);
    let previous = Infinity;
    for (let time = 43900; time <= 45300; time += 200) {
      const cm = freshSnowAt(body, time, up);
      expect(cm).toBeLessThan(previous);
      expect(freshSnowAt(rime, time, control)).toBeGreaterThan(4);
      previous = cm;
    }
    expect(freshSnowAt(body, 43900, up)).toBeGreaterThan(8);
    expect(previous).toBe(0);
    // Identical precipitation and winds on a snow-only planet isolate melting from compaction.
    if (!rime.climate) throw Error('Missing climate');
    const warm = { ...rime, climate: { ...rime.climate, temperature: 310 } };
    expect(weatherAt(warm, 21800, headwall)).toEqual(weatherAt(rime, 21800, headwall));
    expect(freshSnowAt(warm, 22050, headwall)).toBeLessThan(0.01);
  });

  it('never deposits on liquid or airless and dust-only surfaces', () => {
    const ocean = surfaceDirection(0.68, 0.2);
    const verdant = planet('verdant');
    expect(terrainHeight(verdant, ocean)).toBeLessThan(surfaceHeight(verdant, ocean));
    expect(snowDeposit(verdant, 34620, ocean).cm).toBeGreaterThan(0);
    expect(freshSnowAt(verdant, 34620, ocean)).toBe(0);
    for (const id of ['lyra', 'cairn', 'pyra']) {
      expect(freshSnowAt(planet(id), 21800, headwall)).toBe(0);
      expect(snowCover(planet(id))).toBeNull();
    }
  });

  it('reconstructs the same patch on a late client after cache eviction, rewind and a detail change', () => {
    const lab = resolveRealm('planetary-lab', true)
      ?.systems.find((s) => s.id === 'rime-lab')
      ?.bodies.find((b) => b.id === 'rime');
    if (!lab) throw Error('Missing Rime lab');
    const before = freshSnowAt(rime, 22050, headwall);
    const face = cubeFaceIndex(headwall);
    const { u, v } = cubeFaceUV(face, headwall);
    for (const level of [5, 10]) {
      const cell = (x: number) => Math.floor((x + 1) * 2 ** (level - 1));
      const patch = buildTerrainPatch(rime, { face, level, x: cell(u), y: cell(v) });
      expect(patch.positions.length).toBeGreaterThan(0);
      freshSnowAt(rime, 576329, headwall);
      expect(freshSnowAt(rime, 22050, headwall)).toBe(before);
      expect(freshSnowAt(structuredClone(lab), 22050, headwall)).toBe(before);
    }
  });

  it('matches the filtered terrain texture to the survey after rebasing, crossing a cell and returning', () => {
    const field = snowCover(rime);
    if (!field) throw Error('Missing snow field');
    const before = visualMetrics.bytes;
    const origin = new RenderOrigin();
    const center = new RenderVector(4e6, 3e6, -1e6);
    const eye = new RenderVector()
      .copy(headwall)
      .multiplyScalar(rime.radius + 1300)
      .add(center);
    const { uPowder, uSnowOrigin } = field.uniforms;
    const data = uPowder.value.image.data;
    if (!data) throw Error('Missing deposit texture');
    const check = () => {
      const q = new RenderVector().copy(headwall).multiplyScalar(SNOW_GRID).sub(uSnowOrigin.value);
      let cm = 0;
      const wind = new Vector3();
      for (let z = 0; z < 4; z++)
        for (let y = 0; y < 4; y++)
          for (let x = 0; x < 4; x++) {
            const w =
              Math.max(0, 1 - Math.abs(q.x - x)) *
              Math.max(0, 1 - Math.abs(q.y - y)) *
              Math.max(0, 1 - Math.abs(q.z - z));
            const get = (k: number) =>
              DataUtils.fromHalfFloat(data[(x + 4 * y + 16 * z) * 4 + k] ?? 0) * w;
            wind.add(new Vector3(get(0), get(1), get(2)));
            cm += get(3);
          }
      wind.addScaledVector(headwall, -wind.dot(headwall)).multiplyScalar(1 / cm);
      const n = terrainNormal(rime, headwall);
      expect(driftDepth(cm, n.dot(wind), n.dot(headwall))).toBeCloseTo(
        freshSnowAt(rime, 22050, headwall),
        1,
      );
    };
    try {
      const block = reserveVisualBytes(PLANET_VISUAL_BYTES - before);
      try {
        field.update(eye.clone().sub(center), 22049);
        expect(field.uniforms.uSnowRange.value).toBe(0);
      } finally {
        block?.();
      }
      for (const offset of [0, 1300, -4000]) {
        origin.update(eye.clone().addScalar(offset));
        const local = origin
          .toRender(eye, new RenderVector())
          .sub(origin.toRender(center, new RenderVector()));
        field.update(local, 22050);
        expect(visualMetrics.bytes - before).toBe(512);
        check();
        const first = uSnowOrigin.value.clone();
        field.update(
          local
            .addScalar(9600)
            .normalize()
            .multiplyScalar(rime.radius + 1300),
          22050,
        );
        expect(uSnowOrigin.value.equals(first)).toBe(false);
      }
      field.update(new RenderVector(0, 1e6, 0), 22050);
      expect(field.uniforms.uSnowRange.value).toBe(0);
    } finally {
      field.dispose();
    }
    expect(visualMetrics.bytes).toBe(before);
  });
});
