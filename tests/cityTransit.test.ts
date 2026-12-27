import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { CityTransit } from '@/engine/characters/cityTransit';
import { Concourse } from '@/engine/characters/concourse';
import { portWalk } from '@/engine/characters/fieldWalk';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import type { WalkingObstacle } from '@/engine/characters/walkingScenery';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { snapshotSchema } from '@/engine/network/protocol';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { transitLine, transitPose, transitSolids } from '@/engine/planetary/urbanTransit';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const sites = ['helios', 'haven', 'rime'] as const;
const dt = 1 / 120;
function route(site: (typeof sites)[number]) {
  const port = walkingPorts[site];
  const system = SYSTEMS.find((s) => s.id === port.system);
  const body = system?.bodies.find((b) => b.id === port.body);
  const city = body?.settlements?.find((c) => `${c.id}-spaceport` === port.station);
  const line = city && transitLine(city);
  if (!system || !body || !city || !line) throw new Error('Missing line');
  return { system, body, city, line };
}

function isolated(site: (typeof sites)[number], x: number, start = 2, z = 0) {
  const { line } = route(site);
  const obstacles: WalkingObstacle[] = [];
  const ride = new CityTransit(
    line,
    new Vector3(line.x, line.y, line.a),
    new Quaternion(),
    obstacles,
    start,
  );
  const deck = {
    id: line.site,
    obstacles,
    floor: [],
    sample: (x: number, z: number, y?: number) => ride.sample(x, z, y),
  };
  const walker = new CharacterController(deck, dogs['crew-pilot'], x, z, Math.PI / 2);
  walker.pose.orbit = Math.PI / 2;
  const step = (t: number, forward = 0, jump = false) => {
    ride.carry(walker, t);
    walker.step({ ...neutralWalk, forward, run: true, jump }, dt);
  };
  return { line, walker, p: walker.pose.position, step, ride };
}

