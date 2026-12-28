import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';
import { addElevator } from '../elevator';

export const depot = {
  id: '13',
  name: 'Cargo & Logistics',
  width: 18,
  height: 7.2,
  length: 20,
  rise: 2.8,
  liftX: 4.5,
  liftZ: -5,
  liftWidth: 3.6,
  liftDepth: 4,
  beltX: -4.2,
  freightX: -6.9,
  beltWidth: 2.2,
  rackZ: [-2, -6, -10, -14],
} as const;

export const cargoLayouts = ['Dispatch warehouse', 'Cold storage'] as const;

export const cargoLift = {
  id: 'lift',
  label: 'Cargo lift',
  range: 2.85,
  seconds: 2.35,
  platform: { width: depot.liftWidth, depth: depot.liftDepth, rise: depot.rise },
};

export function addCargoLift(p: KitPlan, x: number, z: number) {
  const { width, depth } = cargoLift.platform;
  addElevator(
    p,
    { ...cargoLift, platform: { ...cargoLift.platform }, at: [x, 0, z] },
    { model: 'Lift', explode: [1, 1.2, 4] },
  );
  p.pieces.push({ model: 'Shaft', at: [x, 0, z], explode: [2, 1.3, 1.4] });
  p.signs.push({ text: cargoLift.label, at: [x, 5.2, z + depth / 2 + 0.21], width: 2.65 });
  p.obstacles.push(
    box(x, 5.2, z + depth / 2, 3, 0.72, 0.39),
    box(x, 5.75, z + 1.886, 3.93, 0.22, 0.29),
    box(x, 5.75, z - 1.886, 3.93, 0.22, 0.29),
    box(x, 1.23, z - depth / 2 - 0.06, width, 2.46, 0.12),
  );
  for (const s of [-1, 1])
    p.obstacles.push(
      box(x + s * 1.86, 2.9, z, 0.18, 5.8, depth),
      box(x + s * 1.737, 1.377, z + 2.1, 0.23, 0.6, 0.23),
    );
}

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown cargo layout');
  const cold = variant === 1;
  const {
    id,
    name,
    width,
    height,
    length,
    rise,
    liftX,
    liftZ,
    liftWidth,
    liftDepth,
    beltX,
    freightX,
    beltWidth,
  } = depot;
  const p = kitPlan(id, name, width, height, length);
  const depth = cold ? 8 : 12;
  const beltZ = -2 - depth / 2;
  const stroke = depth - 2.6;
  const speed = cold ? 1.35 : 2;
  // A dedicated cutout leaves the entire shaft to the live platform.
  p.floor.push(
    tread(0, 0, -0.5, width, 5),
    tread(0, 0, -12.5, width, 11),
    tread(-3.15, 0, liftZ, 11.7, liftDepth),
    tread(7.65, 0, liftZ, 2.7, liftDepth),
    tread(liftX, rise, -11, liftWidth, 8),
  );
  p.drives.push({
    id: 'freight',
    kind: 'switch',
    label: cold ? 'Transfer cold crate' : 'Dispatch pallet',
    needs: cold ? ['power', 'air'] : ['power'],
    at: [-1.6, 0, -1],
    range: 1.9,
    seconds: stroke / speed,
  });
  addCargoLift(p, liftX, liftZ);
  p.anchors.push(
    {
      id: 'manifest',
      kind: 'use',
      label: 'Read manifest',
      at: [1.58, 0, -1],
      range: 1.38,
      needs: ['power'],
      result: cold ? 'Cold chain verified · Bay 13' : 'Pallet cleared · Bay 13',
    },
    {
      id: 'seal',
      kind: 'use',
      label: 'Seal container',
      at: [liftX, rise, -12],
      range: 1.4,
      needs: ['power', 'air'],
      result: 'Pneumatic seal engaged',
    },
  );
  p.belts.push({ at: [beltX, 0, beltZ], width: beltWidth, depth, speed });
  p.signs.push(
    { text: cold ? 'Cold storage 13' : 'Dispatch 13', at: [0, 3.8, -7.77], width: 3.55 },
    { text: 'Conveyor', at: [beltX, 3.05, -1.81], width: 2.65 },
    { text: 'Manifest', at: [2.68, 1.9, -0.812], width: 1.58 },
  );
  p.pieces.push(
    { model: 'Apron', at: [0, 0, -8], layer: 'deck', explode: [0, 0, 2] },
    { model: 'Warehouse', at: [0, 0, -8], explode: [0, 4.1, -2] },
    { model: 'Canopy', at: [0, 0, -8], layer: 'roof', explode: [0, 7, -4] },
    { model: 'Racks', at: [7.55, 0, -8], explode: [4, 0, -1] },
    { model: 'Conveyor', at: [beltX, 0, beltZ], explode: [-2, 1.4, 1.5] },
    {
      model: 'Container',
      at: [freightX, 0.52, -3.3],
      solid: [1.9, 1.68, 2.18],
      solidOffset: [0, 0.84, 0],
      drive: 'freight',
      travel: [0, 0, -stroke],
      explode: [-3, 3, 2],
    },
    { model: 'Loading dock', at: [liftX, rise, -11], layer: 'deck', explode: [2, 1, -3] },
    {
      model: 'Container',
      at: [liftX, rise, -13.7],
      solid: [1.9, 1.68, 2.18],
      solidOffset: [0, 0.84, 0],
      explode: [2, 3.6, -3],
    },
    { model: 'Controls', at: [0, 0, -1], explode: [0, 0.6, 3.6] },
  );
  if (cold) {
    p.pieces.push({
      model: 'Cooler',
      at: [-5.55, 0, -13.6],
      solid: [5.05, 3.64, 4.2],
      solidOffset: [0, 1.82, 0],
      explode: [-3, 1, -3],
    });
    p.signs.push({ text: 'Chiller bank', at: [-5.55, 2.86, -11.47], width: 3.18 });
  } else {
    // Outbound stack beyond the flat discharge landing, clear of the route.
    for (const y of [0, 1.68])
      p.pieces.push({
        model: 'Container',
        at: [-3.28, y, -16.49],
        solid: [1.9, 1.68, 2.18],
        solidOffset: [0, 0.84, 0],
        explode: [-2, y * 0.5, -2],
      });
  }
  // Keep the conveyor landings clear of cross traffic. The raised parcel line
  // carries an actual solid crate beside the flat powered walking surface.
  p.obstacles.push(
    box(0, 6.97, -8, width, 0.46, length),
    box(0, 3.81, -8, 3.88, 0.94, 0.44),
    box(7.55, 2.89, -8, 2.32, 5.78, 16.19),
    box(freightX, 0.28, beltZ, 2.42, 0.56, depth),
    box(beltX, 3.05, -2, 2.98, 0.72, 0.36),
    box(liftX, rise - 0.17, -11, liftWidth, 0.34, 8),
    box(liftX, rise + 0.56, -14.94, liftWidth, 1.12, 0.12),
    box(2.68, 1.05, -1, 1.65, 2.1, 0.48),
    box(-2.51, 0.7, -1, 0.78, 1.4, 0.76),
  );
  for (const s of [-1, 1]) {
    p.obstacles.push(
      box(s * 8.83, height / 2, -8, 0.34, height, length),
      box(beltX + s * 1.32, 1.65, -2, 0.11, 2.35, 0.11),
      box(beltX + s * 1.24, 0.285, beltZ, 0.25, 0.57, depth),
      box(liftX + s * 1.73, 1.25, -14.85, 0.137, 2.5, 0.18),
      box(liftX + s * 1.73, rise + 0.56, -11, 0.14, 1.12, 8),
    );
  }
  return p;
}
