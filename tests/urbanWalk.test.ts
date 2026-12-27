import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import type { Deck } from '@/engine/characters/deck';
import { portWalk } from '@/engine/characters/fieldWalk';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { ResidentPath } from '@/engine/characters/residentPath';
import { round } from '@/engine/characters/residentRoutine';
import { ResidentWalker } from '@/engine/characters/residentTraffic';
import { streetRounds } from '@/engine/characters/streetResidents';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3 } from '@/engine/world/worldTypes';

const cities = ['helios', 'haven', 'rime'] as const;
function street(site: (typeof cities)[number], berth = 0) {
  const port = walkingPorts[site];
  const system = SYSTEMS.find((s) => s.id === port.system);
  if (!system) throw Error('Missing world');
  const field = portWalk(
    new SystemRuntime(system),
    new Concourse(site, 'standard', port.ports[berth]),
  );
  if (!field) throw Error('Missing street link');
  return field;
}

describe('City walking', () => {
  it.each(cities)('keeps the %s retaining walls below the far end of the apron', (site) => {
    const field = street(site);
    field.restoreStreet({ x: 30, z: 75, yaw: 0, orbit: 0, pitch: 0.16 });
    const streets = field.current().city?.streets;
    const pad = streets?.pads[0]?.position,
      port = streets?.port;
    if (!pad || !port) throw Error('Missing port slab');
    const mark = field.restoreStreet({
      x: 20,
      z: port.center[2] - port.depth / 2 - pad[2] + 1,
      yaw: 0,
      orbit: 0,
      pitch: 0.16,
    });
    const visit = new ShipBoarding('preview', [], field);
    if (!mark || !visit.restore(mark) || !visit.walker) throw Error('Blocked at port foundation');
    expect(visit.walker.canStand()).toBe(true);
    const p = visit.walker.pose.position;
    const wall = field.current().solids.find((o) => o.id.endsWith('/foundation/port'));
    if (!wall) throw Error('Missing retaining wall');
    expect(wall.center.y + wall.half.y).toBeLessThan(p.y);
  });
  it.each(cities)('keeps walkers and resident posts on the same long %s grade', (site) => {
    const field = street(site);
    field.restoreStreet({ x: 30, z: 75, yaw: 0, orbit: 0, pitch: 0.16 });
    const streets = field.current().city?.streets;
    const pad = streets?.pads[0]?.position;
    const road = streets?.roads.find(
      (r) => Math.abs(r.grade) > 0.045 && r.size[0] > 78 && (site !== 'rime' || r.center[1] < -35),
    );
    if (!road || !pad) throw Error('Missing graded street');
    const {
      center: [x, y, z],
      size,
      axis,
      grade,
      index,
    } = road;
    const yaw = Math.atan2(-axis.x, -axis.z);
    const mark = field.restoreStreet({
      x: x - axis.x * 25 - pad[0],
      z: z - axis.z * 25 - pad[2],
      yaw,
      orbit: yaw,
      pitch: 0.16,
    });
    const visit = new ShipBoarding('preview', [], field);
    if (!mark || !visit.restore(mark) || !visit.walker) throw Error('Missing upper landing');
    const checkHeight = (point: Vector3) => {
      const current = field.current().city?.streets;
      if (!current) throw Error('Lost street');
      const p = point.clone().applyQuaternion(current.inverse.clone().invert()).add(current.origin);
      const d = (p.x - x) * axis.x + (p.z - z) * axis.z;
      expect(p.y).toBeCloseTo(y + size[1] / 2 + grade * d, 2);
      return d;
    };
    const route = streetRounds(field).find((r) => r.id.includes(`/road/${index}/`));
    if (!route) throw Error('No matching resident route');
    checkHeight(route.start);
    checkHeight(route.end);
    const from = checkHeight(visit.walker.pose.position);
    for (let i = 0; i < 120 * 13; i++)
      visit.tick(1 / 120, { ...neutralWalk, run: true, forward: 1 });
    expect(checkHeight(visit.walker.pose.position) - from).toBeGreaterThan(52);
  });
  it('stays supported on the graded Rime shoulder after jumping off the curb', () => {
    const field = street('rime');
    const mark = field.restoreStreet({ x: 30, z: 116, yaw: Math.PI, orbit: Math.PI, pitch: 0.16 });
    const visit = new ShipBoarding('preview', [], field);
    if (!mark || !visit.restore(mark) || !visit.walker) throw Error('Missing Rime platform');
    const top = field.current().city?.streets.port;
    if (!top) throw Error('Missing port platform');
    for (let i = 0; i < 120 * 4; i++)
      visit.tick(1 / 120, { ...neutralWalk, run: true, forward: 1, jump: i === 105 || i === 220 });
    const frame = field.current().city?.streets;
    if (!frame) throw Error('Lost port');
    const p = visit.walker.pose.position
      .clone()
      .applyQuaternion(frame.inverse.clone().invert())
      .add(frame.origin);
    const shoulder = p.z - top.center[2] - top.depth / 2;
    expect(shoulder).toBeGreaterThan(-0.5);
    // A graded verge may continue the walk, but not a cliff down to ice.
    expect(top.center[1] - p.y).toBeLessThan(0.65 + Math.max(0, shoulder) * Math.tan(Math.PI / 6));
    expect(visit.walker.pose.airborneHeight).toBe(0);
  });
  it.each(cities)('supports local rounds and entry through each %s shop door', (site) => {
    const field = street(site);
    field.restoreStreet({ x: 30, z: 75, yaw: 0, orbit: 0, pitch: 0.16 });
    const location = field.current().city?.streets;
    const plan = location?.urban;
    const pad = location?.pads[0]?.position;
    if (!plan || !pad) throw Error('Missing district');
    const start = ([x, , z]: Position3, yaw: number) => {
      const local = field.restoreStreet({
        x: x - pad[0],
        z: z - pad[2],
        yaw,
        orbit: yaw,
        pitch: 0.16,
      });
      const visit = new ShipBoarding('preview', [], field);
      if (!local || !visit.restore(local)) throw Error('Blocked entrance');
      return visit;
    };
    start(plan.street, plan.yaw);
    const ids = streetRounds(field).map((r) => r.id);
    const walks = plan.walks.filter((w) => w.id !== 'gardens');
    expect(walks.length).toBeGreaterThanOrEqual(4);
    for (const walk of walks) expect(ids).toContain(`${plan.id}/public/${walk.id}`);
    expect(plan.venues.length).toBeGreaterThanOrEqual(2);
    for (const venue of plan.venues) {
      const visit = start(venue.entry, venue.yaw);
      const actor = visit.walker;
      if (!actor) throw Error('Missing walker');
      const p = actor.pose.position;
      expect(field.sheltered(p), venue.name).toBe(false);
      for (let i = 0; i < 240; i++) visit.tick(1 / 120, { ...neutralWalk, forward: 1, run: true });
      expect(Math.hypot(p.x, p.z), venue.name).toBeGreaterThan(3.4);
      expect(field.sheltered(p), venue.name).toBe(true);
      expect(field.current().city?.venueAt(p)).toBe(venue.name);
    }
  });
  it.each(cities)('walks east from the %s north stop to the Gardens lookout', (site) => {
    const field = street(site);
    field.restoreStreet({ x: 30, z: 75, yaw: 0, orbit: 0, pitch: 0.16 });
    const location = field.current().city?.streets;
    const plan = location?.urban;
    const pad = location?.pads[0]?.position;
    const garden = plan?.decks.find((d) => d.id === 'gardens')?.center;
    if (!plan || !pad || !garden) throw Error('Missing gardens');
    const yaw = -Math.PI / 2;
    const mark = field.restoreStreet({
      x: plan.line.x + 6 - pad[0],
      z: garden[2] - pad[2],
      yaw,
      orbit: yaw,
      pitch: 0.16,
    });
    const visit = new ShipBoarding('preview', [], field);
    if (!mark || !visit.restore(mark) || !visit.walker) throw Error('Missing north platform');
    const point = new Vector3();
    const rotation = new Quaternion();
    for (let i = 0; i < 120 * 28; i++) {
      visit.tick(1 / 120, { ...neutralWalk, forward: 1, run: true });
      const frame = field.current().city?.streets;
      if (!frame) throw Error('Lost city');
      point
        .copy(visit.walker.pose.position)
        .applyQuaternion(rotation.copy(frame.inverse).invert())
        .add(frame.origin);
      if (point.x >= garden[0] + 11 || visit.walker.blocked !== 'clear') break;
    }
    expect(point.x).toBeGreaterThanOrEqual(garden[0] + 11);
    expect(point.y).toBeCloseTo(garden[1], 2);
    expect(streetRounds(field).map((r) => r.id)).toContain(`${plan.id}/public/gardens`);
  });
  it('supports the bridge over Haven canal without supporting open water', () => {
    const field = street('haven');
    field.restoreStreet({ x: 30, z: 75, yaw: 0, orbit: 0, pitch: 0.16 });
    const pad = field.current().city?.streets.pads[0]?.position;
    if (!pad) throw Error('Missing berth');
    const bridge = { x: -173 - pad[0], z: 117, yaw: 0, orbit: 0, pitch: 0.2 };
    expect(field.restoreStreet(bridge)).toBeDefined();
    expect(field.current().sample(0, 0)).toBeDefined();
    expect(field.current().sample(0, -5)).toBeUndefined();
    expect(field.restoreStreet({ ...bridge, z: 112 })).toBeUndefined();
  });
  it('crosses all six Haven canal arches between the parapets', () => {
    const field = street('haven');
    field.restoreStreet({ x: 30, z: 75, yaw: 0, orbit: 0, pitch: 0.16 });
    const location = field.current().city?.streets;
    const pad = location?.pads[0]?.position;
    const bridges = location?.urban?.decks.filter((d) => d.id.startsWith('arch-'));
    if (!pad || !bridges) throw Error('Missing canal bridges');
    expect(bridges).toHaveLength(6);
    for (const { id, center } of bridges) {
      const start = field.restoreStreet({
        x: center[0] - pad[0],
        z: center[2] + 17 - pad[2],
        yaw: 0,
        orbit: 0,
        pitch: 0.16,
      });
      const visit = new ShipBoarding('preview', [], field);
      if (!start || !visit.restore(start) || !visit.walker) throw Error(`Blocked access to ${id}`);
      for (let i = 0; i < 120 * 8; i++)
        visit.tick(1 / 120, { ...neutralWalk, forward: 1, run: true });
      const frame = field.current().city?.streets;
      if (!frame) throw Error('Lost city');
      const end = visit.walker.pose.position
        .clone()
        .applyQuaternion(frame.inverse.clone().invert())
        .add(frame.origin);
      expect(end.z, id).toBeLessThan(center[2] - 15);
    }
  });
  it.each(cities)('translates a %s street start from pad 01 without moving the ship', (site) => {
    const field = street(site);
    const ship = field.frame.center.clone();
    const start = { x: 30, z: 71, yaw: Math.PI, orbit: 1.04, pitch: 0.16 };
    const anchor = field.restoreStreet(start);
    if (!anchor) throw Error('No street support');
    const visit = new ShipBoarding('preview', [], field);
    expect(visit.restore(anchor)).toBe(true);
    const walker = visit.walker;
    if (!walker) throw Error('No pilot');
    expect(walker.canStand()).toBe(true);
    expect(field.roaming).toBe(true);
    const relative = field
      .bodyPoint(walker.pose.position, new Vector3())
      .sub(ship)
      .applyQuaternion(field.frame.rotation.clone().invert());
    expect(relative.x).toBeCloseTo(start.x, 1);
    expect(relative.z).toBeCloseTo(start.z, 1);
    expect(walker.pose.orbit).toBeCloseTo(start.orbit, 3);
    expect(field.frame.center).toEqual(ship);
    expect(field.restoreStreet({ ...start, x: NaN })).toBeUndefined();
  });
  it('keeps individual paw levels during crossovers and changes of frame', () => {
    let originY = 0;
    const deck: Deck = {
      id: 'stacked',
      floor: [],
      obstacles: [],
      sample(x, z, referenceY) {
        const onBridge = z < -1.5;
        const high = onBridge && (referenceY === undefined || referenceY > originY + 1);
        return { x, z, height: originY + (high ? 3 : 0), width: 1, depth: 1, grade: 0 };
      },
    };
    const walker = new CharacterController(deck, dogs['crew-pilot']);
    for (let i = 0; i < 165; i++) walker.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    expect(walker.pose.position.z).toBeLessThan(-3);
    expect(walker.pose.position.y).toBe(0);
    expect(walker.canStand()).toBe(true);
    originY = 4;
    expect(walker.reframe(new Quaternion(), new Vector3(0, originY, 0))).toBe(true);
    expect(walker.pose.position.y).toBe(originY);
  });
});

