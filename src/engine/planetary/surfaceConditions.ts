import type { Vector3 } from '@/engine/math/linear';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { daylightAt, isSnow, weatherAt } from './environment';
import { seasonalStrength, seasonalWarming } from './seasons';
import { surfaceTemperature } from './surfaceDescription';
import { atmosphericDensity, gravityAcceleration, terrainHeight } from './terrain';

export type Air = 'clear' | 'vacuum' | 'thin' | 'toxic' | 'dust';
export type Thermal = 'cold' | 'heat' | 'mild';

export interface SurfaceConditions {
  gravity: number;
  density: number;
  celsius: number;
  air: Air;
  thermal: Thermal;
}

// Gameplay tolerances, expressed in relative atmospheric density and degrees C.
// The catalogue describes density and archetype, not partial pressures.
export function temperatureHazard(celsius: number): Thermal {
  return celsius < -10 ? 'cold' : celsius > 38 ? 'heat' : 'mild';
}

export function surfaceConditions(
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  world?: SystemRuntime,
): SurfaceConditions {
  const elevation = terrainHeight(body, local);
  const density = atmosphericDensity(body, elevation);
  const gravity = gravityAcceleration(body, body.radius + elevation);
  const weather = weatherAt(body, world?.time ?? 0, local);
  const sunlight = world ? daylightAt(world, body, local) : 0;
  const celsius = localTemperature(
    body,
    local,
    elevation,
    density,
    weather,
    sunlight,
    world?.time ?? 0,
  );
  let air: Air = 'clear';
  if (!density) air = 'vacuum';
  else if (body.archetype === 'volcanic' || (weather.kind === 'ash' && weather.intensity > 0.2))
    air = 'toxic';
  else if (density < 0.6) air = 'thin';
  else if ((weather.kind === 'sandstorm' || weather.kind === 'dust') && weather.intensity > 0.4)
    air = 'dust';
  return { gravity, density, celsius, air, thermal: temperatureHazard(celsius) };
}

/** Actual terrain elevation for site readings, climate datum for a regional comparison. */
export function localTemperature(
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  elevation: number,
  density: number,
  weather: ReturnType<typeof weatherAt>,
  sunlight: number,
  time: number,
) {
  // Airless ground has much larger swings across the terminator. Keep this
  // transient exposure separate from the long-term climate used for biomes.
  const swing = 9 + 56 * (1 - Math.min(1, density)) ** 2;
  return (
    surfaceTemperature(body, local, elevation) +
    seasonalWarming(body, local.y * seasonalStrength(body, time)) -
    273.15 +
    sunlight * swing * (1 - 0.65 * weather.cloudCover) -
    weather.intensity * (isSnow(weather.kind) ? 7 : weather.kind === 'rain' ? 4 : 0)
  );
}
