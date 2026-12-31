import { AUTOPILOT_HANDLING, CONTINUOUS_DRIVE } from '@/engine/simulation/config';
import { driveRate } from '@/engine/simulation/continuousDrive';

// Integrate dt = dv / a(v) and dx = v dt once per speed band. Guidance needs
// the inverse every tick, including for turns with a non-zero exit speed.
// The HUD's live stop simulation also knows the current drive load. Planning
// starts with unloaded brakes and reserves one replan plus drive response.
const latency =
  AUTOPILOT_HANDLING.planInterval + CONTINUOUS_DRIVE.spool + CONTINUOUS_DRIVE.response;
const origin = { speed: 0, drive: 0, brake: 0, driveTime: 0, brakeTime: 0 };
const samples = [origin];
let last = origin;
for (const [end] of CONTINUOUS_DRIVE.curve.slice(1)) {
  const start = last.speed;
  for (let i = 1; i <= 16; i++) {
    const speed = start + (end - start) * (i / 16);
    const mid = (last.speed + speed) / 2;
    const drive = (speed - last.speed) / driveRate(mid, false);
    const brake = (speed - last.speed) / driveRate(mid, true);
    last = {
      speed,
      drive: last.drive + drive * mid,
      brake: last.brake + brake * mid,
      driveTime: last.driveTime + drive,
      brakeTime: last.brakeTime + brake,
    };
    samples.push(last);
  }
}

type Point = typeof origin;

function stopAt(sample: Point, scale: number) {
  return sample.brake / scale + sample.speed * latency;
}

// Search the same table in either direction, without integrating during a tick.
function interpolate(value: number, field: keyof Point, inverseScale = 0) {
  let low = 0,
    high = samples.length - 1;
  let a = origin,
    b = last;
  let from = 0,
    to = inverseScale ? stopAt(b, inverseScale) : b.speed;
  if (value <= from) return a[field];
  // Beyond the last curve knot, driveRate stays constant. A faster hull can
  // cruise above that knot, so extend both integrals and their inverse.
  if (value > to) {
    const rate = driveRate(b.speed, field !== 'drive' && field !== 'driveTime');
    if (inverseScale) {
      const brake = rate * inverseScale;
      const reserve = latency * brake;
      return Math.sqrt((b.speed + reserve) ** 2 + 2 * brake * (value - to)) - reserve;
    }
    const seconds = (value - b.speed) / rate;
    return (
      b[field] +
      (field === 'driveTime' || field === 'brakeTime' ? seconds : (seconds * (value + b.speed)) / 2)
    );
  }
  while (low + 1 < high) {
    const mid = (low + high) >> 1;
    const point = samples[mid] ?? last;
    const key = inverseScale ? stopAt(point, inverseScale) : point.speed;
    if (key > value) {
      b = point;
      high = mid;
      to = key;
    } else {
      a = point;
      low = mid;
      from = key;
    }
  }
  return a[field] + (b[field] - a[field]) * ((value - from) / (to - from));
}

export function ramp(
  start: number,
  end: number,
  field: 'drive' | 'driveTime' | 'brakeTime',
  scale: number,
) {
  return (interpolate(end, field) - interpolate(start, field)) / scale;
}

export function plannedStop(speed: number, scale: number) {
  return interpolate(speed, 'brake') / scale + speed * latency;
}

export function plannedSpeed(distance: number, scale: number, exit = 0) {
  const available = Math.max(0, distance) + plannedStop(exit, scale);
  return interpolate(available, 'speed', scale);
}
