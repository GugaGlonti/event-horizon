import { MathUtils, Vector3 } from '@/engine/math/linear';
import {
  AUTOPILOT_HANDLING,
  SUBLIGHT_CONFIG,
  sublightTurnAcceleration,
} from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import { stoppingDistance } from '@/engine/simulation/sublightBraking';

// Leave room for attitude changes and response lag as the setpoint falls.
export const APPROACH_MARGIN = 0.65;
export const FINAL_APPROACH = 1200;

/** The available chord limits turn radius. Large heading changes need both
 * lateral acceleration and enough time to slew the hull. */
export function cornerSpeed(cosine: number, length: number, ship: FlightController) {
  const angle = Math.acos(MathUtils.clamp(cosine, -1, 1));
  if (angle < 0.01) return SUBLIGHT_CONFIG.boostMaxSpeed;
  const radius = Math.min(8000, length * 0.35) / Math.tan(angle / 2);
  return turnSpeed(radius, ship);
}

export function turnSpeed(radius: number, ship: FlightController) {
  return Math.min(
    lateralSpeedLimit(radius * 0.45, ship),
    radius * ship.steeringRate * AUTOPILOT_HANDLING.steering * 0.85,
  );
}

/** Solve v² = radius × a(v) at the planned turn, independent of the current speed. */
export function lateralSpeedLimit(radius: number, ship: FlightController) {
  const scaledRadius = radius * ship.brakingScale;
  const { maxSpeed, boostMaxSpeed } = SUBLIGHT_CONFIG;
  const normal = scaledRadius * sublightTurnAcceleration(maxSpeed);
  if (normal <= maxSpeed ** 2) return Math.sqrt(normal);
  const boost = scaledRadius * sublightTurnAcceleration(boostMaxSpeed);
  if (boost >= boostMaxSpeed ** 2) return boostMaxSpeed;
  // Between cruise and full boost the acceleration is linear in speed.
  const slope = (boost - normal) / (boostMaxSpeed - maxSpeed);
  return slope / 2 + Math.sqrt((slope / 2) ** 2 + normal - slope * maxSpeed);
}

// Integrate each part of the ramp at the fitted acceleration for its speed band.
function rampDistance(start: number, peak: number, ship: FlightController) {
  const boundary = MathUtils.clamp(SUBLIGHT_CONFIG.maxSpeed, start, peak);
  return (
    (boundary ** 2 - start ** 2) / (2 * ship.sublightAcceleration) +
    (peak ** 2 - boundary ** 2) / (2 * ship.sublightBoostAcceleration)
  );
}

function rampTime(start: number, peak: number, ship: FlightController) {
  const boundary = MathUtils.clamp(SUBLIGHT_CONFIG.maxSpeed, start, peak);
  return (
    (boundary - start) / ship.sublightAcceleration +
    (peak - boundary) / ship.sublightBoostAcceleration
  );
}

// Solve the accelerate / coast / brake profile for the available leg length.
function legTime(
  length: number,
  start: number,
  end: number,
  limit: number,
  ship: FlightController,
): number {
  if (length <= 0) return 0;
  const scale = ship.brakingScale;
  const stop = (speed: number) => stoppingDistance(speed, scale) / APPROACH_MARGIN;
  if (start > limit) {
    const braking = stop(start) - stop(limit);
    if (braking >= length) return (2 * length) / (start + end);
    return (2 * braking) / (start + limit) + legTime(length - braking, limit, end, limit, ship);
  }
  let low = Math.max(start, end),
    high = limit;
  for (let i = 0; i < 10; i++) {
    const peak = (low + high) / 2;
    if (rampDistance(start, peak, ship) + stop(peak) - stop(end) > length) high = peak;
    else low = peak;
  }
  if (low <= 0) return 2 * Math.sqrt(length / ship.sublightAcceleration);
  const brake = stop(low) - stop(end);
  const coast = Math.max(0, length - brake - rampDistance(start, low, ship));
  return rampTime(start, low, ship) + coast / low + (2 * brake) / (low + end);
}

// Curve samples share one speed profile. They are not independent braking points.
export function arcSeconds(
  length: number,
  ship: FlightController,
  cruise: number,
  alignment: number,
  radialDistance: number | null,
) {
  const turn = alignment / (ship.steeringRate * AUTOPILOT_HANDLING.steering);
  const normal = SUBLIGHT_CONFIG.maxSpeed;
  if (radialDistance && cruise > normal)
    return (
      turn +
      legTime(radialDistance, ship.speed, normal, cruise, ship) +
      legTime(length - radialDistance, normal, 0, normal, ship) +
      3
    );
  return turn + legTime(length, ship.speed, 0, cruise, ship) + 3;
}

export function routeSeconds(
  position: Vector3,
  path: readonly Vector3[],
  ship: FlightController,
  limit: number,
  departure: boolean,
  alignment: number,
) {
  if (!path.length || limit <= 0 || !Number.isFinite(limit)) return null;
  let time = alignment / (ship.steeringRate * AUTOPILOT_HANDLING.steering);
  let from = position,
    speed = ship.speed;
  const heading = new Vector3(),
    following = new Vector3();
  for (const [index, point] of path.entries()) {
    const length = point.distanceTo(from);
    const after = path[index + 1];
    let end = departure ? limit : 0;
    if (after) {
      heading.subVectors(point, from).normalize();
      following.subVectors(after, point).normalize();
      end = Math.min(
        limit,
        cornerSpeed(heading.dot(following), Math.min(length, point.distanceTo(after)), ship),
      );
    }
    if (!after && departure) {
      const start = Math.min(speed, limit);
      const boundary = MathUtils.clamp(SUBLIGHT_CONFIG.maxSpeed, start, limit);
      const normal = Math.min(length, rampDistance(start, boundary, ship));
      const peak = Math.min(
        limit,
        Math.sqrt(
          start ** 2 +
            2 *
              (ship.sublightAcceleration * normal +
                ship.sublightBoostAcceleration * (length - normal)),
        ),
      );
      time +=
        rampTime(start, peak, ship) + Math.max(0, length - rampDistance(start, peak, ship)) / peak;
    } else {
      time += legTime(length, speed, end, limit, ship);
      // The final velocity match converges over several drive response times.
      if (!after) time += Math.min(3, length / Math.max(1, speed));
    }
    from = point;
    speed = end;
  }
  return time;
}
