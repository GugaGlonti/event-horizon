import { expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { RangePlate } from '@/engine/characters/groundTargets';
import { issueInventory, type WeaponAction } from '@/engine/characters/groundWeapons';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { SurfacePilot } from '@/engine/characters/surfacePilot';
import { Run } from '@/engine/fleet/story/chapterOne/combat';
import { WeaponWheel } from '@/engine/input/weaponWheel';
import { encodePistol, readPistol, walkingInputSchema } from '@/engine/network/walking';

function setup() {
  const pilot = new SurfacePilot();
  const pose = new WalkingPose();
  pose.pitch = -0.105;
  const target = new RangePlate('dummy', box(0, 0.5, -1, 1, 1, 0.24));
  const deck = {
    id: 'drill',
    pilot,
    floor: [],
    obstacles: [target.body],
    range: { line: 0, plates: [target], dispensers: [] },
  };
  const gun = new GroundArsenal(deck, 'solo');
  const step = (weapon?: WeaponAction, access = false) =>
    gun.step(1 / 120, pose, { ...neutralWalk, weapon }, 1, access);
  const wait = (ticks: number) => {
    for (let i = 0; i < ticks; i++) step();
  };
  return { gun, step, wait, pilot, target, deck };
}
it.each(['pistol', 'rifle', 'melee', 'holstered'] as const)(
  '15.5 returns to %s without firing or changing selection',
  (state) => {
    const { gun, step, pilot, wait } = setup();
    pilot.health = 75;
    if (state !== 'holstered') step(state);
    wait(130);
    const original = gun.equipped;
    step('medshot');
    step('fire');
    wait(118);
    expect(pilot.health).toBe(75);
    expect(gun.bag.medshot.doses).toBe(3);
    step('fire');
    expect(gun.shots + gun.swings).toBe(0);
    expect(gun.bag.medshot).toEqual({ doses: 2, remaining: 10 });
    expect(pilot.health).toBe(100);
    step('adrenaline');
    wait(72);
    expect(gun.bag.boost).toBe(15);
    expect(gun.equipped).toBe(original);
    expect(gun.bag.medshot.remaining).toBeCloseTo(10 - 73 / 120);
    expect(gun.bag.adrenaline).toEqual({ doses: 2, remaining: 30 });
    step('adrenaline');
    expect(gun.injection).toBeUndefined();
    expect(gun.unavailable('adrenaline')).toMatch(/active/);
    wait(1799);
    expect(gun.boosted).toBe(false);
    expect(gun.unavailable('adrenaline')).toBe('Cooldown');
    expect(gun.unavailable('medshot')).toBe('Full health');
    if (original) step('toggle');
    wait(120);
    step('toggle');
    expect(gun.equipped).toBe(original ?? 'pistol');
  },
);
it('15.5 cancels on boarding and rejects depleted or invalid treatment', () => {
  const { gun, step, pilot, wait } = setup();
  step('medshot');
  expect(gun.injection).toBeUndefined();
  pilot.health = 12;
  step('medshot');
  step('adrenaline');
  wait(110);
  gun.stow();
  wait(100);
  expect(gun.bag).toEqual(issueInventory());
  expect(pilot.health).toBe(12);
  gun.bag.medshot.doses = 0;
  step('medshot');
  expect(gun.unavailable('medshot')).toBe('Empty');
  expect(gun.injection).toBeUndefined();
});
it('15.5 changes handling and melee but leaves ballistic cadence alone', () => {
  const { gun, step, wait, target, deck } = setup();
  step('adrenaline');
  wait(72);
  step('melee');
  wait(18);
  step('fire');
  wait(20);
  expect(target.hp).toBe(75);
  deck.obstacles.length = 0;
  step('pistol');
  wait(62);
  expect(gun.state).toBe('ready');
  step('fire');
  wait(22);
  step('fire');
  expect(gun.shots).toBe(1);
  wait(5);
  step('fire');
  expect(gun.shots).toBe(2);
  step('reload');
  wait(172);
  expect(gun.loaded).toBe(10);
  step();
  expect(gun.loaded).toBe(12);
});
it('15.5 allows walking during application and boosts only the active sprint', () => {
  const pilot = new SurfacePilot();
  const visit = new ShipBoarding('p8', [], {
    id: 'walk',
    pilot,
    floor: [{ x: 0, z: 0, height: 0, width: 200, depth: 200, grade: 0 }],
    obstacles: [],
  });
  expect(visit.restore({ x: 0, z: 0, yaw: 0, orbit: 0, pitch: 0 })).toBe(true);
  const sprint = { ...neutralWalk, run: true, forward: 1 };
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) visit.tick(1 / 120, sprint);
    return visit.walker?.pose.speed ?? 0;
  };
  visit.tick(1 / 120, { ...neutralWalk, weapon: 'adrenaline' });
  const walking = advance(60);
  expect(walking).toBeGreaterThan(0);
  expect(visit.arsenal.bag.adrenaline.doses).toBe(3);
  const boosted = advance(120);
  const normal = advance(1800);
  expect(normal).toBeGreaterThan(walking);
  expect(boosted).toBeCloseTo(normal * 1.3, 5);
  expect(visit.arsenal.bag.adrenaline.doses).toBe(2);
});

