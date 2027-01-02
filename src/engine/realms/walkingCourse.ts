import type { Deck, DeckFrame, Tread } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { courseIds } from './courseIds';

function tread(
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  grade = 0,
): Tread {
  return { x, z, width, depth, height, grade };
}

function block(x: number, y: number, z: number, width: number, height: number, depth: number): Box {
  return { center: new Vector3(x, y, z), half: new Vector3(width / 2, height / 2, depth / 2) };
}

// Six broad treads and two parallel ramps meet a common landing.
// A short hatch admits Pip. The taller centre door has a raised sill.
const floor = [
  tread(0, 0, 14, 18, 0),
  tread(0, -5, 14, 8, 0.45),
  ...Array.from({ length: 6 }, (_, i) => tread(0, 1.2 - 0.4 * i, 2.4, 0.4, 0.075 * (i + 1))),
  tread(3, 0.2, 2.4, 2.4, 0.225, 0.1875),
  tread(-3, -0.7, 2.4, 0.6, 0.225, 0.75),
  // Run-up lane to the right of the blue ramp. Too high for a normal step.
  tread(5.55, 2.45, 1.65, 0.55, 0.16),
  tread(0, -3.6, 2.2, 0.32, 0.505),
];
const obstacles = [
  ...[-1, 1].flatMap((s) => [
    block(s * 6.92, 1.4, 0, 0.16, 2.8, 18),
    block(0, 1.4, s * 8.92, 14, 2.8, 0.16),
    block(s * 1.5, 0.45, 0.2, 0.6, 0.9, 2.4),
    block(s * 4.4, 0.45, 0.2, 0.4, 0.9, 2.4),
    block(s * 1.28, 1.37, -3.6, 0.38, 1.84, 0.42),
    block(s * 3, 0.48, 5, 1.36, 0.96, 1.36),
  ]),
  block(0, 1.88, -3.6, 2.2, 0.82, 0.42),
  block(-3, 1.68, -3.6, 3.06, 1.22, 0.42),
  block(-4.72, 1.37, -3.6, 0.38, 1.84, 0.42),
  block(1, 1.03, -6.8, 3.2, 1.16, 1.1),
  block(3, 0.93, -6.8, 0.8, 0.96, 1.1),
];

export const walkingCourse: Deck = { id: courseIds.survey, floor, obstacles };
export const movingCourse: Deck = { id: courseIds.moving, floor, obstacles };

export const sealedChamber: Deck = {
  id: courseIds.sealed,
  floor: [tread(0, 0, 14, 18, 0)],
  obstacles: [
    ...[-1, 1].flatMap((s) => [
      block(s * 6.92, 2.1, 0, 0.16, 4.2, 18),
      block(0, 2.1, s * 8.92, 14, 4.2, 0.16),
    ]),
    block(0, 4.25, 0, 14, 0.1, 18),
    block(0, 1.35, -8.78, 3, 2.7, 0.12),
  ],
};

const up = new Vector3(0, 1, 0);
export function sampleCourseFrame(deck: Deck, time: number, out: DeckFrame) {
  const moving = deck === movingCourse || deck === sealedChamber;
  const speed = moving ? 1.6 : 0;
  const spin = deck === sealedChamber ? 0.13 : moving ? 0.26 : 0;
  out.position.set(moving ? 510 + speed * time : 0, 0, 0);
  out.orientation.setFromAxisAngle(up, spin * time);
  out.velocity.set(speed, 0, 0);
  out.angularVelocity.set(0, spin, 0);
}
