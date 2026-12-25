import {
  patchChildren,
  patchKey,
  type TerrainPatch,
  terrainRoots,
  terrainSplitKeys,
} from './terrainLod';

export function terrainParent(patch: TerrainPatch): TerrainPatch {
  return { face: patch.face, level: patch.level - 1, x: patch.x >> 1, y: patch.y >> 1 };
}

interface Handover {
  parent: TerrainPatch;
  children: TerrainPatch[];
  start: number;
  weight: number;
  merging: boolean;
}

export const TERRAIN_MORPH_MS = 320;

/** Tracks renderable coverage independently of the ideal tree and the worker cache. */
export class TerrainCoverage {
  readonly leaves = new Map<string, TerrainPatch>();
  private readonly handovers = new Map<string, Handover>();
  clear() {
    this.leaves.clear();
    this.handovers.clear();
  }
  get pending() {
    return this.handovers.size;
  }
  get pinned() {
    return this.handovers.keys();
  }
  morph(patch: TerrainPatch, now: number) {
    if (patch.level === 0) return 1;
    const handover = this.handovers.get(patchKey(terrainParent(patch)));
    return handover ? this.weight(handover, now) : 1;
  }
  transitioning(patch: TerrainPatch) {
    return patch.level > 0 && this.handovers.has(patchKey(terrainParent(patch)));
  }
  private weight(handover: Handover, now: number) {
    const delta = Math.max(0, now - handover.start) / TERRAIN_MORPH_MS;
    return Math.max(0, Math.min(1, handover.weight + (handover.merging ? -delta : delta)));
  }
  update(
    target: readonly TerrainPatch[],
    available: ReadonlyMap<string, unknown>,
    now: number,
    limit: number,
    onSwap?: (kind: 'terrain-split' | 'terrain-merge', key: string) => void,
    visible = true,
  ) {
    let changed = false;
    const splits = terrainSplitKeys(target);
    // Keep roots in reserve as each face becomes renderable.
    let faces = 0;
    for (const leaf of this.leaves.values()) faces |= 1 << leaf.face;
    for (const root of terrainRoots()) {
      if (faces & (1 << root.face)) continue;
      const key = patchKey(root);
      if (available.has(key)) {
        this.leaves.set(key, root);
        changed = true;
      }
    }
    const replace = (handover: Handover) => {
      const key = patchKey(handover.parent);
      if (handover.merging) {
        for (const child of handover.children) this.leaves.delete(patchKey(child));
        this.leaves.set(key, handover.parent);
        onSwap?.('terrain-merge', key);
      } else {
        this.leaves.delete(key);
        for (const child of handover.children) this.leaves.set(patchKey(child), child);
        onSwap?.('terrain-split', key);
      }
      changed = true;
    };
    for (const [key, handover] of this.handovers) {
      const merging = !splits.has(key) && available.has(key);
      const weight = this.weight(handover, now);
      if (merging !== handover.merging) {
        handover.start = now;
        handover.weight = weight;
        handover.merging = merging;
      }
      if ((!merging && weight === 1) || (merging && weight === 0)) {
        if (merging) replace(handover);
        this.handovers.delete(key);
      }
    }
    const visited = new Set<string>();
    const leaves = [...this.leaves.values()];
    // Handle fine-to-coarse moves before admitting finer leaves.
    for (const patch of leaves) {
      if (!patch.level || this.handovers.size >= 4) continue;
      const parent = terrainParent(patch);
      const key = patchKey(parent);
      if (visited.has(key) || splits.has(key) || this.handovers.has(key) || !available.has(key))
        continue;
      visited.add(key);
      const children = patchChildren(parent);
      if (children.every((child) => this.leaves.has(patchKey(child)))) {
        const merge = { parent, children, start: now, weight: 1, merging: true };
        if (visible) this.handovers.set(key, merge);
        else replace(merge);
      }
    }
    for (const patch of leaves) {
      if (this.handovers.size >= 4 || this.leaves.size + 3 > limit) break;
      const key = patchKey(patch);
      if (!splits.has(key) || !this.leaves.has(key) || this.transitioning(patch)) continue;
      const children = patchChildren(patch);
      if (!children.every((child) => available.has(patchKey(child)))) continue;
      const handover = { parent: patch, children, start: now, weight: 0, merging: false };
      if (visible) this.handovers.set(key, handover);
      replace(handover);
    }
    return changed;
  }
}
