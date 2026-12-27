import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { terrainHeight } from '@/engine/planetary/terrain';
import { cubeFaceCoordinates, stitchTerrainEdges } from '@/engine/planetary/terrainEdges';
import {
  buildTerrainPatch,
  cubeDirection,
  patchKey,
  selectTerrainPatches,
  type TerrainPatch,
  terrainSplitKeys,
} from '@/engine/planetary/terrainLod';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import {
  graphicsOptions,
  graphicsPresets,
  resolveGraphics,
} from '@/features/planets/rendering/celestialQuality';
import { buildInfrastructure } from '@/features/planets/rendering/infrastructureWorker';
import {
  apparentDiscVisibility,
  sampleStarlight,
  stellarIrradiance,
  stellarUniforms,
} from '@/features/planets/rendering/stellarLighting';

const system = SYSTEMS[0];
const pelagos = system?.bodies.find((body) => body.id === 'pelagos');
const star = system?.bodies.find((body) => body.kind === 'star');
if (!system || !pelagos?.terrain || !star) throw new Error('Solara fixture unavailable.');
const resolution = pelagos.terrain.patchResolution;

describe('camera-aware terrain coverage', () => {
  it.each(['pelagos', 'rime'])('reaches each preset’s terrain depth near %s', (id) => {
    const body = SYSTEMS.flatMap((system) => system.bodies).find((body) => body.id === id);
    if (!body?.terrain) throw new Error(`Missing terrain for ${id}`);
    const normal = cubeDirection(4, 0.03, 0.02);
    const eye = normal.clone().multiplyScalar(body.radius + terrainHeight(body, normal) + 10);
    for (const preset of Object.values(graphicsPresets)) {
      const quality = resolveGraphics(graphicsOptions(preset));
      const patches = selectTerrainPatches(body, eye, quality.leaves, {
        direction: normal.clone().multiplyScalar(-1),
        cornerSin: 0.8,
        cornerCos: 0.6,
        pixelsPerRadian: 810 * quality.dpr,
        errorPixels: quality.terrainError,
        maxDepth: quality.subdivision,
      });
      expect(patches.length).toBeLessThanOrEqual(quality.leaves);
      expect(Math.max(...patches.map((patch) => patch.level))).toBe(quality.subdivision);
    }
  });

  it('refines further at higher pixel density and leaves the far side coarse', () => {
    const eye = new Vector3(0, 0, pelagos.radius + 9800);
    const view = {
      direction: new Vector3(0, 0, -1),
      cornerSin: Math.sin(0.53),
      cornerCos: Math.cos(0.53),
      errorPixels: 3,
    };
    const low = selectTerrainPatches(pelagos, eye, 150, { ...view, pixelsPerRadian: 280 });
    const high = selectTerrainPatches(pelagos, eye, 150, { ...view, pixelsPerRadian: 1240 });
    expect(high.length).toBeGreaterThan(low.length);
    expect(high.length).toBeLessThanOrEqual(150);
    expect(high.some((patch) => patch.face === 5 && patch.level > 0)).toBe(false);
    expect(new Set(high.map((patch) => patch.face)).size).toBe(6);
  });
  it('retains existing subdivisions through small changes in projected error', () => {
    const eye = new Vector3(0, 0, pelagos.radius + 9800);
    const view = {
      direction: new Vector3(0, 0, -1),
      cornerSin: 0.44,
      cornerCos: Math.sqrt(1 - 0.44 ** 2),
      pixelsPerRadian: 170,
      errorPixels: 6,
    };
    const previous = selectTerrainPatches(pelagos, eye, 150, view);
    const zoomedOut = { ...view, pixelsPerRadian: 160 };
    const stable = selectTerrainPatches(pelagos, eye, 150, {
      ...zoomedOut,
      previousSplits: terrainSplitKeys(previous),
    });
    expect(stable.map(patchKey)).toEqual(previous.map(patchKey));
    expect(selectTerrainPatches(pelagos, eye, 150, zoomedOut).length).toBeLessThan(stable.length);
  });
  it('spends more of the visible refinement budget along an approaching low-flight path', () => {
    const ground = terrainHeight(pelagos, new Vector3(0, 0, 1));
    const eye = new Vector3(0, 0, pelagos.radius + ground + 380);
    const view = {
      direction: new Vector3(1, 0, -0.17).normalize(),
      cornerSin: 0.55,
      cornerCos: Math.sqrt(1 - 0.55 ** 2),
      pixelsPerRadian: 980,
      errorPixels: 3,
    };
    const stationary = selectTerrainPatches(pelagos, eye, 135, view);
    const approaching = selectTerrainPatches(pelagos, eye, 135, {
      ...view,
      lead: eye.clone().add(new Vector3(850, 0, -100)),
    });
    const detailsAhead = (list: readonly TerrainPatch[]) =>
      list.filter((patch) => {
        const size = 2 / 2 ** patch.level;
        const center = cubeDirection(
          patch.face,
          -1 + (patch.x + 0.5) * size,
          -1 + (patch.y + 0.5) * size,
        );
        return patch.level >= 8 && center.x * pelagos.radius > 400;
      }).length;
    expect(detailsAhead(approaching)).toBeGreaterThan(detailsAhead(stationary));
    expect(approaching.length).toBeLessThanOrEqual(135);
    expect(approaching.some((patch) => patch.face === 5 && patch.level > 0)).toBe(false);
  });
  it('uses the camera heading while keeping all six faces covered', () => {
    const eye = new Vector3(0, 0, pelagos.radius * 1.12);
    const settings = {
      cornerSin: 0.37,
      cornerCos: Math.sqrt(1 - 0.37 ** 2),
      pixelsPerRadian: 1480,
      errorPixels: 2,
    };
    const inward = selectTerrainPatches(pelagos, eye, 120, {
      ...settings,
      direction: new Vector3(0, 0, -1),
    });
    const outward = selectTerrainPatches(pelagos, eye, 120, {
      ...settings,
      direction: new Vector3(0, 0, 1),
    });
    expect(inward.length).toBeGreaterThan(outward.length);
    expect(outward).toHaveLength(6);
  });
  it('projects fine edges onto the coarse triangle boundary across an adjacent cube face', () => {
    const entry = (patch: TerrainPatch) => {
      const mesh = buildTerrainPatch(pelagos, patch);
      return { patch, anchor: new Vector3().fromArray(mesh.anchor), positions: mesh.positions };
    };
    const fine = entry({ face: 4, level: 2, x: 3, y: 1 });
    const coarse = entry({ face: 0, level: 0, x: 0, y: 0 });
    const leaves = new Map([fine, coarse].map((p) => [patchKey(p.patch), p]));
    const out = fine.positions.slice();
    stitchTerrainEdges(fine, leaves, resolution, out);
    const width = resolution + 1;
    const point = (patch: typeof fine, array: Float32Array, x: number, y: number) =>
      new Vector3()
        .fromArray(array.subarray((y * width + x) * 3, (y * width + x) * 3 + 3))
        .add(patch.anchor);
    const fineY = 3;
    const edge = point(fine, out, resolution, fineY);
    const coarseA = point(coarse, coarse.positions, 0, resolution / 4);
    const coarseB = point(coarse, coarse.positions, 0, resolution / 4 + 1);
    expect(edge.distanceTo(coarseA.addScaledVector(coarseB.sub(coarseA), 0.75))).toBeLessThan(0.02);
    expect(point(fine, out, 4, 4)).toEqual(point(fine, fine.positions, 4, 4));
    expect(cubeFaceCoordinates(cubeDirection(4, 1.01, -0.3)).face).toBe(0);
  });
});

