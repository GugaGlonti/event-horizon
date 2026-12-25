import { FLIGHT_RESPONSE, SUBLIGHT_CONFIG } from './config';

/** Include drive reversal, velocity settling and one planning interval. Boost brakes
 * more slowly until the ship crosses back into the normal Sublight envelope. */
const RESPONSE = FLIGHT_RESPONSE.sublightVelocity + 2 * FLIGHT_RESPONSE.sublightSpool + 0.2;

export function stoppingDistance(speed: number, scale: number) {
  const normal = Math.min(speed, SUBLIGHT_CONFIG.maxSpeed);
  return (
    speed * RESPONSE +
    normal ** 2 / (2 * SUBLIGHT_CONFIG.braking * scale) +
    (speed ** 2 - normal ** 2) / (2 * SUBLIGHT_CONFIG.boostBraking * scale)
  );
}

/** Inverse of the two continuous braking segments, including the response allowance. */
export function safeSpeed(distance: number, scale: number, exitSpeed = 0) {
  const available = Math.max(0, distance) + stoppingDistance(exitSpeed, scale);
  const boundary = stoppingDistance(SUBLIGHT_CONFIG.maxSpeed, scale);
  const boost = available > boundary;
  const rate = scale * (boost ? SUBLIGHT_CONFIG.boostBraking : SUBLIGHT_CONFIG.braking);
  const start = boost ? SUBLIGHT_CONFIG.maxSpeed : 0;
  const reserve = rate * RESPONSE;
  return (
    Math.sqrt((start + reserve) ** 2 + 2 * rate * (available - (boost ? boundary : 0))) - reserve
  );
}
