import { type PlanetaryFlightConfig, SURFACE_FLIGHT_CONFIG } from './config';
import { flareSpeed } from './landing';

const DESCENT_ETA_SAMPLES = 64;
const MIN_DESCENT_ETA_SPEED = 0.1;

/** Manual lift speed limit from clearance above hull contact. */
export function descentSpeedLimit(clearance: number, config: Readonly<PlanetaryFlightConfig>) {
  const touchdownAltitude = SURFACE_FLIGHT_CONFIG.touchdownSpeedAltitude;
  if (clearance <= touchdownAltitude) return flareSpeed(clearance, config);
  if (clearance <= config.descentFinalAltitude) {
    // Round off the square-root curve before the flare so its slope stays finite.
    const height = clearance - touchdownAltitude;
    const span = config.descentFinalAltitude - touchdownAltitude;
    const blend =
      (height / span) * Math.sqrt((span + touchdownAltitude) / (height + touchdownAltitude));
    return (
      config.touchdownDescentSpeed +
      (config.descentFinalSpeed - config.touchdownDescentSpeed) * blend
    );
  }
  return Math.min(
    config.descentMaxSpeed,
    Math.sqrt(
      config.descentFinalSpeed ** 2 +
        2 * config.descentBraking * (clearance - config.descentFinalAltitude),
    ),
  );
}

/** Estimate for a continued manual descent, including contact settling. */
export function descentEta(
  clearance: number,
  downSpeed: number,
  config: Readonly<PlanetaryFlightConfig>,
) {
  if (!Number.isFinite(clearance) || clearance < 0 || downSpeed <= MIN_DESCENT_ETA_SPEED)
    return null;
  let seconds = 0;
  for (let i = 0; i < DESCENT_ETA_SAMPLES; i++) {
    const low = clearance * (i / DESCENT_ETA_SAMPLES) ** 3,
      high = clearance * ((i + 1) / DESCENT_ETA_SAMPLES) ** 3;
    seconds += (high - low) / descentSpeedLimit((low + high) / 2, config);
  }
  return (
    seconds +
    Math.max(0, descentSpeedLimit(clearance, config) - downSpeed) /
      (2 * config.descentAcceleration) +
    SURFACE_FLIGHT_CONFIG.landingSettleSeconds
  );
}
