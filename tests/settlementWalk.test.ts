import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { BankWalk, bankFrame, landingFrame } from '@/engine/characters/fieldWalk';
import {
  AccessPose,
  entryX,
  PeregrineBoarding,
  seatZ,
  surveyDeckY,
} from '@/engine/characters/peregrineBoarding';
import { nearbyRounds, ResidentPose } from '@/engine/characters/residentRoutine';
import { streetRounds } from '@/engine/characters/streetResidents';
import { recommendedSuit, suits } from '@/engine/characters/surfacePilot';
import { Vector3 } from '@/engine/math/linear';
import { GARDEN_STRIDE, gardenRows } from '@/engine/planetary/cityGardens';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { streetEnd } from '@/engine/planetary/cityPlan';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { gateway } from '@/engine/planetary/growthNetwork';
import { buildSceneryCell } from '@/engine/planetary/scenery';
import { sceneryCellAt, walkingCells } from '@/engine/planetary/sceneryCells';
import { terrainNormal } from '@/engine/planetary/terrain';
import { testWorld } from '@/engine/realms/testWorlds';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

function required<T>(value: T | undefined | null) {
  if (value == null) throw new Error('Missing settlement walk fixture');
  return value;
}
const system = required(SYSTEMS[0]);
const body = required(system.bodies.find((b) => b.id === 'pelagos'));
const city = required(body.settlements?.find((c) => c.id === 'pelagos-capital-0'));
const world = new SystemRuntime(system);
const up = surfaceDirection(city.latitude, city.longitude);
const spin = tangentFrame(up);
const direction = (x: number, z: number, y = 0) =>
  new Vector3(x, body.radius + city.elevation + y, z).applyQuaternion(spin).normalize();
const run = { ...neutralWalk, forward: 1, run: true };

describe('walking among solid scenery', () => {
  const cell = sceneryCellAt(body.radius, surfaceDirection(0.0162, 2.2602));
  const instances = buildSceneryCell(body, cell);
  it.each([
    ['broadleaf', 30],
    ['conifer', 20],
    ['rock', 44],
  ] as const)('stops at a seeded %s, rejects overlap and can retreat', (kind, slot) => {
    const item = required(instances.find((i) => i.kind === kind && i.id.endsWith(`/${slot}`)));
    const here = new Vector3().fromArray(item.position).normalize();
    const field = new BankWalk(body, bankFrame(body), world);
    expect(field.restoreGround(tangentFrame(here).toArray(), 0, 0)).toBe(true);
    const solid = required(field.current().solids.find((o) => o.id === item.id));
    const axis = required(solid.axis);
    const yaw = Math.atan2(axis.x, axis.z);
    const path = new PeregrineBoarding('p8', [], field);
    const anchor = { x: solid.center.x, z: solid.center.z, yaw, orbit: yaw, pitch: 0.23 };
    expect(path.restore(anchor)).toBe(false);
    const distance = solid.half.x + 2;
    expect(
      path.restore({ ...anchor, x: anchor.x + axis.x * distance, z: anchor.z + axis.z * distance }),
    ).toBe(true);
    const pilot = required(path.walker);
    for (let i = 0; i < 240; i++) path.tick(1 / 120, run);
    expect(pilot.blocked).toBe('solid');
    const clearance = () =>
      (pilot.pose.position.x - anchor.x) * axis.x +
      (pilot.pose.position.z - anchor.z) * axis.z -
      solid.half.x;
    expect(clearance()).toBeGreaterThan(0);
    expect(clearance()).toBeLessThan(0.9);
    for (let i = 0; i < 150; i++) path.tick(1 / 120, { ...run, forward: -1 });
    expect(clearance()).toBeGreaterThan(1.6);
  });
  it('includes all neighbouring cell owners at a cube corner', () => {
    const cells = walkingCells(body.radius, new Vector3(1, 1, 1).normalize(), 45);
    expect(new Set(cells.map((cell) => cell.face))).toEqual(new Set([0, 2, 4]));
  });
});

