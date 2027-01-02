import { expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { box } from '@/engine/characters/boardingLayout';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { RangePlate } from '@/engine/characters/groundTargets';
import {
  type Firearm,
  firearms,
  models,
  type WeaponAction,
} from '@/engine/characters/groundWeapons';
import { inventorySchema } from '@/engine/characters/inventorySchema';
import { Run } from '@/engine/fleet/story/chapterOne/combat';
import { encodePistol, readPistol, walkSchema } from '@/engine/network/walking';
import { PistolAudio } from '@/features/characters/pistolAudio';
import { ContextStub } from './helpers/audioStubs';

function exercise(id: Firearm) {
  const pose = new WalkingPose();
  pose.pitch = -0.105;
  pose.aiming = true;
  const plate = new RangePlate('test', box(0, 1.12, -10, 2, 2, 0.02));
  const obstacles = [plate.body];
  const gun = new GroundArsenal(
    { id: 'deck', floor: [], obstacles, range: { line: 0, plates: [plate], dispensers: [] } },
    'owner',
  );
  function step(weapon?: WeaponAction, triggerHeld = false) {
    gun.step(
      1 / 120,
      pose,
      { ...neutralWalk, weapon, triggerHeld, aim: true, steady: true, autoReload: false },
      1,
      true,
    );
  }
  function wait(n: number, held = false) {
    for (let i = 0; i < n; i++) step(undefined, held);
  }
  function fire() {
    step('fire', true);
    if (id === 'nova') {
      wait(52, true);
      step('release');
    }
  }
  step(`carry-${id}`);
  wait(140);
  return { gun, pose, plate, step, wait, fire, obstacles };
}
it.each(models)(
  '%s fires, interrupts a cell transfer, switches and resumes with one charge spent',
  (id) => {
    const { gun, plate, step, wait, fire, obstacles } = exercise(id);
    const w = firearms[id];
    expect(gun.loaded).toBe(w.capacity);
    fire();
    expect(gun.shots).toBe(1);
    expect(plate.hits).toBe(w.energy === 'Laser' ? 1 : 0);
    step('reload');
    wait(20);
    expect(plate.hits).toBe(w.fragments);
    expect(gun.state).toBe('reloading');
    expect(gun.lastHit?.weapon).toBe(w.id);
    const reserve = gun.ammo.reserve;
    const slot = gun.active;
    step('melee');
    wait(170);
    step(slot);
    wait(180);
    expect(gun.loaded).toBe(w.capacity - 1);
    expect(gun.ammo.reserve).toBe(reserve);
    step('reload');
    wait(510);
    expect(gun.loaded).toBe(w.capacity);
    expect(gun.ammo.reserve).toBe(reserve - 1);
    const snapshot = walkSchema.shape.pistol.parse(encodePistol(gun));
    const remote = exercise('pistol').gun;
    readPistol(remote, snapshot);
    expect(remote.loaded).toBe(w.capacity);
    expect(remote.model).toBe(id);
    obstacles.push(box(0, 0.7, -0.59, 2, 2, 0.075));
    fire();
    wait(30);
    expect(gun.shots).toBe(1);
  },
);
it('hits the nearest laser occluder, traces each fragment and consumes one Cerberus shot', () => {
  const laser = exercise('patrol');
  laser.obstacles.push(box(0, 0.9, -3, 3, 2, 0.1));
  laser.fire();
  expect(laser.gun.beamEnd.z).toBeCloseTo(-2.95, 2);
  expect(laser.plate.hits).toBe(0);
  const spread = exercise('cerberus');
  spread.obstacles.push(box(-0.51, 0.9, -5, 1, 2, 0.05));
  spread.fire();
  spread.wait(20);
  expect(spread.plate.hits).toBeGreaterThan(0);
  expect(spread.plate.hits).toBeLessThan(10);
  expect(spread.gun.loaded).toBe(5);
  expect(spread.plate.shots).toBe(1);
});
it('replicates all live plasma fragments without replaying a discharge or retaining impacts', () => {
  const shot = exercise('cerberus');
  const remote = exercise('pistol').gun;
  shot.fire();
  shot.wait(3);
  const snapshot = walkSchema.shape.pistol.parse(encodePistol(shot.gun));
  expect(snapshot?.traces).toHaveLength(10);
  readPistol(remote, snapshot);
  readPistol(remote, snapshot);
  expect(remote.shots).toBe(1);
  const fragments = remote.rounds.filter((r) => r.id);
  expect(fragments).toHaveLength(10);
  for (const [i, fragment] of fragments.entries()) {
    expect(fragment.spec).toBe(firearms.cerberus);
    const source = shot.gun.rounds[i];
    if (!source) throw Error('Missing local fragment');
    const { x, y, z } = source.point;
    const p = fragment.point;
    expect(Math.hypot(p.x - x, p.y - y, p.z - z)).toBeLessThan(0.009);
  }
  shot.wait(20);
  readPistol(remote, encodePistol(shot.gun));
  expect(remote.rounds.some((r) => r.id)).toBe(false);
  expect(remote.shots).toBe(1);
});
it('does not continue a depleted burst, a cancelled charge or a released automatic trigger', () => {
  const t = exercise('tempest');
  t.gun.loaded = 2;
  t.fire();
  t.wait(70, true);
  expect(t.gun.shots).toBe(2);
  t.step('reload');
  t.wait(400, true);
  expect(t.gun.shots).toBe(2);
  t.fire();
  t.wait(90);
  expect(t.gun.shots).toBe(5);
  const n = exercise('nova');
  n.step('fire', true);
  n.wait(40, true);
  n.step('release');
  n.step('fire', true);
  n.wait(60, true);
  n.step('cancel');
  n.step('release');
  expect(n.gun.shots).toBe(0);
  const a = exercise('wasp');
  a.fire();
  a.wait(90, true);
  expect(a.gun.shots).toBe(11);
  a.wait(120);
  expect(a.gun.shots).toBe(11);
});
it('migrates sparse 15.6 ownership, cell counts and cooldowns without issuing missing models', () => {
  const legacy = {
    carried: { pistol: null, rifle: 'scout' },
    patrol: null,
    scout: 3,
    cooldowns: { pistol: 0, rifle: 0, scout: 0.6, patrol: 0, melee: 0 },
    medshot: { doses: 1, remaining: 0 },
    adrenaline: { doses: 2, remaining: 0 },
    boost: 0,
  };
  const bag = inventorySchema.parse(legacy);
  expect(bag).toMatchObject(legacy);
  expect(inventorySchema.parse(bag)).toEqual(bag);
  expect(inventorySchema.safeParse({ ...bag, wasp: 31 }).success).toBe(false);
  expect(
    inventorySchema.safeParse({ ...bag, carried: { pistol: 'patrol', rifle: null } }).success,
  ).toBe(false);
});
it.each(models)('uses the same %s firing decisions during the Chapter I escape', (id) => {
  const run = new Run();
  const { gun } = exercise(id);
  run.pistol.loadout = structuredClone(gun.loadout);
  const pose = new WalkingPose();
  pose.pitch = -0.105;
  const keys = new Set(['Space']);
  for (let i = 0; i < 90; i++) {
    const weapon = i === 0 ? 'fire' : i === 60 ? 'release' : undefined;
    if (i === 60) keys.clear();
    run.pending = weapon;
    run.step(keys);
    gun.step(1 / 120, pose, { ...neutralWalk, weapon, triggerHeld: i < 60, aim: i === 0 });
    expect(run.pistol.shots).toBe(gun.shots);
    expect(run.pistol.loaded).toBe(gun.loaded);
    expect(run.pistol.charge).toBe(gun.charge);
  }
  expect(run.pistol.shots).toBeGreaterThan(0);
});

it('sounds each confirmed event once, including across corrections and muted frames', () => {
  vi.stubGlobal('AudioContext', ContextStub);
  const mix = new FlightAudioMix();
  const audio = new PistolAudio();
  try {
    mix.unlock();
    const ctx = ContextStub.instances.at(-1);
    const local = exercise('wasp');
    const remote = exercise('pistol').gun;
    const sync = (enabled = true) => audio.sync(remote, mix, enabled, true, 8);
    const before = encodePistol(local.gun);
    readPistol(remote, before);
    sync();
    local.fire();
    const shot = encodePistol(local.gun);
    readPistol(remote, shot);
    sync();
    expect(ctx?.sources).toHaveLength(1);
    expect(ctx?.gains.at(-1)?.gain.value).toBe(0.5);
    readPistol(remote, before);
    sync();
    readPistol(remote, shot);
    sync();
    expect(ctx?.sources).toHaveLength(1);
    local.wait(6, true);
    readPistol(remote, encodePistol(local.gun));
    sync();
    sync();
    expect(ctx?.sources).toHaveLength(2);
    local.wait(4, true);
    readPistol(remote, encodePistol(local.gun));
    sync(false);
    sync();
    expect(ctx?.sources).toHaveLength(2);
    for (const voice of ctx?.sources ?? []) expect(voice.stop).toHaveBeenCalledOnce();
  } finally {
    audio.stop();
    mix.dispose();
    vi.unstubAllGlobals();
  }
});
