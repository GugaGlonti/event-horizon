import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { destination, instance, openings, snap } from '@/engine/stations/destination';
import { residentPassage } from '@/engine/stations/destinationAccess';
import { plan, sites } from '@/engine/stations/kits/frontier';
import { place } from '@/engine/stations/structureFrame';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function runSteps(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const cmd = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(cmd, 1 / 120, i === 0 && use);
}

describe('frontier expedition station', () => {
  for (const [variant, name] of sites.entries()) {
    it(`compiles ${name} into a deterministic destination with supported sockets and marks`, () => {
      const p = plan(variant);
      expect(JSON.stringify(p)).toEqual(JSON.stringify(plan(variant)));
      expect(openings(p).map((o) => [...o.at, o.span, o.height])).toEqual([
        [0, 0, 2, 12, 5],
        [0, 0, -22, 12, 5],
      ]);
      const room = instance('survey', p, [72, 5, 12], 0.65);
      const site = destination('frontier', [room]);
      const run = structureWalk(JSON.parse(JSON.stringify(site)));
      expect(run.pilot.canStand()).toBe(true);
      expect(site.graph.boxes.length).toBe(p.site?.masses.length);
      for (const mark of p.site?.marks ?? []) {
        const actual = site.graph.marks.find((m) => m.id === `survey/${mark.id}`);
        expect(actual?.at).toEqual(place(mark.at, room));
        if (mark.kind === 'camera') continue;
        const at = new Vector3(...place(mark.at, room));
        expect(residentPassage(run, at, at)).toBe(true);
      }
      for (const x of [-1.76, 0, 1.76]) {
        const near = new Vector3(...place([x, 0, 1.33], room));
        const far = new Vector3(...place([x, 0, -21.33], room));
        expect(residentPassage(run, near, far)).toBe(true);
      }
    });
    it(`sweeps the ${name} decon arch past the pilot and through both links`, () => {
      const run = structureWalk(destination('test', [instance('station', plan(variant))]));
      const wash = run.nearby();
      expect(wash?.key).toBe('station/wash');
      runSteps(run, 210, 0, 0, true);
      expect(wash?.progress).toBe(1);
      expect(wash?.moving).toHaveLength(3);
      for (const part of wash?.moving ?? []) {
        expect(part.box.center.z).toBeCloseTo(0.52);
        expect(run.cameraDeck.obstacles).toContain(part.box);
      }
      expect(run.pilot.canStand()).toBe(true);
      runSteps(run, 820, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(-21);
      runSteps(run, 880, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
      expect(run.pilot.pose.position.x).toBeCloseTo(0);
    });
    it(`allows an independent ${name} storm screen cycle from the shelter`, () => {
      const p = plan(variant);
      const drive = p.drives.find((d) => d.id === 'shutter');
      if (!drive) throw Error('Missing shutter');
      p.spawn = drive.at;
      const run = structureWalk(destination('case', [instance('camp', p)]));
      expect(run.pilot.canStand()).toBe(true);
      const screen = run.nearby();
      expect(screen?.key).toBe('camp/shutter');
      runSteps(run, 150, 0, 0, true);
      expect(screen?.progress).toBe(1);
      expect(screen?.moving).toHaveLength(2);
      for (const leaf of screen?.moving ?? [])
        expect(Math.abs(leaf.box.center.z + 10)).toBeCloseTo(1.415);
      runSteps(run, 150, 0, 0, true);
      expect(screen?.progress).toBe(0);
      runSteps(run, 200, 0, variant === 0 ? -1 : 1);
      expect(Math.abs(run.pilot.pose.position.x)).toBeLessThan(5.62);
      expect(Math.abs(run.pilot.pose.position.x)).toBeGreaterThan(4.5);
    });
    it(`reaches ${name} fixtures from the aisle and releases each lease`, () => {
      for (const fixture of plan(variant).anchors) {
        const p = plan(variant);
        p.spawn = [0, 0, fixture.at[2]];
        const run = structureWalk(destination('test', [instance('station', p)]));
        const at = new Vector3(...fixture.at);
        expect(residentPassage(run, run.pilot.pose.position, at)).toBe(true);
        for (
          let i = 0;
          i < 160 && Math.abs(run.pilot.pose.position.x) < Math.abs(fixture.at[0]) - 0.15;
          i++
        )
          runSteps(run, 1, 0, Math.sign(fixture.at[0]));
        runSteps(run, 30);
        expect(run.fixture()?.id).toBe(fixture.id);
        runSteps(run, 1, 0, 0, true);
        expect(run.services.active?.kind).toBe(fixture.kind);
        runSteps(run, 1, 0, 0, true);
        expect(run.services.active).toBeUndefined();
        expect(run.pilot.canStand()).toBe(true);
      }
    });
  }
  it('reuses the same 24 m bay interval with either habitat', () => {
    const first = instance('north', plan());
    const second = snap(first, 'exit', 'south', plan(1));
    expect(second.z).toBe(-24);
    const site = destination('twin', [first, second]);
    expect(site.graph.links).toHaveLength(1);
    const run = structureWalk(site);
    runSteps(run, 1600, 1);
    expect(run.pilot.pose.position.z).toBeLessThan(-45);
  });
});
