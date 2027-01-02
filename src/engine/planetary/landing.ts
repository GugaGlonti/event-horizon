import { MathUtils, type Vector3 } from '@/engine/math/linear';
import { type PlanetaryFlightConfig, SURFACE_FLIGHT_CONFIG } from './config';

/** Hermite launch from rest, shared by collision checks and network presentation. */
export class LaunchCurve {
  distance = 0;
  speed = 0;

  sample(elapsed: number, length: number, corridor?: { seconds: number; endSpeed: number }) {
    const config = SURFACE_FLIGHT_CONFIG;
    const duration = corridor
      ? corridor.seconds - config.takeoffSpoolSeconds
      : Math.sqrt((2 * length) / config.takeoffAcceleration);
    const powered = Math.max(0, elapsed - config.takeoffSpoolSeconds);
    const t = Math.min(1, powered / duration);
    // A free climb has slope 2 (constant acceleration).
    const slope = corridor ? Math.min(2, (corridor.endSpeed * duration) / length) : 2;
    this.distance = length * t * t * (3 - 2 * t + slope * (t - 1));
    this.speed = (length * (6 * t * (1 - t) + slope * t * (3 * t - 2))) / duration;
    return t >= 1;
  }
}

/** Brake at constant acceleration through the last few metres. A small residual
 * speed makes contact reachable even with short ticks and a moving surface. */
export function flareSpeed(height: number, config: Readonly<PlanetaryFlightConfig>) {
  const { touchdownSpeedAltitude, contactSpeed } = SURFACE_FLIGHT_CONFIG;
  const fraction = MathUtils.clamp(height / touchdownSpeedAltitude, 0, 1);
  return Math.sqrt(
    contactSpeed ** 2 + fraction * (config.touchdownDescentSpeed ** 2 - contactSpeed ** 2),
  );
}

/** Blend the remaining rotation using the ratio of successive smoothstep tails.
 * The current orientation and timer suffice to replay a partially settled ship. */
export function settlingBlend(elapsed: number, dt: number) {
  const duration = SURFACE_FLIGHT_CONFIG.landingSettleSeconds;
  const remaining = Math.max(0, 1 - elapsed / duration);
  const next = Math.max(0, remaining - dt / duration);
  if (!next) return 1;
  return 1 - (next * next * (3 - 2 * next)) / (remaining * remaining * (3 - 2 * remaining));
}

/** Velocity relative to the moving surface. Hold height until centred and level. */
export function landingVelocity(
  out: Vector3,
  tangentError: Vector3,
  up: Vector3,
  height: number,
  level: boolean,
  config: PlanetaryFlightConfig,
  responseSeconds = 0,
) {
  // Allow for the steering jets' response time when tracking the flare.
  const projectedHeight = height - responseSeconds * flareSpeed(height, config);
  const sink =
    level && tangentError.lengthSq() < 9
      ? MathUtils.clamp(height * 0.28, flareSpeed(projectedHeight, config), 18)
      : 0;
  // Remove lateral error by contact, even when starting a little off centre.
  const correction = sink && height > 0 ? Math.max(0.5, sink / height) : 0.5;
  out
    .copy(tangentError)
    .multiplyScalar(correction)
    .clampLength(0, config.landingGroundSpeed)
    .addScaledVector(up, -sink);
  // Spend part of the descent speed on centring instead of arriving sideways.
  return sink > 0 ? out.clampLength(0, sink) : out;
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

export function landingSurface(landable: boolean | undefined, liquid: boolean, slope: number) {
  return !!landable && !liquid && slope >= SURFACE_FLIGHT_CONFIG.minLandingSlopeAlignment;
}
