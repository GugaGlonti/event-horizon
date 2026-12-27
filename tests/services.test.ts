import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { plan, serviceBays } from '@/engine/stations/kits/services';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function advance(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const input = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(input, 1 / 120, i === 0 && use);
}

describe('service corridors', () => {
  for (const [index, name] of serviceBays.entries()) {
    it(`walks both directions in ${name} after a JSON round trip`, () => {
      const p = plan(index);
      expect(JSON.stringify(p)).toEqual(JSON.stringify(plan(index)));
      const restored = validateKit(JSON.parse(JSON.stringify(p)));
      const run = structureWalk(joinKits([restored]));
      expect(run.pilot.canStand()).toBe(true);
      advance(run, 720, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(3 - p.length);
      expect(run.pilot.pose.position.z).toBeGreaterThan(2 - p.length);
      advance(run, 800, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
      expect(run.pilot.pose.position.y).toBeCloseTo(0);
    });
    it(`raises only the selected guard and moves its camera collider in ${name}`, () => {
      const p = plan(index);
      const before = JSON.stringify(p);
      const run = structureWalk(joinKits([p]));
      expect(run.drives.length).toBe(index + 1);
      advance(run, 1, 0, 0, true);
      expect(run.nearby()).toBeUndefined();
      for (const d of run.drives) {
        for (let i = 0; i < 240 && run.pilot.pose.position.z > d.origin[2]; i++) advance(run, 1, 1);
        advance(run, 32);
        expect(run.nearby()).toBe(d);
        const guard = d.moving[0]?.box;
        expect(run.cameraDeck.obstacles).toContain(guard);
        expect(guard?.center.y).toBeCloseTo(1.21);
        advance(run, 120, 0, 0, true);
        expect(guard?.center.y).toBeCloseTo(2.95);
        for (const peer of run.drives) expect(peer.progress).toBe(peer === d ? 1 : 0);
        advance(run, 120, 0, 0, true);
        expect(guard?.center.y).toBeCloseTo(1.21);
      }
      expect(JSON.stringify(p)).toBe(before);
    });
  }
  it('stops a descending fan guard over the pilot and resumes when the sill clears', () => {
    const p = plan();
    p.spawn = [0, 0, -4];
    const run = structureWalk(joinKits([p]));
    advance(run, 120, 0, 0, true);
    advance(run, 120, 0, -1);
    advance(run, 120, 0, 0, true);
    expect(run.drives[0]?.progress).toBeGreaterThan(0);
    expect(run.drives[0]?.progress).toBeLessThan(1);
    expect(run.pilot.canStand()).toBe(true);
    advance(run, 120, 0, 1);
    expect(run.drives[0]?.progress).toBe(0);
  });
  it('keeps the pilot out of the side utility cassettes', () => {
    for (const side of [-1, 1]) {
      const run = structureWalk(joinKits([plan()]));
      advance(run, 150, 0, side);
      const x = side * run.pilot.pose.position.x;
      expect(x).toBeGreaterThan(1.5);
      expect(x).toBeLessThan(2.31);
    }
  });
  it('rejects unknown arrangements', () => expect(() => plan(2)).toThrow(RangeError));
});