it('crosses the eastern street entrance in every catalogued settlement', () => {
  let checked = 0;
  for (const system of SYSTEMS) {
    const runtime = new SystemRuntime(system);
    for (const planet of system.bodies) {
      for (const settlement of planet.settlements ?? []) {
        const rotation = tangentFrame(surfaceDirection(settlement.latitude, settlement.longitude));
        const radial = (x: number) =>
          new Vector3(x, planet.radius + settlement.elevation, 0)
            .applyQuaternion(rotation)
            .normalize();
        const edge = streetEnd(settlement, 0);
        const home = radial(edge - 125);
        const frame = required(
          landingFrame(planet, home.toArray(), tangentFrame(terrainNormal(planet, home)).toArray()),
        );
        const field = new BankWalk(planet, frame, runtime);
        // Start on foot six metres beyond the end of the asphalt.
        const heading = tangentFrame(radial(edge + 6), Math.PI / 2);
        expect(field.restoreGround(heading.toArray(), 0, 0), settlement.id).toBe(true);
        const path = new PeregrineBoarding('p8', [], field);
        expect(path.restore({ x: 0, z: 0, pitch: 0.23, orbit: 0, yaw: 0 }), settlement.id).toBe(
          true,
        );
        // Cover the same street distance with the local suit's running speed.
        field.pilot.suit = recommendedSuit(required(field.conditions));
        const duration = 15 / suits[field.pilot.suit].runFactor;
        for (let i = 0; i < 120 * duration; i++) path.tick(1 / 120, run);
        const local = field
          .bodyPoint(required(path.walker).pose.position, new Vector3())
          .applyQuaternion(rotation.invert());
        expect(field.current().city?.name).toBe(settlement.name);
        const routes = streetRounds(field);
        expect(
          nearbyRounds(routes, 4, 1, required(path.walker).pose.position, []).length,
          settlement.id,
        ).toBeGreaterThan(0);
        expect(local.x, settlement.id).toBeLessThan(edge - 54);
        expect(local.y - planet.radius - settlement.elevation, settlement.id).toBeCloseTo(
          (settlement.survey ? gateway(settlement, 0)[2] : 0) + 0.3,
          2,
        );
        checked++;
      }
    }
  }
  expect(checked).toBeGreaterThanOrEqual(46);
});

