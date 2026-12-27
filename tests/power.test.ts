import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { layouts, plan } from '@/engine/stations/kits/power';
import { joinKits, kitPlan, tread, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function drive(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const input = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(input, 1 / 120, i === 0 && use);
}
function interact(run: StructureRun) {
  drive(run, 1, 0, 0, true);
}
function approach(run: StructureRun, id: string) {
  const target = run.services.stations.find((a) => a.id === id);
  if (!target) throw Error('Missing fixture');
  const p = run.pilot.pose.position;
  const forward = Math.sign(p.z - target.at[2]);
  for (let i = 0; i < 480 && forward * (p.z - target.at[2]) > 0.12; i++) drive(run, 1, forward);
  drive(run, 30);
  expect(run.fixture()?.id).toBe(id);
}

describe('district utility station', () => {
  for (const [variant, name] of layouts.entries()) {
    it(`exercises all three breakers from the central lane of ${name}`, () => {
      const p = plan(variant);
      const serialized = JSON.stringify(p);
      expect(JSON.stringify(plan(variant))).toBe(serialized);
      const restored = validateKit(JSON.parse(serialized));
      const run = structureWalk(joinKits([restored]));
      expect(restored.feeds).toEqual(['power', 'water', 'air']);
      const { services } = run;
      expect(run.pilot.canStand()).toBe(true);
      expect(run.fixture()?.id).toBe('power');
      interact(run);
      expect(p.feeds.every((u) => !services.powered(u))).toBe(true);
      expect(services.reserve('15/test', 'crew')).toBe(false);
      interact(run);
      expect(p.feeds.every((u) => services.powered(u))).toBe(true);
      approach(run, 'air');
      interact(run);
      expect(services.powered('air')).toBe(false);
      expect(services.powered('water')).toBe(true);
      interact(run);
      approach(run, 'water');
      interact(run);
      expect(services.powered('water')).toBe(false);
      expect(services.powered('air')).toBe(true);
      approach(run, 'test');
      interact(run);
      expect(services.message).toBe('water offline');
      expect(services.active).toBeUndefined();
      approach(run, 'water');
      interact(run);
      approach(run, 'test');
      interact(run);
      expect(services.active?.result).toBe('All three feeds online');
      expect(services.reserve('15/test', 'guest')).toBe(false);
      interact(run);
      expect(services.reserve('15/test', 'guest')).toBe(true);
      expect(JSON.stringify(restored)).toBe(serialized);
    });
    it(`keeps both ends of ${name} accessible with power disabled`, () => {
      const run = structureWalk(joinKits([plan(variant)]));
      interact(run);
      drive(run, 580, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(-13);
      drive(run, 680, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
      expect(run.pilot.pose.position.x).toBeCloseTo(0);
      expect(run.pilot.pose.position.y).toBeCloseTo(0);
    });
    it(`provides collision at the ${name} switch stands and heavy machinery`, () => {
      for (const [z, dir, stop] of [
        [-1.6, -1, 1.25],
        [-4, 1, 2.52],
        [-4, -1, 2.52],
      ] as const) {
        const p = plan(variant);
        p.spawn = [0, 0, z];
        const run = structureWalk(joinKits([p]));
        drive(run, 180, 0, dir);
        expect(run.pilot.pose.position.x * dir).toBeLessThan(stop);
        expect(run.pilot.pose.position.x * dir).toBeGreaterThan(stop - 0.7);
      }
    });
  }
  it('supplies a connected consumer and preserves a manual isolation through a power cycle', () => {
    const station = plan();
    const next = kitPlan('downstream', 'Dispensary', 6, 4, 8);
    next.floor.push(tread(0, 0, -2, 6, 8));
    next.anchors = [
      {
        id: 'tap',
        kind: 'use',
        label: 'Tap',
        at: [0, 0, 0],
        range: 1,
        needs: ['water'],
        result: 'Flow confirmed',
      },
    ];
    const run = structureWalk(joinKits([station, next]));
    const { services } = run;
    expect(services.reserve('downstream/tap', 'guest')).toBe(true);
    services.release('downstream/tap', 'guest');
    approach(run, 'water');
    interact(run);
    expect(services.reserve('downstream/tap', 'guest')).toBe(false);
    approach(run, 'power');
    interact(run);
    interact(run);
    expect(services.powered('water')).toBe(false);
    expect(services.powered('air')).toBe(true);
  });
});
