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
