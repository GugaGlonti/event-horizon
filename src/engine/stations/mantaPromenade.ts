import { ElevatorSchedule } from './elevator';
import { mantaBay, mantaDepth, mantaProfile } from './mantaHangar';
import { liftDwell, liftLeg, type MantaLift } from './mantaLiftLayout';
import { mantaSpan } from './solara';

export { banks, liftLeg, mantaLifts } from './mantaLiftLayout';

export const promenadeY = -2;
export const galleryRoof = 6;
export const galleryX = 84;
// The last eight metres turn around the tip. Use the same taper on the
// glass and both hull skins, keeping a single broad pane across the end.
export const galleryTurn = mantaSpan - 8;
const turnHeight = mantaProfile(galleryTurn).height;
export function galleryTaper(span: number) {
  return span <= galleryTurn ? 1 : mantaProfile(span).height / turnHeight;
}
const sidePanes = Array.from({ length: 1 + (galleryTurn - galleryX) / 8 }, (_, i) => {
  const x = galleryX + i * 8;
  return { x, z: Math.min(89 + (x - galleryX) * 1.25, mantaDepth(x, galleryRoof) - 0.65) };
});
function tipPane(setback: number) {
  const x = mantaSpan - setback;
  return { x, z: (mantaDepth(galleryTurn, galleryRoof) - 0.65) * galleryTaper(x) };
}
export const galleryTip = { x: mantaSpan - 0.65, z: 2.15 };
export const galleryEdge = [...sidePanes, tipPane(4.5), tipPane(1.9), galleryTip];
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

export const mantaSchedule = new ElevatorSchedule(
  mantaBay.deck,
  promenadeY,
  liftDwell,
  liftLeg - liftDwell,
);

export function liftPhase(lift: MantaLift, time: number) {
  return mantaSchedule.phase(time + lift.offset);
}
export function carY(phase: number) {
  return mantaSchedule.height(phase);
}
export function doorOpen(phase: number, upper: boolean) {
  return mantaSchedule.door(phase, upper);
}
