import type { SceneryKind } from '@/engine/planetary/scenery';

export const emptySceneryStats = () => ({
  wanted: 0,
  pending: 0,
  cache: 0,
  missing: 0,
  generationMs: 0,
  latencyMs: 0,
  batchMs: 0,
  visibleBatches: 0,
  local: 0,
  regional: 0,
  crowns: 0,
  dropped: 0,
  triangles: 0,
  models: 0,
  modelFailures: 0,
  byKind: {} as Partial<Record<SceneryKind, number>>,
});

export const PLANET_VISUAL_BYTES = 32 * 1024 * 1024;
export const visualMetrics = {
  bytes: 0,
  peakBytes: 0,
  scenery: emptySceneryStats(),
  sceneryCells: 0,
  sceneryInstances: 0,
  cityBlocks: 0,
  workerFailures: 0,
  cloudSteps: 0,
  cloudPixels: 0,
  coastalMaps: 0,
  terrainBrushBytes: 0,
  terrainBrushFormat: 0,
};
/** Incremental GPU allocation estimate, including texture mipmaps; releases are idempotent. */
export function reserveVisualBytes(bytes: number): (() => void) | null {
  if (visualMetrics.bytes + bytes > PLANET_VISUAL_BYTES) return null;
  visualMetrics.bytes += bytes;
  visualMetrics.peakBytes = Math.max(visualMetrics.bytes, visualMetrics.peakBytes);
  let released = false;
  return () => {
    if (!released) {
      released = true;
      visualMetrics.bytes -= bytes;
    }
  };
}
