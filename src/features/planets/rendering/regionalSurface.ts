import { Vector3 } from '@/engine/math/linear';
import {
  COASTAL_DEPTH_SIZE,
  COASTAL_DEPTH_SPAN,
  coastalDepthFrame,
} from '@/engine/planetary/coastalDepth';
import type { SceneryCell } from '@/engine/planetary/sceneryCells';
import { describeSurface } from '@/engine/planetary/surfaceDescription';
import { clamp01, range } from '@/engine/planetary/surfaceNoise';
import { terrainHeight } from '@/engine/planetary/terrain';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export const surfacePatterns = { ocean: 0, desert: 1, ice: 2, volcanic: 3, bands: 4, cratered: 5 };

export type RegionalLayer = 'coastal-depth' | 'relief';

// Fade out before either the far survey or the globe handoff, including on small moons.
export function aerialWeight(clearance: number, radius: number) {
  const end = Math.min(93000, radius * 0.98);
  return range(240, 1100, clearance) * (1 - range(end * 0.69, end, clearance));
}

// Hysteresis keeps a pilot flying level near a boundary on a single map scale.
export function regionalSpan(layer: RegionalLayer, altitude: number, previous: number) {
  if (layer === 'coastal-depth')
    return altitude > (previous === 31200 ? 3200 : 4300) ? 31200 : COASTAL_DEPTH_SPAN;
  if (altitude > (previous === 196608 ? 21500 : 26700)) return 196608;
  return altitude > (previous >= 65536 ? 5500 : 7300) ? 65536 : 20480;
}

// One texel of overlap in all directions keeps normals identical across worker strips.
// RG stores east/north gradient, B convexity (valley shelter), A canopy density.
export function bakeRegionalSurface(
  body: CelestialDefinition,
  tile: SceneryCell,
  span: number,
  row: number,
  rows: number,
) {
  const { center, east, north } = coastalDepthFrame(body.radius, tile);
  const size = COASTAL_DEPTH_SIZE;
  const width = size + 2;
  const step = span / size;
  const heights = new Float32Array(width * (rows + 2));
  const pixels = new Uint8Array(size * rows * 4);
  const p = new Vector3();
  const at = (x: number, y: number) =>
    p
      .copy(center)
      .addScaledVector(east, ((x + 0.5 - size * 0.5) * step) / body.radius)
      .addScaledVector(north, ((row + y + 0.5 - size * 0.5) * step) / body.radius)
      .normalize();
  for (let y = -1; y <= rows; y++)
    for (let x = -1; x <= size; x++)
      heights[(y + 1) * width + x + 1] = terrainHeight(body, at(x, y));
  const wooded = body.archetype === 'temperate' || body.archetype === 'oceanic';
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < size; x++) {
      const i = (y + 1) * width + x + 1;
      const h = heights[i] ?? 0;
      const l = heights[i - 1] ?? h,
        r = heights[i + 1] ?? h,
        d = heights[i - width] ?? h,
        u = heights[i + width] ?? h;
      const dx = (r - l) / (step * 2),
        dy = (u - d) / (step * 2);
      const j = (y * size + x) * 4;
      pixels[j] = Math.round(255 * clamp01(0.5 + dx * 1.6));
      pixels[j + 1] = Math.round(255 * clamp01(0.5 + dy * 1.6));
      pixels[j + 2] = Math.round(255 * clamp01(0.5 + ((4 * h - l - r - u - d) / step) * 2.6));
      if (wooded)
        pixels[j + 3] = Math.round(
          255 *
            clamp01(
              describeSurface(body, at(x, y), h, 1 - 1 / Math.sqrt(1 + dx * dx + dy * dy)).forest,
            ),
        );
    }
  return pixels;
}
