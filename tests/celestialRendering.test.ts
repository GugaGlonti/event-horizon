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
} from '@/engine/planetary/terrainLod';
import { SYSTEMS } from '@/engine/world/systems';
import { buildInfrastructure } from '@/features/planets/rendering/infrastructureWorker';

const system = SYSTEMS[0];
const pelagos = system?.bodies.find((body) => body.id === 'pelagos');
if (!pelagos?.terrain) throw new Error('Solara fixture unavailable.');
const resolution = pelagos.terrain.patchResolution;

describe('camera-aware terrain coverage', () => {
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
