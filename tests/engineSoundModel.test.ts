import { describe, expect, it } from 'vitest';
import {
  createEngineSoundInput,
  EngineSoundModel,
  engineTranslationEffort,
} from '@/features/flight/audio/EngineSoundModel';

describe('engine sound response', () => {
  it('resumes at the current cockpit pitch and follows subsequent speed changes smoothly', () => {
    const model = new EngineSoundModel();
    const input = {
      ...createEngineSoundInput(),
      maxSpeed: 100000,
      speed: 100000,
      throttle: 1,
      requestedThrottle: 1,
      cockpit: true,
    };
    model.step(input, 1 / 60);
    expect(model.rpm).toBe(1);
    expect(model.cabin).toBe(1);
    input.speed = 1000;
    model.step(input, 1 / 60);
    expect(model.rpm).toBeGreaterThan(0.9);
    expect(model.rpm).toBeLessThan(1);
    model.reset();
    model.step(input, 1 / 60);
    expect(model.rpm).toBeLessThan(0.3);
    expect(model.rpm).toBeGreaterThan(0);
  });

  it('unloads at cruise and winds down under braking', () => {
    const model = new EngineSoundModel();
    const input = {
      ...createEngineSoundInput(),
      maxSpeed: 80000,
      speed: 40000,
      requestedThrottle: 10,
      throttle: 1,
      driveEffort: 1,
    };
    const settle = () => {
      for (let tick = 0; tick < 40; tick++) {
        model.step(input, 0.1);
      }
    };
    settle();
    const loaded = model.power;
    const rpm = model.rpm;
    input.driveEffort = 0;
    settle();
    const cruise = model.power;
    expect(cruise).toBeLessThan(loaded);
    expect(model.rpm).toBeCloseTo(rpm);
    input.throttle = input.requestedThrottle = 0;
    input.braking = 1;
    settle();
    expect(model.power).toBeLessThan(cruise);
    expect(model.power).toBeGreaterThan(0);
    input.speed = 4000;
    settle();
    expect(model.rpm).toBeLessThan(rpm);
    expect(model.jets).toBeGreaterThan(0);
    input.braking = 0;
    settle();
    expect(model.power).toBeCloseTo(0);
    expect(model.rpm).toBeCloseTo(0);
    model.reset();
    expect(model.rpm).toBe(0);
  });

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
    input.maxSpeed = 100000;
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
    expect(model.power).toBeGreaterThan(loaded * 0.9);
    for (let tick = 0; tick < 180; tick++) {
      model.step(input, 1 / 60);
    }
    expect(model.power).toBeLessThan(0.005);
  });

  it('scales the same note to each hull and keeps climbing above orbital speed', () => {
    const model = new EngineSoundModel();
    const input = {
      ...createEngineSoundInput(),
      throttle: 1,
      requestedThrottle: 1,
      driveEffort: 1,
      maxSpeed: 100000,
      speed: 5000,
    };
    const settle = () => {
      for (let tick = 0; tick < 40; tick++) model.step(input, 0.1);
      return model.rpm;
    };
    const orbital = settle();
    input.speed = 50000;
    const half = settle();
    expect(half).toBeGreaterThan(orbital);
    input.maxSpeed = 80000;
    input.speed = 40000;
    expect(settle()).toBeCloseTo(half);
    input.speed = 80000;
    expect(settle()).toBeCloseTo(1);
    expect(model.power).toBeCloseTo(1);
    model.reset();
    expect(model.rpm).toBe(0);
  });

  it('distinguishes braking/translation from forward thrust and settles when stopped', () => {
    const model = new EngineSoundModel();
    const input = { ...createEngineSoundInput(), braking: 1, speed: 100, maxSpeed: 100000 };
    for (let tick = 0; tick < 20; tick++) model.step(input, 0.1);
    expect(model.jets).toBeGreaterThan(0);
    input.speed = 0;
    for (let tick = 0; tick < 20; tick++) model.step(input, 0.1);
    expect(model.jets).toBeLessThan(0.001);
    input.braking = 0;
    input.translation = 1;
    for (let tick = 0; tick < 20; tick++) model.step(input, 0.1);
    expect(model.jets).toBeCloseTo(0.55);
    expect(model.power).toBeCloseTo(0);
  });

  it('blends cabin acoustics without triggering machinery transients', () => {
    const model = new EngineSoundModel();
    const input = createEngineSoundInput();
    model.step(input, 0.1);
    input.cockpit = true;
    model.step(input, 0.1);
    expect(model.cabin).toBeGreaterThan(0);
    expect(model.cabin).toBeLessThan(0.3);
    for (let tick = 0; tick < 30; tick++) model.step(input, 0.1);
    expect(model.cabin).toBeGreaterThan(0.99);
    model.reset();
    model.step(input, 0.1);
    expect(model.power).toBe(0);
  });

  it('is frame-rate independent, ignores zero/invalid delta and bounds long gaps', () => {
    const input = {
      ...createEngineSoundInput(),
      driveEffort: 0.8,
      requestedThrottle: 1,
      speed: 5000,
      maxSpeed: 100000,
    };
    const fast = new EngineSoundModel(),
      slow = new EngineSoundModel();
    for (let tick = 0; tick < 120; tick++) fast.step(input, 1 / 120);
    for (let tick = 0; tick < 30; tick++) slow.step(input, 1 / 30);
    expect(fast.power).toBeCloseTo(slow.power, 10);
    expect(fast.rpm).toBeCloseTo(slow.rpm, 10);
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
