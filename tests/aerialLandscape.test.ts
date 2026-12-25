import { describe, expect, it } from 'vitest';
import {
  bakeCoastalDepth,
  COASTAL_DEPTH_SIZE,
  coastalDepthFrame,
  containsCoast,
} from '@/engine/planetary/coastalDepth';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { sceneryCellAt } from '@/engine/planetary/sceneryCells';
import { describeSurface } from '@/engine/planetary/surfaceDescription';
import { terrainHeight } from '@/engine/planetary/terrain';
import { SYSTEMS } from '@/engine/world/systems';
import {
  aerialWeight,
  bakeRegionalSurface,
  regionalSpan,
} from '@/features/planets/rendering/regionalSurface';

const bodies = SYSTEMS.flatMap((system) => system.bodies);
const coast = bodies.find((body) => body.id === 'elysium');
if (!coast) throw new Error('Elysium fixture missing');

describe('aerial landscapes', () => {
  it('leaves landing and distant survey views unchanged and fades out sooner on moons', () => {
    expect(aerialWeight(200, coast.radius)).toBe(0);
    expect(aerialWeight(500, coast.radius)).toBeGreaterThan(0);
    expect(aerialWeight(500, coast.radius)).toBeLessThan(1);
    for (const altitude of [1100, 2500, 10000, 55000])
      expect(aerialWeight(altitude, coast.radius)).toBe(1);
    expect(aerialWeight(95000, coast.radius)).toBe(0);
    expect(aerialWeight(31500, 31500)).toBe(0);
  });
  it('holds both map scales through small reversals', () => {
    const inner = regionalSpan('relief', 2500, 0);
    const mid = regionalSpan('relief', 12000, inner);
    const outer = regionalSpan('relief', 55000, mid);
    expect(inner).toBeLessThan(mid);
    expect(mid).toBeLessThan(outer);
    for (const [altitude, a, b] of [
      [6400, inner, mid],
      [25000, mid, outer],
    ] as const) {
      expect(regionalSpan('relief', altitude, a)).toBe(a);
      expect(regionalSpan('relief', altitude, b)).toBe(b);
    }
    expect(regionalSpan('relief', 2500, outer)).toBe(inner);
    const near = regionalSpan('coastal-depth', 600, 0);
    const wide = regionalSpan('coastal-depth', 9000, near);
    expect(wide).toBeGreaterThan(near);
    expect(regionalSpan('coastal-depth', 3600, wide)).toBe(wide);
    expect(regionalSpan('coastal-depth', 3600, near)).toBe(near);
  });
  it('keeps the Thalassa barrier islands in the wide depth field even over open water', () => {
    const body = bodies.find((b) => b.id === 'thalassa');
    if (!body) throw new Error('Thalassa missing');
    const tile = sceneryCellAt(body.radius, surfaceDirection(0.31, -0.7), true);
    const span = regionalSpan('coastal-depth', 5000, 0);
    expect(containsCoast(body, tile, span)).toBe(true);
    const bytes = bakeCoastalDepth(body, tile, 80, 16, span);
    const high = bytes.filter((_, i) => i % 2 === 0);
    expect(high.some((b) => b < 128)).toBe(true);
    expect(high.some((b) => b > 128)).toBe(true);
  });
  it.each(['elysium', 'boreal', 'lyra'])('has no row seams when %s changes workers', (id) => {
    const body = bodies.find((b) => b.id === id);
    if (!body) throw new Error('Missing fixture');
    const tile = sceneryCellAt(body.radius, surfaceDirection(1.569, 0.23), true);
    const combined = bakeRegionalSurface(body, tile, 65536, 60, 8);
    const second = bakeRegionalSurface(structuredClone(body), tile, 65536, 64, 4);
    expect(combined.subarray(second.length)).toEqual(second);
  });
  it('relights the same woodland and slopes used by terrain at the coast', () => {
    const tile = sceneryCellAt(coast.radius, surfaceDirection(-0.015, 2.46), true);
    const { center, east, north } = coastalDepthFrame(coast.radius, tile);
    const span = regionalSpan('relief', 2500, 0);
    const step = span / COASTAL_DEPTH_SIZE;
    const row = 64;
    const image = bakeRegionalSurface(coast, tile, span, row, 1);
    let peak = 0;
    for (let col = 0; col < COASTAL_DEPTH_SIZE; col += 2) {
      const sample = (x: number, y: number) =>
        center
          .clone()
          .addScaledVector(east, ((col + x + 0.5 - COASTAL_DEPTH_SIZE / 2) * step) / coast.radius)
          .addScaledVector(north, ((row + y + 0.5 - COASTAL_DEPTH_SIZE / 2) * step) / coast.radius)
          .normalize();
      const h = (x: number, y: number) => terrainHeight(coast, sample(x, y));
      const dx = (h(1, 0) - h(-1, 0)) / (2 * step);
      const dy = (h(0, 1) - h(0, -1)) / (2 * step);
      const forest = describeSurface(
        coast,
        sample(0, 0),
        h(0, 0),
        1 - 1 / Math.hypot(1, dx, dy),
      ).forest;
      peak = Math.max(peak, forest);
      const decoded = (channel: number) => (image[col * 4 + channel] ?? 0) / 255;
      expect(Math.abs(decoded(3) - forest)).toBeLessThan(0.002);
      expect(Math.abs((decoded(0) - 0.5) / 1.6 - dx)).toBeLessThan(0.0013);
      expect(Math.abs((decoded(1) - 0.5) / 1.6 - dy)).toBeLessThan(0.0013);
    }
    expect(peak).toBeGreaterThan(0.3);
  });
});
