import { CONTINUOUS_DRIVE } from './config';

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

/** Integrate dv / brake(v) and v dv / brake(v) over each linear segment.
 * HUD estimate for a straight stop in vacuum, ignoring collisions and external forces. */
export function continuousStop(speed: number, scale: number) {
  let seconds = 0;
  let distance = 0;
  let start = 0;
  let brake = driveRate(0, true) * scale;
  for (const [boundary] of CONTINUOUS_DRIVE.curve) {
    if (boundary <= start) continue;
    const end = Math.min(boundary, speed);
    if (end <= start) break;
    const next = driveRate(end, true) * scale;
    const slope = (next - brake) / (end - start);
    const duration = Math.log1p((next - brake) / brake) / slope;
    seconds += duration;
    distance += start * duration + (end - start - brake * duration) / slope;
    start = end;
    brake = next;
  }
  return { seconds, distance };
}
