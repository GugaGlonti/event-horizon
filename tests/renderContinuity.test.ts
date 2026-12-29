import { Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { TERRAIN_MORPH_MS, TerrainCoverage } from '@/engine/planetary/terrainCoverage';
import { patchChildren, patchKey, terrainRoots } from '@/engine/planetary/terrainLod';
import { type CurveStrip, coarseCurve, prepareCurves } from '@/engine/rendering/curveDetail';
import {
  advanceBlend,
  DetailTransition,
  focalPixels,
  projectedRadius,
} from '@/engine/rendering/renderLod';
import { ViewCulling } from '@/engine/rendering/viewCulling';
import { ArrivalVisualGate } from '@/features/exploration/rendering/arrivalVisualGate';
import { DistrictResidency } from '@/features/planets/rendering/districtResidency';
import { simplifyHull } from '@/features/spacecraft/hullLod';
import { mantaHull } from '@/features/stations/mantaHull';
import { PortBatch } from '@/features/stations/terminalGeometry';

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

describe('projected architectural detail', () => {
  it('only tags closed boxes beyond their full diagonal for back-face rejection', () => {
    const batch = new PortBatch(undefined, 'drums-and-boxes');
    batch.pane('#fff', 1, 0, 0, 1, 1);
    batch.yawBox('#fff', [0, 0, 0], 2, 3, 6, Math.PI / 3);
    batch.box('#fff', 0, 0, 0, 300, 10, 4);
    batch.beam('#fff', [0, 0, 0], [3, 4, 0], 1, 1);
    batch.drum('#fff', 0, 0, 0, 1, 1);
    const geometry = batch.build(true);
    const depth = geometry.getAttribute('boxDepth');
    expect(depth.count).toBe(geometry.getAttribute('position').count);
    expect([...depth.array.slice(0, 4)]).toEqual(Array(4).fill(0));
    expect([...depth.array.slice(4, 28)]).toEqual(Array(24).fill(8));
    expect([...depth.array.slice(28, 52)]).toEqual(Array(24).fill(0));
    expect([...depth.array.slice(52, 76)]).toEqual(Array(24).fill(7));
    expect(depth.array.slice(76).every((v) => v === 0)).toBe(true);
    geometry.dispose();
  });

  function fixture() {
    const batch = new PortBatch(undefined, 'drums');
    batch.drum('#fff', 0, 0, -1, 0, 1);
    batch.drum('#abc', 0, 0, 0, 1, 1);
    const mesh = new Mesh(batch.build(true), new MeshBasicMaterial());
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 20_000_000);
    const view = new ViewCulling();
    const mount = () => view.mount(mesh, 'fixture', undefined, 48);
    const draw = (z: number, height = 720, eye = camera) => {
      eye.position.copy(mesh.position);
      eye.position.z += z;
      eye.updateMatrixWorld();
      mesh.updateMatrixWorld();
      view.begin(eye, undefined, height);
      const { count } = mesh.geometry.drawRange;
      view.restore();
      return count;
    };
    return { mesh, view, mount, draw };
  }

  it('keeps the original until ready and restores the same index on reversal or teardown', () => {
    const { mesh, view, mount, draw } = fixture();
    const g = mesh.geometry;
    const original = g.index?.array;
    expect(draw(500)).toBe(Infinity);
    const release = mount();
    expect(draw(500, 0)).toBe(Infinity);
    for (let i = 0; i < 3; i++) {
      expect(draw(500)).toBe(144);
      expect(view.stats).toMatchObject({ coarseDrum: 1, fullDrum: 0, drumSavings: 48 });
      const version = g.index?.version;
      expect(draw(500)).toBe(144);
      expect(g.index?.version).toBe(version);
      expect(draw(30)).toBe(Infinity);
      expect(g.index?.version).toBe((version ?? 0) + 1);
      expect(g.index?.array).toBe(original);
      expect(g.drawRange).toEqual({ start: 0, count: Infinity });
    }
    expect(draw(500)).toBe(144);
    release();
    expect(draw(500)).toBe(Infinity);
    expect(view.stats.drumSavings).toBe(0);
  });

  it('responds to buffer size, camera projection, rebases, and eye crossings', () => {
    const { mesh, mount, draw, view } = fixture();
    mount();
    const narrow = new PerspectiveCamera(20, 16 / 9, 0.1, 20_000_000);
    for (const origin of [0, -1024, 1024 * 907]) {
      mesh.position.set(origin, origin, -origin);
      expect(draw(500)).toBe(144);
      expect(draw(500, 1620)).toBe(Infinity);
      expect(draw(500)).toBe(144);
      expect(draw(500, 720, narrow)).toBe(Infinity);
      expect(draw(500)).toBe(144);
      draw(1, 1);
      expect(view.stats.drumSavings).toBe(0);
    }
  });

  it('packs distant fittings without reintroducing hidden blocks between them', () => {
    const batch = new PortBatch(undefined, 'drums');
    for (const x of [0, -2000, 5, 2000, 10]) batch.drum('#fff', x, 0, 0, 1, 1);
    const mesh = new Mesh(batch.build(true));
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 10_000);
    camera.position.z = 500;
    camera.updateMatrixWorld();
    const view = new ViewCulling();
    view.mount(mesh, 'interleaved', undefined, 48);
    const g = mesh.geometry;
    const original = g.index?.array;
    view.begin(camera, undefined, 720);
    expect(view.stats).toMatchObject({ coarseDrum: 3, drumSavings: 72, frustum: 2 });
    expect(g.drawRange.count).toBe(216);
    const p = g.getAttribute('position');
    const packed = g.index?.array.slice(0, 216);
    expect(packed?.every((i) => Math.abs(p.getX(i)) < 12)).toBe(true);
    view.restore();
    expect(g.index?.array).toBe(original);
    view.begin(camera);
    expect(g.drawRange.count).toBe(432);
    expect(view.stats.drumSavings).toBe(0);
    view.restore();
  });

  it('keeps the packed upload when an interior block crosses the frustum without a cut', () => {
    const batch = new PortBatch(undefined, 'drums');
    for (const x of [0, 5, 530, 15, 20]) batch.drum('#fff', x, 0, 0, 1, 1);
    const mesh = new Mesh(batch.build(true));
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 10_000);
    const view = new ViewCulling();
    view.mount(mesh, 'interior', undefined, 48);
    const draw = (x: number) => {
      camera.position.set(x, 0, 500);
      camera.updateMatrixWorld();
      view.begin(camera, undefined, 720);
      expect(mesh.geometry.drawRange.count).toBe(360);
      view.restore();
      return mesh.geometry.index?.version;
    };
    const version = draw(100);
    expect(draw(0)).toBe(version);
    expect(draw(100)).toBe(version);
  });

  it('leaves direct shadow casters, transparency and partial ranges alone', () => {
    const { mesh, mount, draw } = fixture();
    mesh.userData.starCaster = true;
    const release = mount();
    expect(draw(500)).toBe(Infinity);
    release();
    mesh.userData.starProxy = true;
    mount();
    expect(draw(500)).toBe(144);
    mesh.material.transparent = true;
    expect(draw(500)).toBe(Infinity);
    mesh.material.transparent = false;
    mesh.geometry.setDrawRange(3, 6);
    expect(draw(500)).toBe(6);
    expect(mesh.geometry.drawRange.start).toBe(3);
  });

  it('stays inside the pixel bound in either direction and resists threshold noise', () => {
    for (const phase of [0, 0.5, 1]) {
      const centre = 0.215 + phase * 0.14;
      expect(coarseCurve(centre, phase, false)).toBe(false);
      expect(coarseCurve(centre, phase, true)).toBe(true);
      expect(coarseCurve(0.4, phase, true)).toBe(false);
      expect(coarseCurve(0.17, phase, false)).toBe(true);
    }
  });

  it('pins every perimeter vertex of each shell strip and keeps the light proxy intact', () => {
    expect(prepareCurves(mantaHull(true))).toBeUndefined();
    const hull = mantaHull();
    const strips: CurveStrip[] = hull.userData.curves;
    const curves = prepareCurves(hull);
    if (!curves?.runs.length) throw new Error('Missing shell detail');
    for (const [i, run] of curves.runs.entries()) {
      const strip = strips[i];
      if (strip?.kind !== 'shell') throw new Error('Invalid shell strip');
      const { vertex, steps } = strip;
      const used = new Set(run.indices);
      const middle = vertex + steps + 1;
      expect(run.indices.length).toBe(3 * (steps * 2 + 2));
      expect(Number.isFinite(run.error)).toBe(true);
      expect(used.has(middle) && used.has(middle + steps)).toBe(true);
      for (let j = 0; j <= steps; j++) {
        if (!used.has(vertex + j) || !used.has(middle + steps + 1 + j))
          throw new Error('Unpinned boundary');
      }
    }
  });
});
