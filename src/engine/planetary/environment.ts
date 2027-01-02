import { Vector3 } from '@/engine/math/linear';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { bodyRotation, surfaceArc, surfaceDirection } from './coordinates';
import type { Biome, WeatherKind } from './environmentTypes';
import { seasonalStrength, seasonalWarming, stormThresholdSlope } from './seasons';
import { type StormCell, stormCellsAt, stormWeight } from './stormCells';
import { describeSurface, surfaceTemperature } from './surfaceDescription';
import { range } from './surfaceNoise';
import { STILL_AIR, windAt } from './wind';

export function surfaceBiome(body: CelestialDefinition, local: Readonly<Vector3>): Biome {
  return describeSurface(body, local).biome;
}

export const WEATHER_CELL = {
  prevailing: [3, 0, 2],
  fronts: [11.4, -7.6, 8.7],
  frontWeight: 0.19,
  threshold: 0.05,
} as const;

export function weatherPhase(body: CelestialDefinition, time: number) {
  return time / (body.climate?.period ?? 480) + (body.terrain?.seed ?? body.surface.seed) * 0.013;
}

function weatherKind(body: CelestialDefinition, index: number) {
  const kinds = body.climate?.weather;
  return kinds?.length
    ? (kinds[((index % kinds.length) + kinds.length) % kinds.length] ?? 'clear')
    : 'clear';
}

export function weatherRegime(body: CelestialDefinition, index: number) {
  const kind = weatherKind(body, index);
  return kind === 'clear' ? 0 : kind === 'dust' ? 0.65 : 1;
}

// Snow fronts intensify within a climate band. The catalogue still schedules snow and clear skies.
type LocalWeatherKind = WeatherKind | 'heavy snow' | 'blizzard';
export function isSnow(kind: LocalWeatherKind) {
  return kind === 'snow' || kind === 'heavy snow' || kind === 'blizzard';
}

/** Smooth deterministic weather cells. Altitude is metres above the local surface. */
export function weatherAt(
  body: CelestialDefinition,
  time: number,
  local: Readonly<Vector3>,
  altitude = 0,
) {
  const climate = body.climate;
  if (!climate || !body.atmosphere || !climate.weather.length)
    return {
      kind: 'clear' as WeatherKind,
      electrical: false,
      intensity: 0,
      visibility: 100000,
      cloudCover: 0,
      ...STILL_AIR,
      stormId: null,
      stormStage: null,
    };
  const phase = weatherPhase(body, time);
  const { prevailing, fronts, frontWeight } = WEATHER_CELL;
  const strength = seasonalStrength(body, time);
  // Change the fraction of time spent inside a front while preserving its peak intensity.
  const threshold = WEATHER_CELL.threshold + local.y * stormThresholdSlope(body, strength);
  const angle = phase * Math.PI * 2;
  const broad = Math.sin(angle + local.x * prevailing[0] + local.z * prevailing[2]);
  const front = Math.sin(
    angle * 2 + local.x * fronts[0] + local.y * fronts[1] + local.z * fronts[2],
  );
  const cell = broad + front * (1 - broad * broad) * frontWeight;
  const intensity = Math.max(0, (cell - threshold) / (1 - threshold));
  const band = phase / 3 + local.y + 10000;
  const index = Math.floor(band);
  let kind: LocalWeatherKind = weatherKind(body, index);
  let severity = kind === 'clear' ? 0 : intensity;
  if (kind === 'snow' && body.kind === 'rocky' && body.archetype === 'frozen') {
    const edge = Math.min(band - index, index + 1 - band);
    severity *= range(0, 0.045, edge) * range(4500, 1500, altitude);
  }
  // A passing cell can bring precipitation through a gap in the regional front.
  // Each contributes only to the remaining clear fraction. Keep the strongest ID for the HUD.
  let dominant: StormCell | undefined;
  let strongest = 0;
  let coverage = 0;
  for (const storm of stormCellsAt(body, time)) {
    const weight = stormWeight(storm, local, altitude);
    coverage += (1 - coverage) * weight;
    if (weight > strongest) {
      dominant = storm;
      strongest = weight;
    }
  }
  if (coverage > severity) {
    kind = climate.weather.includes('sandstorm')
      ? 'sandstorm'
      : (climate.weather.find((k) => k !== 'clear') ?? kind);
  }
  severity += (1 - severity) * coverage;
  // Use the regional freezing line at the climate datum. No terrain query per wind sample.
  if (
    kind === 'rain' &&
    climate.year &&
    surfaceTemperature(body, local, 0) + seasonalWarming(body, strength * local.y) < 273.15
  )
    kind = 'snow';
  const wind = intensity + (1 - intensity) * coverage;
  let windEast = Math.sin(phase * 0.7 + local.z) * climate.windSpeed * (0.4 + wind * 0.6);
  let windNorth = Math.cos(phase * 0.53 + local.x) * climate.windSpeed * 0.5;
  const dusty = kind === 'sandstorm' || kind === 'dust' || kind === 'ash';
  const clearRange = 100000;
  let attenuation = 1 + severity * (dusty ? 100 : 30);
  if (kind === 'snow' && body.kind === 'rocky' && body.archetype === 'frozen') {
    const heavy = range(0.45, 0.8, severity);
    const whiteout = range(0.8, 0.98, severity);
    // Blend inverse visibility towards 250 m in heavy snow and 20 m in a whiteout.
    attenuation = 1 + severity * 30;
    attenuation += heavy * (clearRange / 250 - attenuation);
    attenuation += whiteout * (clearRange / 20 - attenuation);
    const metres = clearRange / attenuation;
    kind = metres < 100 ? 'blizzard' : metres <= 500 ? 'heavy snow' : 'snow';
    const bearing = phase * 0.7 + local.z + 0.15 * front;
    const speed = climate.windSpeed * (1.55 + whiteout * (0.85 + 0.25 * front));
    windEast += heavy * (Math.sin(bearing) * speed - windEast);
    windNorth += heavy * (Math.cos(bearing) * speed - windNorth);
  }
  return {
    kind,
    electrical: kind === 'rain' && strongest >= 0.5,
    stormId: dominant?.path.id ?? null,
    stormStage: dominant?.stage ?? null,
    intensity: severity,
    visibility: clearRange / attenuation,
    cloudCover: Math.min(1, climate.cloudCover + severity * 0.3),
    ...windAt(body, time, local, altitude, severity, windEast, windNorth),
  };
}

export function daylightAt(
  world: SystemRuntime,
  body: CelestialDefinition,
  local: Readonly<Vector3>,
) {
  const star = world.definition.bodies.find((b) => b.kind === 'star');
  const center = world.positions.get(body.id),
    sun = star && world.positions.get(star.id);
  if (!sun || !center) return 0;
  return new Vector3()
    .copy(local)
    .applyQuaternion(bodyRotation(body, world.time))
    .dot(new Vector3().subVectors(sun, center).normalize());
}

export function restrictedAirspace(
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  altitude: number,
) {
  return (
    body.restrictedZones?.find(
      (zone) =>
        altitude < zone.ceiling &&
        surfaceArc(surfaceDirection(zone.latitude, zone.longitude), local) * body.radius <
          zone.radius,
    ) ?? null
  );
}
