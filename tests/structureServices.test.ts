import { describe, expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { districtAssembly } from '@/engine/stations/structureDistricts';
import { joinKits, kitPlan, locatedSection, tread } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function step(run: StructureRun, ticks: number, forward = 0, use = false, right = 0) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(cmd, 1 / 120, i === 0 && use);
}
function room(id: string) {
  const p = kitPlan(id, id, 6, 4, 8);
  p.floor.push(tread(0, 0, -2, 6, 8));
  return p;
}
function shuttle() {
  const p = kitPlan('16', 'Transit', 6, 4, 22);
  p.floor.push(tread(0, 0, 0.5, 6, 3), tread(0, 0, -18.5, 6, 3));
  p.drives.push({
    kind: 'tram',
    id: 'train',
    label: 'Tram',
    at: [0, 0, -3],
    seconds: 3,
    range: 3.6,
    tram: { width: 4, depth: 4, dz: -12 },
  });
  p.spawn = [0, 0, -3];
  return p;
}
describe('station services', () => {
  it('traverses a lateral interchange and enters an offset section', () => {
    const a = districtAssembly(
      [room('a')],
      ['b', 'c', 'd'].map((id) => ({ label: id, plans: [room(id)] })),
    );
    const run = structureWalk(a, 1);
    const p = run.pilot.pose.position;
    for (let i = 0; i < 700 && p.x < 19.92; i++) step(run, 1, 0, false, 1);
    step(run, 100);
    step(run, 460, 1);
    expect(locatedSection(a, p.x, p.z)?.plan.id).toBe('d');
    expect(p.z).toBeLessThan(-23);
    expect(run.pilot.canStand()).toBe(true);
  });
  it('reserves one seat, protects the return footprint and releases on E', () => {
    const p = room('b');
    p.anchors.push({
      id: 'a',
      kind: 'sit',
      at: [0, 0, -1],
      pose: [1, 0.5, -1],
      label: 'Sit',
      range: 1,
    });
    const run = structureWalk(joinKits([p]));
    expect(run.services.reserve('b/a', 'guest')).toBe(true);
    step(run, 1, 0, true);
    expect(run.services.active).toBeUndefined();
    expect(run.services.release('b/a', 'wrong')).toBe(false);
    run.services.release('b/a', 'guest');
    step(run, 130, 1, true);
    expect(run.pilot.pose.position.z).toBe(-1);
    expect(run.services.active?.target).toEqual([1, 0.5, -1]);
    step(run, 90, 1, true);
    expect(run.pilot.pose.position.z).toBeLessThan(-2);
  });
  it('disconnects dependent equipment when its upstream circuit trips', () => {
    const p = room('plant');
    p.feeds.push('power', 'water', 'air');
    p.anchors.push({
      kind: 'switch',
      label: 'Main',
      at: [0, 0, -1],
      range: 1,
      circuit: 'power',
      id: 'main',
    });
    const clinic = room('clinic');
    clinic.anchors.push({
      id: 'scan',
      at: [0, 0, -1],
      kind: 'use',
      label: 'Scan',
      range: 1,
      needs: ['water', 'air'],
    });
    const run = structureWalk(joinKits([p, clinic]));
    step(run, 1, 0, true);
    expect(run.services.powered('air')).toBe(false);
    expect(run.services.reserve('clinic/scan', 'medic')).toBe(false);
    step(run, 1, 0, true);
    expect(run.services.reserve('clinic/scan', 'medic')).toBe(true);
  });
  it('carries a pilot on a moving belt and stops at a solid guard', () => {
    const p = room('belt');
    p.belts.push({ at: [0, 0, -2], width: 2, depth: 7, speed: 2 });
    p.obstacles.push(box(0, 0.6, -4, 4, 1.2, 0.1));
    const run = structureWalk(joinKits([p]));
    step(run, 300);
    expect(run.pilot.pose.position.z).toBeGreaterThan(-4);
    expect(run.pilot.pose.position.z).toBeLessThan(-3);
    expect(run.pilot.canStand()).toBe(true);
  });
  it('secures the passenger in transit and docks before releasing them', () => {
    const run = structureWalk(joinKits([shuttle()]));
    step(run, 180, 1, true);
    expect(run.pilot.pose.position.z).toBeCloseTo(-9);
    expect(run.cameraDeck.obstacles.at(-1)?.center.z).toBeCloseTo(-9);
    step(run, 181, 0, true);
    expect(run.pilot.pose.position.z).toBeCloseTo(-15);
    expect(run.riding).toBeUndefined();
    step(run, 150, 1);
    expect(run.pilot.pose.position.z).toBeLessThan(-18);
  });
  it('holds a tram for partial boarding and blocked travel', () => {
    const p = shuttle();
    p.spawn = [0, 0, -1.1];
    p.obstacles.push(box(0, 0.5, -7, 4, 1, 0.1));
    const run = structureWalk(joinKits([p]));
    step(run, 15, 0, true);
    expect(run.drives[0]?.progress).toBe(0);
    step(run, 42, 1);
    step(run, 40);
    step(run, 400, 0, true);
    expect(run.pilot.pose.position.z).toBeGreaterThan(-7);
    expect(run.pilot.pose.position.z).toBeLessThan(-5);
    expect(run.pilot.canStand()).toBe(true);
  });
});