it('returns couriers to their post in a squall and resumes after it clears', () => {
  const path = new ResidentPath();
  const route = round('district/archive', 'courier', new Vector3(), new Vector3(12, 0, 0));
  const hour = route.starts + 2;
  const courier = new ResidentWalker(route, 6, hour);
  const guard = new ResidentWalker({ ...route, duty: 'watch' }, 6, hour);
  let guardTravel = 0;
  for (let i = 0; i < 120 * 30; i++) {
    courier.step(path, 1 / 120, hour, false, false, true);
    guard.step(path, 1 / 120, hour, false, false, true);
    if (i === 120 * 16) guardTravel = guard.pose.travel;
  }
  expect(courier.position.distanceTo(route.start)).toBeLessThan(0.03);
  expect(courier.pose.activity).toBe('rest');
  expect(guard.pose.travel).toBeGreaterThan(guardTravel + 1);
  for (let i = 0; i < 120 * 5; i++) courier.step(path, 1 / 120, hour, false, false, false);
  expect(courier.position.distanceTo(route.start)).toBeGreaterThan(2);
});

const berths = cities.flatMap((site) =>
  walkingPorts[site].ports.map((pad, berth) => ({ site, pad, berth })),
);
it.each(berths)(
  'walks from the $site $pad street exit to the high street and back across tangent grids',
  ({ site, berth, pad }) => {
    const field = street(site, berth);
    const mark = field.restoreStreet({
      x: 30,
      z: 75,
      yaw: Math.PI / 2,
      orbit: Math.PI / 2,
      pitch: 0.16,
    });
    const visit = new ShipBoarding('preview', [], field);
    if (!mark || !visit.restore(mark) || !visit.walker) throw Error('Missing street mark');
    const walker = visit.walker;
    const streets = field.current().city?.streets;
    const route = streets?.urban;
    const home = streets?.pads.find((p) => p.id === pad);
    if (!route || !home) throw Error('Missing plan or home pad');
    const cityPoint = new Vector3();
    const localGoal = new Vector3();
    const approach = route.line.x + (route.line.ramp ? 49 : 12);
    const waypoints = [
      [approach, 75],
      [approach, 117],
      [route.street[0], 117],
    ] as const;
    const crossing = [route.street[0], route.street[2] - route.pad] as const;
    const exit = [home.position[0] + 30, 75] as const;
    for (const [x, z] of [...waypoints, crossing, ...[...waypoints].reverse(), exit]) {
      let reached = false;
      for (let i = 0; i < 120 * 94; i++) {
        const frame = field.current().city?.streets;
        if (!frame) throw Error('Lost city');
        localGoal
          .set(x, 0.4, z + route.pad)
          .sub(frame.origin)
          .applyQuaternion(frame.inverse);
        const p = walker.pose.position;
        if (Math.hypot(p.x - localGoal.x, p.z - localGoal.z) < 0.25) {
          reached = true;
          break;
        }
        const heading = Math.atan2(p.x - localGoal.x, p.z - localGoal.z) - walker.pose.orbit;
        visit.tick(1 / 120, {
          ...neutralWalk,
          run: true,
          forward: Math.cos(heading),
          right: -Math.sin(heading),
        });
      }
      const frame = field.current().city?.streets;
      if (!frame) throw Error('Lost city');
      cityPoint
        .copy(walker.pose.position)
        .applyQuaternion(frame.inverse.clone().invert())
        .add(frame.origin);
      expect(
        reached,
        `Stopped at ${cityPoint.x}, ${cityPoint.y}, ${cityPoint.z - route.pad} (${walker.blocked})`,
      ).toBe(true);
      expect(cityPoint.y).toBeCloseTo(0.4, 2);
    }
  },
  20000,
);
