import { expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { box } from '@/engine/characters/boardingLayout';
import {
  neutralWalk,
  type WalkingInput,
  WalkingPose,
} from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { RangePlate } from '@/engine/characters/groundTargets';
import { Run } from '@/engine/fleet/story/chapterOne/combat';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { InputQueue, neutralInput } from '@/engine/network/InputQueue';
import { encodePistol, readPistol } from '@/engine/network/walking';
import { PistolAudio } from '@/features/characters/pistolAudio';
import { ContextStub } from './helpers/audioStubs';

const dt = 1 / 120;
function fixture(distance = 10, obstacles: Deck['obstacles'] = []) {
  const pose = new WalkingPose();
  pose.pitch = -0.105;
  pose.aiming = true;
  const plate = new RangePlate('01', box(0, 1.12, -distance, 1.5, 1.9, 0.01));
  const deck: Deck = {
    id: 'fixture',
    floor: [],
    obstacles: [...obstacles, plate.body],
    range: { line: 0, plates: [plate], dispensers: [{ x: 3, y: 0, z: 0 }] },
  };
  const gun = new GroundArsenal(deck, 'observer');
  const step = (weapon?: WalkingInput['weapon'], extra: Partial<WalkingInput> = {}) =>
    gun.step(dt, pose, { ...neutralWalk, aim: true, weapon, ...extra });
  const wait = (ticks: number) => {
    for (let i = 0; i < ticks; i++) step();
  };
  wait(56);
  return { gun, pose, plate, step, wait };
}

it('draws automatically, commits a partial reload once and scopes refills by distance', () => {
  const { gun, step, wait, pose } = fixture();
  expect(gun.state).toBe('ready');
  for (let i = 0; i < 7; i++) {
    step('fire');
    step('fire');
    wait(30);
  }
  expect(gun.ammo).toEqual({ loaded: 5, reserve: 48 });
  step('reload');
  wait(100);
  step('fire');
  expect(gun.shots).toBe(7);
  step('draw', { aim: false });
  expect(gun.state).toBe('holstering');
  expect(gun.ammo).toEqual({ loaded: 5, reserve: 48 });
  wait(60);
  step('reload');
  wait(216);
  expect(gun.ammo).toEqual({ loaded: 12, reserve: 41 });
  step('supply');
  expect(gun.ammo.reserve).toBe(41);
  pose.position.x = 2;
  step('supply');
  expect(gun.ammo.reserve).toBe(48);
});

it('does not spend a round when stowed, sprinting, empty or drawing', () => {
  const { gun, step, wait } = fixture();
  gun.stow();
  step('fire', { aim: false });
  step('fire');
  step('fire', { aim: false, run: true, forward: 1 });
  wait(60);
  step('fire', { aim: false, run: true, forward: 1 });
  expect(gun.shots).toBe(0);
  gun.ammo.loaded = 0;
  step('fire');
  expect(gun.clicks).toBe(1);
  expect(gun.shots).toBe(0);
});

it.each([true, false])(
  'sweeps thin targets, attributes damage and resets a destroyed plate, left=%s',
  (leftShoulder) => {
    const { gun, step, wait, plate, pose } = fixture(25);
    for (let i = 1; i <= 4; i++) {
      pose.pitch = -0.105;
      step('fire', { leftShoulder });
      expect(plate.hits).toBe(i - 1);
      wait(32);
      expect(gun.lastHit).toEqual({
        shooter: 'observer',
        target: '01',
        weapon: 'service-pistol',
        shot: i,
        damage: 25,
        destroyed: i === 4,
      });
    }
    expect(plate.hp).toBe(100);
    expect(plate.shots).toBe(4);
    expect(plate.hits).toBe(4);
    expect(plate.marks).toHaveLength(4);
  },
);

it.each([10, 25])(
  'groups paced shots more tightly than rapid or strafing shots at %i m',
  (distance) => {
    function group(interval: number, strafe: boolean) {
      const { pose, step, wait, plate } = fixture(distance);
      pose.speed = strafe ? 0.96 : 0;
      pose.strideRight = strafe ? 1 : 0;
      for (let i = 0; i < 6; i++) {
        // Return the sight to the same point to isolate spread from camera kick.
        pose.pitch = -0.105;
        step('fire');
        wait(interval);
      }
      expect(plate.hits).toBe(6);
      return Math.max(...plate.marks.map(({ x, y }) => Math.hypot(x, y)));
    }
    const paced = group(140, false);
    expect(group(30, false)).toBeGreaterThan(paced);
    expect(group(140, true)).toBeGreaterThan(paced);
  },
);

it.each([false, true])(
  'stops at low cover, then hits after strafing clear, left=%s',
  (leftShoulder) => {
    const blocked = fixture(10, [box(0, 0.5, -0.75, 2, 1, 0.04)]);
    blocked.step('fire', { leftShoulder });
    expect(blocked.gun.ammo.loaded).toBe(12);
    const cover = fixture(10, [box(0, 0.45, -2, 0.6, 0.9, 0.04)]);
    cover.step('fire', { leftShoulder });
    cover.wait(12);
    expect(cover.gun.ammo.loaded).toBe(11);
    expect(cover.plate.hp).toBe(100);
    expect(cover.gun.impact.z).toBeCloseTo(-1.98);
    cover.wait(20);
    cover.pose.position.x = 0.6;
    cover.pose.pitch = -0.105;
    cover.step('fire', { leftShoulder });
    cover.wait(12);
    expect(cover.plate.hp).toBe(75);
  },
);

it('uses travel time, gravity, fixed range and reprojects rounds on walking frame changes', () => {
  const { step, wait, gun, plate } = fixture(200);
  step('fire');
  wait(45);
  expect(plate.hits).toBe(0);
  const round = gun.rounds[0];
  expect(round?.point.y).toBeLessThan(0.6);
  const before = round?.point.z ?? 0;
  gun.reframe(new Quaternion(), new Vector3(0, 0, 10));
  expect(round?.point.z).toBeCloseTo(before + 10);
  wait(48);
  expect(plate.hits).toBe(0);
  expect(round?.id).toBe(0);
  expect(round?.point.z).toBeGreaterThan(-242);
});

it('never repeats firing across a packet gap and lets a pause supersede queued fire', () => {
  const queue = new InputQueue();
  const command = { ...neutralInput(1), paused: false, walk: { ...neutralWalk, weapon: 'fire' } };
  expect(queue.accept(command)).toBe(true);
  expect(queue.accept(command)).toBe(false);
  expect(queue.step(dt).walk?.weapon).toBe('fire');
  expect(queue.step(dt).walk?.weapon).toBeUndefined();
  expect(queue.accept({ ...command, seq: 2 })).toBe(true);
  expect(queue.accept(neutralInput(3))).toBe(true);
  expect(queue.step(dt).walk).toBeUndefined();
  expect(queue.accept({ ...command, seq: 4, walk: { ...command.walk, loaded: 50 } })).toBe(false);
});

it('matches a mission shot to the same pistol, deck, pose and inputs outside the chapter', () => {
  const run = new Run();
  const gun = new GroundArsenal(run.dog.deck, 'pilot');
  gun.state = 'ready';
  const pose = new WalkingPose();
  const keys = new Set(['Tab']);
  for (let i = 0; i < 20; i++) {
    if (i === 7) run.pending = 'fire';
    run.step(keys);
    pose.interpolate(run.dog.pose, run.dog.pose, 1);
    pose.pitch = -0.105;
    gun.step(dt, pose, run.input);
  }
  expect(run.pistol.lastHit?.damage).toBe(25);
  expect(gun.impact).toEqual(run.pistol.impact);
  expect(gun.ammo).toEqual(run.pistol.ammo);
});

it('plays one report per confirmed shot, varies indoor sound and consumes muted snapshots', () => {
  vi.stubGlobal('AudioContext', ContextStub);
  const mix = new FlightAudioMix();
  const audio = new PistolAudio();
  try {
    mix.unlock();
    const context = ContextStub.instances.at(-1);
    if (!context) throw Error('Missing audio context');
    const buffers = vi.spyOn(context, 'createBuffer');
    const { gun, step, wait } = fixture();
    const replica = fixture().gun;
    const sync = (inside: boolean, enabled = true) => {
      readPistol(replica, encodePistol(gun));
      audio.sync(replica, mix, enabled, inside);
    };
    step('fire');
    sync(false);
    sync(false);
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]?.connect).toHaveBeenCalledWith(mix.weapons);
    wait(8);
    sync(false);
    sync(false);
    expect(context.sources).toHaveLength(2);
    wait(24);
    step('fire');
    sync(true);
    expect(context.sources).toHaveLength(3);
    const samples = buffers.mock.results.map((r) => r.value.getChannelData(0));
    expect(samples[2]).toHaveLength(samples[0].length);
    expect(samples[2]).not.toEqual(samples[0]);
    for (let i = 0; i < 6; i++) {
      wait(32);
      step('fire');
      sync(true);
    }
    expect(context.sources).toHaveLength(6);
    wait(32);
    step('fire');
    sync(false, false);
    sync(false);
    expect(context.sources).toHaveLength(6);
    for (const voice of context.sources) expect(voice.stop).toHaveBeenCalledOnce();
  } finally {
    audio.stop();
    mix.dispose();
    vi.unstubAllGlobals();
  }
});
