import { expect, it } from 'vitest';
import {
  CharacterController,
  dogs,
  neutralWalk,
  WalkingPose,
  walkSpeed,
} from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { GroundAim } from '@/engine/characters/groundAim';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import { Vector3 } from '@/engine/math/linear';
import { firingLine, trainingLanes, trainingSite } from '@/engine/stations/trainingFacility';
import { WalkingCamera } from '@/features/characters/walkingCamera';

const floor = { x: 0, z: 0, height: 0, width: 40, depth: 40, grade: 0 };
const deck: Deck = { id: 'walk', floor: [floor], obstacles: [] };
const pilot = dogs['crew-pilot'];
const dt = 1 / 120;

it('consumes pointer deltas once, clears them with aim and bounds each sample', () => {
  const keys = new WalkingKeyboard();
  keys.setAim(true);
  keys.look(0.05, 0.3);
  keys.look(0.2, -0.3);
  expect(keys.sample()).toMatchObject({ aim: true, lookYaw: 0.25, lookPitch: 0 });
  expect(keys.sample()).toMatchObject({ aim: true, lookYaw: 0 });
  keys.look(20, -40);
  expect(keys.sample()).toMatchObject({ lookYaw: Math.PI, lookPitch: -Math.PI });
  keys.look(1, 1);
  keys.clear();
  expect(keys.sample()).toEqual(neutralWalk);
});

it.each([
  [1, 0],
  [0, -1],
  [-1, -1],
  [1, 1],
])('steps right %i, forward %i with stable facing and no diagonal bonus', (right, forward) => {
  const c = new CharacterController(deck, pilot);
  const input = { ...neutralWalk, aim: true, right, forward };
  for (let i = 0; i < 120; i++) c.step(input, dt);
  expect(c.pose.yaw).toBe(0);
  expect(c.pose.speed).toBeCloseTo(walkSpeed);
  expect(c.pose.strideRight).toBeCloseTo(right / Math.hypot(right, forward));
  expect(c.pose.strideForward).toBeCloseTo(forward / Math.hypot(right, forward));
  const before = c.pose.position.clone();
  for (let i = 0; i < 24; i++) c.step({ ...neutralWalk, aim: true }, dt);
  expect(c.pose.position.x * forward + c.pose.position.z * right).toBeCloseTo(0);
  expect(c.pose.position.distanceTo(before)).toBeLessThan(0.1);
});

it('orbits at rest, turns to aim and interrupts only for jump', () => {
  const c = new CharacterController(deck, pilot);
  c.step({ ...neutralWalk, lookYaw: 1, lookPitch: -0.8 }, dt);
  expect(c.pose.yaw).toBe(0);
  expect(c.pose.pitch).toBeLessThan(-0.4);
  const aim = { ...neutralWalk, aim: true };
  for (let i = 0; i < 35; i++) c.step(aim, dt);
  expect(c.pose.yaw).toBeCloseTo(1);
  c.step({ ...aim, jump: true }, dt);
  expect(c.pose.aiming).toBe(false);
  for (let i = 0; i < 110; i++) c.step(aim, dt);
  expect(c.pose.aiming).toBe(true);
  c.step({ ...aim, run: true, forward: 1 }, dt);
  expect(c.pose.aiming).toBe(true);
  expect(c.pose.orbit).toBeCloseTo(1);
});

it('prioritizes aim during a sprint and resumes running on release', () => {
  const c = new CharacterController(deck, pilot);
  const sprint = { ...neutralWalk, forward: 1, run: true };
  for (let i = 0; i < 60; i++) c.step(sprint, dt);
  expect(c.pose.speed).toBeCloseTo(4.2);
  c.step({ ...sprint, aim: true }, dt);
  expect(c.pose.aiming).toBe(true);
  for (let i = 0; i < 60; i++) c.step({ ...sprint, aim: true }, dt);
  expect(c.pose.speed).toBeCloseTo(walkSpeed);
  for (let i = 0; i < 60; i++) c.step(sprint, dt);
  expect(c.pose.aiming).toBe(false);
  expect(c.pose.speed).toBeCloseTo(4.2);
});

it('converges on every target from either shoulder with the production walking solids', () => {
  const yard = {
    id: 'training',
    floor: trainingSite.surfaces,
    obstacles: trainingSite.solids.map((p) => ({
      center: new Vector3(p.x, p.y, p.z),
      half: new Vector3(p.w / 2, p.h / 2, p.d / 2),
    })),
  };
  const camera = new WalkingCamera(yard),
    sight = new GroundAim(yard);
  const pose = new WalkingPose();
  pose.aiming = true;
  pose.pitch = -0.105;
  for (const lane of trainingLanes) {
    pose.position.set(lane.x, 0, firingLine);
    for (const shoulder of [-1, 1]) {
      camera.track(pose, true, dt, 0, 1, false, sight, shoulder);
      expect(Math.sign(camera.eye.x - lane.x)).toBe(shoulder);
      expect(sight.point.z).toBeCloseTo(lane.target, 5);
      expect(sight.point.x).toBeCloseTo(lane.x);
      expect(sight.hasTarget).toBe(true);
      expect(sight.blocked).toBe(false);
      expect(camera.fov).toBe(42);
    }
  }
});

it('distinguishes a visible target from a blocked harness path and stops at nearer solids', () => {
  const wall = { center: new Vector3(0, 0.42, -2), half: new Vector3(2, 0.42, 0.1) };
  const back = { center: new Vector3(0, 1, -10), half: new Vector3(2, 1, 0.1) };
  const sight = new GroundAim({ ...deck, obstacles: [wall, back] });
  const pivot = new Vector3(0, 1, 0),
    origin = new Vector3(0, 0.6, 0);
  const direction = new Vector3(0, 0, -1);
  sight.focus(pivot, direction);
  sight.resolve(new Vector3(0.5, 1, 2), origin);
  expect(sight.point.z).toBeCloseTo(-9.9);
  expect(sight.obstruction.z).toBeCloseTo(-1.9);
  expect(sight.blocked).toBe(true);
  wall.center.y = 0.8;
  sight.focus(pivot, direction);
  sight.resolve(new Vector3(0, 1, 2), origin);
  expect(sight.point.z).toBeCloseTo(-1.9);
  expect(sight.blocked).toBe(false);
});

it('uses the walking surface for terrain and stops a shoulder boom at the rear wall', () => {
  const wall = { center: new Vector3(0, 1, 1), half: new Vector3(2, 2, 0.1) };
  const world = { ...deck, floor: [], sample: () => floor, obstacles: [wall] };
  const sight = new GroundAim(world);
  const camera = new WalkingCamera(world);
  const pose = new WalkingPose();
  pose.aiming = true;
  camera.track(pose, true, dt, 0, 1, false, sight, 1);
  expect(camera.eye.z).toBeLessThan(0.9);
  expect(sight.point.y).toBeCloseTo(0, 2);
});
