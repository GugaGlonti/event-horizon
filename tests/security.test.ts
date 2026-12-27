import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { destination, instance } from '@/engine/stations/destination';
import { lineOfSight, residentPassage } from '@/engine/stations/destinationAccess';
import { plan, securityLayouts } from '@/engine/stations/kits/security';
import { place } from '@/engine/stations/structureFrame';
import { structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
describe('Security & Defense', () => {
  it.each(securityLayouts)('compiles %s and traverses both ways without utility power', (name) => {
    const layout = plan(securityLayouts.indexOf(name));
    const site = destination('checkpoint', [instance('watch', layout)]);
    expect(site.graph.boxes.map((b) => b.buildingId)).toEqual(['watch/citadel', 'watch/lookout']);
    expect(site.seams.map((x) => [x.width, x.height])).toEqual([
      [12, 5],
      [12, 5],
    ]);
    const run = structureWalk(JSON.parse(JSON.stringify(site)));
    expect(run.pilot.canStand()).toBe(true);
    run.services.online.power = false;
    for (let i = 0; i < 700; i++) run.step({ ...neutralWalk, forward: 1, run: true }, dt, i === 0);
    expect(run.pilot.pose.position.z).toBeLessThan(-17);
    for (let i = 0; i < 700; i++) run.step({ ...neutralWalk, forward: -1, run: true }, dt);
    expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    for (const a of layout.anchors) {
      const guest = structureWalk(
        destination('desk', [instance('visit', { ...layout, spawn: a.at })]),
      );
      expect(guest.pilot.canStand()).toBe(true);
      if (a.kind === 'staff') continue;
      guest.step(neutralWalk, dt, true);
      expect(guest.services.active?.id).toBe(a.id);
      guest.step(neutralWalk, dt, true);
      expect(guest.services.active).toBeUndefined();
      expect(guest.pilot.canStand()).toBe(true);
    }
  });

  it.each([0, 0.81])('keeps gate sightlines and patrol clearance in sync at yaw %d', (yaw) => {
    const room = instance('guard', plan(), [13, 3, -7], yaw);
    const site = destination('station', [room]);
    const run = structureWalk(site);
    function mark(key: string, h = 0) {
      const m = site.graph.marks.find((m) => m.id === `guard/${key}`);
      if (!m) throw Error(key);
      const pos = new Vector3(...m.at);
      pos.y += h;
      return pos;
    }
    function check(open: boolean) {
      expect(residentPassage(run, mark('queue'), mark('clearance'))).toBe(open);
      expect(lineOfSight(run.deck.obstacles, mark('queue', 1.22), mark('clearance', 1.22))).toBe(
        open,
      );
    }
    check(false);
    expect(lineOfSight(run.deck.obstacles, mark('overwatch'), mark('checkpoint', 1.04))).toBe(true);
    for (let i = 0; i < 130; i++) run.step(neutralWalk, dt, i === 0);
    check(true);
    expect(residentPassage(run, mark('clearance'), mark('relief'))).toBe(true);
    for (let i = 0; i < 130; i++) run.step(neutralWalk, dt, i === 0);
    check(false);
  });

  it.each(securityLayouts)('leaves patrol access behind both shields in %s', (name) => {
    const room = instance('watch', plan(securityLayouts.indexOf(name)), [7, 0, 9], 0.51);
    const site = destination('station', [room]);
    const run = structureWalk(site);
    const covers = room.plan.site?.marks?.filter((m) => m.kind === 'cover') ?? [];
    expect(covers).toHaveLength(2);
    for (const mark of covers) {
      const [x, , z] = mark.at;
      const point = (u: number, h: number, w: number) => new Vector3(...place([u, h, w], room));
      expect(residentPassage(run, point(0, 0, z), point(x, 0, z))).toBe(true);
      expect(residentPassage(run, point(x, 0, z), point(x, 0, z + 2))).toBe(false);
      expect(lineOfSight(run.deck.obstacles, point(x, 0.9, z), point(x, 0.9, z + 2))).toBe(false);
      expect(lineOfSight(run.deck.obstacles, point(x, 1.42, z), point(x, 1.42, z + 2))).toBe(true);
    }
  });

  it('allows visibility between holding-room bars without a resident path', () => {
    const r = structureWalk(destination('custody', [instance('bay', plan())]));
    const point = (x: number, y: number) => new Vector3(x, y, -1.65);
    expect(residentPassage(r, point(-1.6, 0), point(-3.9, 0))).toBe(false);
    expect(lineOfSight(r.deck.obstacles, point(-1.6, 1.55), point(-3.9, 1.55))).toBe(true);
    expect(lineOfSight(r.deck.obstacles, point(-1.6, 1.02), point(-3.9, 1.02))).toBe(false);
  });
});
