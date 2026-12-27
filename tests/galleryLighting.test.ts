import { describe, expect, it } from 'vitest';
import { ReflectionCadence } from '@/features/structures/floorReflection';
import { plateFinish } from '@/features/structures/plateFinish';

describe('passenger gallery lighting budget', () => {
  it('captures on first use and spends fewer passes when the camera is at rest', () => {
    for (const rate of [30, 60, 120]) {
      const cadence = new ReflectionCadence();
      const tick = (moving: boolean) => cadence.due(1 / rate, moving, false);
      expect(tick(false)).toBe(true);
      const still = Array.from({ length: rate }, () => tick(false)).filter(Boolean).length;
      const moving = Array.from({ length: rate }, () => tick(true)).filter(Boolean).length;
      expect(still).toBeGreaterThanOrEqual(3);
      expect(still).toBeLessThanOrEqual(4);
      expect(moving).toBeGreaterThan(still);
      expect(moving).toBeLessThanOrEqual(Math.min(30, rate / 2));
    }
  });
  it('allows an immediate refresh for a changing gate or viewport', () => {
    const cadence = new ReflectionCadence();
    expect(cadence.due(0, false, false)).toBe(true);
    expect(cadence.due(0, false, false)).toBe(false);
    expect(cadence.due(0, false, true)).toBe(true);
    expect(cadence.due(0.016, true, false)).toBe(false);
  });
  it('keeps the brush pattern stable across lab resets and provides filtered minification', () => {
    const first = plateFinish(),
      second = plateFinish();
    try {
      const a = first.image.data,
        b = second.image.data;
      if (!a || !b) throw new Error('Empty plate finish');
      expect(a.byteLength).toBe(256 * 256 * 4);
      expect(first.generateMipmaps).toBe(true);
      expect(a.every((byte, i) => byte === b[i])).toBe(true);
    } finally {
      first.dispose();
      second.dispose();
    }
  });
});