describe('City transit', () => {
  it.each(sites)('synchronizes %s departures, holds and gate strokes', (site) => {
    const { line, city } = route(site);
    expect(transitSolids(city).length).toBeLessThanOrEqual(7);
    for (let i = -40; i < 240; i++) {
      const time = i / 2;
      const pose = transitPose(line, time);
      expect(transitPose(line, time + line.period * 10)).toEqual(pose);
      if (pose.open > 0) expect([line.a, line.b]).toContain(pose.z);
    }
  });
  it.each(sites)(
    'boards %s, rides across actual tangent changes and walks onto the second platform',
    (site) => {
      const { system, body, city, line } = route(site);
      const world = new SystemRuntime(system);
      world.update(2);
      const station = new Concourse(site);
      const field = portWalk(world, station);
      if (!field) throw new Error('Missing berth');
      const up = surfaceDirection(city.latitude, city.longitude);
      const rot = tangentFrame(up);
      const centre = up.clone().multiplyScalar(body.radius + city.elevation);
      const approach = line.ramp ? 49 : 12;
      const start = new Vector3(line.x + approach, 0.4, line.a)
        .applyQuaternion(rot)
        .add(centre)
        .normalize();
      const frame = new Quaternion().setFromUnitVectors(up, start).multiply(rot).normalize();
      expect(field.restoreGround(frame.toArray(), 0, 0)).toBe(true);
      const access = new ShipBoarding('ship', [], field);
      const yaw = Math.PI / 2;
      expect(access.restore({ x: 0, z: 0, yaw, orbit: yaw, pitch: 0.25 })).toBe(true);
      const walker = access.walker;
      if (!walker) throw new Error('Missing walker');
      const local = () =>
        field
          .bodyPoint(walker.pose.position, new Vector3())
          .sub(centre)
          .applyQuaternion(rot.clone().invert());
      const tick = (time: number, forward = 0) => {
        world.update(line.period + time);
        access.tick(dt, { ...neutralWalk, forward, run: true });
      };
      const ticks = Math.round((approach / 4.2 + 0.36) * 120);
      for (let i = 0; i < ticks; i++) tick(4 + (i - ticks) * dt, 1);
      for (let i = 0; i < 35; i++) tick(4 + i * dt);
      expect(local().x - line.x).toBeLessThan(1);
      expect(field.sheltered(walker.pose.position)).toBe(true);
      const offset = local().z - line.a;
      expect(Math.abs(offset)).toBeLessThan(0.2);
      const arrival = line.period / 2;
      let saved: number[] | undefined;
      for (let i = 0; i <= line.travel * 4; i++) {
        const time = line.dwell + i / 4;
        tick(time);
        expect(local().z - offset, `${site} at ${time}`).toBeCloseTo(transitPose(line, time).z, 3);
        if (i === line.travel * 2 + 8) {
          const patch = field.current();
          saved = patch.city?.transit?.safeFrame(walker.pose.position, patch.frame);
        }
      }
      for (let i = 0; i < 212; i++) tick(arrival + 1 + i * dt, -1);
      expect(local().x - line.x).toBeGreaterThan(3);
      expect(walker.canStand()).toBe(true);
      expect(field.sheltered(walker.pose.position)).toBe(false);
      expect(saved).toBeDefined();
      for (let i = 0; i < 230; i++) tick(arrival + 3 + i * dt, 1);
      expect(field.sheltered(walker.pose.position)).toBe(true);
      for (let i = 0; i <= line.travel * 4; i++) tick(arrival + line.dwell + i / 4);
      expect(local().z - offset).toBeCloseTo(line.a, 1);
      for (let i = 0; i < ticks + 120; i++) tick(line.period + 1 + i * dt, -1);
      expect(local().x - line.x).toBeGreaterThan(approach - 0.4);
      expect(local().y).toBeCloseTo(0.4, 1);
      world.update(line.period + 3);
      expect(field.restoreGround(saved ?? [], 0, 0)).toBe(true);
      const resumed = new CharacterController(field, dogs['crew-pilot'], 0, 0, 0);
      expect(resumed.canStand()).toBe(true);
      expect(field.sheltered(resumed.pose.position)).toBe(false);
    },
  );
  it.each(sites)('carries a %s pilot both ways including a jump', (site) => {
    const { line, walker, p, step } = isolated(site, 0);
    for (let i = 0; i < 144; i++) step(11 + i * dt, 0, i === 0);
    expect(walker.canStand()).toBe(true);
    step(line.period / 2 + 1);
    expect(p.z).toBeCloseTo(line.b - line.a);
    step(line.period + 1);
    expect(p.z).toBeCloseTo(0);
    expect(walker.canStand()).toBe(true);
  });
  it('carries both Rime berths on the room clock through reconnect grace', () => {
    const { system, city, line, body } = route('rime');
    const room = new MultiplayerWorld(system.id);
    room.time = line.dwell;
    room.system.update(room.time);
    const port = walkingPorts.rime;
    const up = surfaceDirection(city.latitude, city.longitude);
    const spin = tangentFrame(up);
    const center = up.clone().multiplyScalar(body.radius + city.elevation);
    const direction = new Vector3(line.x, line.y, line.a)
      .applyQuaternion(spin)
      .add(center)
      .normalize();
    const frame = new Quaternion().setFromUnitVectors(up, direction).multiply(spin).normalize();
    const visitors = port.ports.map((pad, i) => {
      const pilot = room.addPlayer(`passenger${i}`, `Passenger ${i}`);
      expect(room.simulation.stations?.restorePadLanding(pilot.id, port.station, pad)).toBe(true);
      room.step();
      const access = pilot.walk?.access;
      const field = pilot.walk?.site.outdoors;
      if (!field || !access) throw new Error('Missing stop');
      expect(field.restoreGround(frame.toArray(), 0, 0)).toBe(true);
      expect(access.restore({ x: i - 0.5, z: 0, pitch: 0.25, orbit: 0, yaw: 0 })).toBe(true);
      const walker = access.walker;
      if (!walker) throw new Error('Missing passenger');
      return { pilot, walker, field };
    });
    const first = visitors[0];
    if (!first) throw new Error('Missing first client');
    first.pilot.connected = false;
    first.pilot.inputs.clear();
    for (let i = 0; i < room.tickRate * 5; i++) room.step();
    first.pilot.connected = true;
    first.pilot.inputs.clear();
    room.step();
    const snap = snapshotSchema.parse(room.snapshot(first.pilot.id, 1e6));
    for (const { walker, pilot, field } of visitors) {
      const local = field
        .bodyPoint(walker.pose.position, new Vector3())
        .sub(center)
        .applyQuaternion(spin.clone().invert());
      expect(local.z).toBeCloseTo(transitPose(line, room.time).z, 1);
      expect(field.sheltered(walker.pose.position)).toBe(true);
      const state = snap.ships.find((s) => s.id === pilot.id)?.walk;
      expect(state?.actor?.roaming).toBe(true);
      expect(state?.health).toBe(100);
    }
  });
  it.each([2.35, 2.4, 2.43])('clears a partially boarded pilot at x=%f', (x) => {
    const { step, walker, p, line } = isolated('haven', x);
    for (let i = 0; i < 180; i++) step(9 + i * dt);
    step(line.period / 2 + 2);
    expect(walker.canStand()).toBe(true);
    expect(p.z).toBeCloseTo(x < 2.4 ? line.b - line.a : 0);
  });
  it('guards the vacant landing and allows climbing the full ramp', () => {
    const { step, walker, p } = isolated('helios', 45.7, 16);
    for (let i = 0; i < 1400; i++) step(16 + i * dt, 1);
    expect(p.y).toBeCloseTo(0);
    expect(p.x).toBeGreaterThan(2.4);
    expect(p.x).toBeLessThan(3.2);
    expect(walker.canStand()).toBe(true);
  });
});
