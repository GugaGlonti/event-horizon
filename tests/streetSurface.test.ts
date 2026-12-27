import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { streetSurface, surveySurfaces } from '@/engine/characters/streetSurface';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { type Street, yawRotation } from '@/engine/planetary/cityPlan';
import type { Foundation } from '@/engine/planetary/urbanGrowth';
import { SYSTEMS } from '@/engine/world/systems';

const rime = SYSTEMS.flatMap((s) => s.bodies)
  .flatMap((b) => b.settlements ?? [])
  .find((c) => c.id === 'rime-regional-0');
const floor = (x: number, z: number, height = -9) => ({
  x,
  z,
  height,
  grade: 0,
  width: 1,
  depth: 1,
});
function street(y: number, grade: number, yaw: number, bridge = false): Street {
  return {
    center: [0, y - 0.12, 0],
    size: [22, 0.24, 5],
    orientation: yawRotation(yaw),
    grade,
    bridge,
  };
}
function patch(roads: Street[], foundations: Foundation[] = [], local = new Quaternion()) {
  if (!rime) throw Error('Missing settlement');
  const survey = surveySurfaces(rime, { roads, foundations, blocks: [] });
  return streetSurface(survey, new Vector3(), local, 24);
}

describe('Surveyed slopes and raised walks', () => {
  it('walks through the overlap between a steep climb and a descent in either direction', () => {
    const { support } = patch([
      { ...street(3, 0.12, 0), center: [-9, 2.88, 0] },
      { ...street(3, -0.12, 0), center: [9, 2.88, 0] },
    ]);
    const deck: Deck = {
      id: 'summit',
      floor: [],
      obstacles: [],
      sample: (x, z, y) => support(floor(x, z), true, false, y),
    };
    for (const sign of [-1, 1]) {
      const yaw = (-sign * Math.PI) / 2;
      const actor = new CharacterController(deck, dogs['crew-pilot'], -8 * sign, 0, yaw);
      actor.pose.orbit = yaw;
      for (let i = 0; i < 120 * 4; i++)
        actor.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
      expect(actor.pose.position.x * sign).toBeGreaterThan(7.5);
      expect(actor.pose.position.y).toBeCloseTo(4.08 - 0.12 * Math.abs(actor.pose.position.x), 4);
    }
  });
  it('resumes on either level of an interchange and rejects a stale or floating save', () => {
    const { support } = patch([street(-3, 0.08, Math.PI / 2), street(4, -0.14, 0)]);
    const deck: Deck = {
      id: 'interchange',
      floor: [],
      obstacles: [],
      sample: (x, z, y) => support(floor(x, z), true, false, y),
    };
    const anchor = { x: 0, z: 0, pitch: 0.16, yaw: 0, orbit: 0 };
    for (const height of [-3, 4]) {
      const visit = new ShipBoarding('preview', [], deck);
      expect(visit.restore(anchor, height)).toBe(true);
      expect(visit.walker?.pose.position.y).toBeCloseTo(height, 6);
      expect(visit.walker?.canStand()).toBe(true);
    }
    const stale = new ShipBoarding('preview', [], deck);
    expect(stale.restore(anchor, 1)).toBe(false);
    expect(stale.restore(anchor, NaN)).toBe(false);
    expect(stale.restore(anchor)).toBe(true);
    expect(stale.walker?.pose.position.y).toBeCloseTo(4, 6);
  });
  it('uses the walking vertical at a rotated grade, including a tilted landing frame', () => {
    const yaw = 0.71,
      grade = 0.12;
    const angle = 0.13;
    const local = new Quaternion(Math.sin(angle / 2), 0, 0, Math.cos(angle / 2));
    const { support } = patch([street(2, grade, yaw)], [], local);
    for (const d of [-8, -2, 4, 8]) {
      const point = new Vector3(
        d * Math.cos(yaw),
        2 + grade * d,
        -d * Math.sin(yaw),
      ).applyQuaternion(local.clone().invert());
      const ground = support(floor(point.x, point.z), true, false);
      expect(ground?.height).toBeCloseTo(point.y, 8);
    }
  });
  it('keeps walkers on the approached level where two grades cross', () => {
    const { support } = patch([street(-3, 0.08, Math.PI / 2), street(4, -0.14, 0)], []);
    const deck: Deck = {
      id: 'underpass',
      floor: [],
      obstacles: [],
      sample: (x, z, y) => support(floor(x, z), true, false, y),
    };
    for (const sign of [-1, 1]) {
      const actor = new CharacterController(
        deck,
        dogs['crew-pilot'],
        0,
        sign * 6,
        sign < 0 ? Math.PI : 0,
      );
      actor.pose.orbit = actor.pose.yaw;
      let crossed = false;
      for (let i = 0; i < 120 * 3; i++) {
        actor.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
        const p = actor.pose.position;
        expect(p.y).toBeCloseTo(-3 - 0.08 * p.z, 6);
        if (p.z * sign < -4) {
          crossed = true;
          break;
        }
      }
      expect(crossed).toBe(true);
    }
  });
  it('requires an explicit bridge over liquid and stops at both ends of a raised deck', () => {
    const span = street(2, 0.1, 0, true);
    const { support } = patch([span]);
    expect(patch([street(2, 0.1, 0)]).support(floor(0, 0), false, false)).toBeUndefined();
    expect(support(floor(0, 0), false, false)?.height).toBeCloseTo(2);
    expect(support(floor(0, 2.52), false, false)).toBeUndefined();
    expect(support(floor(0, 2.52), true, true)?.height).toBe(-9);
    for (const sign of [-1, 1]) {
      const yaw = (-sign * Math.PI) / 2;
      const deck: Deck = {
        id: 'bridge',
        floor: [],
        obstacles: [],
        sample: (x, z, y) => support(floor(x, z), false, false, y),
      };
      const actor = new CharacterController(deck, dogs['crew-pilot'], 0, 0, yaw);
      actor.pose.orbit = yaw;
      for (let i = 0; i < 120 * 4; i++)
        actor.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
      expect(actor.pose.position.x * sign).toBeGreaterThan(10.6);
      expect(actor.pose.position.x * sign).toBeLessThan(11);
      expect(actor.blocked).toBe('edge');
    }
  });
  it('supports a rotated public foundation over a steep wet cell without extending its edges', () => {
    const slab: Foundation = {
      id: 'public',
      kind: 'public',
      center: [0, 6, 0],
      width: 6,
      depth: 3,
      yaw: Math.PI / 2,
      bottom: -20,
      stage: 1,
    };
    const { support } = patch([], [slab]);
    expect(support(floor(1.49, 2.9), false, false)?.height).toBe(6);
    expect(support(floor(1.51, 2.9), false, false)).toBeUndefined();
    expect(
      patch([], [{ ...slab, kind: 'lot' }]).support(floor(0, 0), false, false),
    ).toBeUndefined();
  });
});
