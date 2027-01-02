import { MathUtils, Vector3 } from '@/engine/math/linear';
import { bodyRotation, surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { localSeason } from '@/engine/planetary/seasons';
import { localTemperature } from '@/engine/planetary/surfaceConditions';
import { atmosphericDensity, terrainHeight } from '@/engine/planetary/terrain';
import { systemBodyPositionAt } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';
import type { GlobeCenter } from './globeProjection';
import { weatherColors, weatherWidth } from './surveyWeather';

export const surveyLayers = [
  'Weather',
  'Wind',
  'Temperature',
  'Visibility',
  'Day / night',
  'Seasons',
] as const;
export type SurveyLayer = (typeof surveyLayers)[number];

export function availableLayers(body: CelestialDefinition) {
  return surveyLayers.filter((layer) => {
    if (layer === 'Day / night' || layer === 'Temperature') return true;
    if (layer === 'Seasons')
      return !!body.climate?.year && !!body.rotation.tilt && body.kind === 'rocky';
    return !!body.atmosphere;
  });
}

// Sample the parent chain at forecast time without advancing the active world or boarding frame.
export function surveySun(system: StarSystemDefinition, body: CelestialDefinition, time: number) {
  const star = system.bodies.find((candidate) => candidate.kind === 'star');
  if (!star) return new Vector3();
  return systemBodyPositionAt(system, star, time, new Vector3())
    .sub(systemBodyPositionAt(system, body, time, new Vector3()))
    .normalize()
    .applyQuaternion(bodyRotation(body, time).invert());
}

export function siteClimate(
  body: CelestialDefinition,
  location: GlobeCenter,
  time: number,
  sun: Vector3,
  sample?: ReturnType<typeof weatherAt>,
) {
  const local = surfaceDirection(location.latitude, location.longitude);
  const height = terrainHeight(body, local);
  const light = local.dot(sun);
  const celsius = localTemperature(
    body,
    local,
    height,
    atmosphericDensity(body, height),
    sample ?? weatherAt(body, time, local),
    light,
    time,
  );
  return {
    celsius: Math.round(celsius),
    season: localSeason(body, time, local.y),
    sunlight: light > 0 ? 'Day' : 'Night',
  };
}

export const seasonColors = {
  Spring: [91, 225, 148],
  Summer: [255, 215, 83],
  Autumn: [255, 129, 70],
  Winter: [96, 182, 255],
} as const;

const byte = (value: number) => Math.round(MathUtils.clamp(value, 0, 1) * 255);

export function paintSurveyLayer(
  body: CelestialDefinition,
  time: number,
  pixels: Uint8Array,
  layer: SurveyLayer,
  sun: Vector3,
  width = weatherWidth,
) {
  const height = width / 2;
  const local = new Vector3();
  const density = atmosphericDensity(body, 0);
  let i = 0;
  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
    const season = layer === 'Seasons' ? localSeason(body, time, Math.sin(latitude)) : null;
    for (let x = 0; x < width; x++) {
      const longitude = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
      surfaceDirection(latitude, longitude, local);
      if (layer === 'Seasons') {
        const color = season ? seasonColors[season] : null;
        pixels[i] = color?.[0] ?? 0;
        pixels[i + 1] = color?.[1] ?? 0;
        pixels[i + 2] = color?.[2] ?? 0;
        pixels[i + 3] = byte(Math.abs(local.y));
      } else if (layer === 'Day / night') {
        pixels[i] = byte(0.5 + 0.5 * local.dot(sun));
      } else {
        const weather = weatherAt(body, time, local);
        if (layer === 'Weather') {
          const [red, green, blue] = weatherColors[weather.kind];
          pixels[i] = red;
          pixels[i + 1] = green;
          pixels[i + 2] = blue;
          pixels[i + 3] = byte(weather.intensity);
        } else if (layer === 'Wind') {
          pixels[i] = byte(0.5 + weather.windEast / 80);
          pixels[i + 1] = byte(0.5 + weather.windNorth / 80);
        } else if (layer === 'Visibility') {
          pixels[i] = byte((Math.log10(weather.visibility) - 1) / 4);
        } else {
          const celsius = localTemperature(body, local, 0, density, weather, local.dot(sun), time);
          pixels[i] = byte((celsius + 100) / 200);
        }
      }
      i += 4;
    }
  }
}
