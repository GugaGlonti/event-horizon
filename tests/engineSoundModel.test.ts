import { describe, expect, it } from 'vitest';
import {
  createEngineSoundInput,
  EngineSoundModel,
  engineTranslationEffort,
} from '@/features/flight/audio/EngineSoundModel';

describe('engine sound response', () => {
  it('builds airflow from actual density and relative speed and settles in vacuum or at rest', () => {
    const model = new EngineSoundModel(),
      input = { ...createEngineSoundInput(), density: 1, atmosphericSpeed: 700 };
    for (let i = 0; i < 30; i++) model.step(input, 0.1);
    expect(model.air).toBeGreaterThan(0.99);
    input.density = 0;
    for (let i = 0; i < 30; i++) model.step(input, 0.1);
    expect(model.air).toBeLessThan(0.001);
    input.density = 1;
    input.atmosphericSpeed = 0;
    for (let i = 0; i < 30; i++) model.step(input, 0.1);
    expect(model.air).toBeLessThan(0.001);
    model.reset();
    expect(model.air).toBe(0);
  });
  it('supports optional translation jets and gives forward thrust priority over reverse', () => {
    expect(engineTranslationEffort({ throttle: 0 })).toBe(0);
    expect(engineTranslationEffort({ throttle: 0, strafe: -1 })).toBe(1);
    expect(engineTranslationEffort({ throttle: 0, lift: 0.5 })).toBe(0.5);
    expect(engineTranslationEffort({ throttle: 0, reverse: true })).toBe(1);
    expect(engineTranslationEffort({ throttle: 1, reverse: true })).toBe(0);
  });
  it('keeps coasting quiet regardless of ship speed, with a winding-down tail after release', () => {
    const input = createEngineSoundInput();
    const model = new EngineSoundModel();
    input.speed = 360;
    for (let tick = 0; tick < 120; tick++) model.step(input, 1 / 60);
    expect(model.power).toBe(0);
    input.throttle = input.requestedThrottle = 1;
    model.step(input, 1 / 60);
    expect(model.power).toBeGreaterThan(0);
    expect(model.power).toBeLessThan(0.1);
    for (let tick = 0; tick < 120; tick++) model.step(input, 1 / 60);
    const loaded = model.power;
    input.requestedThrottle = 0;
    model.step(input, 1 / 60);
    expect(model.release).toBe(true);
    expect(model.power).toBeGreaterThan(loaded * 0.9);
    for (let tick = 0; tick < 180; tick++) {
      model.step(input, 1 / 60);
      expect(model.release).toBe(false);
    }
    expect(model.power).toBeLessThan(0.005);
  });

  it('engages boost once and adds reserve strain only while the engine is boosted', () => {
    const model = new EngineSoundModel();
    const input = {
      ...createEngineSoundInput(),
      throttle: 1,
      requestedThrottle: 1,
      boost: 1,
    };
    model.step(input, 0.1);
    expect(model.engage).toBe(true);
    expect(model.strain).toBe(0);
    input.boostReserve = 0.05;
    for (let tick = 0; tick < 30; tick++) {
      model.step(input, 0.1);
      expect(model.engage).toBe(false);
    }
    expect(model.strain).toBeGreaterThan(0.8);
    input.boost = 0;
    model.step(input, 0.1);
    expect(model.release).toBe(true);
    model.step(input, 0.1);
    expect(model.release).toBe(false);
    input.braking = 1;
    input.boost = 1;
    model.step(input, 0.1);
    expect(model.engage).toBe(false);
  });

  it('distinguishes braking/translation from forward thrust and settles when stopped', () => {
    const model = new EngineSoundModel();
    const input = { ...createEngineSoundInput(), braking: 1, speed: 100 };
    for (let tick = 0; tick < 20; tick++) model.step(input, 0.1);
    expect(model.jets).toBeGreaterThan(0.9);
    expect(model.power).toBe(0);
    input.speed = 0;
    for (let tick = 0; tick < 20; tick++) model.step(input, 0.1);
    expect(model.jets).toBeLessThan(0.001);
    input.braking = 0;
    input.translation = 1;
    for (let tick = 0; tick < 20; tick++) model.step(input, 0.1);
    expect(model.jets).toBeCloseTo(0.55);
    expect(model.power).toBe(0);
  });

  it('scales the boost and retrojet beds with partial drive effort', () => {
    const model = new EngineSoundModel();
    const input = {
      ...createEngineSoundInput(),
      throttle: 0.6,
      requestedThrottle: 0.6,
      boost: 0.35,
      speed: 200,
    };
    for (let tick = 0; tick < 30; tick++) model.step(input, 0.1);
    expect(model.power).toBeCloseTo(0.6);
    expect(model.boost).toBeCloseTo(0.35);
    expect(model.jets).toBe(0);

    input.boost = 0;
    input.braking = 0.4;
    for (let tick = 0; tick < 30; tick++) model.step(input, 0.1);
    expect(model.brake).toBeCloseTo(0.4);
    expect(model.jets).toBeCloseTo(0.4);
    expect(model.power).toBeCloseTo(0.36);
  });

  it('blends cabin acoustics without triggering machinery transients', () => {
    const model = new EngineSoundModel();
    const input = createEngineSoundInput();
    model.step(input, 0.1);
    input.cockpit = true;
    model.step(input, 0.1);
    expect(model.cabin).toBeGreaterThan(0);
    expect(model.cabin).toBeLessThan(0.3);
    expect(model.engage || model.release).toBe(false);
    for (let tick = 0; tick < 30; tick++) model.step(input, 0.1);
    expect(model.cabin).toBeGreaterThan(0.99);
    model.reset();
    model.step(input, 0.1);
    expect(model.release).toBe(false);
    expect(model.power).toBe(0);
  });

  it('is frame-rate independent, ignores zero/invalid delta and bounds long gaps', () => {
    const input = { ...createEngineSoundInput(), throttle: 0.8, requestedThrottle: 1 };
    const fast = new EngineSoundModel(),
      slow = new EngineSoundModel();
    for (let tick = 0; tick < 120; tick++) fast.step(input, 1 / 120);
    for (let tick = 0; tick < 30; tick++) slow.step(input, 1 / 30);
    expect(fast.power).toBeCloseTo(slow.power, 10);
    const before = fast.power;
    fast.step(input, 0);
    fast.step(input, Number.NaN);
    expect(fast.power).toBe(before);
    fast.reset();
    slow.reset();
    fast.step(input, 60);
    slow.step(input, 0.1);
    expect(fast.power).toBe(slow.power);
  });
});
