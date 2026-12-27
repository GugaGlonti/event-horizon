import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const workshopName = 'Workshops & Machinery';
export const workshop = {
  width: 12,
  height: 5.4,
  length: 12,
  bayX: 3.58,
  bayZ: -5.5,
  rise: 1.04,
  benchWidth: 3.16,
  benchDepth: 1.23,
} as const;

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown workshop layout');
  const { width, height, length, bayX, bayZ, rise, benchWidth, benchDepth } = workshop;
  const p = kitPlan('07', workshopName, width, height, length);
  const mid = 2 - length / 2;
  p.floor.push(tread(0, 0, mid, width, length));
  p.pieces.push(
    { model: 'Apron', at: [0, 0, mid], layer: 'deck' },
    { model: 'Gantry', at: [0, 0, mid], layer: 'roof', explode: [0, 3, -0.6] },
  );
  p.obstacles.push(box(0, height - 0.32, mid, width, 0.64, length));
  for (const z of [-2, -6]) p.pieces.push({ model: 'Rib', at: [0, 0, z], explode: [0, 1.35, 0] });
  for (const side of [-1, 1]) {
    const turn = (-side * Math.PI) / 2;
    p.pieces.push({
      model: 'Clerestory',
      at: [side * 5.86, 0, mid],
      turn,
      explode: [side * 2.7, 0.45, 0],
      solid: [0.36, height, length],
      solidOffset: [-side * 0.04, height / 2, 0],
    });
    for (const z of [-2, -6]) p.obstacles.push(box(side * 5.61, 2.4, z, 0.38, 4.8, 0.34));
    const repair = side < 0 || variant === 1;
    const benches = repair ? [-0.35] : [-0.35, -4.55, -8.05];
    for (const z of benches) {
      const manifold = side > 0 && z === benches.at(-1);
      const top = manifold ? 2.78 : 2.16;
      p.pieces.push({
        model: manifold ? 'Manifold' : 'Workstation',
        at: [side * 4.65, 0, z],
        turn,
        solid: [benchDepth, top, benchWidth],
        solidOffset: [0, top / 2, 0],
        explode: [side * 0.9, 0.4, z > -2 ? 2 : 0],
      });
    }
    if (!repair) continue;

    const x = side * bayX;
    const drive = side < 0 ? 'port' : 'starboard';
    const panel = side * 2.22;
    p.drives.push({
      kind: 'switch',
      label: side < 0 ? 'Port engine hoist' : 'Starboard engine hoist',
      id: drive,
      at: [panel, 0.82, -2.36],
      range: 2.5,
      seconds: 1.7,
    });
    // A fixed platen guards the full travel of the telescoping hydraulic jacks.
    p.pieces.push(
      {
        model: 'Cradle',
        at: [x, 0, bayZ],
        solid: [2.64, 0.57, 3.54],
        solidOffset: [0, 0.285, 0],
        explode: [0, 0.48, 0],
      },
      {
        model: 'Pistons',
        at: [x, 0, bayZ],
        drive,
        travel: [0, rise / 2, 0],
        explode: [0, 1.02, 0],
      },
      {
        model: 'Turbine',
        at: [x, 0.57, bayZ],
        drive,
        travel: [0, rise, 0],
        solid: [2.44, 2.36, 3.18],
        solidOffset: [0, 1.18, 0],
        explode: [0, 2.05, 1],
      },
      {
        model: 'Manipulator',
        at: [x, 0, bayZ - 2.37],
        solid: [1.36, 4.36, 1.2],
        solidOffset: [0, 2.18, 0],
        explode: [0, 0.55, -1.7],
      },
      {
        model: 'Pendant',
        at: [panel, 0, -2.36],
        solid: [0.5, 1.13, 0.45],
        solidOffset: [0, 0.565, 0],
        explode: [-side * 0.6, 0.5, 0.75],
      },
    );
    p.obstacles.push(box(x, 4.15, bayZ - 0.95, 1.46, 0.38, 2.12));
    for (const s of [-1, 1]) p.obstacles.push(box(x + s * 1.24, 1.1, bayZ, 0.19, 2.2, 2.4));
  }
  return p;
}
