import {
  BufferAttribute,
  type BufferGeometry,
  type Frustum,
  type Matrix4,
  Sphere,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainParent } from '@/engine/planetary/terrainCoverage';
import { patchKey, type TerrainPatch } from '@/engine/planetary/terrainLod';

export interface TerrainLeaf {
  patch: TerrainPatch;
  geometry: BufferGeometry;
  center: Vector3;
  aboveHorizon: boolean;
}

// Only siblings have the same material, grid, depth and morph clock. A root
// has no siblings. Never put it in the same cell as its direct children.
export function terrainCells(leaves: readonly TerrainLeaf[]) {
  const cells = new Map<string, TerrainLeaf[]>();
  for (const leaf of leaves) {
    const p = leaf.patch;
    const key = p.level ? patchKey(terrainParent(p)) : `root/${p.face}`;
    const previous = cells.get(key);
    if (previous) previous.push(leaf);
    else cells.set(key, [leaf]);
  }
  return cells;
}

// A cell replaces the individual GPU buffers. Source attributes remain CPU
// inputs for seam stitching. A leaf retains the same vertex and index slots
// until membership changes, including while it is behind the horizon.
export function terrainBatch(leaves: TerrainLeaf[]) {
  const first = leaves[0];
  if (!first?.geometry.index || leaves.length > 4) throw Error('Invalid terrain cell');
  const indices = first.geometry.index.count;
  const geometry = mergeGeometries(leaves.map((leaf) => leaf.geometry));
  if (!geometry) throw Error('Incompatible terrain siblings');
  const position = geometry.getAttribute('position');
  if (!(position instanceof BufferAttribute)) throw Error('Expected terrain positions');
  const slots = leaves.map(({ patch, center, geometry }, i) => {
    const source = geometry.getAttribute('position');
    if (!(source instanceof BufferAttribute)) throw Error('Expected terrain positions');
    return {
      key: patchKey(patch),
      start: i * indices,
      anchor: center,
      source,
      version: source.version,
    };
  });
  const origins = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const sphere = new Sphere();
  const bounds = new Sphere();
  geometry.boundingSphere = bounds;
  const refresh = () => {
    bounds.makeEmpty();
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i],
        leaf = leaves[i];
      if (!slot || !leaf) continue;
      const { source } = slot;
      if (slot.version !== source.version) {
        const offset = i * source.array.length;
        position.array.set(source.array, offset);
        if (!position.updateRanges.some((range) => range.start === offset))
          position.addUpdateRange(offset, source.array.length);
        position.needsUpdate = true;
        slot.version = source.version;
      }
      const local = leaf.geometry.boundingSphere;
      if (local) bounds.union(sphere.copy(local).translate(slot.anchor));
    }
  };
  // Up to two disjoint runs among four siblings. Select prebuilt ranges,
  // never repack or upload indices when the camera crosses an edge.
  const ranges = Array.from({ length: 1 << slots.length }, (_, mask) => {
    const runs: typeof geometry.groups = [];
    for (const [i, slot] of slots.entries()) {
      if (!(mask & (1 << i))) continue;
      const last = runs.at(-1);
      if (last && last.start + last.count === slot.start) last.count += indices;
      else runs.push({ start: slot.start, count: indices, materialIndex: 0 });
    }
    return runs;
  });
  function select(matrix: Matrix4, frustum: Frustum) {
    let mask = 0;
    for (let i = 0; i < slots.length; i++) {
      const leaf = leaves[i],
        slot = slots[i],
        origin = origins[i];
      if (!leaf?.aboveHorizon || !slot || !origin) continue;
      // Apply translation in CPU doubles, exactly like an individual mesh.
      // Rotating the full planetary anchor in GLSL would lose edge precision.
      origin.copy(slot.anchor).applyMatrix4(matrix);
      const local = leaf.geometry.boundingSphere;
      if (local) {
        sphere.copy(local).translate(slot.anchor).applyMatrix4(matrix);
        if (!frustum.intersectsSphere(sphere)) continue;
      }
      mask |= 1 << i;
    }
    const runs = ranges[mask];
    if (runs) geometry.groups = runs;
    return mask !== 0;
  }
  function savings() {
    let count = 0;
    for (const run of geometry.groups) count += run.count / indices - 1;
    return count;
  }
  return { geometry, origins, slots, refresh, select, savings };
}
