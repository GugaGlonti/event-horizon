import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { plan, residences } from '@/engine/stations/kits/habitation';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

const dt = FLIGHT_STEP_CONFIG.fixedStep;
function command(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(cmd, dt, use && i === 0);
}
function visit(variant: number, x: number, z: number) {
  const p = plan(variant);
  p.spawn = [x, 0, z];
  return structureWalk(joinKits([p]));
}

describe('Habitation & Accommodation', () => {
  for (const [variant, name] of residences.entries()) {
    it(`walks through ${name} both ways with independent occupancy`, () => {
      const p = plan(variant);
      const copy = validateKit(JSON.parse(JSON.stringify(p)));
      expect(copy).toEqual(plan(variant));
      const run = structureWalk(joinKits([copy]));
      expect(run.pilot.canStand()).toBe(true);
      command(run, 1, 0, 0, true);
      const bed = run.services.active;
      expect(bed?.kind).toBe('sleep');
      expect(bed?.target).toEqual(p.anchors[0]?.pose);
      expect(run.services.reserve(bed?.key ?? '', 'guest')).toBe(false);
      command(run, 120, 1);
      expect(run.pilot.pose.position.z).toBe(p.spawn[2]);
      command(run, 1, 0, 0, true);
      expect(run.services.active).toBeUndefined();
      expect(bed?.occupant).toBe('');
      expect(run.pilot.canStand()).toBe(true);
      command(run, 480, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(-9);
      command(run, 600, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
      expect(JSON.stringify(p)).toEqual(JSON.stringify(copy));
    });
    it(`can occupy each ${name} fixture and leave it safely`, () => {
      for (const a of plan(variant).anchors) {
        const run = visit(variant, a.at[0], a.at[2]);
        expect(run.pilot.canStand(), a.id).toBe(true);
        command(run, 1, 0, 0, true);
        expect(run.services.active?.id, a.id).toBe(a.id);
        if (a.pose) expect(run.services.active?.target).toEqual(a.pose);
        if (a.kind === 'use') expect(run.services.active?.result).toBeTruthy();
        command(run, 1, 0, 0, true);
        expect(run.services.active).toBeUndefined();
        expect(run.pilot.canStand()).toBe(true);
      }
    });
  }
  it('enters the wet room through the open screen and stops at a closed one', () => {
    const run = visit(0, 0, -6.87);
    command(run, 180, 0, 1);
    expect(run.pilot.pose.position.x).toBeLessThan(1);
    command(run, 120, 0, 0, true);
    expect(run.drives[0]?.progress).toBe(1);
    command(run, 180, 0, 1);
    expect(run.pilot.pose.position.x).toBeGreaterThan(3);
    command(run, 1, 0, 0, true);
    expect(run.services.active?.id).toBe('basin');
    command(run, 1, 0, 0, true);
    command(run, 180, 0, -1);
    expect(run.pilot.pose.position.x).toBeLessThan(0);
  });
  it('requires water in the bathroom and galley and air in the sleep pods', () => {
    for (const a of plan(1).anchors) {
      if (!a.needs) continue;
      for (const circuit of a.needs) {
        const run = visit(1, a.at[0], a.at[2]);
        run.services.online[circuit] = false;
        command(run, 1, 0, 0, true);
        expect(run.services.active).toBeUndefined();
        expect(run.services.message).toMatch(/offline/);
      }
    }
  });
});
