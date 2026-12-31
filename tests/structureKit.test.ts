import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { galleryPlan } from '@/engine/stations/passengerGallery';
import { joinKits, kitPlan, tread, validateKit } from '@/engine/stations/structureKit';
import { levelSupport, structureWalk } from '@/engine/stations/structureWalk';

describe('Asset Library assembly', () => {
  it('migrates the gallery, validates sockets and walks through one owned seam', () => {
    const gallery = galleryPlan(['Seating', 'Glazing'], true);
    const end = kitPlan('end', 'End', 6, 4, 8);
    end.floor.push(tread(0, 0, -2, 6, 8));
    const assembly = joinKits([JSON.parse(JSON.stringify(gallery)), end]);
    expect(assembly.seams).toHaveLength(3);
    const run = structureWalk(assembly);
    for (let i = 0; i < 720; i++) run.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    expect(run.pilot.pose.position.z).toBeLessThan(-17);
    expect(run.drives[0]?.progress).toBe(0);
    end.rise = 1;
    expect(() => validateKit(end)).toThrow(/socket/);
  });
  it('keeps the active level beneath an overlapping mezzanine and rejects drops', () => {
    const floors = [tread(0, 3, 0, 6, 6), tread(0, 0, 0, 6, 8)];
    expect(levelSupport(floors, 0, 1, 0)?.height).toBe(0);
    expect(levelSupport(floors, 0, 1, 3)?.height).toBe(3);
    expect(levelSupport(floors, 0, 3.2, 3)).toBeUndefined();
  });
  it('carries the pilot both ways and keeps the camera slab in sync', () => {
    const lift = kitPlan('lift', 'Lift', 6, 7, 10, 3);
    lift.floor.push(tread(0, 0, 1.5, 6, 1), tread(0, 3, -5.5, 6, 5));
    lift.drives.push({
      kind: 'lift',
      label: 'Lift',
      id: 'A',
      at: [0, 0, -1],
      platform: { width: 6, depth: 4, rise: 3 },
      seconds: 2,
      range: 3,
    });
    const run = structureWalk(joinKits([lift]));
    for (const goal of [3, 0, 3]) {
      for (let i = 0; i < 250; i++) run.step(neutralWalk, 1 / 120, i === 0);
      expect(run.pilot.pose.position.y).toBeCloseTo(goal);
      expect(run.cameraDeck.obstacles.at(-1)?.center.y).toBeCloseTo(goal - 0.09);
    }
    for (let i = 0; i < 480; i++) run.step({ ...neutralWalk, forward: 1 }, 1 / 120);
    expect(run.pilot.pose.position.z).toBeLessThan(-4);
    expect(run.pilot.pose.position.y).toBeCloseTo(3);
  });
  it('holds a closing panel clear until the threshold is vacated', () => {
    const p = kitPlan('door', 'Door', 6, 4, 8);
    p.floor.push(tread(0, 0, -2, 6, 8));
    p.drives.push({
      id: 'gate',
      label: 'Gate',
      kind: 'switch',
      at: [0, 0, -2.5],
      range: 3,
      seconds: 0.5,
    });
    p.pieces.push({
      model: 'Leaf',
      at: [0, 1, -2.5],
      drive: 'gate',
      solid: [2, 2, 0.1],
      travel: [2, 0, 0],
    });
    const run = structureWalk(joinKits([p]));
    for (let i = 0; i < 90; i++) run.step(neutralWalk, 1 / 120, i === 0);
    for (let i = 0; i < 200 && run.pilot.pose.position.z > -2.35; i++)
      run.step({ ...neutralWalk, forward: 1 }, 1 / 120);
    for (let i = 0; i < 100; i++) run.step(neutralWalk, 1 / 120, i === 0);
    expect(run.drives[0]?.progress).toBeGreaterThan(0.75);
    for (let i = 0; i < 250; i++) run.step({ ...neutralWalk, forward: 1 }, 1 / 120);
    expect(run.drives[0]?.progress).toBe(0);
  });
});
