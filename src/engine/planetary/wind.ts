import type { VectorLike } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { WIND_CONFIG } from './config';
import { range } from './surfaceNoise';

export const STILL_AIR = { windEast: 0, windNorth: 0, windUp: 0, gustExcess: 0 } as const;

/** Advected waves in body-local metres. The weather envelope follows fronts and cells.
 * Sampling a forecast or replay never advances a noise generator. */
export function windAt(
  body: CelestialDefinition,
  time: number,
  p: VectorLike,
  altitude: number,
  severity: number,
  east: number,
  north: number,
) {
  const speed = body.climate?.windSpeed;
  if (!speed || !body.atmosphere?.height || altitude >= body.atmosphere.height) return STILL_AIR;
  const h = Math.max(0, altitude);
  const seed = (body.terrain?.seed ?? body.surface.seed) % 997;
  const x = body.radius * (0.8 * p.x + 0.6 * p.z);
  const y = body.radius * (0.64 * p.z + 0.6 * p.y - 0.48 * p.x);
  // Broad gusts pass through smaller, faster eddies. Use continuous projections
  // so adjacent pilots share the flow even across a longitude seam.
  const band = x / 340 + y / 610 + seed - time * 0.34;
  const pulse = range(-0.2, 1, Math.sin(band + 0.6 * Math.sin(y / 270 + time * 0.51)));
  const eddy = Math.sin(y / 49 + h / 67 + seed + time * 1.73);
  const curl = Math.sin(x / 32 - y / 75 - h / 53 - time * 2.81);
  const energy = 0.06 + 0.94 * severity;
  // The flow turns above the surface layer. The next shear layer rolls with the front.
  const turn =
    energy *
    (0.9 * range(0, WIND_CONFIG.shearDepth, h) +
      0.5 * (Math.sin(h / 170 + band * 0.2) - Math.sin(band * 0.2)));
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const gust = 1 + energy * (0.42 * pulse + 0.08 * eddy);
  const lateral = speed * energy * 0.18;
  const u = (east * c - north * s) * gust + lateral * curl;
  const v = (east * s + north * c) * gust + lateral * eddy;
  const horizontal = Math.hypot(u, v);
  const scale = WIND_CONFIG.horizontalLimit / Math.max(WIND_CONFIG.horizontalLimit, horizontal);
  // Suppress normal flow at the ground, including during the flare.
  const vertical = Math.min(WIND_CONFIG.verticalLimit, speed * 0.65) * energy * range(0, 60, h);
  return {
    // Instantaneous gain over the local prevailing wind, after the physical cap.
    gustExcess: Math.max(0, horizontal * scale - Math.hypot(east, north)),
    windEast: u * scale,
    windNorth: v * scale,
    windUp: vertical * (0.5 * Math.sin(band + h / 110) + 0.3 * eddy - 0.2 * curl),
  };
}
