import type { SettlementDefinition } from './environmentTypes';

// Open rectangles in metres relative to the port latitude. Partition, don't overlap,
// so the water shader and the walking/landing queries agree even at quay seams.
export const havenChannels = [
  [-184, -162.6, -350, 194],
  [-204, -184, 119, 163],
  [-162.6, 173, 125, 270],
  [173, 213, 74, 270],
  [-740, -310, 170, 290],
  [-310, -184, 170, 194],
  [-820, -90, -811, -789],
  [90, 820, -811, -789],
] as const;
export function urbanWater(city: SettlementDefinition, x: number, z: number) {
  if (city.id !== 'pelagos-regional-2') return false;
  const dz = z - city.radius * 0.64;
  for (const [a, b, c, d] of havenChannels) if (x >= a && x < b && dz >= c && dz < d) return true;
  return false;
}
