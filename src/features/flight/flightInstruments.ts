import { fuelBurnRate, SUBLIGHT_CONFIG, sublightBoostFraction } from '@/engine/simulation/config';
import type { FlightConfig, FlightMode } from '@/engine/simulation/flightTypes';
import type { Position3 } from '@/engine/world/worldTypes';

export type SpeedTrend = 'accelerating' | 'decelerating' | 'steady';

export function getCombatEntryProgress(startSpeed: number, speed: number, targetSpeed: number) {
  return Math.max(0, Math.min(1, (startSpeed - speed) / (startSpeed - targetSpeed)));
}

/** Metres remaining if speed and fuel use hold at their current values. */
export function getFuelRange(speed: number, fuel: number, burnRate: number | null) {
  if (fuel <= 0) return 0;
  if (burnRate === null || burnRate <= 0) return null;
  return (fuel / burnRate) * speed;
}

// Use the selected speed even during acceleration, turns and braking. Instantaneous
// burn can be zero or far below the cost of sustaining the requested boost.
export function fuelRangeAtSetting(
  mode: FlightMode,
  fuel: number,
  throttle: number,
  flight: FlightConfig,
  combatBoost: boolean,
) {
  const sublight = mode === 'travel';
  const power = Math.min(1, throttle);
  const combatSpeed = combatBoost ? flight.boostMaxSpeed : flight.maxSpeed;
  const speed = sublight ? throttle * SUBLIGHT_CONFIG.maxSpeed : power * combatSpeed;
  const boost = sublight ? sublightBoostFraction(throttle) : Number(combatBoost);
  return getFuelRange(speed, fuel, fuelBurnRate(mode, power, 0, boost, speed));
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
