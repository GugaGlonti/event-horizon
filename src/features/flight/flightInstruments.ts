import type { AutomaticThrottle } from '@/engine/input/FlightInputManager';
import {
  CONTINUOUS_DRIVE,
  fuelBurnRate,
  MAX_SUBLIGHT_THROTTLE,
  sublightBoostFraction,
  travelLimit,
} from '@/engine/simulation/config';
import type { FlightConfig } from '@/engine/simulation/flightTypes';
import { MAX_MANEUVER_CLEARANCE } from '@/engine/simulation/maneuverClearance';
import type { PlanetBraking } from '@/engine/simulation/planetBraking';
import type { Position3 } from '@/engine/world/worldTypes';

export const SHIFT_RATE_LABEL = `×${CONTINUOUS_DRIVE.shiftMultiplier}`;

export type SpeedTrend = 'accelerating' | 'decelerating' | 'steady';

export function driveIndication(
  trend: SpeedTrend,
  active: boolean,
  automatic: AutomaticThrottle | null,
  fast: boolean,
) {
  const accelerating = automatic ? automatic === 'accelerate' : trend === 'accelerating';
  const changing = active && (automatic !== null || trend !== 'steady');
  const label = !active
    ? 'Standby'
    : changing
      ? `${automatic ? 'Auto ' : ''}${accelerating ? 'Accel' : 'Brake'}`
      : 'Steady';
  return { accelerating, changing, label, faster: changing && fast };
}

export function formatBurnRate(rate: number | null) {
  return rate === null ? '—' : `${(rate * 100).toFixed(4)}%/s`;
}

/** Metres remaining if speed and fuel use hold at their current values. */
export function getFuelRange(speed: number, fuel: number, burnRate: number | null) {
  if (fuel <= 0) return 0;
  if (burnRate === null || burnRate <= 0) return null;
  return (fuel / burnRate) * speed;
}

// Use the selected speed even during acceleration, turns and braking. Instantaneous
// burn can be zero or far below the cost of sustaining the selected speed.
export function fuelRangeAtSetting(fuel: number, throttle: number, flight: FlightConfig) {
  const power = Math.min(1, Math.abs(throttle));
  const maximum = travelLimit(flight);
  const speed = Math.abs(throttle) * (maximum / MAX_SUBLIGHT_THROTTLE);
  const burn = fuelBurnRate('travel', power, 0, sublightBoostFraction(throttle), speed, maximum);
  return getFuelRange(speed, fuel, burn);
}

/** The bounded guidance path includes bends and the final approach or hold point. */
export function remainingRouteDistance(ship: Position3, path: readonly Position3[]) {
  let metres = 0;
  let previous = ship;
  for (const point of path) {
    metres += Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2]);
    previous = point;
  }
  return metres;
}

export function formatRouteTime(estimate: number | null) {
  if (estimate === null) return null;
  const total = Math.ceil(estimate);
  if (!Number.isFinite(total)) return null;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  return `${hours ? `${hours}:` : ''}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export const BRAKE_NOW_SECONDS = 2;
export const PREPARE_BRAKE_SECONDS = 5;

// Give the pilot time to read the plot before the central five-second warning.
export function cockpitBrakePlot(
  cue: Pick<PlanetBraking, 'path' | 'brakeIn'> & { braking: boolean },
) {
  return cue.path === 'approach' && (cue.braking || (cue.brakeIn !== null && cue.brakeIn <= 20));
}

/** The dial spans the fitted speed range. Engine power saturates much earlier. */
export function throttleFraction(setting: number, maximum: number, reverse: number) {
  const speed = setting * (maximum / MAX_SUBLIGHT_THROTTLE);
  const limit = setting < 0 ? reverse : maximum;
  return limit > 0 ? Math.min(1, Math.abs(speed) / limit) : 0;
}

export function throttleLabel(setting: number, fraction: number) {
  const percent = fraction * 100;
  const value =
    percent > 0 && percent < 0.1 ? '<0.1' : percent.toFixed(percent < 10 && percent > 0 ? 1 : 0);
  return `${setting < 0 ? 'REV' : 'THR'} ${value}%`;
}

/** One linear axis from the pilot to the furthest measured or projected point.
 * Keep metres until the final projection, including a stop beyond the impact. */
export function flightPathScale(scanRange: number, impact: number | null, stop: number | null) {
  const range = Math.max(scanRange, impact ?? 0, stop ?? 0);
  const margin = impact !== null && stop !== null ? impact - stop : null;
  const x = (distance: number) => 12 + (range > 0 ? (232 * distance) / range : 0);
  return {
    range,
    margin,
    x,
    scanEnd: x(scanRange),
    impact: impact === null ? null : x(impact),
    stop: stop === null ? null : x(stop),
    brakePoint: margin !== null && margin > 0 ? x(margin) : null,
  };
}

export function formatBrakeTime(seconds: number) {
  if (seconds < 0.1) return '<0.1 s';
  return seconds < 60 ? `${seconds.toFixed(1)} s` : formatRouteTime(seconds);
}

/** Speed magnitude works in forward/reverse; a small dead band rejects settled-speed noise. */
export function getSpeedTrend(previousSpeed: number, speed: number, seconds: number): SpeedTrend {
  if (
    ![previousSpeed, speed, seconds].every(Number.isFinite) ||
    previousSpeed < 0 ||
    speed < 0 ||
    seconds <= 0
  )
    return 'steady';
  const acceleration = (speed - previousSpeed) / seconds;
  return acceleration > 0.5 ? 'accelerating' : acceleration < -0.5 ? 'decelerating' : 'steady';
}

export function formatClearance(metres: number | null) {
  if (metres === null) return '—';
  return `${metres === MAX_MANEUVER_CLEARANCE ? '≥' : '+'}${metres}`;
}
