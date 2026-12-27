import { afterEach, describe, expect, it, vi } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { apronY, Concourse, PressureDoor, threshold } from '@/engine/characters/concourse';
import { BankWalk, bankFrame, landingFrame } from '@/engine/characters/fieldWalk';
import { PeregrineBoarding, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { terrainHeight, terrainNormal } from '@/engine/planetary/terrain';
import { SYSTEMS } from '@/engine/world/systems';
import { readAppearance, saveAppearance, standard } from '@/features/characters/pilotAppearance';

const body = SYSTEMS.find((s) => s.id === 'solara')?.bodies.find((b) => b.id === 'pelagos');
if (!body) throw new Error('Pelagos missing');
const field = new BankWalk(body);
const ticks = (count: number, tick: (t: number) => void) => {
  for (let i = 0; i < count * 120; i++) tick(i / 120);
};

it('supports a dry off-pad landing and a safe lift on every landable planet and moon', () => {
  for (const system of SYSTEMS) {
    for (const body of system.bodies.filter((b) => b.landable)) {
      let supported = false;
      for (let i = 0; i < 160; i++) {
        const up = surfaceDirection(Math.asin(Math.sin(i * 1.1) * 0.85), i * 2.39);
        const heading = tangentFrame(terrainNormal(body, up), 0.72);
        const frame = landingFrame(body, up.toArray(), heading.toArray());
        if (!frame) continue;
        const field = new BankWalk(body, frame);
        if (!field.exitClear()) continue;
        const access = new PeregrineBoarding('p8', [], field);
        expect(access.request(), body.id).toBe(true);
        ticks(8, () => access.tick(1 / 120, neutralWalk));
        expect(access.inReach, body.id).toBe(true);
        expect(field.sample(24, 0)).toBeUndefined();
        supported = true;
        break;
      }
      expect(supported, body.id).toBe(true);
    }
  }
}, 20000);

it('crosses a pole and the antipode on foot, then returns to the same lift', () => {
  // A small sphere makes a planetary round trip affordable at the real fixed step.
  const moon = {
    id: 'walk-test',
    kind: 'moon' as const,
    radius: 400,
    name: 'Walk test',
    description: '',
    landable: true,
    rotation: body.rotation,
    surface: body.surface,
  };
  const up = surfaceDirection(0, 0);
  const frame = landingFrame(moon, up.toArray(), tangentFrame(up, Math.PI / 2).toArray());
  if (!frame) throw new Error('Missing start');
  const field = new BankWalk(moon, frame);
  const path = new PeregrineBoarding('p8', [], field);
  expect(path.request()).toBe(true);
  ticks(8, () => path.tick(1 / 120, neutralWalk));
  const pilot = path.walker;
  if (!pilot) throw new Error('Missing walker');
  const run = { ...neutralWalk, right: -1, run: true };
  let patches = 0;
  let maxNorth = 0;
  let farthest = 0;
  let maxStep = 0;
  let jumped = false;
  const previous = new Vector3();
  const point = new Vector3();
  const unsubscribe = field.subscribe(() => {
    patches++;
    jumped ||= !pilot.grounded;
    maxNorth = Math.max(maxNorth, field.current().frame.up.y);
    farthest = Math.max(farthest, path.distance);
  });
  ticks(340, (t) => {
    run.jump = t > 3 && t < 3.2;
    path.tick(1 / 120, run);
    const { rotation, center } = field.current().frame;
    point.copy(pilot.pose.position).applyQuaternion(rotation).add(center);
    if (t) maxStep = Math.max(maxStep, point.distanceTo(previous));
    previous.copy(point);
  });
  expect(maxStep).toBeLessThan(0.06);
  expect(maxNorth).toBeGreaterThan(0.999);
  expect(farthest).toBeGreaterThan(Math.PI * moon.radius - 5);
  expect(patches).toBeGreaterThan(160);
  expect(jumped).toBe(true);
  expect(path.distance).toBeLessThan(farthest - 100);
  expect(field.roaming).toBe(true);
  expect(path.request()).toBe(false);
  run.right = 1;
  ticks(350, () => {
    if (!path.inReach) path.tick(1 / 120, run);
  });
  unsubscribe();
  expect(field.current()).toBe(field.home);
  expect(field.obstacles.length).toBeGreaterThan(0);
  expect(path.inReach).toBe(true);
  expect(path.request()).toBe(true);
  ticks(8, () => path.tick(1 / 120, neutralWalk));
  expect(path.mode).toBe('seated');
});

describe('Pelagos pedestrian support', () => {
  it('follows a Main walker past the landing patch and stops on the dry side of Silver Run', () => {
    const field = new BankWalk(body, bankFrame(body));
    const path = new PeregrineBoarding('p8', [], field);
    expect(path.request()).toBe(true);
    ticks(8, () => path.tick(1 / 120, neutralWalk));
    const run = { ...neutralWalk, right: -1, run: true };
    ticks(12, () => path.tick(1 / 120, run));
    const walker = path.walker;
    if (!walker) throw new Error('Pilot missing');
    expect(field.roaming).toBe(true);
    expect(walker.blocked).toBe('edge');
    expect(path.distance).toBeGreaterThan(24);
    const { frame } = field.current();
    const up = walker.pose.position
      .clone()
      .applyQuaternion(frame.rotation)
      .add(frame.center)
      .normalize();
    expect(terrainHeight(body, up)).toBeGreaterThan(waterLevel(body, up));
    run.right = 1;
    ticks(14, () => {
      if (!path.inReach) path.tick(1 / 120, run);
    });
    expect(path.inReach).toBe(true);
  });

  it('uses the dry tilted bank, stops at water and returns up the same slope', () => {
    expect(field.exitClear()).toBe(true);
    const path = new PeregrineBoarding('p8', [], field);
    expect(path.request()).toBe(true);
    ticks(8, () => path.tick(1 / 120, neutralWalk));
    const walker = path.walker;
    if (!walker) throw new Error('Pilot missing');
    const walk = { ...neutralWalk, right: -1, run: true };
    ticks(15, () => path.tick(1 / 120, walk));
    expect(walker.blocked).toBe('edge');
    const { position: p } = walker.pose;
    expect(p.x).toBeGreaterThan(29);
    expect(p.y).toBeLessThan(-4);
    const point = p.clone().applyQuaternion(field.frame.rotation).add(field.frame.center);
    const up = point.clone().normalize();
    expect(Math.abs(point.length() - body.radius - terrainHeight(body, up))).toBeLessThan(0.03);
    expect(terrainHeight(body, up)).toBeGreaterThan(waterLevel(body, up));
    expect(field.sample(35, p.z)).toBeUndefined();
    walk.right = 1;
    ticks(16, () => {
      if (p.x > 3.5) path.tick(1 / 120, walk);
    });
    expect(path.inReach).toBe(true);
    expect(path.request()).toBe(true);
    ticks(8, () => path.tick(1 / 120, neutralWalk));
    expect(path.mode).toBe('seated');
  });
  it('refuses steep or submerged entry footprints before a transfer', () => {
    const unsafe = new BankWalk(body);
    const cell = (2 - unsafe.home.back - 4) * unsafe.home.width + 3 - unsafe.home.left;
    unsafe.home.elevations[cell] = 10;
    expect(unsafe.exitClear()).toBe(false);
    unsafe.home.elevations[cell] = surveyDeckY;
    unsafe.home.dry[cell] = 0;
    expect(unsafe.exitClear()).toBe(false);
  });
});

describe('Pressure corridor', () => {
  it('holds a full blocker until open and reverses a close for either approach', () => {
    const door = new PressureDoor();
    const p = new Vector3(8.7, surveyDeckY, threshold.z);
    expect(door.open(new Vector3())).toBe(false);
    expect(door.open(p)).toBe(true);
    ticks(0.5, () => door.step(1 / 120, p));
    expect(door.center.y).toBe(door.leaf.center.y);
    ticks(1, () => door.step(1 / 120, p));
    expect(door.fraction).toBe(1);
    for (const x of [10.8, 9.2]) {
      p.x = x;
      ticks(4, () => door.step(1 / 120, p));
      expect(door.fraction).toBe(1);
      ticks(3.2, () => door.step(1 / 120, undefined));
      expect(door.fraction).toBeLessThan(1);
      ticks(1, () => door.step(1 / 120, p));
      expect(door.fraction).toBe(1);
    }
    ticks(5, () => door.step(1 / 120, undefined));
    expect(door.fraction).toBe(0);
  });
  it.each([true, false])('opens the Rime seal and leaves Helios clear (Helios %s)', (helios) => {
    const site = new Concourse(helios ? 'helios' : 'rime', 'standard');
    const walker = new CharacterController(
      site,
      dogs['crew-pilot'],
      8.62,
      threshold.z,
      -Math.PI / 2,
    );
    const walk = { ...neutralWalk, right: 1, run: true };
    const p = walker.pose.position;
    const go = (t: number) => {
      site.step(t, 1 / 120, p, false);
      walker.step(walk, 1 / 120);
    };
    if (!helios) {
      ticks(2, go);
      expect(walker.blocked).toBe('solid');
      expect(p.x).toBeLessThan(10);
      expect(site.door.open(p)).toBe(true);
    } else expect(site.door.inReach(new Vector3(10, surveyDeckY, threshold.z))).toBe(false);
    ticks(6, (t) => {
      if (p.x < 18) go(t);
    });
    expect(site.room(p)).toBe(helios ? 'Terminal apron' : 'Approach shelter');
    expect(walker.grounded).toBe(true);
    if (helios) {
      walk.right = 0;
      walk.forward = -1;
      ticks(14, (t) => {
        if (p.z < 24) go(t);
      });
      expect(site.room(p)).toBe('Public apron');
      expect(p.y).toBeCloseTo(apronY);
    }
  });
  it('bounds occupancy, repeats schedules, yields the doorway and reserves Socket', () => {
    const a = new Concourse('orbital', 'crowded'),
      b = new Concourse('orbital', 'crowded');
    expect(
      new Set([...a.residents, ...a.contacts.filter((c) => c.verb === 'talk')].map((r) => r.id))
        .size,
    ).toBe(8);
    if (!a.plan.porter || !a.socket) throw Error('Missing workshop crew');
    const near = new Vector3(a.plan.porter[0] - 2, surveyDeckY, a.plan.porter[1]);
    ticks(7, (t) => {
      for (const site of [a, b]) site.step(15 + t, 1 / 120, near, false);
    });
    expect(a.residents).toEqual(b.residents);
    expect(a.residents[0]?.center.z).toBeCloseTo(a.plan.porter[2]);
    expect(a.socket.center.z).toBeCloseTo(a.socket.to);
    ticks(7, (t) => a.step(24 + t, 1 / 120, undefined, true));
    expect(a.socket.center.z).toBeCloseTo(a.socket.to);
    expect(a.residents[0]?.center.z).toBeCloseTo(a.plan.porter[1]);
    ticks(5, (t) => a.step(29 + t, 1 / 120, undefined, false));
    expect(a.socket.center.z).toBeCloseTo(a.socket.from);
    expect(a.contacts[1]?.body.center).toBe(a.socket.center);
  });
});

describe('Fitting record', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('isolates versioned fittings from legacy portraits and recovers a missing cap', () => {
    let value = JSON.stringify({ portrait: 'pip' });
    const setItem = vi.fn((_: string, v: string) => {
      value = v;
    });
    vi.stubGlobal('sessionStorage', { getItem: () => value, setItem });
    expect(readAppearance()).toBeNull();
    expect(setItem).not.toHaveBeenCalled();
    const pilot = { ...standard, coat: 'Cinnamon' as const };
    expect(saveAppearance(pilot)).toBe(true);
    expect(readAppearance()).toEqual(pilot);
    value = JSON.stringify({ ...pilot, helmet: 'missing', portrait: 'pip' });
    expect(readAppearance()).toEqual(pilot);
    value = JSON.stringify({ ...pilot, version: 4 });
    expect(readAppearance()).toBeNull();
  });
});
