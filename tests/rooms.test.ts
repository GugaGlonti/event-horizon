import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { plan, roomLayouts } from '@/engine/stations/kits/rooms';
import { joinKits, type Point, validateKit } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';

function visit(variant: number, spawn?: Point) {
  const hall = plan(variant);
  if (spawn) hall.spawn = spawn;
  const run = structureWalk(joinKits([hall]));
  expect(run.pilot.canStand()).toBe(true);
  return (forward: number, right = 0) => {
    const input = { ...neutralWalk, forward, right, run: true };
    for (let i = 0; i < 720; i++) run.step(input, 1 / 120);
    return run.pilot.pose.position;
  };
}

describe('02 · Rooms & Concourses', () => {
  it('builds reproducible, self-contained layouts and rejects unsupported selections', () => {
    for (const variant of roomLayouts.keys()) {
      const hall = plan(variant);
      expect(validateKit(JSON.parse(JSON.stringify(hall)))).toEqual(hall);
      hall.floor.length = 0;
      expect(plan(variant).floor).toHaveLength(1);
    }
    expect(() => plan(3)).toThrow(RangeError);
  });
  for (const [variant, name] of roomLayouts.entries()) {
    it(`keeps both axes of ${name} clear up to the glazing`, () => {
      const walk = visit(variant);
      expect(walk(1).z).toBeLessThan(-15);
      expect(walk(-1).z).toBeGreaterThan(1);
      const cross = visit(variant, [0, 0, -7]);
      for (const s of [-1, 1]) {
        const x = s * cross(0, s).x;
        expect(x).toBeGreaterThan(6.9);
        expect(x).toBeLessThan(7.7);
      }
    });
    it(`blocks the reception counter in ${name}`, () => {
      const x = variant === 1 ? -3.36 : variant === 2 ? 5.34 : 3.36;
      const z = variant === 2 ? -5.18 : -8.82;
      const walk = visit(variant, [x, 0, z + 1.4]);
      expect(walk(1).z - z).toBeGreaterThan(0.46);
    });
  }
  it('enters each room through its portal, stops at seating and respects the inner screen', () => {
    for (const variant of [0, 1])
      for (const s of [-1, 1]) {
        const facing = variant === 0 ? s : -s;
        const walk = visit(variant, [s * 5.75, 0, -7]);
        const distance = facing * (-7 - walk(facing).z);
        expect(distance).toBeGreaterThan(6);
        expect(distance).toBeLessThan(7.3);
        const across = visit(variant, [0, 0, -7 - facing * 5.8]);
        expect(s * across(0, s).x).toBeLessThan(3.5);
      }
  });
  it('opens the same corner when its modular room is removed', () => {
    const across = visit(2, [0, 0, -12.8]);
    expect(across(0, 1).x).toBeGreaterThan(6.9);
  });
});
