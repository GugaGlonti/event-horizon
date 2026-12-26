import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { DeckFrame } from '@/engine/characters/deck';
import { GravityChamber } from '@/engine/characters/GravityChamber';
import { Vector3 } from '@/engine/math/linear';
import { sampleCourseFrame, sealedChamber } from '@/engine/realms/walkingCourse';

const dt = 1 / 120;
function start() {
  const dog = new CharacterController(sealedChamber, dogs['crew-pilot'], 0.3, 1.52);
  const chamber = new GravityChamber(dog);
  const frame = new DeckFrame();
  function step(seconds: number, input = neutralWalk) {
    for (let i = 0; i < seconds * 120; i++) {
      sampleCourseFrame(sealedChamber, dog.pose.time + dt, frame);
      chamber.step(input, dt, frame);
    }
  }
  step(0.5, { ...neutralWalk, forward: 1 });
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
});
