import { expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import {
  neutralWalk,
  type WalkingInput,
  WalkingPose,
} from '@/engine/characters/CharacterController';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { RangePlate } from '@/engine/characters/groundTargets';
import type { WeaponAction } from '@/engine/characters/groundWeapons';
import { WeaponWheel } from '@/engine/input/weaponWheel';
import { walkingInputSchema } from '@/engine/network/walking';

function setup(cover = false) {
  const target = new RangePlate('dummy', box(0, 0.5, -1, 1, 1, 0.24));
  const deck = {
    id: 'drill',
    floor: [],
    obstacles: [target.body, ...(cover ? [box(0, 0.6, -0.5, 1, 1.2, 0.05)] : [])],
    range: { line: 0, plates: [target], dispensers: [{ x: 0, y: 0, z: 0 }] },
  };
  const gun = new GroundArsenal(deck, 'solo');
  const pose = new WalkingPose();
  pose.pitch = -0.105;
  const step = (weapon?: WeaponAction, extra: Partial<WalkingInput> = {}) =>
    gun.step(1 / 120, pose, { ...neutralWalk, weapon, ...extra });
  const wait = (n: number, extra: Partial<WalkingInput> = {}) => {
    for (let i = 0; i < n; i++) step(undefined, extra);
  };
  return { gun, pose, target, step, wait, deck };
}
it('measures a real-time hold, permits a neutral return and selects the two injectors directly', () => {
  const wheel = new WeaponWheel();
  wheel.press(100, 200);
  expect(wheel.release(299)).toBe('toggle');
  wheel.press(100, 200);
  expect(wheel.release(300)).toBeUndefined();
  for (const [x, y, choice] of [
    [-50, 70, 'medshot'],
    [50, 70, 'adrenaline'],
    [0, -70, 'melee'],
    [-70, 0, 'pistol'],
    [70, 0, 'rifle'],
  ] as const) {
    wheel.press(100, 200);
    expect(wheel.update(299)).toBe(false);
    expect(wheel.update(300)).toBe(true);
    wheel.move(x, y, 1);
    wheel.scroll(-1);
    expect(wheel.release(311)).toBe(choice);
  }
  wheel.press(0, 400);
  wheel.update(410);
  wheel.move(100, 0, 1);
  wheel.move(-100, 0, 1);
  expect(wheel.release(510)).toBeUndefined();
  wheel.press(0, 200);
  wheel.cancel();
  expect(wheel.release(20)).toBeUndefined();
});
it('reloads one empty magazine, supports opting out and resupplies both reserves', () => {
  const { gun, deck, step, wait } = setup();
  deck.obstacles.length = 0;
  step('toggle');
  wait(54);
  for (let i = 0; i < 12; i++) {
    step('fire');
    wait(28);
  }
  expect(gun.shots).toBe(12);
  expect(gun.state).toBe('reloading');
  expect(gun.ammo).toEqual({ loaded: 0, reserve: 48 });
  wait(450);
  expect(gun.ammo).toEqual({ loaded: 12, reserve: 36 });
  gun.ammo.loaded = 1;
  step('fire', { autoReload: false });
  wait(230);
  expect(gun.state).toBe('ready');
  expect(gun.ammo.loaded).toBe(0);
  gun.ammo.reserve = 0;
  gun.loadout.rifle.reserve = 0;
  step('fire');
  wait(30);
  expect(gun.clicks).toBe(1);
  expect(gun.state).toBe('ready');
  step('supply');
  wait(216);
  expect(gun.ammo).toEqual({ loaded: 12, reserve: 36 });
  expect(gun.loadout.rifle).toEqual({ loaded: 5, reserve: 100 });
});
it.each([214, 215])('resolves a reload interruption after %i elapsed ticks once', (ticks) => {
  const { gun, step, wait } = setup();
  step('toggle');
  wait(54);
  gun.ammo.loaded = 5;
  step('reload');
  wait(ticks);
  step('rifle');
  step('fire');
  step('melee');
  wait(200);
  expect(gun.active).toBe('melee');
  expect(gun.state).toBe('ready');
  expect(gun.shots).toBe(0);
  expect(gun.loadout.pistol).toEqual(
    ticks === 214 ? { loaded: 5, reserve: 48 } : { loaded: 12, reserve: 41 },
  );
  step('toggle');
  wait(24);
  expect(gun.state).toBe('holstered');
  step('toggle');
  wait(24);
  expect(gun.equipped).toBe('melee');
  step('draw');
  wait(90);
  expect(gun.equipped).toBe('pistol');
});
it('keeps cooldowns and long-range damage with the originating weapon after a switch', () => {
  const { gun, pose, deck, step, wait } = setup();
  const plate = new RangePlate('far', box(0, 1, -900, 2, 2, 0.05));
  deck.obstacles.splice(0, 1, plate.body);
  deck.range.plates.splice(0, 1, plate);
  step('rifle');
  wait(108);
  pose.pitch = -0.1105;
  pose.aiming = true;
  step('fire', { aim: true, steady: true });
  step('melee');
  wait(128);
  expect(gun.active).toBe('melee');
  expect(gun.cooldowns.rifle).toBeGreaterThan(0);
  expect(gun.lastHit).toMatchObject({ weapon: 'sniper-rifle', damage: 100 });
  expect(gun.loadout.rifle.loaded).toBe(4);
  expect(gun.loadout.pistol.loaded).toBe(12);
});
it('resolves a single bite, follow-up scratch, charge and leap and respects cover', () => {
  const { gun, target, step, wait } = setup();
  step('melee');
  wait(23);
  step('fire');
  wait(62);
  expect(target.hits).toBe(1);
  expect(target.hp).toBe(80);
  step('fire');
  wait(45);
  expect(target.hp).toBe(70);
  step('fire', { triggerHeld: true });
  wait(74, { triggerHeld: true });
  step('release');
  step('release');
  wait(150);
  expect(target.hp).toBe(35);
  expect(gun.swings).toBe(3);
  step('fire', { run: true, forward: 1 });
  wait(50);
  expect(gun.attack).toBe('leap');
  expect(gun.lastHit?.destroyed).toBe(true);
  expect(target.hits).toBe(4);
  const blocked = setup(true);
  blocked.step('melee');
  blocked.wait(30);
  blocked.step('fire');
  blocked.wait(35);
  expect(blocked.target.hits).toBe(0);
});
it('drops an unfinished charge on input loss and rejects client damage or supply counts', () => {
  const { gun, step, wait } = setup();
  step('melee');
  wait(30);
  step('fire', { triggerHeld: true });
  wait(80, { triggerHeld: true });
  step();
  step('release');
  wait(90);
  expect(gun.swings).toBe(0);
  for (const invalid of [
    { weapon: 'medpack' },
    { weapon: 'rifle', damage: 999 },
    { rifleLoaded: 6 },
  ]) {
    expect(walkingInputSchema.safeParse({ ...neutralWalk, ...invalid }).success).toBe(false);
  }
});
