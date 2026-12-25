import { PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { TERRAIN_MORPH_MS, TerrainCoverage } from '@/engine/planetary/terrainCoverage';
import { patchChildren, patchKey, terrainRoots } from '@/engine/planetary/terrainLod';
import {
  advanceBlend,
  DetailTransition,
  focalPixels,
  projectedRadius,
} from '@/engine/rendering/renderLod';
import { ArrivalVisualGate } from '@/features/exploration/rendering/arrivalVisualGate';
import { DistrictResidency } from '@/features/planets/rendering/districtResidency';
import { simplifyHull } from '@/features/spacecraft/hullLod';

describe('rendering continuity', () => {
  it('scales apparent detail with zoom and object size', () => {
    const focal = focalPixels(1080, 1.7);
    expect(projectedRadius(20, 200, focal)).toBeCloseTo(projectedRadius(40, 400, focal));
    expect(projectedRadius(20, 200, focal * 2)).toBeCloseTo(projectedRadius(20, 200, focal) * 2);
    expect(advanceBlend(0, 1, 0.12, 0.6)).toBeCloseTo(
      advanceBlend(advanceBlend(0, 1, 0.06, 0.6), 1, 0.06, 0.6),
    );
  });

  it('holds a fallback until ready, resists threshold noise and reverses the same transition', () => {
    const transition = new DetailTransition();
    expect(transition.update(10, 8, 5, false, 1, 1)).toBe(0);
    expect(transition.update(10, 8, 5, true, 0.25, 1)).toBe(0.25);
    expect(transition.update(7, 8, 5, true, 0.25, 1)).toBe(0.5);
    expect(transition.update(4, 8, 5, true, 0.25, 1)).toBe(0.25);
  });

  it('waits for all four terrain children and reverses a partial merge before releasing them', () => {
    const roots = terrainRoots();
    const [root, ...others] = roots;
    if (!root) throw new Error('Missing root');
    const children = patchChildren(root);
    const child = children[0];
    if (!child) throw new Error('Missing child');
    const target = [...children, ...others];
    const available = new Map(roots.map((patch) => [patchKey(patch), patch]));
    for (const entry of children.slice(0, 3)) available.set(patchKey(entry), entry);
    const coverage = new TerrainCoverage();
    coverage.update(target, available, 0, 150);
    expect(coverage.leaves.has(patchKey(root))).toBe(true);
    for (const patch of children) available.set(patchKey(patch), patch);
    coverage.update(target, available, 10, 150);
    const halfway = 10 + TERRAIN_MORPH_MS / 2;
    expect(coverage.morph(child, halfway)).toBe(0.5);
    coverage.update(roots, available, halfway, 150);
    expect(coverage.leaves.has(patchKey(root))).toBe(false);
    const reverse = halfway + TERRAIN_MORPH_MS / 4;
    coverage.update(target, available, reverse, 150);
    expect(coverage.morph(child, reverse)).toBe(0.25);
    coverage.update(target, available, reverse + TERRAIN_MORPH_MS, 150);
    coverage.update(roots, available, reverse + TERRAIN_MORPH_MS + 10, 150);
    expect([...coverage.pinned]).toContain(patchKey(root));
    coverage.update(roots, available, reverse + 2 * TERRAIN_MORPH_MS + 10, 150);
    expect(coverage.leaves.size).toBe(6);
    expect(coverage.leaves.has(patchKey(root))).toBe(true);
  });

  it('keeps outgoing district detail resident during a bounded fade', () => {
    const stream = new DistrictResidency();
    expect(stream.update(['a', 'b', 'c', 'd'], 0)).toEqual(['a', 'b', 'c']);
    stream.update(['a', 'b', 'c', 'd'], 0.5);
    expect(stream.weights.get('a')).toBe(1);
    expect(stream.update(['b', 'c', 'd'], 0.24)).toContain('a');
    expect(stream.weights.get('a')).toBe(0.5);
    expect(stream.update(['b', 'c', 'd'], 0.24)).not.toContain('a');
  });

  it('reduces indexed hull detail while keeping the original UVs and vertex buffers intact', () => {
    const source = new PlaneGeometry(8, 8, 24, 24);
    const reduced = simplifyHull(source, 6);
    expect(reduced).not.toBeNull();
    if (!reduced) return;
    const index = reduced.getIndex();
    expect(index?.count).toBeLessThan(source.getIndex()?.count ?? 0);
    expect(Array.from(reduced.getAttribute('uv').array)).toEqual(
      Array.from(source.getAttribute('uv').array),
    );
    expect(reduced.getAttribute('position').array).not.toBe(source.getAttribute('position').array);
    if (!index) throw new Error('Reduced hull should be indexed');
    for (let i = 0; i < index.count; i += 3)
      expect(new Set([index.getX(i), index.getX(i + 1), index.getX(i + 2)]).size).toBe(3);
    reduced.dispose();
    source.dispose();
  });

  it('requires a new frame after destination preparation and rejects a stale completion', async () => {
    const gate = new ArrivalVisualGate();
    let finish = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    expect(gate.update(100, 0, () => pending)).toBe(false);
    gate.reset();
    expect(gate.update(102, 10, () => Promise.resolve())).toBe(false);
    finish();
    await Promise.resolve();
    expect(gate.update(102, 20, () => Promise.resolve())).toBe(false);
    expect(gate.update(103, 30, () => Promise.resolve())).toBe(true);
  });
});
