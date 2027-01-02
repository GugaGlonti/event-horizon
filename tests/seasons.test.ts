import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyRotation, surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import { localSeason, seasonalStrength, yearPhase } from '@/engine/planetary/seasons';
import { surfaceConditions } from '@/engine/planetary/surfaceConditions';
import { skyAt } from '@/engine/planetary/telemetry';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { validatePlanet } from '@/engine/world/validatePlanet';
import { LocalAtmosphere } from '@/features/planets/rendering/localAtmosphere';

function planet(id: string) {
  const system = MAIN_REALM.systems.find((s) => s.bodies.some((b) => b.id === id));
  const body = system?.bodies.find((b) => b.id === id);
  if (!system || !body) throw new Error(`Missing Main world ${id}`);
  return { system, body };
}

const { body, system } = planet('verdant');
const meridian = -3.133927700232061;
const north = surfaceDirection(0.42, meridian);
const south = surfaceDirection(-0.42, meridian + Math.PI);

describe('seasonal climate in Main', () => {
  it('reverses seasons across the equator and wraps smoothly at northern spring', () => {
    const world = new SystemRuntime(system);
    for (const [time, northern, southern, sign] of [
      [14400, 'Spring', 'Autumn', 0],
      [21600, 'Summer', 'Winter', 1],
      [28800, 'Autumn', 'Spring', 0],
      [36000, 'Winter', 'Summer', -1],
    ] as const) {
      world.update(time);
      expect(skyAt(world, body, north).season).toBe(northern);
      expect(skyAt(world, body, south).season).toBe(southern);
      const strength = seasonalStrength(body, time);
      if (sign) expect(sign * strength).toBeGreaterThan(0.5);
      else expect(strength).toBeCloseTo(0, 10);
    }
    expect(yearPhase(body, 14400)).toBeCloseTo(0);
    for (const time of [14400, 28800]) {
      expect(seasonalStrength(body, time - 0.001)).toBeCloseTo(
        seasonalStrength(body, time + 0.001),
        6,
      );
    }
    expect(yearPhase(body, 21600 + 10000 * 28800)).toBeCloseTo(0.25);
    expect(localSeason(body, 21600, 0)).toBeNull();
  });

  it('changes walking exposure at the same site under matched sunlight and clear skies', () => {
    // The northern site faces the sun halfway between solstices. Its antipode faces away.
    const summer = new SystemRuntime(system, 21600);
    const winter = new SystemRuntime(system, 36000);
    for (const point of [north, south]) {
      expect(daylightAt(summer, body, point)).toBeCloseTo(daylightAt(winter, body, point), 9);
      expect(weatherAt(body, summer.time, point).intensity).toBe(0);
      expect(weatherAt(body, winter.time, point).intensity).toBe(0);
      const swing =
        surfaceConditions(body, point, summer).celsius -
        surfaceConditions(body, point, winter).celsius;
      expect(Math.sign(point.y) * swing).toBeGreaterThan(10);
    }
    expect(surfaceConditions(body, north, summer).celsius).toBeGreaterThan(0);
    expect(surfaceConditions(body, north, winter).celsius).toBeLessThan(0);
  });

  it('changes rain to snow and keeps the local cloud field in step with the shared front', () => {
    const atmosphere = new LocalAtmosphere();
    for (const [time, kind] of [
      [20220, 'rain'],
      [34620, 'snow'],
    ] as const) {
      const weather = weatherAt(body, time, north);
      expect(weather.kind).toBe(kind);
      expect(weather.intensity).toBeGreaterThan(0.4);
      expect(weatherAt(structuredClone(body), time, north)).toEqual(weather);
      const q = bodyRotation(body, time);
      const up = new Vector3().copy(north).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w));
      atmosphere.sample(body, time, up, up, 100, true);
      expect(atmosphere.storm).toBeCloseTo(weather.intensity, 8);
    }
  });

  it('spends more time in winter precipitation and summer dust', () => {
    function active(id: string, middle: number) {
      const target = planet(id).body;
      const point = surfaceDirection(0.75, 0.3);
      let total = 0;
      for (let t = middle - 3600; t < middle + 3600; t += 10)
        if (weatherAt(target, t, point).intensity > 0.15) total++;
      return total;
    }
    expect(active('verdant', 36000)).toBeGreaterThan(active('verdant', 21600));
    expect(active('brass', 28320)).toBeGreaterThan(active('brass', 49920));
  });

  it('damps low tilt, preserves permanent ice and leaves airless bodies alone', () => {
    const shallow = { ...body, rotation: { ...body.rotation, tilt: 0.02 } };
    expect(seasonalStrength(shallow, 21600)).toBeLessThan(seasonalStrength(body, 21600) / 5);
    expect(seasonalStrength(planet('pelagos').body, 21600)).toBe(0);
    expect(yearPhase(planet('lyra').body, 21600)).toBeNull();
    for (const id of ['rime', 'boreal', 'hoarfrost', 'hush']) {
      const { system, body } = planet(id);
      const world = new SystemRuntime(system);
      for (let time = 0; time < 32400; time += 900) {
        world.update(time);
        for (const point of [north, south, surfaceDirection(0, 0)]) {
          expect(surfaceConditions(body, point, world).celsius).toBeLessThan(0);
          expect(weatherAt(body, time, point).kind).not.toBe('rain');
        }
      }
    }
  });

  it('prefers a stellar orbit and rejects invalid fallback climate years', () => {
    const orbit = { period: 90000, phase: 0, inclination: 0, radius: 3000000 };
    expect(yearPhase({ ...body, orbit }, 45000)).toBeCloseTo(0.75);
    const climate = body.climate;
    if (!climate) throw new Error('Missing climate');
    for (const year of [NaN, Infinity, -1, 0, climate.period])
      expect(() =>
        validatePlanet({ ...body, climate: { ...climate, year } }, (error) => {
          throw new Error(error);
        }),
      ).toThrow(/climate/);
  });
});
