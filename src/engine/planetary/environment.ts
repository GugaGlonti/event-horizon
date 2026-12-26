import { Vector3 } from '@/engine/math/linear';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { bodyRotation, surfaceArc, surfaceDirection } from './coordinates';
import type { Biome, WeatherKind } from './environmentTypes';
import { describeSurface } from './surfaceDescription';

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

/** Smooth deterministic weather cells. No wall clock, random state or per-client state. */
export function weatherAt(body: CelestialDefinition, time: number, local: Readonly<Vector3>) {
  const climate = body.climate;
  if (!climate || !body.atmosphere || !climate.weather.length)
    return {
      kind: 'clear' as WeatherKind,
      intensity: 0,
      visibility: 100000,
      cloudCover: 0,
      windEast: 0,
      windNorth: 0,
    };
  const phase = weatherPhase(body, time);
  const { prevailing, fronts, frontWeight, threshold } = WEATHER_CELL;
  const angle = phase * Math.PI * 2;
  const broad = Math.sin(angle + local.x * prevailing[0] + local.z * prevailing[2]);
  const front = Math.sin(
    angle * 2 + local.x * fronts[0] + local.y * fronts[1] + local.z * fronts[2],
  );
  const cell = broad + front * (1 - broad * broad) * frontWeight;
  const intensity = Math.max(0, (cell - threshold) / (1 - threshold));
  const index = Math.floor(phase / 3 + local.y + 10000);
  const kind = weatherKind(body, index);
  const severity = kind === 'clear' ? 0 : intensity;
  return {
    kind,
    intensity: severity,
    visibility:
      100000 /
      (1 + severity * (kind === 'sandstorm' || kind === 'dust' || kind === 'ash' ? 100 : 30)),
    cloudCover: Math.min(1, climate.cloudCover + severity * 0.3),
    windEast: Math.sin(phase * 0.7 + local.z) * climate.windSpeed * (0.4 + intensity * 0.6),
    windNorth: Math.cos(phase * 0.53 + local.x) * climate.windSpeed * 0.5,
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