describe('stellar illumination', () => {
  it('resolves total, annular, partial and clear apparent eclipses', () => {
    expect(apparentDiscVisibility(0.05, 0.08, 0)).toBe(0);
    expect(apparentDiscVisibility(0.08, 0.04, 0)).toBeCloseTo(0.75);
    expect(apparentDiscVisibility(0.05, 0.08, 0.08)).toBeGreaterThan(0);
    expect(apparentDiscVisibility(0.05, 0.08, 0.08)).toBeLessThan(1);
    expect(apparentDiscVisibility(0.05, 0.08, 0.2)).toBe(1);
  });
  it('attenuates with distance and detects the eclipse behind a planet', () => {
    expect(stellarIrradiance(star, star.radius * 6)).toBeGreaterThan(
      stellarIrradiance(star, star.radius * 28),
    );
    const world = new SystemRuntime(system);
    const sun = world.positions.get(star.id);
    const planet = world.positions.get(pelagos.id);
    if (!sun || !planet) throw new Error('World positions unavailable.');
    const away = planet.clone().sub(sun).normalize();
    const direct = stellarUniforms(star);
    const shadowed = stellarUniforms(star);
    sampleStarlight(
      world,
      star,
      planet.clone().addScaledVector(away, -pelagos.radius * 1.1),
      null,
      direct,
    );
    sampleStarlight(
      world,
      star,
      planet.clone().addScaledVector(away, pelagos.radius * 1.1),
      null,
      shadowed,
    );
    expect(shadowed.uLightData.value.x).toBe(0);
    expect(direct.uLightData.value.x).toBeGreaterThan(0.1);
  });
});

it('drapes both edges of the road ribbon above shared terrain and water', () => {
  const result = buildInfrastructure(pelagos);
  expect(result.triangles.length).toBeGreaterThan(0);
  const position = new Vector3();
  for (let i = 0; i < result.vertices.length; i += 3) {
    position.fromArray(result.vertices.subarray(i, i + 3));
    const elevation = position.length() - pelagos.radius;
    const floor = Math.max(
      terrainHeight(pelagos, position.normalize()),
      (pelagos.ocean?.level ?? -Infinity) + 6,
    );
    expect(elevation - floor).toBeGreaterThan(1.95);
    expect(elevation - floor).toBeLessThan(2.05);
  }
  expect(result.vertices.length / 3).toBeLessThanOrEqual(5 * 256 * 4 * 2 + 10);
});
