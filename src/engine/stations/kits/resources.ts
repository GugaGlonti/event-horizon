import { box } from '@/engine/characters/boardingLayout';
import type { Mass } from '@/engine/stations/destination';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const resourceName = 'Agriculture & Resource Extraction';
export const resourceBlock = {
  width: 16,
  length: 24,
  height: 10.4,
  row: 4.7,
  pipe: 7.54,
  sprayStroke: 4.27,
  drillStroke: 2.24,
} as const;
const stations = {
  Hydroponics: { w: 4.28, h: 3.85, d: 6.16 },
  'Grain silos': { w: 4.22, h: 7.46, d: 4.38 },
  Derrick: { w: 4.26, h: 10.4, d: 5.66 },
  Excavator: { w: 4.49, h: 4.9, d: 6.12 },
  'Ore mill': { w: 4.39, h: 4.47, d: 5.89 },
  Refinery: { w: 4.33, h: 8.09, d: 5.94 },
  'Fuel storage': { w: 4.12, h: 3.79, d: 5.51 },
} as const;
type Machine = keyof typeof stations;
const harvest: Machine[] = [
  'Hydroponics',
  'Grain silos',
  'Excavator',
  'Ore mill',
  'Derrick',
  'Refinery',
];
const deepcore: Machine[] = [
  'Derrick',
  'Excavator',
  'Ore mill',
  'Fuel storage',
  'Refinery',
  'Derrick',
];

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown resource layout');
  const quarry = variant === 1;
  const { width, length, height, row, pipe, sprayStroke, drillStroke } = resourceBlock;
  const p = kitPlan('23', resourceName, width, height, length);
  p.endProfile = { width: 12, height: 5 };
  p.floor.push(tread(0, 0, -10, width, length));
  const masses: Mass[] = [{ id: 'quay', at: [0, -0.22, -10], size: [16, 0.44, 24] }];
  p.pieces.push({ model: 'Apron', at: [0, 0, -10], layer: 'deck' });
  for (const s of [-1, 1]) {
    p.pieces.push({
      model: 'Pipelines',
      at: [s * pipe, 0, -10],
      turn: s < 0 ? 0 : Math.PI,
      solid: [0.87, 1.56, 23.94],
      solidOffset: [0, 0.78, 0],
      explode: [s * 1.95, 0.4, 0],
    });
    for (const z of [-3, -10, -17])
      p.obstacles.push(box(s * (pipe - 0.79), 0.48, z, 0.92, 0.72, 0.44));
    masses.push({
      id: s === 1 ? 'east-main' : 'west-main',
      at: [s * pipe, 0.78, -10],
      size: [0.87, 1.56, 24],
      role: 'arm',
    });
  }
  for (const z of [-6.5, -13.5]) {
    p.pieces.push({ model: 'Trestle', at: [0, 0, z], explode: [0, 2.44, 0] });
    p.obstacles.push(box(0, 4.198, z, 14.68, 1.364, 0.493));
    for (const s of [-1, 1]) p.obstacles.push(box(s * 7.33, 2.29, z, 0.44, 4.58, 0.44));
    masses.push({
      id: z === -6.5 ? 'truss-a' : 'truss-b',
      at: [0, 4.18, z],
      size: [14.9, 1.39, 0.51],
      role: 'arm',
    });
    p.signs.push({
      text: z === -6.5 ? (quarry ? 'BORE FIELD  /  23' : 'HARVEST  /  23') : 'PROCESSING',
      at: [0, 3.985, z + 0.258],
      width: 3.56,
    });
  }
  const slots = quarry ? deepcore : harvest;
  for (const [i, model] of slots.entries()) {
    const s = i % 2 === 0 ? -1 : 1;
    const x = row * s,
      z = -3 - 7 * Math.floor(i / 2);
    const { w, h, d } = stations[model];
    masses.push({
      id: `lot-${i}`,
      at: [x, h / 2, z],
      size: [w, h, d],
      landmark: model === 'Grain silos' || model === 'Derrick',
    });
    const explode: [number, number, number] = [s * 0.82, 0.51, i < 2 ? 2 : i > 3 ? -2 : 0];
    const drive = `cycle-${i}`;
    if (model === 'Derrick') {
      p.pieces.push({ model, at: [x, 0, z], explode, solid: [w, 1, d], solidOffset: [0, 0.5, 0] });
      // Separate upper headframe supports let the chase camera see between the posts.
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          p.obstacles.push(box(x + a * 1.76, 4.49, z + b * 1.83, 0.41, 8.98, 0.43));
      p.obstacles.push(box(x, 9.21, z, 4.19, 2.38, 4.33), box(x, 6.144, z, 0.8, 4.972, 0.8));
      p.pieces.push({
        model: 'Auger',
        at: [x, 3.26, z],
        drive,
        travel: [0, -drillStroke, 0],
        solid: [2.38, 3.45, 2.38],
        solidOffset: [0, 1.725, 0],
        explode: [s * 0.82, 1.48, explode[2] + 2.02],
      });
      p.drives.push({
        id: drive,
        label: i === 5 ? 'Lower east drill' : 'Cycle drill head',
        kind: 'switch',
        at: [s * 1.7, 0, z + 1.66],
        range: 2.24,
        seconds: 2.15,
        needs: ['power'],
      });
      p.pieces.push({
        model: 'Controls',
        at: [s * 2.39, 0, z + 1.94],
        solid: [0.44, 1.09, 0.46],
        solidOffset: [0, 0.545, 0],
        explode: [0, 0.71, explode[2]],
      });
    } else {
      p.pieces.push({
        model,
        at: [x, 0, z],
        solid: [w, h, d],
        solidOffset: [0, h / 2, 0],
        explode,
      });
      if (model === 'Hydroponics') {
        p.pieces.push({
          model: 'Controls',
          at: [s * 2.17, 0, -0.69],
          solid: [0.44, 1.09, 0.46],
          solidOffset: [0, 0.545, 0],
          explode: [0, 0.5, explode[2]],
        });
        p.drives.push({
          id: drive,
          label: 'Move irrigation boom',
          kind: 'switch',
          at: [-1.6, 0, -1.1],
          range: 2.18,
          seconds: 3.1,
          needs: ['water', 'power'],
        });
        p.pieces.push({
          model: 'Sprayer',
          at: [x, 0, z - 2.135],
          travel: [0, 0, sprayStroke],
          drive,
          solid: [4, 0.58, 0.47],
          solidOffset: [0, 2.18, 0],
          explode: [s * 0.82, 1.68, 3.1],
        });
      }
      if (
        model === 'Ore mill' ||
        model === 'Refinery' ||
        model === 'Grain silos' ||
        model === 'Fuel storage'
      ) {
        const [label, result] = (
          {
            'Ore mill': ['Sort ore', 'Magnetite separated'],
            Refinery: ['Check condenser', 'Return line clear'],
            'Grain silos': ['Inspect harvest', 'Grain hatches sealed'],
            'Fuel storage': ['Read tank gauge', 'Reserve manifold isolated'],
          } as const
        )[model];
        p.anchors.push({
          kind: 'use',
          id: `console-${i}`,
          label,
          result,
          at: [s * 1.72, 0, z + 1.33],
          range: 1.55,
          needs: ['power'],
        });
        p.pieces.push({
          model: 'Controls',
          at: [s * 2.17, 0, z + 1.99],
          solid: [0.44, 1.09, 0.46],
          solidOffset: [0, 0.545, 0],
          explode: [0, 0.5, explode[2]],
        });
      }
    }
  }
  p.site = {
    masses,
    marks: [
      { id: 'dispatch', kind: 'mission', at: [1.15, 0, -1.55] },
      { id: 'loading-lane', kind: 'route', at: [0, 0, -9.6] },
      { id: 'overview', kind: 'camera', at: [0, 2.3, 0.77] },
      { id: 'shift-lead', kind: 'conversation', at: [-1.18, 0, -13.42] },
      { id: 'works-door', kind: 'entrance', at: [0, 0, -21.25] },
    ],
  };
  return p;
}
