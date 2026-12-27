import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const medicalName = 'Medical & Research';
export const ward = {
  width: 12,
  height: 4.8,
  length: 12,
  bedTop: 0.73,
  scanTravel: 1.72,
  collarTravel: 1.58,
} as const;

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown medical layout');
  const research = variant === 1;
  const { width, height, length, bedTop, scanTravel, collarTravel } = ward;
  const p = kitPlan('14', medicalName, width, height, length);
  const mid = 2 - length / 2;
  const side = research ? 1 : -1;
  const scan = side * 3.48;
  const recoveryZ = research ? 0.14 : -7.68;
  p.floor.push(tread(0, 0, mid, width, length));
  p.obstacles.push(box(0, 4.52, mid, width, 0.56, length));
  p.pieces.push(
    { model: 'Deck', at: [0, 0, mid], layer: 'deck' },
    { model: 'Canopy', at: [0, 0, mid], layer: 'roof', explode: [0, 2.4, -1.3] },
    { model: 'Portal', at: [0, 0, -6], explode: [0, 1.3, -1.06] },
    {
      model: 'Scanner bed',
      at: [scan, 0, -3.86],
      solid: [2.38, 0.88, 3.39],
      solidOffset: [0, 0.44, 0],
      explode: [side * 0.25, 0.48, 0],
    },
    {
      model: 'Imager',
      at: [scan, 0, -4.72],
      drive: 'scan',
      travel: [0, 0, scanTravel],
      solid: [2.52, 2.68, 0.52],
      solidOffset: [0, 1.34, 0],
      explode: [side * 0.25, 1.7, 0.76],
    },
    {
      model: 'Control',
      at: [side * 2.15, 0, -1.95],
      solid: [0.52, 1.07, 0.46],
      solidOffset: [0, 0.535, 0],
      explode: [-side * 0.58, 0.69, 0.97],
    },
    {
      model: 'Recovery bed',
      at: [scan, 0, recoveryZ],
      solid: [1.49, 0.89, 2.78],
      solidOffset: [0, 0.445, 0],
      explode: [side * 0.77, 0.57, research ? 1.2 : -1.6],
    },
    {
      model: 'Lab bench',
      at: [-side * 3.84, 0, -7.77],
      turn: (side * Math.PI) / 2,
      solid: [1.32, 2.33, 3.36],
      solidOffset: [0, 1.165, 0],
      explode: [-side * 0.92, 0.66, -1.09],
    },
  );
  for (const s of [-1, 1]) {
    p.pieces.push({
      model: 'Lining',
      at: [s * 5.87, 0, mid],
      turn: (-s * Math.PI) / 2,
      solid: [0.36, height, length],
      solidOffset: [-s * 0.05, height / 2, 0],
      explode: [s * 2.63, 0.8, 0],
    });
    p.obstacles.push(box(s * 5.5, 2, -6, 0.43, 4, 0.34));
  }
  p.obstacles.push(box(0, 3.83, -6, 3.88, 1.05, 0.35));
  p.signs.push({
    text: research ? 'RESEARCH  /  14' : 'CLINIC  /  14',
    width: 2.56,
    at: [0, 3.69, -5.817],
  });
  p.drives.push({
    id: 'scan',
    kind: 'switch',
    label: 'Sweep imager',
    at: [side * 2.15, 0.88, -1.95],
    range: 2.72,
    seconds: 2,
    needs: ['power'],
  });
  p.anchors.push(
    {
      id: 'recovery',
      kind: 'sleep',
      label: 'Rest on recovery bed',
      at: [side * 1.92, 0, recoveryZ],
      range: 1.24,
      pose: [scan, bedTop, recoveryZ],
      yaw: 0,
      needs: ['air'],
    },
    {
      id: 'scope',
      kind: 'use',
      label: 'Inspect sample',
      at: [-side * 2.18, 0, -7.77],
      range: 1.32,
      needs: ['power', 'water'],
      result: 'Polarized view · quartz inclusions',
    },
  );
  for (const z of research ? [-3.97, -7.86] : [-3.97]) {
    const x = z < -6 ? scan : -scan;
    const drive = z < -6 ? 'vault-b' : 'vault-a';
    p.pieces.push(
      {
        model: 'Containment',
        at: [x, 0, z],
        solid: [2.17, 3.3, 2.17],
        solidOffset: [0, 1.65, 0],
        explode: [Math.sign(x) * 0.39, 0.4, 0],
      },
      {
        model: 'Collar',
        at: [x, 0.858, z],
        drive,
        travel: [0, collarTravel, 0],
        explode: [Math.sign(x) * 0.39, 3.26, 0],
      },
    );
    p.drives.push({
      id: drive,
      kind: 'switch',
      label: z < -6 ? 'Survey vault B' : 'Survey vault A',
      at: [Math.sign(x) * 1.58, 0, z],
      range: 1.72,
      seconds: 1.95,
      needs: ['power', 'air'],
    });
    p.pieces.push({ model: 'Plaque', at: [x, 0, z + 0.37], explode: [0, 1.32, 0] });
    p.obstacles.push(box(x, 3.78, z + 0.37, 2.03, 0.82, 0.22));
    p.signs.push({ text: z < -6 ? 'VAULT B' : 'VAULT A', at: [x, 3.71, z + 0.492], width: 1.83 });
  }
  return p;
}
