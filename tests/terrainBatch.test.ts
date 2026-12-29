import {
  BufferAttribute,
  BufferGeometry,
  Frustum,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { buildTerrainPatch, patchChildren, patchKey } from '@/engine/planetary/terrainLod';
import { ViewCulling } from '@/engine/rendering/viewCulling';
import { SYSTEMS } from '@/engine/world/systems';
import {
  type TerrainLeaf,
  terrainBatch,
  terrainCells,
} from '@/features/planets/rendering/terrainBatch';

function siblings(): TerrainLeaf[] {
  return patchChildren({ face: 1, level: 2, x: 0, y: 1 }).map((patch, i) => {
    const geometry = new PlaneGeometry(1, 1);
    geometry.computeBoundingSphere();
    return { patch, center: new Vector3(i * 3 - 4, 0, -12), geometry, aboveHorizon: true };
  });
}
function submitted(batch: ReturnType<typeof terrainBatch>) {
  return batch.geometry.groups.flatMap(({ start, count }) =>
    batch.slots
      .filter((slot) => slot.start >= start && slot.start < start + count)
      .map((slot) => slot.key),
  );
}

describe('terrain cell draws', () => {
  it('keeps roots, other faces, neighboring parents and replacement depths separate', () => {
    const leaves = siblings();
    const [leaf] = leaves;
    if (!leaf) throw Error();
    const cells = terrainCells([
      ...leaves,
      { ...leaf, patch: { ...leaf.patch, x: 2 } },
      { ...leaf, patch: { ...leaf.patch, face: 2 } },
      { ...leaf, patch: { face: 1, x: 0, y: 0, level: 0 } },
      { ...leaf, patch: { face: 1, x: 0, y: 0, level: 1 } },
      { ...leaf, patch: { ...leaf.patch, level: 4 } },
    ]);
    expect([...cells.values()].map((v) => v.length)).toEqual([4, 1, 1, 1, 1, 1]);
  });
  it('submits exactly the selected leaf IDs for every visibility mask without repacking', () => {
    const leaves = siblings();
    const batch = terrainBatch(leaves);
    batch.refresh();
    const index = batch.geometry.index;
    const original = index?.array.slice();
    const identity = new Matrix4(),
      frustum = new Frustum().setFromProjectionMatrix(
        new PerspectiveCamera(65, 1, 0.1, 100).projectionMatrix,
      );
    for (let n = 0; n < 32; n++) {
      const mask = n < 16 ? n : 31 - n;
      leaves.forEach((leaf, i) => {
        leaf.aboveHorizon = !!(mask & (1 << i));
      });
      expect(batch.select(identity, frustum)).toBe(mask !== 0);
      expect(submitted(batch)).toEqual(
        leaves.filter((l) => l.aboveHorizon).map((l) => patchKey(l.patch)),
      );
      expect(batch.geometry.groups.length).toBeLessThanOrEqual(2);
      if (mask === 15) expect(batch.geometry.groups).toHaveLength(1);
      expect(batch.savings() + batch.geometry.groups.length).toBe(submitted(batch).length);
      expect(index?.array).toEqual(original);
      expect(index?.version).toBe(0);
    }
    const bytes = (g: TerrainLeaf['geometry']) =>
      Object.values(g.attributes).reduce(
        (sum, a) => sum + a.array.byteLength,
        g.index?.array.byteLength ?? 0,
      );
    expect(bytes(batch.geometry)).toBe(leaves.reduce((n, leaf) => n + bytes(leaf.geometry), 0));
    batch.geometry.dispose();
  });
  it.each([8, 16, 32])('retains the indexed grid and skirts at resolution %i', (resolution) => {
    const body = SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === 'pelagos');
    if (!body?.terrain) throw Error('Missing test world');
    const planet = { ...body, terrain: { ...body.terrain, patchResolution: resolution } };
    const leaves = patchChildren({ face: 4, level: 9, x: 256, y: 256 }).map((patch) => {
      const data = buildTerrainPatch(planet, patch);
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
      geometry.setAttribute('aCoarse', new BufferAttribute(data.coarse, 3));
      geometry.setAttribute('aWetness', new BufferAttribute(data.wetness, 1, true));
      geometry.setIndex(new BufferAttribute(data.indices, 1));
      return { patch, center: new Vector3(...data.anchor), geometry, aboveHorizon: true };
    });
    const batch = terrainBatch(leaves);
    const vertices = (resolution + 1) * (resolution + 5);
    expect(batch.geometry.getAttribute('aWetness').normalized).toBe(true);
    for (const [slot, leaf] of leaves.entries()) {
      const range = batch.slots[slot];
      const index = leaf.geometry.index;
      if (!index || !range || !batch.geometry.index) throw Error();
      const submitted = batch.geometry.index.array.slice(range.start, range.start + index.count);
      expect(submitted).toEqual(index.array.map((i) => i + slot * vertices));
      for (const [key, source] of Object.entries(leaf.geometry.attributes)) {
        const offset = slot * source.array.length;
        const target = batch.geometry.getAttribute(key);
        expect(target.array.slice(offset, offset + source.array.length)).toEqual(source.array);
      }
      leaf.geometry.dispose();
    }
    batch.geometry.dispose();
  });
  it('matches individual bounds and world origins on both sides of a rebase', () => {
    const leaves = siblings();
    const rotation = new Matrix4().makeRotationY(0.27);
    const offset = new Vector3(186000.002, 127.125, 7);
    for (const leaf of leaves) leaf.center.add(offset);
    const batch = terrainBatch(leaves);
    batch.refresh();
    const camera = new PerspectiveCamera(38, 1, 0.1, 500);
    for (const origin of [0, 1024, 0]) {
      const root = rotation
        .clone()
        .setPosition(offset.clone().applyMatrix4(rotation).negate().addScalar(-origin));
      for (const x of [-25, -6, 0, 6, 25]) {
        camera.position.set(x - origin, -origin, -origin);
        camera.updateMatrixWorld();
        const frustum = new Frustum().setFromProjectionMatrix(
          new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        );
        batch.select(root, frustum);
        const keys: string[] = [];
        for (const [i, leaf] of leaves.entries()) {
          const individual = new Mesh(leaf.geometry);
          individual.matrixWorld.multiplyMatrices(root, new Matrix4().makeTranslation(leaf.center));
          if (frustum.intersectsObject(individual)) keys.push(patchKey(leaf.patch));
          expect(batch.origins[i]).toEqual(
            new Vector3().setFromMatrixPosition(individual.matrixWorld),
          );
        }
        expect(submitted(batch)).toEqual(keys);
      }
    }
    batch.geometry.dispose();
  });
  it('updates only restitched positions, expands bounds and limits pending uploads off camera', () => {
    const leaves = siblings(),
      batch = terrainBatch(leaves);
    const leaf = leaves[2];
    if (!leaf) throw Error();
    const stitched = leaf.geometry.getAttribute('position');
    const target = batch.geometry.getAttribute('position');
    if (!(target instanceof BufferAttribute)) throw Error();
    batch.refresh();
    for (let i = 0; i < 5; i++) {
      stitched.setY(0, 100 + i);
      stitched.needsUpdate = true;
      leaf.geometry.computeBoundingSphere();
      batch.refresh();
    }
    expect(target.updateRanges).toEqual([{ start: 24, count: 12 }]);
    expect(target.getY(8)).toBe(104);
    expect(
      batch.geometry.boundingSphere?.containsPoint(
        leaf.center.clone().add(new Vector3(-0.5, 104, 0)),
      ),
    ).toBe(true);
    const version = target.version;
    batch.refresh();
    expect(target.version).toBe(version);
    batch.geometry.dispose();
  });
  it('restores camera-local suppression and detaches retired terrain cells', () => {
    const culling = new ViewCulling(),
      camera = new PerspectiveCamera(),
      cell = new Mesh();
    for (let i = 0; i < 12; i++) {
      const hide = () => cell;
      culling.terrain.add(hide);
      culling.prepareTerrain(camera);
      expect(cell.visible).toBe(false);
      culling.restoreTerrain();
      expect(cell.visible).toBe(true);
      culling.terrain.delete(hide);
      culling.prepareTerrain(camera);
      expect(cell.visible).toBe(true);
    }
  });
});
