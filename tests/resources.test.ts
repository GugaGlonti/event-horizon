import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { destination, instance, openings, snap } from '@/engine/stations/destination';
import { plan, resourceBlock } from '@/engine/stations/kits/resources';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function runFor(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(cmd, 1 / 120, i === 0 && use);
}

describe.each([0, 1])('resource yard %i', (variant) => {
  it('keeps the standard loop profile and independent flight and walking placements', () => {
    const p = plan(variant);
    const copy = validateKit(JSON.parse(JSON.stringify(p)));
    expect(copy).toEqual(plan(variant));
    expect(openings(p).map((s) => [s.span, s.height, s.at])).toEqual([
      [12, 5, [0, 0, 2]],
      [12, 5, [0, 0, -22]],
    ]);
    const a = instance('west', p, [0, 0, 0], 0.31);
    const b = snap(a, 'exit', 'east', p);
    const site = destination('depot', [a, b]);
    expect(site.graph.links).toHaveLength(1);
    expect(site.graph.marks.some((m) => m.id === 'east/dispatch')).toBe(true);
    expect(site.graph.boxes.length).toBe(2 * (p.site?.masses.length ?? 0));
    const r = structureWalk(JSON.parse(JSON.stringify(site)));
    expect(r.pilot.canStand()).toBe(true);
    runFor(r, 1080, 1);
    expect(r.pilot.pose.position.z).toBeLessThan(-27);
  });
  it('walks down the loading lane and back with the plant active', () => {
    const r = structureWalk(joinKits([plan(variant)]));
    expect(r.pilot.canStand()).toBe(true);
    runFor(r, 910, 1, 0, true);
    expect(r.pilot.pose.position.z).toBeLessThan(-21);
    expect(r.pilot.pose.position.z).toBeGreaterThan(-22);
    expect(r.drives[0]?.progress).toBe(1);
    runFor(r, 1000, -1);
    expect(r.pilot.pose.position.z).toBeGreaterThan(1);
    expect(r.pilot.pose.position.z).toBeLessThan(2);
  });
  it('operates every actuator, respects utility loss and returns to the original pose', () => {
    const p = plan(variant);
    for (const [i, d] of p.drives.entries()) {
      if (i) p.spawn = [0, 0, d.at[2]];
      const r = structureWalk(joinKits([p]));
      const active = r.nearby();
      expect(active?.source.id).toBe(d.id);
      const moving = active?.moving[0];
      if (!moving) throw Error('Missing moving proxy');
      expect(r.cameraDeck.obstacles).toContain(moving.box);
      const water = d.needs?.includes('water');
      const utility = water ? 'water' : 'power';
      r.services.online[utility] = false;
      runFor(r, 30, 0, 0, true);
      expect(r.services.message).toMatch(/offline/);
      expect(active?.progress).toBe(0);
      r.services.online[utility] = true;
      const origin = moving.box.center.clone();
      runFor(r, 392, 0, 0, true);
      expect(active?.progress).toBe(1);
      expect(moving.box.center.z - origin.z).toBeCloseTo(water ? resourceBlock.sprayStroke : 0);
      expect(moving.box.center.y - origin.y).toBeCloseTo(water ? 0 : -resourceBlock.drillStroke);
      runFor(r, 392, 0, 0, true);
      expect(moving.box.center).toEqual(origin);
    }
  });
  it('reaches monitoring consoles from the aisle and releases each station on E', () => {
    const p = plan(variant);
    for (const anchor of p.anchors) {
      p.spawn = [0, 0, anchor.at[2]];
      const r = structureWalk(joinKits([p]));
      runFor(r, 37, 0, Math.sign(anchor.at[0]));
      runFor(r, 12, 0, 0, true);
      expect(r.services.active?.id).toBe(anchor.id);
      expect(r.services.active?.result).toBeTruthy();
      runFor(r, 12, 0, 0, true);
      expect(r.services.active).toBeUndefined();
      expect(r.pilot.canStand()).toBe(true);
    }
  });
  it('blocks entry into the equipment on each side', () => {
    for (const side of [-1, 1]) {
      const p = plan(variant);
      p.spawn = [0, 0, -3];
      const r = structureWalk(joinKits([p]));
      runFor(r, 240, 0, side);
      expect(r.pilot.pose.position.x * side).toBeLessThan(2.61);
      expect(r.pilot.pose.position.x * side).toBeGreaterThan(1.7);
    }
  });
});
