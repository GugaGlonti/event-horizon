import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { residentPassage } from '@/engine/stations/destinationAccess';
import { rimeSite } from '@/engine/stations/rime';
import { rimeRooms } from '@/engine/stations/rimeRooms';
import { structureWalk } from '@/engine/stations/structureWalk';

function start(x: number, z: number) {
  const site = structuredClone(rimeSite);
  const i = site.sections.findIndex((s) => s.key === 'hall');
  const section = site.sections[i];
  if (!section) throw Error('Missing terminal');
  section.plan.spawn = [x, 0, z];
  const run = structureWalk(site, i);
  expect(run.pilot.canStand()).toBe(true);
  return run;
}
const point = (x: number, z: number) => new Vector3(x, 0, z);

describe('Rime east hall', () => {
  it.each(rimeRooms)(
    'keeps $title accessible on foot from the main aisle',
    ({ x, id, opening }) => {
      const run = start(x, -73);
      const mark = rimeSite.graph.marks.find((m) => m.id === `hall/east-${id}`);
      expect(mark?.at[0]).toBe(x);
      expect(residentPassage(run, point(x, -73), point(x, -82.5))).toBe(true);
      const panel = x + opening / 2 + 0.63;
      expect(residentPassage(run, point(panel, -73), point(panel, -80))).toBe(false);
      for (let i = 0; i < 296; i++) run.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
      expect(run.pilot.pose.position.z).toBeLessThan(-82.5);
      for (let i = 0; i < 338; i++) run.step({ ...neutralWalk, forward: -1, run: true }, 1 / 120);
      expect(run.pilot.pose.position.z).toBeGreaterThan(-74.2);
    },
  );
  it('reaches the viewing rail without stepping through the glazing', () => {
    const run = start(13, -73);
    expect(residentPassage(run, point(13, -73), point(13, -85.91))).toBe(true);
    expect(residentPassage(run, point(13, -85.91), point(13, -87.5))).toBe(false);
  });
  it('joins the supply yard floor, clear dispatch route and solid racks', () => {
    const run = start(88, -74);
    const pass = (x: number, z: number, u: number, v: number) =>
      residentPassage(run, point(x, z), point(u, v));
    expect(pass(-28, -74, 109, -74)).toBe(true);
    expect(pass(99.2, -74, 99.2, -90.1)).toBe(true);
    expect(pass(101.1, -74, 101.1, -70.3)).toBe(true);
    expect(pass(101.1, -74, 101.1, -68.37)).toBe(false);
    for (let i = 0; i < 370; i++) run.step({ ...neutralWalk, right: 1, run: true }, 1 / 120);
    expect(run.pilot.pose.position.x).toBeGreaterThan(99.2);
    expect(run.pilot.pose.position.y).toBeCloseTo(0);
  });
});
