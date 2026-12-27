import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { structureTour } from '@/engine/stations/structureTour';
import { structureWalk } from '@/engine/stations/structureWalk';

describe('connected station tour', () => {
  it('runs through the pressure lock, climbs to the upper concourse and returns', () => {
    const assembly = structureTour();
    const original = JSON.stringify(assembly);
    const run = structureWalk(assembly);
    expect(assembly.sections.map((s) => s.plan.id)).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
      '06',
      '07',
      '08',
      '09',
    ]);
    const p = run.pilot.pose.position;
    const camera = new DeckCamera(run.cameraDeck);
    const levels = new Set<number>();
    const locks = run.drives.filter((d) => d.source.interlock);
    let overlap = false;
    for (const forward of [1, -1]) {
      const goal = forward === 1 ? 3 - assembly.length : 1;
      const input = { ...neutralWalk, forward, run: true };
      for (let i = 0; i < 120 * 65 && forward * (p.z - goal) > 0; i++) {
        const drive = run.nearby();
        run.step(input, 1 / 120, !!drive?.source.interlock && !drive.target);
        if (locks.filter((d) => d.progress > 0).length > 1) overlap = true;
        if (i % 30 === 0) {
          levels.add(Math.round(p.y * 10));
          const eye = camera.follow(
            new Vector3(p.x, p.y + 0.5, p.z),
            new Vector3(0, 1.8, 3.8),
            0.05,
          );
          expect(Number.isFinite(eye.x + eye.y + eye.z)).toBe(true);
        }
      }
      expect(forward * (p.z - goal), JSON.stringify(p)).toBeLessThanOrEqual(0);
    }
    expect(overlap).toBe(false);
    expect(levels.has(32)).toBe(true);
    expect(p.y).toBe(0);
    expect(JSON.stringify(assembly)).toBe(original);
  });
  it('can enter every section independently at the correct height', () => {
    const tour = structureTour();
    for (const [i, s] of tour.sections.entries()) {
      const run = structureWalk(tour, i);
      expect(run.pilot.canStand(), s.plan.name).toBe(true);
      expect(run.pilot.pose.position.y).toBeCloseTo(s.y + s.plan.spawn[1]);
    }
  });
});
