import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { liftX, liftZ, plan, rise, variants } from '@/engine/stations/kits/vertical';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function drive(run: StructureRun, forward: number, seconds: number, right = 0) {
  const input = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < Math.round(seconds * 120); i++) run.step(input, 1 / 120);
}
function ride(run: StructureRun) {
  run.step(neutralWalk, 1 / 120, true);
  drive(run, 0, 2.5);
}
describe('Vertical Access', () => {
  it('serializes every layout and connects matching ends', () => {
    for (const [i] of variants.entries()) {
      const p = plan(i);
      expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(p).toEqual(plan(i));
      const run = structureWalk(joinKits([p]));
      expect(run.pilot.canStand()).toBe(true);
    }
    expect(() => plan(-1)).toThrow();
  });
  it.each([0, 1])('climbs and descends the centreline in layout %i', (i) => {
    const run = structureWalk(joinKits([plan(i)]));
    const p = run.pilot.pose.position;
    drive(run, 1, 6);
    expect(p.z).toBeLessThan(-17);
    expect(p.y).toBeCloseTo(rise);
    drive(run, -1, 7);
    expect(p.z).toBeGreaterThan(1);
    expect(p.y).toBeCloseTo(0);
  });
  it('boards the lift, steps onto the bridge, returns and descends', () => {
    const p = plan();
    p.spawn = [liftX, 0, -1];
    const run = structureWalk(joinKits([p]));
    const pos = run.pilot.pose.position;
    for (let i = 0; i < 600 && pos.z > liftZ; i++)
      run.step({ ...neutralWalk, forward: 1 }, 1 / 120);
    drive(run, 0, 0.4);
    expect(pos.z).toBeCloseTo(liftZ, 0);
    ride(run);
    expect(pos.y).toBeCloseTo(rise);
    drive(run, 1, 5);
    expect(pos.z).toBeLessThan(-17);
    expect(pos.y).toBeCloseTo(rise);
    for (let i = 0; i < 700 && pos.z < liftZ; i++)
      run.step({ ...neutralWalk, forward: -1, run: true }, 1 / 120);
    drive(run, 0, 0.4);
    ride(run);
    expect(pos.y).toBeCloseTo(0);
    drive(run, -1, 3);
    expect(pos.z).toBeGreaterThan(1);
  });
  it('keeps walkers in the lower aisle under the mezzanine', () => {
    const p = plan();
    p.spawn = [6, 0, -1];
    const run = structureWalk(joinKits([p]));
    drive(run, 1, 6);
    const pos = run.pilot.pose.position;
    expect(pos.z).toBeLessThan(-17);
    expect(pos.z).toBeGreaterThan(-17.8);
    expect(pos.y).toBe(0);
    drive(run, 0, 2, -1);
    expect(pos.x).toBeLessThan(3);
    expect(pos.y).toBe(0);
  });
  it('keeps the follow camera under the balcony when looking up from the lower aisle', () => {
    const p = plan();
    p.spawn = [0, 0, -15.5];
    const run = structureWalk(joinKits([p]));
    const camera = new DeckCamera(run.cameraDeck);
    const eye = camera.follow(new Vector3(0, 0.43, -15.5), new Vector3(0, 4, 0.2), 1 / 60);
    expect(eye.y).toBeLessThan(rise - 0.3);
    expect(eye.y).toBeGreaterThan(1.5);
  });
  it('summons the car from above and pauses at a partly boarded footprint', () => {
    const p = plan();
    p.spawn = [liftX, rise, -7];
    const run = structureWalk(joinKits([p]));
    ride(run);
    expect(run.drives[0]?.progress).toBe(1);
    const pos = run.pilot.pose.position;
    for (let i = 0; i < 190 && pos.z < -6.25; i++)
      run.step({ ...neutralWalk, forward: -1 }, 1 / 120);
    drive(run, 0, 0.4);
    expect(Math.abs(pos.z + 6.2)).toBeLessThan(0.18);
    ride(run);
    expect(run.drives[0]?.progress).toBe(1);
    expect(pos.y).toBeCloseTo(rise);
    for (let i = 0; i < 320 && pos.z < liftZ; i++)
      run.step({ ...neutralWalk, forward: -1 }, 1 / 120);
    drive(run, 0, 2.5);
    expect(pos.y).toBeCloseTo(0);
  });
  it('blocks the empty lift shaft and allows calling from the sill', () => {
    const p = plan();
    p.spawn = [liftX, 0, -2.35];
    const run = structureWalk(joinKits([p]));
    ride(run);
    expect(run.drives[0]?.progress).toBe(1);
    drive(run, 1, 2);
    expect(run.pilot.pose.position.z).toBeGreaterThan(-3);
    expect(run.pilot.pose.position.y).toBe(0);
  });
});
