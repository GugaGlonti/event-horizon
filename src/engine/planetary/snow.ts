import { Vector3, type VectorLike } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { isSnow, weatherAt } from './environment';
import { waterLevel } from './inlandWater';
import { seasonalStrength, seasonalWarming } from './seasons';
import { surfaceTemperature } from './surfaceDescription';
import { clamp01, range } from './surfaceNoise';
import { terrainHeight, terrainNormal } from './terrain';

export const MAX_FRESH_CM = 30;
export const SNOW_GRID = 24;
const step = 25;
const samples = 36;

export function snowClimate(body: CelestialDefinition) {
  const c = body.climate;
  return !!(
    body.atmosphere?.height &&
    c &&
    (c.weather.includes('snow') || (c.year && c.weather.includes('rain')))
  );
}

/** Snow at the climate datum. Transport points downwind in the rotating body frame.
 * Scour removes loose powder even in a dry spell. Older deposits settle out of the
 * fresh layer independently of the underlying permanent ice and rock. */
function history(body: CelestialDefinition, local: Vector3, tick: number) {
  const temperature = surfaceTemperature(body, local, 0) - 273.15;
  const from = { cm: 0, wind: new Vector3() },
    to = { cm: 0, wind: new Vector3() };
  if (
    temperature > seasonalWarming(body, Math.abs(local.y)) &&
    !body.climate?.weather.includes('snow')
  )
    return { from, to };
  const east = new Vector3(local.z, 0, -local.x);
  if (east.lengthSq() < 1e-8) east.set(-local.y, local.x, 0);
  east.normalize();
  const north = new Vector3().crossVectors(local, east);
  let survival = 1;
  let latest = 1;
  // Evaluate the two endpoints of this interval together. A sample at the
  // opening of an interval deposits over the following 25 seconds, never before.
  for (let i = 0; i <= samples; i++) {
    const time = (tick - i) * step;
    const degrees = temperature + seasonalWarming(body, local.y * seasonalStrength(body, time));
    const weather = weatherAt(body, time, local);
    const speed = Math.hypot(weather.windEast, weather.windNorth);
    const scour = range(2, 20, speed);
    const retention = Math.exp(-step * (0.0016 + 0.004 * scour + 0.004 * Math.max(0, degrees)));
    if (i === 0) latest = retention;
    else survival *= retention;
    if (!isSnow(weather.kind) || !weather.intensity) continue;
    const fall = weather.intensity * step * 0.065 * survival;
    const amount = i > 0 ? fall * range(samples + 1, samples * 0.6, i) : 0;
    const next = fall * latest * range(samples, samples * 0.6 - 1, i);
    from.cm += amount;
    to.cm += next;
    const factor = scour / Math.max(1, speed);
    from.wind
      .addScaledVector(east, weather.windEast * amount * factor)
      .addScaledVector(north, weather.windNorth * amount * factor);
    to.wind
      .addScaledVector(east, weather.windEast * next * factor)
      .addScaledVector(north, weather.windNorth * next * factor);
  }
  return { from, to };
}

// Cache only the current interval. Keys are fixed spherical samples, independent
// of observer, loaded terrain, system origin and visit order.
const frames = new WeakMap<
  CelestialDefinition,
  { tick: number; nodes: Map<number, ReturnType<typeof history>> }
>();

export function snowNode(
  body: CelestialDefinition,
  time: number,
  x: number,
  y: number,
  z: number,
  out: Vector3,
) {
  const tick = Math.floor(time / step);
  let frame = frames.get(body);
  if (!frame || frame.tick !== tick) {
    frame = { tick, nodes: new Map() };
    frames.set(body, frame);
  }
  // The resident window reaches two nodes beyond ±SNOW_GRID.
  const stride = 2 * SNOW_GRID + 5;
  const key = (x * stride + y) * stride + z;
  let pair = frame.nodes.get(key);
  if (!pair) {
    if (frame.nodes.size >= 256) frame.nodes.clear();
    pair = history(body, new Vector3(x, y, z).normalize(), tick);
    frame.nodes.set(key, pair);
  }
  const { from, to } = pair;
  const fraction = time / step - tick;
  out
    .copy(from.wind)
    .multiplyScalar(1 - fraction)
    .addScaledVector(to.wind, fraction);
  return from.cm + (to.cm - from.cm) * fraction;
}

/** Regional deposit and the mean wind that carried it. Trilinear sampling avoids
 * pole, longitude and terrain face seams. The terrain material uses the same eight nodes. */
export function snowDeposit(body: CelestialDefinition, time: number, local: VectorLike) {
  const wind = new Vector3();
  if (!snowClimate(body)) return { cm: 0, wind };
  const x = local.x * SNOW_GRID,
    y = local.y * SNOW_GRID,
    z = local.z * SNOW_GRID;
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const direction = new Vector3();
  let cm = 0;
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++)
      for (let c = 0; c < 2; c++) {
        const weight =
          (1 - Math.abs(x - i - a)) * (1 - Math.abs(y - j - b)) * (1 - Math.abs(z - k - c));
        cm += weight * snowNode(body, time, i + a, j + b, k + c, direction);
        wind.addScaledVector(direction, weight);
      }
  wind.addScaledVector(local, -wind.dot(local)).multiplyScalar(1 / Math.max(0.001, cm));
  return { cm, wind };
}

/** Positive facing is a lee slope. Horizontal, maintained and covered surfaces
 * can instead use their own shelter mask with the same regional deposit. */
export function driftDepth(cm: number, facing: number, alignment: number) {
  const drift = 1 + Math.max(-0.8, Math.min(1.3, 6 * facing));
  return MAX_FRESH_CM * clamp01((cm * drift * range(0.55, 0.95, alignment)) / MAX_FRESH_CM);
}

// Flight instruments already have a dry contact and its normal in the surface sample.
export function freshSnowAt(
  body: CelestialDefinition,
  time: number,
  local: Readonly<Vector3>,
  dryNormal?: Readonly<Vector3>,
) {
  if (!snowClimate(body) || (!dryNormal && terrainHeight(body, local) <= waterLevel(body, local)))
    return 0;
  const { cm, wind } = snowDeposit(body, time, local);
  if (cm < 0.001) return 0;
  const normal = dryNormal ?? terrainNormal(body, local);
  return driftDepth(cm, normal.dot(wind), normal.dot(local));
}
