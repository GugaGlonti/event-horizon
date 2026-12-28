import type { LandingGuide } from '@/engine/stations/stationTypes';

export const guidanceParts = {
  marks: 'Landing marks',
  approach: 'Approach lights',
  number: 'Pad number',
  signal: 'Occupancy signal',
} as const;

export type Stripe = (x: number, z: number, width: number, depth: number, yaw?: number) => void;

export function landingPaint(
  guide: Omit<LandingGuide, 'portId'>,
  paint: Stripe,
  approach: Stripe,
  signal: Stripe,
  number: Stripe = paint,
) {
  for (const side of [-1, 1]) {
    if (guide.marks)
      for (const end of [-1, 1]) {
        paint(side * 4.3, end * 5.2, 1.4, 0.12);
        paint(side * 4.94, end * 4.55, 0.12, 1.18);
      }
    if (guide.approach)
      for (const z of [6.4, 7.3]) approach(side * 0.68, z, 1.64, 0.2, -side * 0.51);
  }
  if (guide.number) {
    const digits = String(guide.number);
    const segments = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
    for (const [i, digit] of [...digits].entries()) {
      const mask = segments[Number(digit)] ?? 0;
      const x = (i - (digits.length - 1) / 2) * 1.3;
      for (const [bit, dz] of [
        [1, -1],
        [64, 0],
        [8, 1],
      ] as const)
        if (mask & bit) number(x, -6.8 + dz, 0.94, 0.14);
      for (const [bit, dx, dz] of [
        [2, 1, -1],
        [4, 1, 1],
        [16, -1, 1],
        [32, -1, -1],
      ] as const)
        if (mask & bit) number(x + dx * 0.46, -6.8 + dz * 0.5, 0.14, 0.84);
    }
  }
  if (guide.signal) for (const side of [-1, 1]) signal(side * 5.5, 0, 0.18, 2.4);
}
