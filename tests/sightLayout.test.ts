import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionProjection } from '@/features/flight/camera/CollisionProjection';
import {
  GateClearance,
  sightLabelOffset,
  VelocitySight,
} from '@/features/flight/camera/sightLayout';

const nose = { x: 640, y: 360 };
const right = (dx: number) => ({ x: nose.x + dx, y: nose.y });

describe('shared sight clearances', () => {
  it('splits the velocity wings around the pip and restores the ring after meaningful drift', () => {
    const sight = new VelocitySight();
    const form = (dx: number) => sight.resolve(right(dx), nose, null, 1);
    expect([0, 7, 24, 27, 31, 25, 23].map(form)).toEqual([
      'split',
      'split',
      'split',
      'split',
      'full',
      'full',
      'split',
    ]);
  });

  it('protects the first impact away from the nose without moving either projection', () => {
    const sight = new VelocitySight();
    const velocity = Object.freeze(right(65));
    const impact = Object.freeze(right(65));
    expect(sight.resolve(velocity, nose, impact, 1)).toBe('masked');
    expect(sight.resolve(velocity, nose, right(90), 1)).toBe('masked');
    expect(sight.resolve(velocity, nose, right(94), 1)).toBe('split');
    expect(sight.resolve(velocity, nose, null, 1)).toBe('full');
    expect(velocity).toEqual(impact);
  });

  it('opens the velocity symbol over a combat lock or its separate lead point', () => {
    const sight = new VelocitySight();
    const target = { ...right(100), leadX: nose.x + 48, leadY: nose.y, edge: false, aft: false };
    expect(sight.resolve(right(48), nose, null, 1, target)).toBe('split');
    expect(sight.resolve(right(100), nose, null, 1, target)).toBe('split');
    expect(sight.resolve(right(100), nose, null, 1)).toBe('full');
  });

  it('thins both gate families at the nose, velocity, last gate and impact', () => {
    const gate = new GateClearance();
    const clear = (dx: number, critical = false) =>
      gate.allows(right(dx), 18, nose, right(260), right(85), right(170), critical);
    expect(clear(30)).toBe(false);
    expect(clear(95)).toBe(false);
    expect(clear(140)).toBe(false);
    expect(clear(165)).toBe(false);
    expect(clear(205)).toBe(true);
    expect(clear(222, true)).toBe(false);
    expect(clear(240)).toBe(false);
    expect(clear(225)).toBe(false);
    expect(clear(220)).toBe(true);
  });

  it('moves labels above and below the protected marks, leaving distant labels close', () => {
    const velocity = { x: 635, y: 417 };
    expect(sightLabelOffset(360, 640, 84, false, nose, velocity, null)).toBe(82);
    expect(sightLabelOffset(360, 640, 84, true, nose, velocity, null)).toBe(48);
    expect(sightLabelOffset(360, 860, 84, false, nose, velocity, null)).toBe(26);
  });

  it('keeps the correct side through the near plane and refuses an undefined aft bearing', () => {
    const camera = new PerspectiveCamera(65, 16 / 9, 0.1);
    const origin = new Vector3(1e6, 2e6, -8e6);
    const projection = new CollisionProjection();
    const point = new Vector2();
    projection.begin(camera, origin, { width: 1280, height: 720 });
    for (const z of [-50, 0, 50]) {
      const endpoint = origin.clone().add(new Vector3(300, 10, z));
      expect(projection.hazardBearing(endpoint, point)).toBe(true);
      expect(point.x).toBeGreaterThan(nose.x);
      expect(point.y).toBeLessThan(nose.y);
    }
    expect(projection.hazardBearing(origin.clone().add(new Vector3(0, 0, 10)), point)).toBe(false);
    camera.rotateZ(Math.PI / 2);
    camera.updateMatrixWorld();
    expect(projection.hazardBearing(origin.clone().add(new Vector3(300, 0, 0)), point)).toBe(true);
    expect(point.x).toBeCloseTo(nose.x);
    expect(point.y).toBeGreaterThan(nose.y);
  });
});
