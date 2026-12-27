import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { hangar, plan } from '@/engine/stations/kits/hangars';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
function move(run: StructureRun, ticks: number, forward = 0, right = 0) {
  const input = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(input, dt);
}

describe('Hangars & Landing Pads', () => {
  it.each([0, 1])(
    'preserves both seams, fixed records and moving hardware in layout %i',
    (variant) => {
      const p = plan(variant);
      const record = JSON.stringify(p);
      expect(JSON.stringify(validateKit(plan(variant)))).toBe(record);
      const copy = validateKit(JSON.parse(record));
      const run = structureWalk(joinKits([copy]));
      const shutter = run.drives[0];
      expect(shutter?.moving).toHaveLength(2);
      for (const panel of shutter?.moving ?? []) {
        expect(run.cameraDeck.obstacles).toContain(panel.box);
        expect(run.deck.obstacles).toContain(panel.box);
      }
      move(run, 240, 1);
      expect(JSON.stringify(copy)).toBe(record);
    },
  );
  it('automatically opens the hangar from both approaches and seals it after passage', () => {
    const p = plan();
    const run = structureWalk(joinKits([p]));
    const pilot = run.pilot.pose.position;
    const gate = run.drives[0];
    for (const direction of [1, -1]) {
      let open = 0;
      for (let i = 0; i < 960; i++) {
        run.step({ ...neutralWalk, forward: direction, run: true }, dt);
        open = Math.max(open, gate?.progress ?? 0);
      }
      expect(open).toBe(1);
      if (direction === 1) expect(pilot.z).toBeLessThan(3 - p.length);
      else expect(pilot.z).toBeGreaterThan(1);
      expect(gate?.progress).toBe(0);
    }
  });
  it('stops at the closed launch shutter, retracts both leaves and refuses to crush a pilot', () => {
    const run = structureWalk(joinKits([plan(1)]));
    const pilot = run.pilot.pose.position;
    const gate = run.drives[0];
    if (!gate) throw Error('Missing launch shutter');
    const z = gate.origin[2];
    run.step(neutralWalk, dt, true);
    expect(gate.target).toBe(false);
    move(run, 240, 1);
    expect(pilot.z).toBeGreaterThan(z);
    expect(pilot.z).toBeLessThan(z + 1);
    expect(run.nearby()).toBe(gate);
    run.step(neutralWalk, dt, true);
    move(run, 200);
    for (const panel of gate.moving)
      expect(Math.abs(panel.box.center.x) - panel.box.half.x).toBeGreaterThan(hangar.aperture / 2);
    for (let i = 0; i < 150 && pilot.z > z + 0.26; i++)
      run.step({ ...neutralWalk, forward: 1, run: true }, dt);
    run.step(neutralWalk, dt, true);
    move(run, 230);
    expect(gate.target).toBe(false);
    expect(gate.progress).toBeGreaterThan(0.1);
    expect(Math.abs(pilot.z - z)).toBeLessThan(0.5);
    move(run, 650, 1);
    expect(pilot.z).toBeLessThan(-21);
    expect(gate.progress).toBe(0);
  });
  it.each([-1, 1])('blocks bypasses through the shutter pocket at side %i', (s) => {
    const run = structureWalk(joinKits([plan(1)]));
    move(run, 195, 0, s);
    move(run, 260, 1);
    const { x, z } = run.pilot.pose.position;
    expect(Math.abs(x)).toBeGreaterThan(hangar.aperture / 2);
    expect(z).toBeGreaterThan(-5.5);
    expect(z).toBeLessThan(-4);
  });
});

it('traverses the overhead gantry from the side console with both live camera proxies', () => {
  const p = plan();
  p.spawn = [-6.3, 0, -6];
  const run = structureWalk(joinKits([p]));
  const crane = run.nearby();
  if (crane?.source.id !== 'crane') throw Error('Missing gantry console');
  expect(crane.moving).toHaveLength(2);
  for (const offset of [6, 0]) {
    run.step(neutralWalk, dt, true);
    move(run, 480);
    for (const { box, start } of crane.moving) {
      expect(run.cameraDeck.obstacles).toContain(box);
      expect(box.center.z).toBeCloseTo(start[2] + offset);
      expect(box.center.y - box.half.y).toBeGreaterThan(4);
    }
  }
});
