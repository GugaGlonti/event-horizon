import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { supportAt } from '@/engine/characters/deck';
import { nearDock, plan, variants } from '@/engine/stations/kits/transit';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
function move(run: StructureRun, forward: number, seconds: number, right = 0) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < Math.round(seconds / dt); i++) run.step(cmd, dt);
}
function trip(run: StructureRun, direction: number, dock: number) {
  const pos = run.pilot.pose.position;
  const cmd = { ...neutralWalk, run: true, forward: direction };
  for (let i = 0; i < 600 && (pos.z - dock) * direction > 0; i++) run.step(cmd, dt);
  expect(pos.z).toBeCloseTo(dock, 1);
  run.step(cmd, dt, true);
  expect(run.riding?.source.id).toBe('line');
  for (let i = 0; i < 620 && run.riding; i++) {
    run.step(cmd, dt);
    expect(pos.y).toBeCloseTo(0);
    expect(run.pilot.grounded).toBe(true);
  }
  expect(run.riding).toBeUndefined();
}
describe('Public Transportation', () => {
  it('serializes each service with a supported approach and no invisible track tread', () => {
    for (const [i] of variants.entries()) {
      const p = plan(i);
      expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(plan(i)).toEqual(p);
      const run = structureWalk(joinKits([p]));
      expect(run.pilot.canStand()).toBe(true);
      expect(supportAt(run.deck, 0, nearDock)).toBeDefined();
      expect(supportAt(run.deck, 0, 2 - p.length / 2)).toBeUndefined();
      for (const anchor of p.anchors)
        expect(supportAt(run.deck, anchor.at[0], anchor.at[2])).toBeDefined();
    }
    expect(() => plan(2)).toThrow();
  });
  it.each([0, 1])('travels in both directions while holding run on service %i', (i) => {
    const p = plan(i);
    const run = structureWalk(joinKits([p]));
    const pos = run.pilot.pose.position;
    const far = -p.length + 4 - nearDock;
    trip(run, 1, nearDock);
    expect(run.drives[0]?.platform?.z).toBeCloseTo(far);
    expect(supportAt(run.deck, 0, nearDock)).toBeUndefined();
    move(run, 1, 4);
    expect(pos.z).toBeLessThan(3 - p.length);
    trip(run, -1, far);
    expect(run.drives[0]?.platform?.z).toBeCloseTo(nearDock);
    move(run, -1, 4);
    expect(pos.z).toBeGreaterThan(1);
  });
  it('requires all paws aboard and keeps the moving side guard solid', () => {
    const p = plan();
    p.spawn = [0, 0, -6.1];
    const run = structureWalk(joinKits([p]));
    run.step(neutralWalk, dt, true);
    expect(run.riding).toBeUndefined();
    expect(run.drives[0]?.progress).toBe(0);
    trip(run, 1, nearDock);
    move(run, 0, 1.5, 1);
    expect(run.pilot.pose.position.x).toBeGreaterThan(0.7);
    expect(run.pilot.pose.position.x).toBeLessThan(1.48);
    expect(run.pilot.blocked).toBe('solid');
    expect(run.cameraDeck.obstacles.at(-1)?.center.z).toBeCloseTo(-29);
  });
  it('can depart from the far edge of the cabin without backing away', () => {
    const run = structureWalk(joinKits([plan()]));
    move(run, 1, 4);
    const pos = run.pilot.pose.position;
    expect(pos.z).toBeLessThan(-11.7);
    run.step(neutralWalk, dt, true);
    expect(run.riding?.source.id).toBe('line');
    move(run, 0, 5);
    expect(pos.z).toBeLessThan(-31.7);
    expect(run.drives[0]?.progress).toBe(1);
  });
  it('holds a waiting pilot clear of the track and calls back an empty tram', () => {
    const p = plan();
    p.spawn = [0, 0, -33];
    const run = structureWalk(joinKits([p]));
    const pos = run.pilot.pose.position;
    move(run, -1, 1);
    expect(pos.z).toBeLessThan(-32);
    expect(pos.z).toBeGreaterThan(-32.3);
    const waiting = pos.z;
    run.step(neutralWalk, dt, true);
    move(run, 0, 5);
    expect(pos.z).toBeCloseTo(waiting);
    expect(run.drives[0]?.progress).toBe(1);
  });
  it('moves a standing passenger along the walkway and respects a loss of power', () => {
    const p = plan();
    const belt = p.belts[0];
    if (!belt) throw Error('Missing belt');
    p.spawn = [...belt.at];
    const run = structureWalk(joinKits([p]));
    move(run, 0, 1);
    expect(run.pilot.pose.position.z).toBeCloseTo(belt.at[2] - belt.speed);
    run.services.online.power = false;
    move(run, 0, 1);
    expect(run.pilot.pose.position.z).toBeCloseTo(belt.at[2] - belt.speed);
  });
  it.each([0, 1])('offers the guide and releases the bench after sitting on service %i', (i) => {
    const p = plan(i);
    for (const anchor of p.anchors) {
      p.spawn = [...anchor.at];
      const run = structureWalk(joinKits([p]));
      expect(run.pilot.canStand()).toBe(true);
      run.step(neutralWalk, dt, true);
      expect(run.services.active?.id).toBe(anchor.id);
      run.step(neutralWalk, dt, true);
      expect(run.services.active).toBeUndefined();
    }
  });
});
