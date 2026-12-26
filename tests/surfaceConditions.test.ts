import { describe, expect, it } from 'vitest';
import {
  CharacterController,
  dogs,
  jumpImpulse,
  neutralWalk,
  runSpeed,
  walkSpeed,
} from '@/engine/characters/CharacterController';
import type { Deck } from '@/engine/characters/deck';
import { BankWalk, bankFrame } from '@/engine/characters/fieldWalk';
import { exposureRate, recommendedSuit, SurfacePilot } from '@/engine/characters/surfacePilot';
import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { surfaceConditions, temperatureHazard } from '@/engine/planetary/surfaceConditions';
import { gravityAcceleration, terrainHeight } from '@/engine/planetary/terrain';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

function planet(id: string) {
  const body = SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === id);
  if (!body) throw new Error('Missing world');
  return body;
}
const pelagos = planet('pelagos');
const up = surfaceDirection(0, 0);
const dt = 1 / 120;

describe('local exploration conditions', () => {
  it('uses the walking position, elevation and rotating world clock', () => {
    const definition = SYSTEMS.find((s) => s.id === 'solara');
    if (!definition) throw new Error('Missing system');
    const world = new SystemRuntime(definition);
    const field = new BankWalk(pelagos, bankFrame(pelagos), world);
    expect(field.conditions?.thermal).toBe('mild');
    expect(field.conditions?.air).toBe('clear');
    const pole = new Vector3(0, 1, 0);
    const local = pole
      .clone()
      .multiplyScalar(pelagos.radius)
      .sub(field.frame.center)
      .applyQuaternion(field.frame.rotation.clone().invert());
    field.checkConditions(local);
    expect(field.conditions?.thermal).toBe('cold');
    expect(field.conditions?.gravity).toBeCloseTo(
      gravityAcceleration(pelagos, pelagos.radius + terrainHeight(pelagos, pole)),
      8,
    );
    field.checkConditions();
    const before = field.conditions;
    world.update(38000);
    for (let i = 0; i < 11; i++) field.checkConditions(undefined, dt);
    expect(field.conditions).toBe(before);
    field.checkConditions(undefined, dt);
    expect(field.conditions?.celsius).toBeLessThan((before?.celsius ?? 0) - 5);
    expect(field.conditions).toEqual(surfaceConditions(pelagos, field.frame.up, world));
  });
  it('combines breathing protection and thermal control independently', () => {
    expect(surfaceConditions(planet('lyra'), up)).toMatchObject({
      air: 'vacuum',
      thermal: 'cold',
    });
    expect(surfaceConditions(planet('pyra'), up)).toMatchObject({
      air: 'toxic',
      thermal: 'heat',
    });
    expect(surfaceConditions(planet('boreal'), up)).toMatchObject({
      air: 'thin',
      thermal: 'cold',
    });
    expect(surfaceConditions(planet('rime'), up)).toMatchObject({ thermal: 'cold' });
    expect(temperatureHazard(-10)).toBe('mild');
    expect(temperatureHazard(38)).toBe('mild');
    const moon = surfaceConditions(planet('lyra'), up);
    expect(recommendedSuit(moon)).toBe('expedition');
    expect(exposureRate(moon, 'flight')).toBe(12);
    expect(exposureRate(moon, 'thermal')).toBe(10);
    expect(exposureRate(moon, 'pressure')).toBe(2);
    expect(exposureRate(moon, 'expedition')).toBe(0);
    const dust = { ...moon, air: 'dust' as const, thermal: 'mild' as const };
    expect(recommendedSuit(dust)).toBe('pressure');
    expect(exposureRate(dust, 'thermal')).toBe(2);
    expect(exposureRate(dust, 'pressure')).toBe(0);
  });
  it('only charges for missing protection as the weather changes', () => {
    const pilot = new SurfacePilot();
    const hot = surfaceConditions(planet('pyra'), up);
    const cold = surfaceConditions(planet('boreal'), up);
    expect(exposureRate(hot, 'flight')).toBe(9);
    expect(exposureRate(cold, 'flight')).toBe(6);
    pilot.suit = 'thermal';
    pilot.expose(hot, 1);
    expect(pilot.health).toBe(94);
    pilot.expose(cold, 1);
    expect(pilot.health).toBe(90);
    pilot.suit = 'pressure';
    pilot.expose(hot, 1);
    expect(pilot.health).toBe(87);
    pilot.expose({ ...hot, thermal: 'mild' }, 5);
    expect(pilot.health).toBe(87);
    for (let i = 0; i < 29 * 120; i++) pilot.expose(hot, dt);
    expect(pilot.health).toBe(0);
    pilot.expose(hot, dt);
    expect(pilot.health).toBe(0);
  });
  const ground: Deck = {
    id: 'flat',
    floor: [{ x: 0, z: 0, width: 40, depth: 40, grade: 0, height: 0 }],
    obstacles: [],
  };
  it.each(['lyra', 'pelagos', 'forge'])(
    'uses a fixed impulse with %s gravity through landing',
    (id) => {
      const conditions = surfaceConditions(planet(id), up);
      const c = new CharacterController({ ...ground, conditions }, dogs['crew-pilot'], 0, 0);
      let apex = 0;
      let ticks = 0;
      do {
        c.step({ ...neutralWalk, jump: ticks === 0 }, dt);
        apex = Math.max(apex, c.pose.airborneHeight);
        ticks++;
      } while (!c.grounded && ticks < 1000);
      expect(c.grounded).toBe(true);
      expect(c.pose.gravity).toBe(conditions.gravity);
      expect(apex).toBeCloseTo(jumpImpulse(1) ** 2 / (2 * conditions.gravity), 3);
      expect(Math.abs(ticks * dt - (2 * jumpImpulse(1)) / conditions.gravity)).toBeLessThan(
        dt + 0.00001,
      );
    },
  );
  it('limits running under protection and keeps precision walking unchanged', () => {
    const conditions = surfaceConditions(planet('lyra'), up);
    const pilot = new SurfacePilot();
    pilot.suit = 'expedition';
    const c = new CharacterController({ ...ground, conditions, pilot }, dogs['crew-pilot'], 0, 0);
    for (let i = 0; i < 120; i++) c.step({ ...neutralWalk, forward: 1, run: true }, dt);
    expect(c.pose.speed).toBeCloseTo(runSpeed * 0.85, 4);
    for (let i = 0; i < 120; i++) c.step({ ...neutralWalk, forward: 1 }, dt);
    expect(c.pose.speed).toBeCloseTo(walkSpeed, 4);
    pilot.suit = 'flight';
    for (let i = 0; i < 120; i++) c.step({ ...neutralWalk, forward: 1, run: true }, dt);
    expect(c.pose.speed).toBeCloseTo(runSpeed, 4);
  });
});
