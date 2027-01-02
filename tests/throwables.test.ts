import { expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { box, peregrine } from '@/engine/characters/boardingLayout';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { GroundArsenal, jawSocket } from '@/engine/characters/groundArsenal';
import { RangePlate } from '@/engine/characters/groundTargets';
import { issueInventory, type WeaponAction } from '@/engine/characters/groundWeapons';
import { inventorySchema } from '@/engine/characters/inventorySchema';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { SurfacePilot } from '@/engine/characters/surfacePilot';
import { grenades, type Throwable, types } from '@/engine/characters/throwableTypes';
import { Run } from '@/engine/fleet/story/chapterOne/combat';
import { WeaponWheel } from '@/engine/input/weaponWheel';
import { Vector3 } from '@/engine/math/linear';
import { encodePistol, readPistol, walkingInputSchema, walkSchema } from '@/engine/network/walking';
import { PistolAudio } from '@/features/characters/pistolAudio';
import { ContextStub } from './helpers/audioStubs';

function setup(
  gravity = 9.81,
  surface: 'water' | 'ice' | 'dry' = 'dry',
  grade = 0,
  leftShoulder = false,
) {
  const pose = new WalkingPose();
  pose.pitch = 0.025;
  pose.aiming = true;
  const pilot = new SurfacePilot();
  const obstacles: ReturnType<typeof box>[] = [];
  const deck: Deck = {
    id: 'training',
    pilot,
    obstacles,
    conditions: { gravity, density: 1, air: 'clear', thermal: 'mild', celsius: 22 },
    floor: [{ x: 0, z: 0, height: 0, width: 120, depth: 120, grade }],
    throwSurface: () => surface,
  };
  const gun = new GroundArsenal(deck, 'pilot');
  const field = gun.throws;
  function step(weapon?: WeaponAction, triggerHeld = false) {
    gun.step(1 / 120, pose, { ...neutralWalk, aim: true, weapon, triggerHeld, leftShoulder });
  }
  function wait(n: number, held = false) {
    for (let i = 0; i < n; i++) step(undefined, held);
  }
  function launch(type: Throwable, hold = false) {
    step(`ready-${type}`);
    const jaw = jawSocket(new Vector3(), pose, 1);
    expect(field.plan(pose, jaw, 1, leftShoulder)).toBe(true);
    const predicted = field.preview.point.clone();
    const bounces = field.preview.bounces;
    step('fire', hold);
    const b = field.pool.find((item) => item.serial === field.serial);
    if (!b) throw Error('missing throw');
    expect(b.point.distanceTo(jaw)).toBeLessThan(1e-8);
    expect(field.ready).toBeUndefined();
    expect(field.count).toBe(0);
    for (let i = 0; i < 620 && b.serial && !b.active; i++) step(undefined, hold);
    expect(b.active).toBe(true);
    expect(b.point.distanceTo(predicted)).toBeLessThan(0.0001);
    expect(b.bounces).toBe(bounces);
    return b;
  }
  return { field, gun, pose, pilot, launch, wait, step, obstacles, deck };
}
it('selects and cycles in the field, skips empty stock, cancels and disables the empty sector', () => {
  const wheel = new WeaponWheel(),
    bag = issueInventory();
  const open = () => {
    wheel.press(0, 200, bag, false);
    wheel.update(201);
    wheel.move(0, 70, 1);
  };
  open();
  expect(wheel.highlight).toBe('he');
  expect(wheel.position('throwables')).toEqual({ index: 0, total: 6 });
  wheel.scroll(-1);
  expect(wheel.highlight).toBe('flash');
  expect(wheel.position('throwables')).toEqual({ index: 5, total: 6 });
  wheel.scroll(1);
  wheel.scroll(1);
  expect(wheel.release(340)).toBe('ready-fire');
  expect(bag.throwable).toBe('he');
  bag.grenades.fire = 0;
  open();
  wheel.scroll(1);
  expect(wheel.highlight).toBe('emp');
  expect(wheel.position('throwables')).toEqual({ index: 1, total: 5 });
  wheel.move(0, -70, 1);
  expect(wheel.release(410)).toBeUndefined();
  open();
  wheel.cancel();
  expect(wheel.release(500)).toBeUndefined();
  for (const kind of types) bag.grenades[kind] = 0;
  open();
  wheel.scroll(1);
  expect(wheel.position('throwables')).toBeUndefined();
  expect(wheel.release(420)).toBeUndefined();
  bag.grenades.smoke = 2;
  open();
  wheel.scroll(-1);
  expect(wheel.position('throwables')).toEqual({ index: 0, total: 1 });
  expect(wheel.release(420)).toBe('ready-smoke');
});
it.each(types)(
  '%s predicts the same path for a press or hold across gravity and solid cover',
  (kind) => {
    for (const g of [1.62, 7.8, 12]) {
      const shots = [false, true].map((held) => {
        const x = setup(g);
        x.obstacles.push(box(0, 2, -5, 9, 4, 0.2));
        const b = x.launch(kind, held);
        expect(b.point.z).toBeGreaterThan(-5);
        if (grenades[kind].fuse) expect(b.bounces).toBeGreaterThan(0);
        x.wait(10, held);
        expect(x.gun.bag.grenades[kind]).toBe(grenades[kind].limit - 1);
        expect(x.field.serial).toBe(1);
        expect(x.gun.shots).toBe(0);
        expect(x.gun.drawn).toBe(false);
        return b.point.toArray();
      });
      expect(shots[0]).toEqual(shots[1]);
    }
  },
);
it.each(['pistol', 'rifle', 'melee'] as const)(
  'restores %s after a tap to cancel or a held throw without triggering the prior weapon',
  (weapon) => {
    const x = setup();
    x.step(weapon);
    x.wait(160);
    expect(x.gun.equipped).toBe(weapon);
    x.step('ready-smoke');
    x.step('toggle');
    expect(x.field.ready).toBeUndefined();
    expect(x.gun.bag.grenades.smoke).toBe(3);
    expect(x.gun.equipped).toBe(weapon);
    x.launch('smoke', true);
    x.step('release');
    expect(x.gun.bag.grenades.smoke).toBe(2);
    expect(x.gun.equipped).toBe(weapon);
    expect(x.gun.shots).toBe(0);
    expect(x.gun.swings).toBe(0);
  },
);
it('predicts a moving throw onto a sloped deck from either shoulder', () => {
  for (const left of [false, true]) {
    const x = setup(9.81, 'dry', 0.12, left);
    x.pose.speed = 2;
    x.pose.strideRight = 1;
    const b = x.launch('emp');
    expect(b.point.x).toBeGreaterThan(0);
    expect(b.point.y + 0.12 * b.point.z).toBeCloseTo(0.06, 1);
  }
});
it('hits a low ceiling and the parked Peregrine hull before reaching open ground', () => {
  const cabin = setup();
  cabin.obstacles.push(box(0, 1.65, -5, 15, 0.2, 20));
  const overhead = cabin.launch('emp');
  expect(overhead.point.y).toBeGreaterThan(1.4);
  expect(overhead.point.y).toBeLessThan(1.55);
  const dock = setup();
  for (const part of peregrine.hull) {
    const center = new Vector3().copy(part.center);
    center.y += 1.397;
    center.z -= 6;
    dock.obstacles.push({ ...part, center });
  }
  const impact = dock.launch('emp');
  expect(impact.point.z).toBeGreaterThan(-3);
  expect(impact.point.y).toBeGreaterThan(0.7);
});
it('aim selects strength, clamps sky, and cancels without spending on stow or blockage', () => {
  const { gun, field, pose, step, obstacles } = setup();
  step('ready-he');
  pose.pitch = 0.7;
  const plan = () => field.plan(pose, jawSocket(new Vector3(), pose, 1), 1);
  plan();
  expect(field.strength).toBeLessThan(0.2);
  pose.pitch = -0.65;
  plan();
  expect(field.strength).toBe(1);
  step('toggle');
  expect(field.ready).toBeUndefined();
  expect(gun.drawn).toBe(false);
  step('ready-he');
  obstacles.push(box(0, 0.5, -0.35, 1, 1, 0.1));
  step('fire', true);
  expect(field.blocked).toBe(true);
  expect(gun.bag.grenades.he).toBe(5);
  gun.stow();
  expect(field.ready).toBeUndefined();
});
it.each(['he', 'fire'] as const)('protects friendly pilot health from %s', (kind) => {
  const x = setup();
  x.pose.pitch = 0.3;
  const b = x.launch(kind);
  const friend = setup();
  friend.field.affect(friend.pose, b, friend.pose.position, 1 / 30, 1, true);
  expect(friend.pilot.health).toBe(100);
  friend.field.affect(friend.pose, b, friend.pose.position, 1 / 30, 1);
  expect(friend.pilot.health).toBeLessThan(100);
});
it('high explosive applies falloff and knockback once and cannot punch through cover', () => {
  const x = setup();
  x.pose.pitch = 0.3;
  const b = x.launch('he');
  expect(x.pilot.health).toBeLessThan(100);
  expect(x.field.push.length()).toBeGreaterThan(0);
  const hp = x.pilot.health;
  x.wait(55);
  expect(x.pilot.health).toBe(hp);
  const wall = setup();
  wall.obstacles.push(box(0, 1, b.point.z / 2, 4, 2, 0.15));
  wall.field.affect(wall.pose, b, b.point, 0, 1);
  expect(wall.pilot.health).toBe(100);
});
it.each(['water', 'ice', 'dry'] as const)('fire only hurts exposed pilots on %s', (surface) => {
  const x = setup(9.81, surface);
  x.pose.pitch = 0.42;
  const b = x.launch('fire');
  if (surface === 'water') {
    expect(b.serial).toBe(0);
    expect(x.pilot.health).toBe(100);
    return;
  }
  expect(b.duration).toBe(surface === 'ice' ? 4 : 8);
  x.wait(116);
  expect(x.pilot.health).toBeCloseTo(85);
  x.obstacles.push(box(0, 1, b.point.z / 2, 4, 2, 0.12));
  x.wait(120);
  expect(x.pilot.health).toBeCloseTo(85);
  x.pose.position.x = 22;
  x.wait(970);
  expect(x.field.live).toBe(false);
});
it('EMP stops energy without draining a cell, permits treatment and melee and expires', () => {
  const x = setup();
  x.pose.pitch = 0.4;
  x.step('pistol');
  x.wait(70);
  x.launch('emp');
  expect(x.field.emp).toBe(6);
  x.step('fire');
  expect(x.gun.loaded).toBe(12);
  x.step('adrenaline');
  x.wait(74);
  expect(x.gun.boosted).toBe(true);
  x.step('melee');
  x.wait(120);
  x.step('fire');
  expect(x.gun.swings).toBe(1);
  x.step('pistol');
  x.wait(600);
  expect(x.field.emp).toBe(0);
  x.step('fire');
  expect(x.gun.loaded).toBe(11);
});
it('smoke obscures sight but leaves the weapon sweep clear and expires', () => {
  const x = setup();
  const b = x.launch('smoke');
  expect(x.field.obscures(x.pose.position, b.point)).toBe(true);
  x.step('pistol');
  x.wait(70);
  x.step('fire');
  expect(x.gun.shots).toBe(1);
  x.wait(1440);
  expect(x.field.obscures(x.pose.position, b.point)).toBe(false);
});
it('gravity draws in pilots and nearby airborne throws and releases them on expiry', () => {
  const x = setup();
  x.pose.pitch = 0.24;
  const b = x.launch('gravity');
  expect(x.field.push.z).toBeLessThan(0);
  const other = x.field.pool[1];
  if (!other) throw Error('no pool');
  other.reset('he', 2);
  other.point.copy(b.point);
  other.point.x += 1;
  other.point.y += 1;
  x.wait(4);
  expect(other.velocity.x).toBeLessThan(0);
  other.serial = 0;
  x.wait(720);
  expect(x.field.push.length()).toBeLessThan(0.001);
});
it('flash scales with facing, respects cover and clears on expiry', () => {
  const x = setup();
  x.pose.pitch = 0.34;
  const b = x.launch('flash');
  const behind = setup();
  behind.pose.yaw = Math.PI;
  behind.field.affect(behind.pose, b, b.point, 0, 1);
  expect(x.field.glare).toBeGreaterThan(behind.field.glare);
  const wall = setup();
  wall.obstacles.push(box(0, 1, b.point.z / 2, 5, 2, 0.12));
  wall.field.affect(wall.pose, b, b.point, 0, 1);
  expect(wall.field.flash).toBe(0);
  x.wait(480);
  expect(x.field.glare).toBe(0);
});
it('validates stock, rejects client coordinates and detaches confirmed effects', () => {
  const x = setup();
  x.launch('smoke');
  const snapshot = walkSchema.shape.pistol.parse(encodePistol(x.gun));
  const y = setup();
  readPistol(y.gun, snapshot);
  x.wait(1500);
  x.gun.bag.grenades.smoke = 0;
  expect(y.field.live).toBe(true);
  expect(y.gun.bag.grenades.smoke).toBe(2);
  expect(
    walkingInputSchema.safeParse({ ...neutralWalk, weapon: 'ready-fire', point: [1, 2, 3] })
      .success,
  ).toBe(false);
  const legacy = { ...issueInventory(), grenades: undefined, throwable: undefined };
  expect(inventorySchema.parse(legacy).grenades.he).toBe(5);
  expect(
    inventorySchema.safeParse({ ...legacy, grenades: { ...issueInventory().grenades, gravity: 3 } })
      .success,
  ).toBe(false);
});
it('restocks only at the training supply point and retains stock through a holster', () => {
  const deck = {
    ...setup().deck,
    range: { line: 0, plates: [], dispensers: [{ x: 4, y: 0, z: 0 }] },
  };
  const visit = new ShipBoarding('p8', [], deck);
  expect(visit.restore({ x: 0, z: 0, yaw: 0, orbit: 0, pitch: 0.1 })).toBe(true);
  const stock = visit.arsenal.bag.grenades;
  stock.he = 1;
  visit.arsenal.stow();
  const refill = () => visit.tick(1 / 120, { ...neutralWalk, weapon: 'restock' });
  refill();
  expect(stock.he).toBe(1);
  const point = deck.range.dispensers[0];
  if (!point) throw Error('Missing supply point');
  point.x = 1;
  refill();
  expect(stock.he).toBe(5);
});
it.each(types)('shares %s release, stock and trajectory with the Mission 01 escape', (kind) => {
  const run = new Run(),
    solo = setup();
  const keys = new Set(['ArrowLeft', 'ArrowRight']);
  for (let i = 0; i < 22; i++) {
    const weapon = i === 0 ? (`ready-${kind}` as const) : i === 1 ? 'fire' : undefined;
    run.pending = weapon;
    run.step(keys);
    solo.pose.pitch = -0.105;
    solo.step(weapon);
  }
  expect(run.pistol.throws.serial).toBe(1);
  expect(run.pistol.bag.grenades).toEqual(solo.gun.bag.grenades);
  const a = run.pistol.throws.pool[0],
    b = solo.field.pool[0];
  expect(a?.point.x).toBeCloseTo(b?.point.x ?? 0, 3);
  expect(a?.point.y).toBeCloseTo(b?.point.y ?? 0, 3);
  expect(a?.point.z).toBeCloseTo(b?.point.z ?? 0, 3);
  expect(new Run().pistol.throws.live).toBe(false);
});
it('constrains field movement and blast damage to unoccluded targets', () => {
  const { deck, obstacles } = setup();
  const crate = new RangePlate('crate', box(2, 0.5, 0, 0.8, 0.8, 0.8), 'crate');
  crate.movable = new Vector3(2, 0.5, 0);
  const target = new RangePlate('dummy', box(-2, 0.5, 0, 0.8, 0.8, 0.8));
  obstacles.push(box(-1, 1, 0, 0.2, 2, 4));
  const gun = new GroundArsenal(
    { ...deck, range: { line: 0, plates: [crate, target], dispensers: [] } },
    'pilot',
  );
  const b = gun.throws.pool[0];
  if (!b) throw Error('Missing pool');
  b.reset('gravity', 1);
  b.point.set(0, 0.1, 0);
  b.active = true;
  b.duration = 4;
  gun.advance(1 / 30);
  expect(crate.movable.x).toBeLessThan(2);
  b.reset('he', 2);
  b.age = 3 - 1 / 30;
  gun.advance(1 / 30);
  expect(target.damage).toBe(0);
  expect(crate.damage).toBeGreaterThan(0);
  const damage = crate.damage;
  gun.advance(1 / 30);
  expect(crate.damage).toBe(damage);
});
it('limits simultaneous fields and rejects a throw when the pool is full', () => {
  const x = setup();
  for (const b of x.field.pool) {
    b.reset('smoke', ++x.field.serial);
    b.active = true;
    b.duration = 12;
  }
  x.step('ready-he');
  x.step('fire');
  expect(x.gun.bag.grenades.he).toBe(5);
  expect(x.field.ready).toBe('he');
});
it('plays bounce and activation once, then disconnects flash filtering', () => {
  vi.stubGlobal('AudioContext', ContextStub);
  const mix = new FlightAudioMix(),
    audio = new PistolAudio();
  try {
    mix.unlock();
    const ctx = ContextStub.instances.at(-1),
      x = setup();
    x.step('ready-flash');
    x.step('fire');
    const sync = () => audio.sync(x.gun, mix, true, true);
    for (let i = 0; i < 190; i++) {
      x.step();
      sync();
      sync();
    }
    const b = x.field.pool[0];
    expect(b?.active).toBe(true);
    expect(ctx?.sources).toHaveLength(1 + (b?.bounces ?? 0));
    mix.setImpairment(0.8);
    const filter = ctx?.filters.at(-1);
    expect(filter?.type).toBe('lowpass');
    expect(filter?.frequency.setTargetAtTime.mock.lastCall?.[0]).toBeLessThan(1000);
    mix.setImpairment(0);
    expect(filter?.disconnect).toHaveBeenCalledOnce();
  } finally {
    audio.stop();
    mix.dispose();
    vi.unstubAllGlobals();
  }
});
