import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const garden = {
  width: 18,
  length: 20,
  height: 7.3,
  signZ: -7,
  basin: 1.55,
  seatTop: 0.53,
  seatPitch: 0.83,
} as const;
export const gardenLayouts = ['Glasshouse plaza', 'Orbital arboretum'] as const;

function fountain(p: KitPlan, x: number, z: number, front: boolean) {
  const id = front ? 'spring' : 'cascade';
  const atX = x - Math.sign(x) * 2.35;
  p.drives.push({
    id,
    kind: 'switch',
    label: front ? 'Fountain jets' : 'Cascade jets',
    needs: ['power', 'water'],
    at: [atX, 0, z + 1.55],
    range: 1.88,
    seconds: 0.8,
  });
  p.pieces.push(
    { model: 'Fountain', at: [x, 0, z], explode: [0, 1.1, 1.9] },
    { model: 'Spray', at: [x, 0, z], drive: id, travel: [0, 0.67, 0], explode: [0, 1.77, 1.9] },
  );
  // Three overlapping chords keep the lip approachable from the diagonal paths.
  for (const [w, d] of [
    [3.1, 1.4],
    [2.5, 2.5],
    [1.4, 3.1],
  ] as const)
    p.obstacles.push(box(x, 0.35, z, w, 0.7, d));
  p.obstacles.push(box(x, 1.77, z, 1.64, 2.14, 0.36));
}

function seat(p: KitPlan, x: number, z: number, id: string) {
  p.pieces.push({
    model: 'Garden seat',
    at: [x, 0, z],
    solid: [2.81, 1.08, 0.94],
    solidOffset: [0, 0.54, 0],
    explode: [0, 0.58, 2.2],
  });
  for (const offset of [-1, 0, 1]) {
    const cx = x + offset * garden.seatPitch;
    p.anchors.push({
      id: `${id}-${offset + 2}`,
      kind: 'sit',
      label: 'Sit in garden',
      at: [cx, 0, z + 1.11],
      range: 0.88,
      pose: [cx, garden.seatTop, z + 0.118],
      yaw: Math.PI,
    });
  }
}

function tree(p: KitPlan, x: number, z: number, blossom: boolean) {
  p.pieces.push({
    model: blossom ? 'Blossom tree' : 'Citrus tree',
    at: [x, 0, z],
    turn: z * 0.47,
    explode: [Math.sign(x) * 1.5, 1.32, 0],
  });
  p.obstacles.push(
    box(x, 0.33, z, 1.89, 0.66, 1.89),
    box(x, 1.62, z, 0.55, 2, 0.55),
    box(x, 3.49, z, 2.82, 1.95, 2.82),
  );
}

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown botanical garden');
  const { width, height, length, signZ } = garden;
  const p = kitPlan('10', 'Landscaping', width, height, length);
  const mid = 2 - length / 2;
  p.floor.push(tread(0, 0, mid, width, length));
  p.pieces.push(
    { model: 'Plaza', at: [0, 0, mid], layer: 'deck', explode: [0, -0.8, 0] },
    { model: 'Glasshouse', at: [0, 0, mid], layer: 'roof', explode: [0, 4.2, -2.8] },
    { model: 'Arcade', at: [0, 0, signZ], explode: [0, 1.64, 0] },
  );
  p.signs.push(
    {
      text: variant ? 'Orbital arboretum' : 'Botanical court',
      at: [0, 3.83, signZ + 0.121],
      width: 3.71,
    },
    { text: 'Fountain plaza', at: [0, 3.83, signZ - 0.121], turn: Math.PI, width: 3.71 },
  );
  p.obstacles.push(box(0, 6.99, mid, width, 0.62, length), box(0, 3.83, signZ, 3.88, 0.84, 0.24));
  for (const side of [-1, 1]) {
    p.obstacles.push(
      box(side * 8.86, 1.66, mid, 0.28, 3.32, length),
      box(side * 8.35, 3.87, mid, 1.3, 1.34, length),
      box(side * 7.08, 5.08, mid, 1.53, 1.2, length),
      box(side * 5.56, 6.08, mid, 1.6, 1.2, length),
    );
    p.pieces.push({
      model: 'Orchid bed',
      at: [side * 7.92, 0, mid],
      turn: side > 0 ? 0 : Math.PI,
      solid: [1.43, 0.97, 17.92],
      solidOffset: [0, 0.485, 0],
      explode: [side * 3, 0.32, 0],
    });
  }
  const hand = variant === 1 ? -1 : 1;
  fountain(p, hand * 3.71, -3.45, true);
  seat(p, -hand * 3.83, -3.29, 'plaza');
  tree(p, -hand * 3.83, -4.99, true);
  tree(p, hand * 4.32, -8.93, variant === 1);
  tree(p, -hand * 4.32, -8.93, false);
  if (variant === 1) fountain(p, 3.71, -14.25, false);
  else tree(p, -4.28, -14.72, true);
  seat(p, hand * 3.92, -13.1, 'grove');
  tree(p, hand * 3.92, -14.8, false);
  return p;
}
