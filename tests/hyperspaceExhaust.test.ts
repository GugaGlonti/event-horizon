import { describe, expect, it } from 'vitest';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  HyperspaceController,
} from '@/engine/navigation/HyperspaceController';
import {
  createJumpExhaustAppearance,
  sampleJumpExhaust,
} from '@/features/flight/hyperspaceExhaust';

const departureBurst = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart;
const brakingTime = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;

describe('hyperspace exhaust choreography', () => {
  it('keeps alignment quiet and builds the wake immediately after acceleration begins', () => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    jump.request('solara', 'vesper', ['vesper']);
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power).toBeLessThan(0.2);
    expect(exhaust.wake).toBe(0);

    jump.phase = 'ACCELERATING';
    jump.elapsed = 0;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power).toBe(0.2);
    expect(exhaust.white).toBe(0);
    expect(exhaust.wake).toBe(0);
    jump.elapsed = 0.12;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power).toBeGreaterThan(0.3);
    expect(exhaust.wake).toBeGreaterThan(0.02);
    expect(exhaust.sparks).toBeGreaterThan(0.2);
    expect(exhaust.tint).toBe(0);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * 0.405;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.tint).toBeCloseTo(1);
    expect(exhaust.white).toBe(0);
    expect(exhaust.wake).toBeGreaterThan(0);
    expect(exhaust.burstAge).toBe(-1);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * 0.75;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.tint).toBe(2);
    expect(exhaust.wakeTailTint).toBeLessThan(2);
    expect(exhaust.white).toBe(0);
    jump.elapsed = departureBurst + 0.1;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.white).toBeGreaterThan(0.95);
    expect(exhaust.wakeTailWhite).toBeLessThan(exhaust.white);
    expect(exhaust.power).toBeGreaterThan(4);
    expect(exhaust.wakeLength).toBeGreaterThan(17);
    expect(exhaust.sparks).toBeGreaterThan(1);
    expect(exhaust.burstAge).toBeGreaterThan(0);
    expect(exhaust.burstSpread).toBeLessThan(1);
  });

  it('sustains white-hot thrust in transit and holds it through a delayed destination frame', () => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    jump.phase = 'HYPERSPACE';
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.white).toBe(1);
    expect(exhaust.wake).toBeGreaterThan(0.65);
    expect(exhaust.wakeLength).toBeGreaterThan(10);
    expect(exhaust.wakeLength).toBeLessThan(17);
    expect(exhaust.power).toBeGreaterThan(3);
    expect(exhaust.sparks).toBeGreaterThan(0.8);
    expect(exhaust.burstAge).toBe(-1);

    jump.phase = 'EXITING';
    sampleJumpExhaust(jump, exhaust, false);
    const waiting = { ...exhaust };
    for (let frame = 0; frame < 60; frame++) jump.advance(0.1);
    sampleJumpExhaust(jump, exhaust, false);
    expect(jump.waiting).toBe(true);
    expect(exhaust).toEqual(waiting);
  });

  it('vents sparks after the reveal and settles into the normal handoff', () => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    jump.phase = 'EXITING';
    jump.arrivalReady = true;
    jump.elapsed = brakingTime - 0.02;
    sampleJumpExhaust(jump, exhaust, false);
    expect(jump.coverage).toBe(0);
    expect(exhaust.burstAge).toBe(-1);
    jump.elapsed = brakingTime + 0.13;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.burstAge).toBeCloseTo(0.13 / 1.2);
    expect(exhaust.burstSpread).toBeGreaterThan(1);
    expect(exhaust.white).toBe(1);

    jump.elapsed = brakingTime + 0.85;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.burstAge).toBeGreaterThan(0.5);
    jump.elapsed = brakingTime + 1.21;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.burstAge).toBe(-1);
    jump.elapsed = HYPERSPACE_TIMING.EXITING;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust).toMatchObject({
      power: 1,
      speed: HYPERSPACE_MOTION.resumeSpeedMps,
      white: 0,
      wake: 0,
      sparks: 1,
    });
  });

  it('suppresses wake motion and bursts with reduced motion and clears on abort', () => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    jump.phase = 'EXITING';
    jump.arrivalReady = true;
    jump.elapsed = brakingTime + 0.13;
    sampleJumpExhaust(jump, exhaust, true);
    expect(exhaust).toMatchObject({ white: 1, wake: 0, sparks: 0, burstAge: -1 });
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.burstAge).toBeGreaterThan(0);
    jump.cancel();
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust).toEqual(createJumpExhaustAppearance());
  });
});
