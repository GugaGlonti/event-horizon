import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { plan, ward } from '@/engine/stations/kits/medical';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function advance(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(cmd, 1 / 120, i === 0 && use);
}

describe.each([0, 1])('medical module %i', (variant) => {
  it('walks both directions after serialization and keeps the aisle clear during imaging', () => {
    const source = plan(variant);
    const copy = validateKit(JSON.parse(JSON.stringify(source)));
    expect(copy).toEqual(plan(variant));
    const run = structureWalk(joinKits([copy]));
    expect(run.pilot.canStand()).toBe(true);
    advance(run, 570, 1, 0, true);
    expect(run.drives[0]?.progress).toBe(1);
    expect(run.pilot.pose.position.z).toBeLessThan(-9);
    expect(run.pilot.pose.position.z).toBeGreaterThan(-10);
    advance(run, 700, -1);
    expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    expect(run.pilot.pose.position.z).toBeLessThan(2);
  });

  it('moves imager and proxy together from spawn and protects the power interlock', () => {
    const source = plan(variant);
    const run = structureWalk(joinKits([source]));
    const sweep = run.nearby();
    const moving = sweep?.moving[0];
    if (!moving) throw Error('Missing imager proxy');
    expect(sweep?.source.id).toBe('scan');
    expect(run.cameraDeck.obstacles).toContain(moving.box);
    const initial = moving.box.center.z;
    run.services.online.power = false;
    advance(run, 20, 0, 0, true);
    expect(run.services.message).toMatch(/power offline/);
    expect(moving.box.center.z).toBe(initial);
    run.services.online.power = true;
    advance(run, 120, 0, 0, true);
    expect(moving.box.center.z).toBeCloseTo(initial + ward.scanTravel / 2);
    advance(run, 130);
    expect(moving.box.center.z).toBeCloseTo(initial + ward.scanTravel);
    advance(run, 248, 0, 0, true);
    expect(moving.box.center.z).toBeCloseTo(initial);
    expect(source).toEqual(plan(variant));
  });

  it('reaches and operates each chamber from the aisle and blocks entry', () => {
    const source = plan(variant);
    const vaults = source.drives.filter((d) => d.id.startsWith('vault'));
    expect(vaults).toHaveLength(variant + 1);
    for (const vault of vaults) {
      const [x, , z] = vault.at;
      source.spawn = [0, 0, z];
      const run = structureWalk(joinKits([source]));
      const side = Math.sign(x);
      advance(run, 40, 0, side);
      expect(run.nearby()?.source.id).toBe(vault.id);
      run.services.online.air = false;
      advance(run, 1, 0, 0, true);
      expect(run.services.message).toMatch(/air offline/);
      run.services.online.air = true;
      advance(run, 260, 0, side, true);
      expect(run.drives.filter((d) => d.progress === 1).map((d) => d.source.id)).toEqual([
        vault.id,
      ]);
      expect(Math.abs(run.pilot.pose.position.x)).toBeGreaterThan(1.63);
      expect(Math.abs(run.pilot.pose.position.x)).toBeLessThan(2.4);
    }
  });

  it('leases the recovery bed, protects its approach and releases without losing support', () => {
    const source = plan(variant);
    const bed = source.anchors.find((a) => a.kind === 'sleep');
    if (!bed) throw Error('Missing bed');
    source.spawn = [0, 0, bed.at[2]];
    const run = structureWalk(joinKits([source]));
    advance(run, 50, 0, Math.sign(bed.at[0]));
    advance(run, 40);
    const start = run.pilot.pose.position.clone();
    advance(run, 1, 0, 0, true);
    expect(run.services.active?.target).toEqual(bed.pose);
    expect(run.services.active?.target[1]).toBe(ward.bedTop);
    expect(run.services.reserve('14/recovery', 'other')).toBe(false);
    advance(run, 90, 1);
    expect(run.pilot.pose.position).toEqual(start);
    advance(run, 1, 0, 0, true);
    expect(run.services.active).toBeUndefined();
    expect(run.pilot.canStand()).toBe(true);
    expect(run.services.reserve('14/recovery', 'other')).toBe(true);
  });

  it('releases the optical station when its water supply drops', () => {
    const source = plan(variant);
    const bench = source.anchors.find((a) => a.kind === 'use');
    if (!bench) throw Error('Missing bench');
    source.spawn = [0, 0, bench.at[2]];
    const run = structureWalk(joinKits([source]));
    advance(run, 60, 0, Math.sign(bench.at[0]));
    advance(run, 1, 0, 0, true);
    expect(run.services.active?.result).toMatch(/quartz/);
    run.services.online.water = false;
    advance(run, 2);
    expect(run.services.active).toBeUndefined();
    expect(run.pilot.canStand()).toBe(true);
  });
});
