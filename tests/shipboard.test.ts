import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { destination, instance, route, snap } from '@/engine/stations/destination';
import { lineOfSight, residentPassage } from '@/engine/stations/destinationAccess';
import { boardingZ, lockZ, plan, shipTypes } from '@/engine/stations/kits/shipboard';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function runFor(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const input = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(input, FLIGHT_STEP_CONFIG.fixedStep, use && i === 0);
}
function visit(x: number, z: number) {
  const p = plan();
  p.spawn = [x, 0, z];
  return structureWalk(joinKits([p]));
}
describe('Spacecraft Interiors & EVA', () => {
  for (const [variant, name] of shipTypes.entries()) {
    it(`walks the ${name} between both narrow axial collars`, () => {
      const p = plan(variant);
      const copy = validateKit(JSON.parse(JSON.stringify(p)));
      expect(copy).toEqual(plan(variant));
      const assembly = destination('ship', [instance('cutter', copy)]);
      expect(assembly.seams.map((s) => s.opening)).toEqual([
        { width: 2.2, height: 2.3 },
        { width: 2.2, height: 2.3 },
      ]);
      expect(assembly.graph.boxes.length).toBe(3);
      const run = structureWalk(assembly);
      expect(run.pilot.canStand()).toBe(true);
      runFor(run, 1, 0, 0, true);
      expect(run.services.active?.id).toBe('helm');
      runFor(run, 1, 0, 0, true);
      expect(run.services.active).toBeUndefined();
      runFor(run, 720, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(-15);
      runFor(run, 720, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
      expect(run.pilot.pose.position.x).toBeCloseTo(0);
      expect(JSON.stringify(copy)).toBe(JSON.stringify(p));
    });
    it(`reserves every ${name} station and leaves its approach clear`, () => {
      for (const a of plan(variant).anchors) {
        const p = plan(variant);
        p.spawn = a.at;
        const run = structureWalk(joinKits([p]));
        expect(run.pilot.canStand(), a.id).toBe(true);
        runFor(run, 1, 0, 0, true);
        expect(run.services.active?.id, a.id).toBe(a.id);
        expect(run.services.reserve(`24/${a.id}`, 'guest')).toBe(false);
        runFor(run, 1, 0, 0, true);
        expect(run.pilot.canStand()).toBe(true);
      }
    });
  }
  it('transforms boarding and EVA locations with a rotated ship and keeps the central link walkable', () => {
    const bow = instance('bow', plan(), [13, 2, 20], Math.PI / 2);
    const stern = snap(bow, 'exit', 'stern', plan(1));
    const site = destination('dock', [bow, stern]);
    expect(route(site.graph, 'bow', 'stern')).toEqual(['bow', 'stern']);
    const mark = (kind: string) => site.graph.marks.find((m) => m.kind === kind)?.at;
    expect(mark('boarding')?.[0]).toBeCloseTo(13 + boardingZ);
    expect(mark('eva')?.[0]).toBeCloseTo(13 + lockZ);
    expect(mark('eva')?.[2]).toBeCloseTo(20 - 2.13);
    const run = structureWalk(site);
    expect(residentPassage(run, new Vector3(-2, 2, 20), new Vector3(-4, 2, 20))).toBe(true);
    runFor(run, 1320, 1);
    expect(run.pilot.pose.position.x).toBeLessThan(-19);
  });
  it('moves the inner paired leaves while keeping both exterior hatches sealed', () => {
    const run = visit(0.34, lockZ);
    const start = new Vector3(0.34, 1, lockZ),
      end = new Vector3(2.03, 1, lockZ);
    expect(lineOfSight(run.deck.obstacles, start, end)).toBe(false);
    runFor(run, 100, 0, 0, true);
    expect(run.drives.find((d) => d.source.id === 'inner')?.progress).toBe(1);
    expect(lineOfSight(run.deck.obstacles, start, end)).toBe(true);
    runFor(run, 140, 0, 1);
    expect(run.pilot.pose.position.x).toBeGreaterThan(1.7);
    expect(run.pilot.pose.position.x).toBeLessThan(2.2);
    runFor(run, 1, 0, 0, true);
    expect(run.services.active?.id).toBe('tether');
    runFor(run, 1, 0, 0, true);
    runFor(run, 85, 0, -1);
    expect(run.pilot.pose.position.x).toBeLessThan(1);
    const boarding = visit(0, boardingZ);
    runFor(boarding, 180, 0, 1);
    expect(boarding.pilot.pose.position.x).toBeLessThan(2.2);
    runFor(boarding, 1, 0, 0, true);
    expect(boarding.services.active?.id).toBe('seal');
  });
  it('blocks unpowered maintenance and lifts the drive cover independently of the EVA hatch', () => {
    const run = visit(-0.52, lockZ);
    const panel = run.nearby();
    expect(panel?.source.id).toBe('service');
    run.services.online.power = false;
    runFor(run, 120, 0, 0, true);
    expect(panel?.progress).toBe(0);
    run.services.online.power = true;
    runFor(run, 120, 0, 0, true);
    expect(panel?.moving[0]?.box.center.y).toBeCloseTo(1.96);
    expect(run.drives.find((d) => d.source.id === 'inner')?.progress).toBe(0);
  });
});
