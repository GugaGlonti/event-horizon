import { type Material, Mesh, type Object3D } from 'three';
import type { InstanceSelection } from '@/features/planets/rendering/inspectionInstances';
import { geometryCount, type SourceRange } from './architectureMetrics';

export type Action = 'Highlight' | 'Isolate' | 'Hide';
export type Filter = { action: Action; ids: Set<string>; name: string };

export function slices(sources: SourceRange[], size: number, keep: (id: string) => boolean) {
  const result: { start: number; count: number; materialIndex: number }[] = [];
  for (const [i, s] of sources.entries()) {
    const end = sources[i + 1]?.start ?? size;
    if (s.start === end || !keep(s.id)) continue;
    const last = result.at(-1);
    if (last && last.start + last.count === s.start) last.count = end - last.start;
    else result.push({ start: s.start, count: end - s.start, materialIndex: 0 });
  }
  return result;
}

// Re-index only on scene graph changes. Reversible group slices share the
// existing GPU buffers. No material, geometry or matrix cloning per frame.
export function sourceMask(
  root: Object3D,
  station: string,
  filter: Filter | ((id: string) => boolean),
) {
  const hide = typeof filter !== 'function' && filter.action === 'Hide';
  const keep = typeof filter === 'function' ? filter : (id: string) => filter.ids.has(id) !== hide;
  const listeners: Object3D[] = [];
  const hideList: Object3D[] = [];
  const hidden: Object3D[] = [];
  const apply: (() => void)[] = [],
    restore: (() => void)[] = [];
  const replaced: (() => boolean)[] = [];
  let dirty = true;
  function invalidate() {
    dirty = true;
  }
  function clear() {
    for (const node of listeners) {
      node.removeEventListener('childadded', invalidate);
      node.removeEventListener('childremoved', invalidate);
    }
    listeners.length = hideList.length = apply.length = restore.length = replaced.length = 0;
  }
  function index(node: Object3D, local = false, parent = '') {
    if (node.name === 'lab:bounds') return;
    node.addEventListener('childadded', invalidate);
    node.addEventListener('childremoved', invalidate);
    listeners.push(node);
    if (node.name.startsWith('lab:station:')) local = node.name === `lab:station:${station}`;
    const owner = node.userData.owner ?? parent;
    if (node instanceof Mesh) {
      const g = node.geometry;
      const mask: InstanceSelection | undefined = node.userData.mask;
      const parts: SourceRange[] | undefined = node.userData.sources ?? g.userData.sources;
      if (local && mask) {
        const ids = mask.ids;
        const bits = new Int32Array(64);
        let n = 0;
        mask.ids.forEach((id, i) => {
          if (keep(id)) {
            bits[i >> 5] = (bits[i >> 5] ?? 0) | (1 << (i & 31));
            n++;
          }
        });
        if (!n) hideList.push(node);
        else if (n !== mask.ids.length) {
          apply.push(() => {
            mask.bits.value = bits;
            mask.enabled.value = 1;
          });
          restore.push(() => {
            mask.enabled.value = 0;
          });
        }
        // A detail batch can be repopulated without replacing its mesh.
        replaced.push(() => node.userData.mask !== mask || ids !== mask.ids);
      } else if (local && parts) {
        const groups = slices(parts, geometryCount(g), keep);
        if (!groups.length) hideList.push(node);
        else if (groups.length > 1 || groups[0]?.count !== geometryCount(g)) {
          const original = g.groups,
            material: Material = node.material;
          const one = [material];
          apply.push(() => {
            g.groups = groups;
            node.material = one;
          });
          restore.push(() => {
            g.groups = original;
            node.material = material;
          });
        }
        replaced.push(
          () => node.geometry !== g || (node.userData.sources ?? g.userData.sources) !== parts,
        );
      } else if (local ? !keep(g.userData.owner ?? owner ?? '') : !hide) hideList.push(node);
    } else if (!hide && ('isLine' in node || 'isPoints' in node || 'isSprite' in node))
      hideList.push(node);
    for (const child of node.children) index(child, local, owner);
  }
  return {
    before() {
      for (const check of replaced)
        if (check()) {
          dirty = true;
          break;
        }
      if (dirty) {
        clear();
        index(root);
        dirty = false;
      }
      for (const node of hideList)
        if (node.visible) {
          hidden.push(node);
          node.visible = false;
        }
      for (const fn of apply) fn();
    },
    after() {
      for (const fn of restore) fn();
      for (const n of hidden) n.visible = true;
      hidden.length = 0;
    },
    dispose: clear,
  };
}
