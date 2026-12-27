import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const bridgeWidth = 6.4;
const rail = bridgeWidth / 2 - 0.15;
const tower = 5.2;

/** A pair of terminal pavilions share a suspended public deck. */
export function plan(variant = 0): KitPlan {
  const sheltered = variant === 1;
  const length = sheltered ? 16 : 20;
  const centre = 2 - length / 2;
  const p = kitPlan('09', 'Exterior Architecture', 14.6, 12, length);
  p.endProfile = { width: bridgeWidth, height: 4 };
  p.floor.push(tread(0, 0, centre, bridgeWidth, length));
  p.pieces.push({ model: 'Bridge', at: [0, 0, centre], layer: 'deck' });

  for (const s of [-1, 1]) {
    const turn = s === 1 ? 0 : Math.PI;
    const end = centre + s * (length / 2 - 2);
    const mast = sheltered ? centre : centre + s * 4;
    p.pieces.push(
      {
        model: 'Parapet',
        at: [s * rail, 0, centre],
        solid: [0.26, 1.24, length - 8],
        solidOffset: [0, 0.62, 0],
        explode: [s * 1.8, 0.48, 0],
      },
      {
        model: 'Tower',
        at: [s * tower, 0, mast],
        turn,
        explode: [s * 4.7, 0, s * 1.6],
        solid: [2.4, 10.2, 2.4],
        solidOffset: [0, 5.1, 0],
      },
      {
        model: 'Pier',
        at: [0, 0, end],
        explode: [0, -2.35, s * 0.8],
      },
      {
        model: 'Facade',
        at: [0, 0, end],
        turn,
        explode: [0, 0.9, s * 2.4],
      },
    );
    // The arch faces the span. Its posts and the two glazed walls define the opening.
    const arch = end - s * 1.79;
    for (const side of [-1, 1]) {
      p.obstacles.push(
        box(side * 3.03, 1.85, end, 0.34, 3.7, 4),
        box(side * 2.92, 1.63, arch, 0.56, 3.26, 0.4),
      );
    }
    p.obstacles.push(box(0, 3.47, arch, 5.28, 0.42, 0.4));
    // The short crossing has a continuous weather roof, carried by a central pair of masts.
    for (const z of sheltered ? [end, end - 4 * s] : [end]) {
      p.pieces.push({
        model: 'Canopy',
        at: [0, 3.64, z],
        turn,
        layer: 'roof',
        solid: [7.32, 0.56, 4],
        solidOffset: [0, 0.12, 0],
        explode: [0, 3.2, s * (z === end ? 2.4 : 0.5)],
      });
    }
  }
  return p;
}
