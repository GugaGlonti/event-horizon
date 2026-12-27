import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Vector3 } from '@/engine/math/linear';
import { cityPlan, hasMarina } from '@/engine/planetary/cityPlan';
import { destination, instance, openings } from '@/engine/stations/destination';
import { residentPassage } from '@/engine/stations/destinationAccess';
import { blockSize, layouts, placeOnStreet, plan } from '@/engine/stations/kits/streets';
import { place } from '@/engine/stations/structureFrame';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';
import { SYSTEMS } from '@/engine/world/systems';

function step(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const movement = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(movement, 1 / 120, i === 0 && use);
}

describe('19 · Urban Streets & Public Spaces', () => {
  for (const [variant, name] of layouts.entries()) {
    it(`walks the full ${name} and crosses between the alleys`, () => {
      const p = plan(variant);
      expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(p);
      expect(openings(p).map((s) => [s.span, s.height, s.at])).toEqual([
        [12, 5, [0, 0, 2]],
        [12, 5, [0, 0, -22]],
      ]);
      const d = destination('street', [instance('main', p)]);
      expect(d.graph.marks.some((m) => m.id === 'main/platform')).toBe(true);
      expect(d.graph.boxes.some((b) => b.buildingId === 'main/clock')).toBe(true);
      const run = structureWalk(d);
      expect(run.pilot.canStand()).toBe(true);
      for (const z of [-11, -10, -9])
        expect(residentPassage(run, new Vector3(-7.59, 0, z), new Vector3(7.59, 0, z))).toBe(true);
      step(run, 960, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(-21);
      step(run, 1020, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    });
    it(`calls the ${name} stop and seats the pilot opposite the street`, () => {
      const p = plan(variant);
      const run = structureWalk(joinKits([p]));
      const flag = run.drives.find((d) => d.source.id === 'signal');
      step(run, 100, 0, 0, true);
      expect(flag?.progress).toBe(1);
      run.services.online.power = false;
      step(run, 100);
      expect(flag?.progress).toBe(0);
      for (const seat of p.anchors.filter((a) => a.kind === 'sit')) {
        p.spawn = seat.at;
        const visitor = structureWalk(joinKits([p]));
        expect(visitor.pilot.canStand()).toBe(true);
        step(visitor, 1, 0, 0, true);
        expect(visitor.services.active?.target).toEqual(seat.pose);
        step(visitor, 1, 0, 0, true);
        expect(visitor.pilot.canStand()).toBe(true);
      }
    });
    it(`enters both ${name} storefronts and closes the doors after leaving`, () => {
      const p = plan(variant);
      for (const door of p.drives.filter((d) => d.kind === 'auto')) {
        const [x, , z] = door.at;
        const side = Math.sign(x);
        p.spawn = [0, 0, z];
        const run = structureWalk(joinKits([p]));
        const gate = run.drives.find((d) => d.source.id === door.id);
        expect(gate?.progress).toBe(0);
        step(run, 380, 0, side);
        expect(run.pilot.pose.position.x * side).toBeGreaterThan(7.5);
        expect(gate?.progress).toBe(1);
        step(run, 300, 0, -side);
        expect(run.pilot.pose.position.x * side).toBeLessThan(2);
        expect(gate?.progress).toBe(0);
      }
    });
  }
  it('reaches the market stall from the promenade and returns to the street', () => {
    const p = plan(1);
    p.spawn = [0, 0, -16];
    const run = structureWalk(joinKits([p]));
    const pos = run.pilot.pose.position;
    for (let i = 0; i < 220 && pos.x < 4; i++) step(run, 1, 0, 1);
    step(run, 1, 0, 0, true);
    expect(run.services.active?.id).toBe('citrus');
    step(run, 180, 0, -1, true);
    expect(pos.x).toBeLessThan(1);
  });
  it('places a 24 m kit on a real oblique Helios road between intersection overlaps', () => {
    const capital = SYSTEMS.flatMap((s) => s.bodies)
      .flatMap((b) => b.settlements ?? [])
      .find(hasMarina);
    if (!capital) throw Error('Missing Helios city');
    const { roads } = cityPlan(capital);
    const street = roads.find(
      (r) =>
        r.size[0] > 56 &&
        r.size[2] >= blockSize.width &&
        Math.abs(r.orientation[1]) > 0.15 &&
        Math.abs(r.orientation[1]) < 0.6,
    );
    if (!street) throw Error('Missing oblique boulevard');
    const room = placeOnStreet('civic', street, 0, 5);
    const [x, y, z] = street.center;
    const angle = 2 * Math.atan2(street.orientation[1], street.orientation[3]);
    for (const socket of openings(room.plan)) {
      const [sx, sy, sz] = place(socket.at, room);
      const along = socket.id === 'entry' ? -7 : 17;
      expect(sx).toBeCloseTo(x + Math.cos(angle) * along, 6);
      expect(sz).toBeCloseTo(z - Math.sin(angle) * along, 6);
      expect(sy).toBeCloseTo(y + street.size[1] / 2);
    }
    expect(structureWalk(destination('test', [room])).pilot.canStand()).toBe(true);
    const narrow = roads.find((r) => r.size[2] < blockSize.width);
    if (!narrow) throw Error('Missing side street');
    expect(() => placeOnStreet('too-narrow', narrow)).toThrow(RangeError);
    expect(() => placeOnStreet('past-end', street, 0, street.size[0] / 2)).toThrow(RangeError);
  });
});
