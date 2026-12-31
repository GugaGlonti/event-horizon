import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  HyperspaceController,
  hyperspaceArrivalRemainingDistance,
} from '@/engine/navigation/HyperspaceController';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import {
  createJumpExhaustAppearance,
  sampleJumpExhaust,
} from '@/features/flight/hyperspaceExhaust';
import {
  exhaustPlumeLength,
  exhaustSpeedFactor,
  sampleContinuousExhaust,
} from '@/features/spacecraft/shipEffects';

const departureBurst = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart;
const brakingTime = HYPERSPACE_TIMING.EXITING * HYPERSPACE_EXIT.brakingStart;

describe('hyperspace exhaust choreography', () => {
  it.each([0, 1, 2.4])(
    'continues exhaust power %f, clock, sparks and tint into the surge',
    (power) => {
      const jump = new HyperspaceController();
      const out = createJumpExhaustAppearance();
      const initial = { power, speed: power * 1200, tint: power > 1 ? 1.8 : 0 };
      jump.request('solara', 'vesper', ['vesper']);
      sampleJumpExhaust(jump, out, false, initial, initial.speed, 57);
      expect(out).toMatchObject({ ...initial, time: 57, sparks: 1 });
      jump.elapsed = HYPERSPACE_TIMING.ALIGNMENT;
      sampleJumpExhaust(jump, out, false, initial, 2400, 57);
      expect(out.power).toBeGreaterThan(power);
      const end = {
        power: out.power,
        speed: out.speed,
        tint: out.tint,
        time: out.time,
        sparks: out.sparks,
      };
      jump.phase = 'ACCELERATING';
      jump.elapsed = 0;
      sampleJumpExhaust(jump, out, false, initial, 2400, 57);
      expect(out).toMatchObject(end);
    },
  );

  it('starts from idle and builds the wake immediately after acceleration begins', () => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    jump.request('solara', 'vesper', ['vesper']);
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power).toBeLessThan(0.2);
    expect(exhaust.wake).toBe(0);

    jump.phase = 'ACCELERATING';
    jump.elapsed = 0;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power).toBeGreaterThan(1);
    expect(exhaust.white).toBe(0);
    expect(exhaust.wake).toBe(0);
    const initialPower = exhaust.power;
    jump.elapsed = 0.12;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power - initialPower).toBeGreaterThan(0.07);
    expect(exhaust.power - initialPower).toBeLessThan(0.15);
    expect(exhaust.wake).toBeGreaterThan(0.02);
    expect(exhaust.sparks).toBeGreaterThan(0.2);
    expect(exhaust.tint).toBe(0);
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * 0.405;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.tint).toBeCloseTo(1);
    expect(exhaust.white).toBe(0);
    expect(exhaust.wake).toBeGreaterThan(0);
    expect(exhaust.burstAge).toBe(-1);
    jump.elapsed = departureBurst - 0.01;
    sampleJumpExhaust(jump, exhaust, false);
    const before = { ...exhaust };
    expect(before.white).toBe(0);
    expect(before.burstAge).toBe(-1);
    jump.elapsed = departureBurst + 0.15;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.white).toBeCloseTo(0.5);
    expect(exhaust.wakeTailWhite).toBeLessThan(exhaust.white);
    expect(exhaust.power).toBeGreaterThan(before.power);
    expect(exhaust.wakeLength).toBeGreaterThan(before.wakeLength);
    expect(exhaust.sparks).toBeGreaterThan(before.sparks);
    expect(exhaust.burstAge).toBeGreaterThan(0);
    expect(exhaust.burstSpread).toBeGreaterThan(0);
    jump.elapsed = 2.1;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.power).toBeGreaterThan(4);
    expect(exhaust.white).toBe(1);
    expect(exhaust.wakeLength).toBeGreaterThan(17);
    expect(jump.coverage).toBe(0);
    jump.elapsed = 2.7;
    sampleJumpExhaust(jump, exhaust, false);
    expect(exhaust.burstAge).toBe(-1);
    expect(exhaust.tint).toBe(2);
    expect(exhaust.white).toBe(1);
  });

  it('eases the plume out of the turn without a first-frame stretch', () => {
    const jump = new HyperspaceController();
    const out = createJumpExhaustAppearance();
    jump.phase = 'ACCELERATING';
    const length = () => exhaustPlumeLength(out.power, exhaustSpeedFactor(out.speed));
    sampleJumpExhaust(jump, out, false, undefined, 400);
    const start = length();
    jump.elapsed = 1 / 60;
    sampleJumpExhaust(jump, out, false, undefined, 400);
    expect(length()).toBeGreaterThan(start);
    expect(length() - start).toBeLessThan(0.025);
  });

  it.each([
    { power: 0, speed: 0, tint: 0 },
    { power: 1, speed: 2000, tint: 0 },
    { power: 2.4, speed: 10000, tint: 2 },
  ])('keeps a long trail through the turn and ignition at $speed m/s', (initial) => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    jump.request('solara', 'vesper', ['vesper']);
    jump.phase = 'ACCELERATING';
    sampleJumpExhaust(jump, exhaust, false, initial);
    expect(exhaust.trailStrength).toBe(1);
    let overlap = false;
    for (let frame = 1; frame <= Math.floor(departureBurst * 60); frame++) {
      jump.elapsed = frame / 60;
      const previous = exhaust.trailStrength;
      sampleJumpExhaust(jump, exhaust, false, initial);
      expect(exhaust.trailStrength).toBeLessThanOrEqual(previous);
      expect(previous - exhaust.trailStrength).toBeLessThan(0.1);
      if (exhaust.trailStrength > 0 && exhaust.trailStrength < 1 && exhaust.wake > 0.4)
        overlap = true;
      if (exhaust.trailStrength < 0.25) {
        expect(exhaust.wakeLength).toBeGreaterThan(12);
        expect(exhaust.wake).toBeGreaterThan(0.6);
      }
      if (jump.elapsed >= HYPERSPACE_TIMING.overlapSeconds) expect(exhaust.trailStrength).toBe(0);
      if (initial.tint === 2) expect(exhaust.tint).toBe(2);
    }
    expect(overlap).toBe(true);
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

  it('bends the wake toward the earlier path only during full-motion transit', () => {
    const jump = new HyperspaceController();
    const exhaust = createJumpExhaustAppearance();
    const path = {
      ride: { x: 1.5, y: -0.5, yaw: 0, pitch: 0 },
      follow: { x: 0, y: 0, yaw: 0, pitch: 0 },
    };
    jump.phase = 'HYPERSPACE';
    sampleJumpExhaust(jump, exhaust, false, undefined, 0, 0, path);
    expect(exhaust.wakeBendX).toBeLessThan(0);
    expect(exhaust.wakeBendY).toBeGreaterThan(0);
    for (const phase of ['HYPERSPACE', 'EXITING', 'ACCELERATING', 'IDLE'] as const) {
      jump.phase = phase;
      exhaust.wakeBendX = exhaust.wakeBendY = 1;
      sampleJumpExhaust(jump, exhaust, phase === 'HYPERSPACE', undefined, 0, 0, path);
      expect(exhaust.wakeBendX).toBe(0);
      expect(exhaust.wakeBendY).toBe(0);
    }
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
    expect(exhaust.power).toBeGreaterThan(4.4);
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
      power: 2.4,
      tint: 2,
      speed: HYPERSPACE_MOTION.resumeSpeedMps,
      white: 0,
      wake: 0,
      trailStrength: 1,
      sparks: 1,
    });
  });

  it.each([45_000, 100_000, 125_000])(
    'overlaps the wake and contrail before returning to fitted cruise at %i m/s',
    (speed) => {
      const pilot = new FlightController({ ...FLIGHT_CONFIG, travelMaxSpeed: speed });
      pilot.relocate(new Vector3(), new Quaternion(), speed, 'travel');
      const cruise = { power: 0, speed: 0, tint: 0 };
      sampleContinuousExhaust(cruise, pilot.enginePower, pilot.speed, pilot.throttleSpeed, speed);
      const jump = new HyperspaceController();
      const out = createJumpExhaustAppearance();
      const motion = { ...HYPERSPACE_MOTION, resumeSpeedMps: speed };
      jump.phase = 'EXITING';
      jump.arrivalReady = true;
      let overlap = false;
      for (let frame = 0; frame <= Math.ceil(HYPERSPACE_TIMING.EXITING * 60); frame++) {
        jump.elapsed = Math.min(HYPERSPACE_TIMING.EXITING, frame / 60);
        const previous = frame === 0 ? 0 : out.trailStrength;
        sampleJumpExhaust(jump, out, false, undefined, 0, 0, undefined, speed);
        expect(out.tint).toBe(cruise.tint);
        expect(out.trailStrength - previous).toBeGreaterThanOrEqual(0);
        expect(out.trailStrength - previous).toBeLessThan(0.03);
        if (out.trailStrength === 0) continue;
        const distance = hyperspaceArrivalRemainingDistance(jump.progress, motion);
        const coast = speed * (HYPERSPACE_TIMING.EXITING - jump.elapsed);
        expect(Math.abs(distance - coast)).toBeLessThan(1);
        if (out.trailStrength > 0.3 && out.wake > 0.3 && out.wakeLength > 10) overlap = true;
      }
      expect(overlap).toBe(true);
      expect(out).toMatchObject({ ...cruise, drive: 0, white: 0, wake: 0, trailStrength: 1 });
    },
  );

  it('cools to an unpowered coast when the drive has no fuel at arrival', () => {
    const jump = new HyperspaceController();
    jump.phase = 'EXITING';
    jump.arrivalReady = true;
    jump.elapsed = HYPERSPACE_TIMING.EXITING;
    const out = createJumpExhaustAppearance();
    sampleJumpExhaust(jump, out, false, undefined, 0, 0, undefined, 100_000, 0);
    expect(out).toMatchObject({ speed: 100_000, power: 0, tint: 0, white: 0, wake: 0 });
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
