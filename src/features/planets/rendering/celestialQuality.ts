export const qualityLevels = [0, 1, 2, 3] as const;
export type QualityLevel = (typeof qualityLevels)[number];

export const graphicsControls = {
  resolution: 'Render resolution',
  geometry: 'Terrain geometry',
  subdivision: 'Terrain subdivision',
  materials: 'Terrain materials',
  vegetation: 'Vegetation density',
  distance: 'Scenery distance',
  objects: 'Environmental objects',
  clouds: 'Cloud detail',
  atmosphere: 'Atmospheric detail',
  water: 'Water detail',
  shadows: 'Ground shadows',
  effects: 'Post and surface effects',
  cities: 'City detail',
  spacecraft: 'Spacecraft detail',
  stations: 'Station detail',
  streaming: 'Terrain upload budget',
} as const;
export type GraphicsOptions = Record<keyof typeof graphicsControls, QualityLevel>;

export const graphicsPresets = {
  low: 0,
  medium: 1,
  high: 2,
  ultra: 3,
} as const;
export type CelestialQuality = keyof typeof graphicsPresets | 'custom' | 'adaptive';

export function graphicsOptions(level: QualityLevel): GraphicsOptions {
  return {
    resolution: level,
    geometry: level,
    subdivision: level,
    materials: level,
    vegetation: level,
    distance: level,
    objects: level,
    clouds: level,
    atmosphere: level,
    water: level,
    shadows: level,
    effects: level,
    cities: level,
    spacecraft: level,
    stations: level,
    streaming: level,
  };
}

export const graphicsRatios = [0.72, 0.87, 1, 1.5] as const;
const geometry = [
  { leaves: 90, terrainError: 5.2 },
  { leaves: 114, terrainError: 3.8 },
  { leaves: 135, terrainError: 2.85 },
  { leaves: 150, terrainError: 2.1 },
] as const;
const clouds = [
  { cloudSamples: 2, cloudLayers: 1 },
  { cloudSamples: 3, cloudLayers: 1 },
  { cloudSamples: 4, cloudLayers: 2 },
  { cloudSamples: 7, cloudLayers: 2 },
] as const;

export function resolveGraphics(options: GraphicsOptions) {
  return {
    dpr: graphicsRatios[options.resolution],
    ...geometry[options.geometry],
    cloudLevel: options.clouds,
    ...clouds[options.clouds],
    atmosphereSamples: [4, 5, 6, 8][options.atmosphere] ?? 6,
    subdivision: [10, 11, 12, 14][options.subdivision] ?? 12,
    cityDetail: [0.7, 0.85, 1, 1.2][options.cities] ?? 1,
    shipDetail: [0.7, 0.85, 1, 1.24][options.spacecraft] ?? 1,
    stationDetail: [0.64, 0.8, 1, 1.22][options.stations] ?? 1,
    terrainUploads: [1, 2, 3, 3][options.streaming] ?? 3,
    shadowSamples: [0, 1, 2, 4][options.shadows] ?? 2,
    sceneryDetailRange: [370, 480, 600, 720][options.distance] ?? 600,
    sceneryDensity: [0.53, 0.72, 0.92, 1][options.vegetation] ?? 0.92,
    objectDensity: [0.4, 0.64, 0.88, 1][options.objects] ?? 0.88,
    detail: options.materials >= 2 ? 1 : 0,
    waterDetail: options.water >= 2 ? 1 : 0,
    fixtureLevel: options.effects,
    effects: options.effects > 0,
    ringDust: options.effects >= 2,
  };
}

export function adaptiveGraphicsStep(level: QualityLevel, streak: number, frameMs: number) {
  if (frameMs > 19.8) {
    const next = Math.min(0, streak) - 1;
    if (next <= -5 && level > 0) return { level: qualityLevels[level - 1] ?? 0, streak: 0 };
    return { level, streak: Math.max(-5, next) };
  }
  if (frameMs < 17.35) {
    const next = Math.max(0, streak) + 1;
    if (next >= 24 && level < 2) return { level: qualityLevels[level + 1] ?? 2, streak: 0 };
    return { level, streak: Math.min(24, next) };
  }
  return { level, streak: 0 };
}
