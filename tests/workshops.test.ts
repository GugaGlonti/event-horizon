import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { plan, workshop } from '@/engine/stations/kits/workshops';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function advance(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const input = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(input, 1 / 120, i === 0 && use);
}

describe.each([0, 1])('workshop layout %i', (variant) => {
  it('round-trips the repair bays and keeps both portal approaches clear', () => {
    const source = plan(variant);
    const copy = validateKit(JSON.parse(JSON.stringify(source)));
    expect(copy).toEqual(plan(variant));
    expect(copy.drives).toHaveLength(variant + 1);
    const run = structureWalk(joinKits([copy]));
    advance(run, 620, 1);
    expect(run.pilot.pose.position.z).toBeLessThan(-9);
    expect(run.pilot.pose.position.z).toBeGreaterThan(-10);
    advance(run, 740, -1);
    expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    expect(run.pilot.pose.position.z).toBeLessThan(2);
    expect(run.drives.every((d) => d.progress === 0)).toBe(true);
  });

  it('operates one hoist at a time from the corresponding control and carries its proxy', () => {
    const source = plan(variant);
    for (const panel of source.drives) {
      source.spawn = [Math.sign(panel.at[0]) * 1.15, 0, panel.at[2]];
      const before = JSON.stringify(source);
      const run = structureWalk(joinKits([source]));
      const active = run.nearby();
      expect(active?.source.id).toBe(panel.id);
      if (!active) throw Error('Missing hoist');
      const moving = active.moving[0];
      if (!moving) throw Error('Missing engine proxy');
      expect(run.cameraDeck.obstacles).toContain(moving.box);
      const bottom = moving.box.center.y;
      advance(run, 102, 0, 0, true);
      expect(moving.box.center.y).toBeCloseTo(bottom + workshop.rise / 2);
      advance(run, 110);
      expect(moving.box.center.y).toBeCloseTo(bottom + workshop.rise);
      expect(run.drives.filter((d) => d.progress > 0)).toEqual([active]);
      advance(run, 212, 0, 0, true);
      expect(moving.box.center.y).toBeCloseTo(bottom);
      expect(JSON.stringify(source)).toBe(before);
    }
  });

  it('blocks the pilot at the fixed cradle and opposing equipment', () => {
    const p = plan(variant);
    p.spawn = [0, 0, workshop.bayZ];
    for (const side of [-1, 1]) {
      const run = structureWalk(joinKits([p]));
      advance(run, 260, 0, side);
      const edge =
        side > 0 && variant === 0 ? 4.65 - workshop.benchDepth / 2 : workshop.bayX - 1.32;
      expect(Math.abs(run.pilot.pose.position.x)).toBeLessThan(edge);
      expect(Math.abs(run.pilot.pose.position.x)).toBeGreaterThan(edge - 0.8);
    }
  });
});
