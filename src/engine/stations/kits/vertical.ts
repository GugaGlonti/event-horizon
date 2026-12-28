import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';
import { addElevator } from '../elevator';

export const rise = 3.2,
  lane = 3.2,
  span = 10,
  grade = rise / span;
export const liftX = lane,
  liftZ = -3 - lane / 2,
  bridgeLength = span - lane;
export const galleryWidth = 14.4,
  galleryHeight = 7.2;
export const variants = ['Grand staircase', 'Central ramp', 'Express lift'] as const;

export const verticalLift = {
  id: 'car',
  label: 'Panorama lift',
  range: 2.65,
  seconds: 2.4,
  platform: { width: lane, depth: lane, rise },
};

export function addVerticalLift(p: KitPlan, x: number, z: number) {
  p.pieces.push({ model: 'Shaft', at: [x, 0, z], explode: [4, 0, 1] });
  addElevator(
    p,
    { ...verticalLift, platform: { ...verticalLift.platform }, at: [x, 0, z] },
    {
      model: 'Lift',
      solid: [2.98, 0.242, 2.966],
      solidOffset: [0, 2.526, 0],
      explode: [2, 1.2, 4],
    },
  );
  const back = z - lane / 2 - 0.07;
  p.obstacles.push(
    box(x, 1.45, back, lane, 2.9, 0.13),
    box(x, 4.74, z + lane / 2 + 0.14, lane, 4.14, 0.3),
    box(x, rise + 2.945, back - 0.07, lane, 0.51, 0.3),
  );
  for (const s of [-1, 1])
    p.obstacles.push(box(x + s * (lane / 2 - 0.075), 3.4, z, 0.404, 6.8, lane));
}

export function plan(variant = 0): KitPlan {
  if (!variants[variant]) throw new RangeError('Unknown vertical access layout');
  const p = kitPlan('04', 'Vertical Access', galleryWidth, galleryHeight, 20, rise);
  const stair = variant === 1 ? -lane : 0;
  const ramp = -lane - stair;
  if (variant === 2) p.spawn = [liftX, 0, liftZ];
  // Three parallel routes between the entry apron and the upper balcony.
  // Only the two perimeter aisles continue underneath the raised level.
  p.floor.push(
    tread(0, 0, -0.5, p.width, 5),
    tread(stair, rise / 2, -8, lane, span, grade),
    tread(ramp, rise / 2, -8, lane, span, grade),
    tread(liftX, rise, -13 + bridgeLength / 2, lane, bridgeLength),
    tread(0, rise, -15.5, p.width, 5),
    tread(0, 0, -15.5, p.width, 5),
    tread(liftX, 0, -13 + bridgeLength / 2, lane, bridgeLength),
  );
  for (const s of [-1, 1]) {
    p.floor.push(tread(6 * s, 0, -8, 2.4, span));
    p.obstacles.push(
      box(s * 6.99, 3.6, -8, 0.42, 7.2, 20),
      box(s * 6, rise + 0.53, -13, 2.4, 1.06, 0.12),
    );
  }
  p.pieces.push(
    { model: 'Atrium', at: [0, 0, -8], layer: 'deck', explode: [0, 0, 2.4] },
    { model: 'Stairs', at: [stair, 0, -8], explode: [stair === 0 ? 0 : -2.3, 1, 3.9] },
    { model: 'Ramp', at: [ramp, 0, -8], explode: [ramp === 0 ? 0 : -2.3, 1, 2.2] },
    { model: 'Mezzanine', at: [0, rise, -15.5], layer: 'deck', explode: [0, 1, -2] },
    {
      model: 'Skywalk',
      at: [liftX, rise, -13 + bridgeLength / 2],
      layer: 'deck',
      explode: [2.6, 0.6, -1],
    },
    { model: 'Glazing', at: [0, 0, -8], explode: [4, 0, 0] },
    { model: 'Glazing', at: [0, 0, -8], turn: Math.PI, explode: [-3, 0, -2] },
    { model: 'Crown', at: [0, rise, -12.94], explode: [0, 1.3, -1] },
    { model: 'Canopy', at: [0, 0, -8], layer: 'roof', explode: [0, 3, -5] },
  );
  addVerticalLift(p, liftX, liftZ);

  // The mezzanine has a solid soffit for low-level jump and camera sweeps.
  p.obstacles.push(
    box(0, rise - 0.18, -15.5, p.width, 0.26, 5),
    box(liftX, rise - 0.18, -13 + bridgeLength / 2, lane, 0.26, bridgeLength),
    box(0, rise / 2, -17.9, p.width, rise, 0.2),
    box(-1.6, rise / 2, -12.94, 6.4, rise - 0.1, 0.12),
    box(0, 6.92, -8, p.width, 0.56, 20),
    box(0, rise + 3.03, -12.94, lane, 0.46, 0.22),
  );
  for (const s of [-1, 1]) {
    const x = liftX + (s * lane) / 2;
    p.obstacles.push(
      box(1.47 * s, rise + 1.4, -12.94, 0.271, 2.8, 0.22),
      box(x, rise + 0.53, -13 + bridgeLength / 2, 0.14, 1.06, bridgeLength),
    );
  }
  // Segment the inclined guards so the camera can see over each rail.
  for (let i = 0; i < 10; i++) {
    const height = 1.05 + grade * (i + 1);
    for (const x of [-4.8, -1.6, 1.6]) {
      if (x === 1.6 && i < 3) continue;
      p.obstacles.push(box(x, height / 2, -3.5 - i, 0.15, height, 1));
    }
  }
  return p;
}
