export const CELESTIAL_QUALITY = {
  compact: {
    leaves: 90,
    terrainError: 5,
    atmosphereSamples: 4,
    cloudSamples: 3,
    cloudLayers: 1,
    ringSegments: 128,
    shadowSamples: 0,
    detail: 0,
  },
  balanced: {
    leaves: 135,
    terrainError: 3,
    atmosphereSamples: 6,
    cloudSamples: 4,
    cloudLayers: 2,
    ringSegments: 192,
    shadowSamples: 2,
    detail: 1,
  },
  high: {
    leaves: 150,
    terrainError: 2,
    atmosphereSamples: 8,
    cloudSamples: 7,
    cloudLayers: 2,
    ringSegments: 256,
    shadowSamples: 4,
    detail: 1,
  },
} as const;

export type CelestialQuality = keyof typeof CELESTIAL_QUALITY;
