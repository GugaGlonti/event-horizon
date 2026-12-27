import { describe, expect, it } from 'vitest';
import { cabinPressure } from '@/engine/characters/ChamberAirlock';
import { reelLimits, tetherAnchor } from '@/engine/characters/ChamberTether';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { DeckFrame } from '@/engine/characters/deck';
import {
  type ChamberInput,
  chamberLimits,
  GravityChamber,
  practiceMark,
} from '@/engine/characters/GravityChamber';
import { Vector3 } from '@/engine/math/linear';
import { sampleCourseFrame, sealedChamber } from '@/engine/realms/walkingCourse';

const dt = 1 / 120;
function start(walking = true, dogId: keyof typeof dogs = 'crew-pilot') {
  const dog = new CharacterController(sealedChamber, dogs[dogId], walking ? 0.3 : 0, 1.52);
  const chamber = new GravityChamber(dog);
  const frame = new DeckFrame();
  function step(seconds: number, input: ChamberInput = neutralWalk) {
    for (let i = 0; i < seconds * 120; i++) {
      sampleCourseFrame(sealedChamber, dog.pose.time + dt, frame);
      chamber.step(input, dt, frame);
    }
  }
  step(0.5, { ...neutralWalk, forward: walking ? 1 : 0 });
  return { chamber, dog, frame, step };
}
describe('Sealed chamber', () => {
  it('releases from a moving point without changing the world pose or velocity and coasts across the grid', () => {
    const { chamber, dog, frame, step } = start();
    const p = chamber.position.clone(),
      q = chamber.orientation.clone();
    const v = new Vector3()
      .crossVectors(frame.angularVelocity, p.clone().sub(frame.position))
      .add(frame.velocity)
      .add(dog.velocity.clone().applyQuaternion(frame.orientation));
    chamber.toggle(frame);
    expect(chamber.position).toEqual(p);
    expect(chamber.velocity.distanceTo(v)).toBeLessThan(1e-10);
    expect(chamber.orientation.angleTo(q)).toBeLessThan(1e-6);
    step(0.7);
    expect(chamber.phase).toBe('Drift');
    expect(chamber.artificialGravity.length()).toBe(0);
    const drift = chamber.position.clone(),
      speed = chamber.velocity.clone();
    step(1, { ...neutralWalk, right: 1, run: true });
    expect(chamber.position.distanceTo(drift.add(speed))).toBeLessThan(1e-9);
    expect(chamber.orientation.length()).toBeCloseTo(1, 10);
    expect(chamber.position.x).toBeGreaterThan(512);
    step(6);
    expect(chamber.phase).toBe('Supported');
    expect(dog.grounded).toBe(true);
    expect(dog.pose.position.y).toBe(0);
    expect(dog.velocity.length()).toBe(0);
  });
  it('reverses during lift, rejects unsafe release and keeps the vacuum threshold sealed', () => {
    const { chamber, dog, frame, step } = start();
    chamber.toggle(frame);
    step(0.25);
    chamber.toggle(frame);
    expect(chamber.phase).toBe('Recapture');
    step(2);
    expect(dog.grounded).toBe(true);
    step(3, { ...neutralWalk, forward: 1, run: true });
    chamber.toggle(frame);
    expect(chamber.phase).toBe('Supported');
    expect(chamber.checkHatch()).toBe(false);
    step(5, { ...neutralWalk, forward: 1 });
    expect(dog.pose.position.z).toBeGreaterThan(-8.72);
    expect(dog.blocked).toBe('solid');
  });

  it('coasts in world space without a timer and accepts camera-relative pushes', () => {
    const { chamber, frame, step, dog } = start(false);
    chamber.toggle(frame, 'practice');
    step(0.7);
    dog.pose.orbit = -Math.PI / 2;
    step(0.4, { ...neutralWalk, forward: 1 });
    expect(dog.velocity.x).toBeGreaterThan(0.65);
    const v = chamber.velocity.clone();
    const p = chamber.position.clone();
    step(2.2);
    expect(chamber.phase).toBe('Drift');
    expect(chamber.assist.length()).toBe(0);
    expect(chamber.velocity).toEqual(v);
    expect(chamber.position.distanceTo(p.addScaledVector(v, 2.2))).toBeLessThan(1e-8);
    expect(dog.grounded).toBe(false);
  });

  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'rolls, matches deck motion and recovers %s',
    (dogId) => {
      const { chamber, frame, step, dog } = start(true, dogId);
      chamber.toggle(frame, 'practice');
      step(1.1);
      step(0.8, { ...neutralWalk, roll: -1, vertical: 1 });
      expect(chamber.roll).toBeCloseTo(-1.44);
      expect(dog.velocity.y).toBeGreaterThan(1.8);
      expect(chamber.orientation.length()).toBeCloseTo(1, 10);
      step(1.4, { ...neutralWalk, brake: true, roll: 1 });
      expect(dog.velocity.length()).toBeLessThan(0.02);
      expect(chamber.velocity.length()).toBeGreaterThan(1);
      expect(chamber.roll).toBeCloseTo(0);
      chamber.toggle(frame);
      step(0.35);
      expect(chamber.phase).toBe('Recapture');
      chamber.toggle(frame);
      const v = chamber.velocity.clone();
      step(0.2);
      expect(chamber.phase).toBe('Drift');
      expect(chamber.velocity).toEqual(v);
      step(0.65, { ...neutralWalk, roll: 1, vertical: -1 });
      chamber.toggle(frame);
      step(4);
      expect(chamber.phase).toBe('Supported');
      expect(chamber.roll).toBeCloseTo(0);
      expect(dog.canStand()).toBe(true);
      expect(dog.grounded).toBe(true);
      expect(dog.velocity.length()).toBe(0);
      const landed = dog.pose.position.clone();
      step(0.5);
      expect(dog.pose.position).toEqual(landed);
    },
  );

  it('stops at the chamber boundaries, slides and stays detached on fast floor contact', () => {
    const { chamber, frame, step, dog } = start(false);
    chamber.toggle(frame, 'practice');
    step(3, { ...neutralWalk, vertical: 1 });
    const p = dog.pose.position;
    expect(p.y + dog.body.height).toBeLessThanOrEqual(chamberLimits.overhead);
    expect(dog.velocity.y).toBe(0);
    step(6, { ...neutralWalk, forward: 1 });
    expect(p.z).toBeCloseTo(-chamberLimits.z);
    expect(dog.velocity.z).toBe(0);
    expect(chamber.checkHatch()).toBe(false);
    step(0.25, { ...neutralWalk, forward: 1, right: 1 });
    expect(dog.velocity.x).toBeGreaterThan(0);
    step(6, { ...neutralWalk, right: 1 });
    expect(p.x).toBeCloseTo(chamberLimits.x);
    step(4, { ...neutralWalk, vertical: -1 });
    expect(p.y).toBe(0);
    expect(dog.grounded).toBe(false);
    chamber.toggle(frame);
    step(4);
    expect(dog.grounded).toBe(true);
  });

  it('requires a continuous slow hold inside the hoop and resets the drill on release', () => {
    const { chamber, frame, step, dog } = start(false);
    chamber.toggle(frame, 'practice');
    step(1.9);
    const brake = { ...neutralWalk, brake: true };
    step(1, brake);
    expect(chamber.hold).toBe(0);
    step(1.25, { ...neutralWalk, forward: 1 });
    step(0.9, { ...neutralWalk, forward: 1, right: -1 });
    step(0.26);
    step(0.88, brake);
    expect(chamber.targetDistance).toBeLessThan(practiceMark.radius);
    expect(chamber.hold).toBeGreaterThan(0);
    expect(chamber.hold).toBeLessThan(practiceMark.seconds);
    step(0.2, { ...neutralWalk, right: -1 });
    expect(chamber.hold).toBe(0);
    step(1.5, brake);
    expect(chamber.hold).toBe(practiceMark.seconds);
    chamber.toggle(frame);
    step(4);
    expect(dog.grounded).toBe(true);
    step(4.5, { ...neutralWalk, forward: -1 });
    step(0.5);
    chamber.toggle(frame, 'practice');
    expect(chamber.phase).toBe('Lift');
    expect(chamber.hold).toBe(0);
  });

  it('cuts the field without an impulse, reverses a fall and lands upright under gravity', () => {
    const { chamber, frame, step, dog } = start(false);
    const v = chamber.velocity.clone();
    const q = chamber.orientation.clone();
    chamber.toggleGravity(frame);
    expect(chamber.phase).toBe('Drift');
    expect(chamber.orientation.angleTo(q)).toBeLessThan(1e-6);
    step(0.6);
    expect(chamber.velocity).toEqual(v);
    expect(dog.pose.position.y).toBe(0);
    expect(dog.grounded).toBe(false);
    step(1.2, { ...neutralWalk, vertical: 1, roll: 1 });
    step(0.9, { ...neutralWalk, brake: true });
    chamber.toggleGravity(frame);
    step(0.4);
    expect(chamber.phase).toBe('Descent');
    expect(chamber.artificialGravity.y).toBeCloseTo(-9.81 / 3);
    const falling = chamber.velocity.clone();
    expect(falling.y).toBeLessThan(-0.5);
    chamber.toggleGravity(frame);
    step(0.15);
    expect(chamber.velocity).toEqual(falling);
    expect(chamber.artificialGravity.length()).toBe(0);
    step(0.5, { ...neutralWalk, roll: 1 });
    chamber.toggleGravity(frame);
    step(4);
    expect(dog.grounded).toBe(true);
    expect(dog.canStand()).toBe(true);
    expect(chamber.roll).toBeCloseTo(0);
    expect(chamber.artificialGravity.y).toBe(-9.81);
  });

  it('interlocks the two doors through pump reversal, motion and pressure mismatch', () => {
    const { chamber, frame, step } = start(false);
    const lock = chamber.airlock;
    chamber.toggleInner();
    expect(lock.sealed).toBe(true);
    lock.cycle();
    step(1);
    expect(lock.pressure).toBeCloseTo(cabinPressure * 0.4);
    chamber.toggleInner();
    expect(lock.sealed).toBe(true);
    expect(chamber.checkHatch()).toBe(false);
    expect(lock.notice).toMatch(/changing/);
    lock.cycle();
    step(0.5);
    expect(lock.pressure).toBeCloseTo(cabinPressure * 0.2);
    lock.cycle();
    step(2.2);
    expect(lock.pressure).toBe(cabinPressure);
    expect(chamber.checkHatch()).toBe(false);
    expect(lock.notice).toMatch(/mismatch/);
    chamber.toggleInner();
    step(0.25);
    expect(lock.inner).toBe('Opening');
    lock.cycle();
    chamber.toggleGravity(frame);
    expect(chamber.phase).toBe('Supported');
    step(1);
    expect(lock.inner).toBe('Open');
    expect(chamber.checkHatch()).toBe(false);
    expect(lock.notice).toMatch(/inner door/);
    chamber.toggleInner();
    step(0.15);
    lock.cycle();
    expect(lock.inner).toBe('Closing');
    expect(lock.pump).toBe('Idle');
    chamber.toggle(frame);
    expect(chamber.phase).toBe('Supported');
    step(1);
    chamber.toggleGravity(frame);
    chamber.toggleInner();
    expect(lock.sealed).toBe(true);
    expect(lock.notice).toMatch(/deck/);
    lock.cycle();
    step(3);
    expect(lock.pressure).toBe(0);
    expect(chamber.checkHatch()).toBe(false);
    expect(lock.outerOpen).toBe(false);
  });

  it('stops the shutter for a pilot in its path and keeps the pump locked', () => {
    const { chamber, dog, step } = start(false);
    const lock = chamber.airlock;
    lock.cycle();
    step(3);
    chamber.toggleInner();
    step(1);
    step(5, { ...neutralWalk, forward: 1, run: true });
    expect(dog.blocked).toBe('solid');
    chamber.toggleInner();
    step(1);
    expect(lock.travel).toBe(1);
    expect(lock.notice).toMatch(/Motor stopped/);
    lock.cycle();
    expect(lock.pump).toBe('Idle');
    step(3, { ...neutralWalk, forward: -1 });
    expect(lock.sealed).toBe(true);
    expect(lock.pressure).toBe(cabinPressure);
  });

  it('keeps tangential motion at full stretch and preserves momentum when unclipping', () => {
    const { chamber, dog, frame, step } = start(false);
    const line = chamber.tether;
    chamber.toggleTether();
    chamber.toggleGravity(frame);
    const velocity = chamber.velocity.clone();
    step(0.5);
    expect(line.taut).toBe(false);
    expect(chamber.velocity).toEqual(velocity);
    const push = { ...neutralWalk, right: 1 };
    for (let i = 0; i < 600 && !line.taut; i++) step(dt, push);
    expect(line.taut).toBe(true);
    const n = dog.pose.position.clone().sub(tetherAnchor);
    n.y += dog.body.height / 2;
    expect(n.length()).toBeCloseTo(line.length);
    expect(dog.velocity.dot(n)).toBeCloseTo(0, 8);
    expect(dog.velocity.length()).toBeGreaterThan(0.5);
    const swing = chamber.velocity.clone();
    chamber.toggleTether();
    step(0.1);
    expect(chamber.velocity).toEqual(swing);
    step(6, { ...neutralWalk, forward: 1 });
    chamber.toggleTether();
    expect(line.attached).toBe(false);
    expect(chamber.message).toMatch(/reach/);
  });

  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'reels %s off the floor and safely pays out on return',
    (dogId) => {
      const { chamber, dog, frame, step } = start(false, dogId);
      const line = chamber.tether;
      chamber.toggleTether();
      chamber.toggleGravity(frame);
      step(3, { ...neutralWalk, reel: -1 });
      expect(line.length).toBe(reelLimits.min);
      expect(dog.pose.position.y).toBeGreaterThan(1.2);
      step(3, { ...neutralWalk, vertical: 1, right: 1 });
      expect(line.distance(dog)).toBeLessThanOrEqual(line.length + 1e-8);
      expect(dog.pose.position.y + dog.body.height).toBeLessThan(chamberLimits.overhead);
      chamber.toggleGravity(frame);
      step(5);
      expect(chamber.phase).toBe('Supported');
      expect(line.attached).toBe(false);
      expect(dog.canStand()).toBe(true);
    },
  );

  it.each(['gravity', 'recovery'])('returns from maximum reach with %s', (mode) => {
    const { chamber, dog, frame, step } = start(false);
    const line = chamber.tether;
    chamber.toggleTether();
    chamber.toggleGravity(frame);
    step(6, { ...neutralWalk, reel: 1, forward: 1, vertical: 1 });
    expect(line.length).toBe(reelLimits.max);
    expect(line.taut).toBe(true);
    if (mode === 'gravity') chamber.toggleGravity(frame);
    else chamber.toggle(frame);
    step(9);
    expect(chamber.phase).toBe('Supported');
    expect(line.attached).toBe(false);
    expect(dog.canStand()).toBe(true);
  });

  it('disconnects on leaving the launch ring on foot', () => {
    const second = start(false);
    second.chamber.toggleTether();
    second.step(2, { ...neutralWalk, forward: -1 });
    expect(second.chamber.tether.attached).toBe(false);
    second.chamber.toggleTether();
    expect(second.chamber.tether.attached).toBe(false);
  });
});
