import { mantaBay, mantaDepth } from './mantaHangar';

export const promenadeY = -2;
export const galleryRoof = 6;
export const galleryX = 84;
export const galleryEdge = Array.from({ length: 42 }, (_, i) => {
  const x = galleryX + i * 8;
  return { x, z: Math.min(89 + (x - galleryX) * 1.25, mantaDepth(x, galleryRoof) - 0.65) };
});
export const rampX = 18;
export const rampZ = 0;
export const rampRun = 12;
export const galleryBays = galleryEdge
  .filter((_, i) => i >= 3 && i <= 35 && i % 4 === 3)
  .map(({ x, z }) => ({ x, z: z - 10 }));

export const galleryTrees = [
  ...galleryEdge
    .filter((_, i) => i >= 2 && i <= 35 && i % 4 === 2)
    .map((p) => ({ x: p.x, z: p.z - 5.2 })),
  ...[18, 38, 78].map((z) => ({ x: 86.25, z })),
];

// Through cars board from the pad aisle and open on the opposite side upstairs.
export const apronGate = 73.5,
  wingGate = 79.5,
  cabinHalf = 2.6,
  doorHalf = 1.65;
export const banks = [-60, 0, 60];
export const liftDwell = 8,
  liftLeg = liftDwell + 8;
export const mantaLifts = Array.from({ length: 12 }, (_, i) => {
  const side = i < 6 ? -1 : 1;
  const bank = Math.floor((i % 6) / 2);
  return {
    id: String(i + 1).padStart(2, '0'),
    side,
    z: (bank - 1) * 60 + (i % 2 ? 3.75 : -3.75) * -side,
    offset: (i % 2) * liftLeg + bank * 5 + (side === 1 ? 3 : 0) - 5,
  };
});
export type MantaLift = (typeof mantaLifts)[number];

function ease(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}
export function liftPhase(lift: MantaLift, time: number) {
  const t = time + lift.offset;
  return t - 2 * liftLeg * Math.floor(t / (2 * liftLeg));
}
export function carY(phase: number) {
  const rise = ease(((phase % liftLeg) - liftDwell) / (liftLeg - liftDwell));
  return mantaBay.deck + (promenadeY - mantaBay.deck) * (phase < liftLeg ? rise : 1 - rise);
}
export function doorOpen(phase: number, upper: boolean) {
  const t = phase - (upper ? liftLeg : 0);
  return ease(Math.min(t, liftDwell - t));
}
