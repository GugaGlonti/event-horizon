import { CONTINUOUS_DRIVE, FLIGHT_RESPONSE, FLIGHT_STEP_CONFIG, responseBlend } from './config';

export function driveRate(speed: number, braking: boolean) {
  const column = braking ? 2 : 1;
  let previous: (typeof CONTINUOUS_DRIVE.curve)[number] = CONTINUOUS_DRIVE.curve[0];
  for (const point of CONTINUOUS_DRIVE.curve) {
    if (speed <= previous[0]) return previous[column];
    if (speed <= point[0]) {
      const t = (speed - previous[0]) / (point[0] - previous[0]);
      return previous[column] + t * (point[column] - previous[column]);
    }
    previous = point;
  }
  return previous[column];
}

/** Straight vacuum stop for the instruments. Integrate just the longitudinal
 * component so spool-up and an already loaded brake both count. No world ticks. */
export function continuousStop(speed: number, scale: number, acceleration = 0) {
  const dt = FLIGHT_STEP_CONFIG.fixedStep;
  const blend = responseBlend(dt, CONTINUOUS_DRIVE.spool);
  let brake = Math.max(0, -acceleration);
  let distance = 0;
  let ticks = 0;
  // Bound work even for a misconfigured drive. A full-speed Kestrel takes <25 s.
  while (speed > 0 && ticks < 60 / dt) {
    const demand = Math.min(driveRate(speed, true) * scale, speed / CONTINUOUS_DRIVE.response);
    brake += (demand - brake) * blend;
    speed =
      speed * speed < FLIGHT_RESPONSE.velocitySettleToleranceSquared
        ? 0
        : Math.max(0, speed - brake * dt);
    distance += speed * dt;
    ticks++;
  }
  return { seconds: ticks * dt, distance };
}
