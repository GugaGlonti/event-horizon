import { MathUtils, type Vector3 } from '@/engine/math/linear';
import { type PlanetaryFlightConfig, SURFACE_FLIGHT_CONFIG } from './config';

/** Brake at constant acceleration through the last few metres. A small residual
 * speed makes contact reachable even with short ticks and a moving surface. */
export function flareSpeed(height: number, config: Readonly<PlanetaryFlightConfig>) {
  const { touchdownSpeedAltitude, contactSpeed } = SURFACE_FLIGHT_CONFIG;
  const fraction = MathUtils.clamp(height / touchdownSpeedAltitude, 0, 1);
  return Math.sqrt(contactSpeed ** 2 + fraction * (config.touchdownDescentSpeed ** 2 - contactSpeed ** 2));
}

/** Velocity relative to the moving surface. Hold height until centred and level. */
export function landingVelocity(
  out: Vector3,
  tangentError: Vector3,
  up: Vector3,
  height: number,
  level: boolean,
  config: PlanetaryFlightConfig,
) {
  const sink =
    level && tangentError.lengthSq() < 9
      ? MathUtils.clamp(height * 0.28, flareSpeed(height, config), 18)
      : 0;
  // Remove lateral error by contact, even when starting a little off centre.
  const correction = sink && height > 0 ? Math.max(0.5, sink / height) : 0.5;
  return out
    .copy(tangentError)
    .multiplyScalar(correction)
    .clampLength(0, config.landingGroundSpeed)
    .addScaledVector(up, -sink);
}

export function safeTouchdown(
  config: PlanetaryFlightConfig,
  vertical: number,
  horizontal: number,
  alignment: number,
) {
  return (
    Math.abs(vertical) <= config.landingVerticalSpeed &&
    horizontal <= config.landingGroundSpeed &&
    alignment >= SURFACE_FLIGHT_CONFIG.minLandingAlignment
  );
}
