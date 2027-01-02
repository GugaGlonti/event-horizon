import { MathUtils, Vector3 } from '@/engine/math/linear';
import { AUTOPILOT_HANDLING, CONTINUOUS_DRIVE } from '@/engine/simulation/config';
import { driveRate } from '@/engine/simulation/continuousDrive';
import type { FlightController } from '@/engine/simulation/FlightController';

import { plannedSpeed, plannedStop, ramp } from './continuousProfile';

export function routeStop(ship: FlightController, speed: number) {
  return plannedStop(speed, ship.brakingScale);
}

export function routeSpeed(ship: FlightController, distance: number, exit = 0) {
  return Math.min(ship.travelMaxSpeed, plannedSpeed(distance, ship.brakingScale, exit));
}

// Leave room for attitude changes and response lag as the setpoint falls.
export const APPROACH_MARGIN = 0.65;
export const FINAL_APPROACH = 1200;

/** The available chord limits turn radius. Large heading changes need both
 * lateral acceleration and enough time to slew the hull. */
export function cornerSpeed(cosine: number, length: number, ship: FlightController) {
  const angle = Math.acos(MathUtils.clamp(cosine, -1, 1));
  if (angle < 0.01) return ship.travelMaxSpeed;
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
  // Invert both bounds of the shared turn curve, including the fitted sideways jets.
  const slope = scaledRadius * CONTINUOUS_DRIVE.turnSlope;
  return Math.min(
    ship.travelMaxSpeed,
    Math.max(
      Math.sqrt(radius * ship.turnAcceleration(0)),
      slope / 2 + Math.sqrt((slope / 2) ** 2 + radius * ship.cruiseTurnBase),
    ),
  );
}

// Integrate each part of the ramp at the fitted acceleration for its speed band.
function rampDistance(start: number, peak: number, ship: FlightController) {
  return ramp(start, peak, 'drive', ship.accelerationScale);
}

function rampTime(start: number, peak: number, ship: FlightController) {
  return ramp(start, peak, 'driveTime', ship.accelerationScale);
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
  const stop = (speed: number) => routeStop(ship, speed) / APPROACH_MARGIN;
  const brakingTime = (from: number, to: number) =>
    ramp(to, from, 'brakeTime', ship.brakingScale) / APPROACH_MARGIN;
  if (start > limit) {
    const braking = stop(start) - stop(limit);
    if (braking >= length) return (2 * length) / (start + end);
    return brakingTime(start, limit) + legTime(length - braking, limit, end, limit, ship);
  }
  let low = Math.max(start, end),
    high = limit;
  for (let i = 0; i < 20; i++) {
    const peak = (low + high) / 2;
    if (rampDistance(start, peak, ship) + stop(peak) - stop(end) > length) high = peak;
    else low = peak;
  }
  if (low <= 0) return 2 * Math.sqrt(length / (driveRate(0, false) * ship.accelerationScale));
  const brake = stop(low) - stop(end);
  const coast = Math.max(0, length - brake - rampDistance(start, low, ship));
  return rampTime(start, low, ship) + coast / low + brakingTime(low, end);
}

// Curve samples share one speed profile. They are not independent braking points.
export function arcSeconds(
  length: number,
  ship: FlightController,
  cruise: number,
  alignment: number,
  straightDistance: number | null,
) {
  const turn = alignment / (ship.steeringRate * AUTOPILOT_HANDLING.steering);
  const normal = ship.orbitalSpeed;
  if (straightDistance && cruise > normal)
    return (
      turn +
      legTime(straightDistance, ship.speed, normal, cruise, ship) +
      legTime(length - straightDistance, normal, 0, normal, ship) +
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
      let peak = limit;
      if (rampDistance(start, limit, ship) > length) {
        let low = start;
        for (let i = 0; i < 20; i++) {
          const mid = (low + peak) / 2;
          if (rampDistance(start, mid, ship) > length) peak = mid;
          else low = mid;
        }
      }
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
