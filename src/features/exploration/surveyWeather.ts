import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { GlobeCenter } from './globeProjection';

type Weather = ReturnType<typeof weatherAt>;
const snow = [97, 238, 255] as const;
export const weatherColors = {
  clear: [0, 0, 0],
  rain: [62, 157, 255],
  snow,
  'heavy snow': snow,
  blizzard: snow,
  dust: [255, 207, 97],
  sandstorm: [255, 131, 54],
  ash: [255, 99, 99],
} as const;

export function weatherLegend(body: CelestialDefinition) {
  const kinds = new Set(body.climate?.weather);
  kinds.delete('clear');
  // Seasonal rain can freeze at higher latitudes.
  if (body.climate?.year && kinds.has('rain')) kinds.add('snow');
  return [...kinds];
}

export function weatherColor(kind: Weather['kind']) {
  return kind === 'clear' ? undefined : `rgb(${weatherColors[kind].join(' ')})`;
}

// Match the flight instruments. A scheduled rain band can be dry at a particular site.
export function chartCondition(weather: Weather) {
  return weather.intensity > 0.15 ? weather.kind : 'clear';
}

export function weatherRisk(weather: Weather): keyof typeof riskColors {
  if (weather.visibility < 100) return 'Whiteout';
  if (weather.visibility < 1000 || weather.intensity >= 0.8) return 'Severe';
  if (weather.visibility < 2000 || weather.intensity >= 0.45) return 'Caution';
  return 'Favorable';
}

export const riskColors = {
  Whiteout: '#ff7770',
  Severe: '#ff8866',
  Caution: '#ffca68',
  Favorable: '#82efbd',
};

// Positive windEast follows Y × up, opposite increasing chart longitude.
export function windHeading(weather: Pick<Weather, 'windEast' | 'windNorth'>) {
  if (Math.hypot(weather.windNorth, weather.windEast) < 0.14) return 'Calm';
  const bearing = Math.atan2(-weather.windEast, weather.windNorth);
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
    (Math.round((bearing * 4) / Math.PI) + 8) % 8
  ];
}

export function siteForecast(
  body: CelestialDefinition,
  location: GlobeCenter,
  time: number,
  offset = 0,
) {
  const local = surfaceDirection(location.latitude, location.longitude);
  return (offset > 3 ? [0, 3, offset] : [0, 1, 3]).map((minutes) => {
    const weather = weatherAt(body, time + minutes * 60, local);
    return {
      minutes,
      condition: chartCondition(weather),
      risk: weatherRisk(weather),
      heading: windHeading(weather),
      cell:
        weather.intensity > 0.15 && weather.stormId
          ? `${weather.stormId} · ${weather.stormStage}`
          : null,
      windKph: Math.round(Math.hypot(weather.windEast, weather.windNorth) * 3.6),
      visibility: weather.visibility,
    };
  });
}

// Sample texel centres in the same rotating frame as the chart pins. Exact site reports
// never read the coarser display raster. Row zero is the south pole in WebGL.
export const weatherWidth = 160;
export const weatherHeight = weatherWidth / 2;
