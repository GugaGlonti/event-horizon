import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { Quaternion, Vector3 } from '@/engine/math/linear';

describe('City walking', () => {
  it('keeps individual paw levels during crossovers and changes of frame', () => {
    let originY = 0;
    const deck: Deck = {
      id: 'stacked',
      floor: [],
      obstacles: [],
      sample(x, z, referenceY) {
        const onBridge = z < -1.5;
        const high = onBridge && (referenceY === undefined || referenceY > originY + 1);
        return { x, z, height: originY + (high ? 3 : 0), width: 1, depth: 1, grade: 0 };
      },
    };
    const walker = new CharacterController(deck, dogs['crew-pilot']);
    for (let i = 0; i < 165; i++) walker.step({ ...neutralWalk, forward: 1, run: true }, 1 / 120);
    expect(walker.pose.position.z).toBeLessThan(-3);
    expect(walker.pose.position.y).toBe(0);
    expect(walker.canStand()).toBe(true);
    originY = 4;
    expect(walker.reframe(new Quaternion(), new Vector3(0, originY, 0))).toBe(true);
    expect(walker.pose.position.y).toBe(originY);
  });
});