describe('walking into Port Helios from open terrain', () => {
  it('uses the same planted avenue as the city renderer', () => {
    const rows = gardenRows(city, generateCityLayout(city), body);
    const field = new BankWalk(body, bankFrame(body), world);
    // A landscaped bank may be too steep for feet. Pick a planted trunk
    // whose ground alone would allow the pilot to stand at its centre.
    let slot: number | undefined;
    for (let i = 0; i < rows.length; i += GARDEN_STRIDE) {
      const tree = direction(required(rows[i]), required(rows[i + 1]), required(rows[i + 5]));
      if (!field.restoreGround(tangentFrame(tree).toArray(), 0, 0)) continue;
      if (![-0.22, 0.22].every((z) => [-0.09, 0.09].every((x) => field.sample(x, z)))) continue;
      slot = i / GARDEN_STRIDE;
      break;
    }
    const trunk = required(
      field.current().solids.find((o) => o.id === `${city.id}/tree/${required(slot)}`),
    );
    expect(Math.hypot(trunk.center.x, trunk.center.z)).toBeLessThan(0.01);
    const path = new PeregrineBoarding('p8', [], field);
    expect(path.restore({ x: 0, z: 0, pitch: 0.23, orbit: 0, yaw: 0 })).toBe(false);
  });

  it('sets the lift down at street height when parked on a clear boulevard', () => {
    const start = direction(320, 0);
    const frame = required(
      landingFrame(body, start.toArray(), tangentFrame(terrainNormal(body, start)).toArray()),
    );
    const field = new BankWalk(body, frame, world);
    const path = new PeregrineBoarding('p8', [], field);
    const street = required(field.home.sample(entryX, seatZ)).height;
    expect(street).toBeGreaterThan(surveyDeckY + 0.25);
    expect(field.exitClear()).toBe(true);
    expect(path.request()).toBe(true);
    for (let i = 0; i < 960; i++) path.tick(1 / 120, neutralWalk);
    expect(required(path.walker).pose.position.y).toBeCloseTo(street, 2);
    expect(path.sample(new AccessPose(), 1).position.y).toBeCloseTo(street, 2);
    expect(path.request()).toBe(true);
  });

  it('crosses the foundation and follows a raised street back to the P-8', () => {
    const edge = streetEnd(city, 0);
    const start = direction(edge + 45, 0);
    const frame = required(
      landingFrame(
        body,
        start.toArray(),
        tangentFrame(terrainNormal(body, start), Math.PI).toArray(),
      ),
    );
    const field = new BankWalk(body, frame, world);
    const path = new PeregrineBoarding('p8', [], field);
    expect(field.exitClear()).toBe(true);
    expect(path.request()).toBe(true);
    for (let i = 0; i < 960; i++) path.tick(1 / 120, neutralWalk);
    const pilot = required(path.walker);
    const outbound = { ...neutralWalk, right: -1, run: true };
    for (let i = 0; i < 120 * 100; i++) path.tick(1 / 120, outbound);
    const point = field
      .bodyPoint(pilot.pose.position, new Vector3())
      .applyQuaternion(spin.clone().invert());
    expect(field.current().city?.name).toBe(city.name);
    expect(point.x).toBeLessThan(edge - 350);
    expect(point.y - body.radius - city.elevation).toBeCloseTo(0.3, 2);
    outbound.right = 1;
    for (let i = 0; i < 120 * 105 && !path.inReach; i++) path.tick(1 / 120, outbound);
    expect(path.inReach).toBe(true);
    expect(path.request()).toBe(true);
  });

  it('blocks the intact observatory at street level but clears its destroyed footprint', () => {
    const recovery = required(
      testWorld('capital-lab').systems.find((s) => s.id === 'helios-recovery'),
    );
    for (const runtime of [world, new SystemRuntime(recovery)]) {
      const on = required(runtime.definition.bodies.find((b) => b.id === body.id));
      const field = new BankWalk(on, bankFrame(on), runtime);
      expect(
        field.restoreGround(tangentFrame(direction(138, 0), Math.PI / 2).toArray(), 0, 0),
      ).toBe(true);
      const path = new PeregrineBoarding('p8', [], field);
      expect(path.restore({ x: 0, z: 0, pitch: 0.23, yaw: 0, orbit: 0 })).toBe(true);
      for (let i = 0; i < 120 * 7; i++) path.tick(1 / 120, run);
      const pilot = required(path.walker);
      const local = field
        .bodyPoint(pilot.pose.position, new Vector3())
        .applyQuaternion(spin.clone().invert());
      if (runtime === world) {
        expect(pilot.blocked).toBe('solid');
        expect(local.x).toBeGreaterThan(120);
        expect(local.x).toBeLessThan(121);
      } else expect(local.x).toBeLessThan(115);
    }
  });
});

it('keeps the same resident on the same street across walking frame changes', () => {
  const field = new BankWalk(body, bankFrame(body), world);
  expect(field.restoreGround(tangentFrame(direction(480, 0)).toArray(), 0, 0)).toBe(true);
  const routes = streetRounds(field);
  const active = nearbyRounds(routes, 4, 1, new Vector3(), []);
  expect(active.length).toBeGreaterThan(2);
  const actor = required(active.find((r) => r.id.includes('crosswalk')));
  const pose = new ResidentPose().sample(actor, 4);
  const before = field.bodyPoint(pose.position, new Vector3());
  expect(field.restoreGround(tangentFrame(direction(488, 0), 1).toArray(), 0, 0)).toBe(true);
  const after = required(streetRounds(field).find((r) => r.id === actor.id));
  const resumed = new ResidentPose().sample(after, 4);
  expect(field.bodyPoint(resumed.position, new Vector3()).distanceTo(before)).toBeLessThan(1e-6);
  expect(resumed.activity).toBe(pose.activity);
});
