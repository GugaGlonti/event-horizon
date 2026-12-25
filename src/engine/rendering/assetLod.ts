import { smoothLod } from './renderLod';

const thresholds = [
  [31, 65],
  [8, 24],
  [2, 6],
  [0.5, 2],
] as const;

/** The comparison values partition one screen-door mask without gaps or overlaps. */
export function assetLodCuts(pixels: number, tiers: number, cuts: Float32Array) {
  cuts[0] = 0;
  for (let tier = 1; tier < tiers; tier++) {
    const threshold = thresholds[tier - 1];
    if (threshold) cuts[tier] = smoothLod(threshold[0], threshold[1], pixels);
  }
  cuts[tiers] = 1;
}
