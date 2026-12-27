import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { destination, instance, openings, radial, route } from '@/engine/stations/destination';
import { chord, mid, plan, sectorPoint } from '@/engine/stations/kits/orbital';
import { place } from '@/engine/stations/structureFrame';
import { levelSupport, structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
describe('Orbital construction', () => {
  it('joins a straight, 12 m pressurised bridge with a clear centreline in both directions', () => {
    const p = plan();
    expect(p.endProfile).toEqual({ width: 12, height: 5 });
    const site = destination('bridge', [instance('pier', p)]);
    expect(site.graph.boxes.length).toBeGreaterThan(5);
    expect(site.graph.marks.map((m) => m.kind)).toEqual(
      expect.arrayContaining(['boarding', 'return', 'eva', 'camera']),
    );
    const run = structureWalk(site);
    for (const forward of [1, -1]) {
      const input = { ...neutralWalk, forward, run: true };
      for (let i = 0; i < 850; i++) run.step(input, dt);
      expect(run.pilot.pose.position.x).toBeCloseTo(0);
      if (forward > 0) expect(run.pilot.pose.position.z).toBeLessThan(3 - p.length);
      else expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    }
  });
  it.each([0, 1])('checks seals from spawn and reaches the dome seat in layout %i', (v) => {
    const p = plan(v);
    const site = destination('test', [instance('sector', p)]);
    expect(JSON.parse(JSON.stringify(site))).toEqual(site);
    const run = structureWalk(site);
    expect(run.pilot.canStand()).toBe(true);
    run.step(neutralWalk, dt, true);
    expect(run.services.active?.id).toBe('seal-check');
    run.step(neutralWalk, dt, true);
    run.services.online.air = false;
    run.step(neutralWalk, dt, true);
    expect(run.services.message).toMatch(/air offline/);
    const pos = run.pilot.pose.position;
    for (let n = 0; n < 380 && pos.z > mid; n++)
      run.step({ ...neutralWalk, forward: 1, run: true }, dt);
    const [target] = sectorPoint(3.36, 0, 0, v === 1);
    for (let n = 0; n < 350 && pos.x < target; n++)
      run.step({ ...neutralWalk, right: 1, run: true }, dt);
    run.step(neutralWalk, dt, true);
    expect(run.services.active?.id).toBe('view');
    run.step(neutralWalk, dt, true);
    expect(run.pilot.canStand()).toBe(true);
  });
  it('fills both angled cuts and supports the whole ring at every joined threshold', () => {
    const p = plan(1);
    const wheel = radial('wheel', p, 8);
    expect(wheel.graph.links).toHaveLength(8);
    expect(route(wheel.graph, 'arc-1', 'arc-8')).toHaveLength(2);
    const { deck } = structureWalk(wheel);
    for (const [i, socket] of openings(p).entries()) {
      const [x, y, z] = sectorPoint(0, 0, i === 0 ? 10 : -10, true);
      expect([x, y, z + mid]).toEqual(socket.at);
    }
    for (const seam of wheel.seams) {
      for (const x of [-1.6, 0, 1.6])
        for (let i = -6; i <= 6; i++) {
          const [u, , v] = place([x, 0, i * 0.05], seam);
          expect(deck.sample?.(u, v)).toBeDefined();
        }
    }
    expect(levelSupport(p.floor, -5.7, mid, 0)).toBeUndefined();
    expect(levelSupport(p.floor, 7.7, mid, 0)).toBeDefined();
  });
  it.each([-1, 1])('walks an entire wheel around the offset lane in direction %i', (direction) => {
    const sector = plan(1);
    // Start just inside the first threshold, then return to it after all eight arcs.
    const [startX, , startZ] = sectorPoint(0.62, 0, 9.98, true);
    sector.spawn = [startX, 0, startZ + mid];
    const wheel = radial('wheel', sector, 8);
    const run = structureWalk(wheel);
    const { position: p } = run.pilot.pose;
    const sections =
      direction < 0 ? wheel.sections : [...wheel.sections.slice(1).reverse(), wheel.sections[0]];
    const input = { ...neutralWalk, run: true };
    for (const s of sections) {
      if (!s) throw Error('Missing sector');
      for (let n = 1; n <= 10; n++) {
        const [dx, , dz] = sectorPoint(0.62, 0, direction * (n * 2 - chord / 2), true);
        const [x, , z] = place([dx, 0, dz + mid], s);
        for (let ticks = 0; ticks < 230; ticks++) {
          const r = Math.hypot(x - p.x, z - p.z);
          if (r < 0.19) break;
          input.forward = (p.z - z) / r;
          input.right = (x - p.x) / r;
          run.step(input, dt);
        }
        expect(Math.hypot(x - p.x, z - p.z)).toBeLessThan(0.2);
      }
    }
    expect(Math.hypot(p.x - startX, p.z - startZ - mid)).toBeLessThan(0.25);
  });
});
