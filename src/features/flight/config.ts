import { HYPERSPACE_MOTION } from '@/engine/navigation/HyperspaceController';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';

export { FLIGHT_CONFIG } from '@/engine/simulation/config';

export const GAME_CONFIG = {
  ...FLIGHT_STEP_CONFIG,
  telemetryInterval: 0.1,
  collisionForecastInterval: 0.05,
  collisionManeuverInterval: 0.1,
  navigationKeys: {
    map: 'KeyM',
    instruments: 'KeyZ',
    vision: 'KeyT',
    clearTarget: 'KeyX',
  },
  planetMarkers: { range: 300_000, limit: 3 },
  hyperspace: HYPERSPACE_MOTION,
  camera: {
    chaseOffset: [0, 3.8, 15] as const,
    orbit: {
      radiansPerPixel: 0.006,
      maxElevation: (85 * Math.PI) / 180,
      holdSeconds: 2,
      returnSeconds: 0.8,
    },
    rearHeight: 4.4,
    rearPitchDown: 0.14,
    cockpitOffset: [0, 0.8, -1.8] as const,
    positionDamping: 7,
    rotationDamping: 5,
    fovDamping: 4,
    chaseFov: 62,
    cockpitFov: 78,
    speedFov: 12,
    hyperspaceFov: 6,
    hyperspaceVibration: 0.018,
    hyperspaceRecoil: { cockpit: 0.16, chase: 0.9, rear: 0.9 },
    near: 0.1,
    far: 20_000_000,
  },
  environment: {
    starRadius: 18000,
  },
} as const;