it('15.5 applies matched treatment to the Chapter I ambush pilot', () => {
  const { gun, step, pilot } = setup();
  const mission = new Run();
  mission.health = pilot.health = 40;
  const keys = new Set<string>();
  for (const action of ['medshot', 'adrenaline'] as const) {
    mission.pending = action;
    for (let i = 0; i <= (action === 'medshot' ? 120 : 72); i++) {
      step(i ? undefined : action);
      mission.step(keys);
      expect(mission.health).toBe(pilot.health);
      expect(mission.pistol.bag).toEqual(gun.bag);
    }
  }
  expect(mission.health).toBe(90);
  while (mission.time < 2) mission.step(keys);
  expect(mission.pistol.boosted).toBe(true);
  // The retired timed wound must not fire when both sentries missed.
  expect(mission.foes.some((actor) => actor.gun.shots > 0)).toBe(true);
  expect(mission.health).toBe(90);
  while (mission.time < 40 && mission.health === 90) mission.step(keys);
  const wound = mission.foes.find((a) => a.gun.lastHit?.target === 'pilot')?.gun.lastHit;
  expect(wound?.damage).toBe(25);
  expect(mission.health).toBe(90 - (wound?.damage ?? 0));
});
it.each(['pistol', 'rifle'] as const)(
  '15.6 wraps %s previews and checks collection access again',
  (slot) => {
    const bag = issueInventory();
    const wheel = new WeaponWheel();
    const x = slot === 'pistol' ? -80 : 80;
    const variant = slot === 'pistol' ? 'patrol' : 'scout';
    const open = (access: boolean) => {
      wheel.press(0, 200, bag, access);
      wheel.update(300);
      wheel.move(x, 0, 1);
    };
    open(true);
    const total = slot === 'pistol' ? 6 : 7;
    expect(wheel.position(slot)).toEqual({ index: 0, total });
    wheel.scroll(-1);
    expect(wheel.highlight).toBeNull();
    expect(wheel.position(slot)).toEqual({ index: total - 1, total });
    wheel.scroll(-1);
    expect(wheel.highlight).toBe(slot === 'pistol' ? 'nova' : 'vulcan');
    wheel.scroll(1);
    expect(wheel.highlight).toBeNull();
    wheel.scroll(1);
    expect(wheel.highlight).toBe(slot);
    wheel.scroll(1);
    expect(wheel.release(340, false)).toBeUndefined();
    open(true);
    wheel.scroll(1);
    wheel.cancel();
    expect(bag).toEqual(issueInventory());
    open(false);
    expect(wheel.position(slot)).toBeUndefined();
    wheel.scroll(1);
    expect(wheel.release(340)).toBe(slot);
    open(true);
    wheel.scroll(1);
    expect(wheel.release(340)).toBe(`carry-${variant}`);
    bag[variant] = null;
    open(true);
    wheel.scroll(1);
    expect(wheel.position(slot)).toEqual({ index: 1, total: total - 1 });
    expect(wheel.highlight).toBe(slot === 'pistol' ? 'outlaw' : 'raptor');
  },
);
it('confirms both empty positions without leaving a scope or drawing a stored gun', () => {
  const { gun, step, wait } = setup();
  const wheel = new WeaponWheel();
  step('rifle');
  wait(150);
  expect(gun.scoped).toBe(true);
  for (const slot of ['pistol', 'rifle'] as const) {
    wheel.press(0, 200, gun.bag, true);
    wheel.update(250);
    wheel.move(slot === 'pistol' ? -90 : 90, 0, 1);
    wheel.scroll(-1);
    expect(gun.bag.carried[slot]).toBe(slot);
    step(wheel.release(300), true);
    expect(gun.bag.carried[slot]).toBeNull();
  }
  expect(gun.scoped).toBe(false);
  expect(gun.equipped).toBeUndefined();
  step('draw');
  step('rifle');
  expect(gun.equipped).toBeUndefined();
  step('toggle');
  expect(gun.equipped).toBe('melee');
});
it('15.6 preserves stored magazines, class reserves and cooldowns without remote retrieval', () => {
  const { gun, step, wait, deck } = setup();
  deck.obstacles.length = 0;
  step('pistol');
  wait(55);
  step('fire');
  step('carry-patrol', true);
  expect(gun.bag.cooldowns.pistol).toBeGreaterThan(0);
  expect(gun.loaded).toBe(16);
  wait(60);
  step('fire');
  step('fire');
  wait(22);
  step('fire');
  step('reload');
  wait(220);
  expect(gun.loaded).toBe(16);
  expect(gun.ammo.reserve).toBe(46);
  step('carry-pistol', true);
  expect(gun.loaded).toBe(11);
  expect(gun.ammo.reserve).toBe(46);
  step('store-pistol', true);
  for (const cmd of ['carry-patrol', 'pistol', 'draw'] as const) step(cmd);
  expect(gun.equipped).toBeUndefined();
  step('toggle');
  expect(gun.equipped).toBe('rifle');
  step('store-rifle', true);
  step('toggle');
  expect(gun.equipped).toBe('melee');
  gun.bag.scout = null;
  step('carry-scout', true);
  expect(gun.bag.carried).toEqual({ pistol: null, rifle: null });
  expect(
    walkingInputSchema.safeParse({
      ...neutralWalk,
      weapon: 'carry-rifle',
      inventory: issueInventory(),
    }).success,
  ).toBe(false);
  const saved = encodePistol(gun);
  gun.bag.carried.rifle = 'rifle';
  const remote = setup().gun;
  readPistol(remote, saved);
  expect(remote.bag.carried.rifle).toBeNull();
  remote.bag.carried.rifle = 'rifle';
  remote.bag.adrenaline.doses--;
  expect(saved.inventory.carried.rifle).toBeNull();
  expect(saved.inventory.adrenaline.doses).toBe(3);
});
