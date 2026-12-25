import type { SceneryKind } from '@/engine/planetary/scenery';
import { range } from '@/engine/planetary/surfaceNoise';

interface SceneryFamily {
  local: number;
  regional: number;
  pixels: number;
  wind: number;
  decorative?: boolean;
  followsSlope?: boolean;
}

// Two regional batches share each capacity. Total allocation, including shade
// decals, stays within the scene's existing 4,096-instance budget.
export const SCENERY_FAMILIES: Record<SceneryKind, SceneryFamily> = {
  broadleaf: { local: 210, regional: 440, pixels: 1.1, wind: 0.023 },
  conifer: { local: 170, regional: 380, pixels: 1.1, wind: 0.018 },
  rock: { local: 144, regional: 190, pixels: 1.8, wind: 0, followsSlope: true },
  crystal: { local: 124, regional: 78, pixels: 1.5, wind: 0, followsSlope: true },
  succulent: { local: 80, regional: 32, pixels: 2, wind: 0 },
  shrub: { local: 180, regional: 0, pixels: 3.8, wind: 0.035 },
  deadwood: { local: 68, regional: 0, pixels: 3.6, wind: 0, followsSlope: true },
  fungi: { local: 128, regional: 0, pixels: 4, wind: 0.022, decorative: true },
  tuft: { local: 460, regional: 0, pixels: 8, wind: 0.09, decorative: true },
  flowers: { local: 236, regional: 0, pixels: 7, wind: 0.057, decorative: true },
};

export function sceneryCoverage(
  kind: SceneryKind,
  width: number,
  height: number,
  distance: number,
  projectedScale: number,
  groundDistance: number,
  detailRange: number,
  weights = { detail: 0, regional: 0, upgrade: 0 },
) {
  const { pixels } = SCENERY_FAMILIES[kind];
  const projected = (Math.max(width * 0.68, height) * projectedScale) / Math.max(distance, 1);
  const visible = range(pixels, pixels * 2.45, projected);
  weights.detail = visible * (1 - range(detailRange * 0.62, detailRange, groundDistance));
  weights.regional = visible * (1 - range(2320, 4210, groundDistance));
  weights.upgrade =
    range(18, 54, projected) * (1 - range(detailRange * 0.3, detailRange * 0.66, distance));
  return weights;
}
