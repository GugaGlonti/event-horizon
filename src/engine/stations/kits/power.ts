import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';
import type { Utility } from '@/engine/stations/structureServices';

export const powerName = 'Power & Life Support';
export const layouts = ['Generation hall', 'Hydroponic reserve'] as const;

const equipment = {
  Reactor: [3.02, 5.78, 3.02],
  Generator: [2.78, 2.77, 3.14],
  'Cooling bank': [2.83, 3.36, 3.16],
  'Oxygen garden': [3.09, 4.52, 3.09],
  Filtration: [2.72, 3.88, 3.18],
} as const;

// Matched left and right plant skids leave an uninterrupted central inspection lane.
type Machine = keyof typeof equipment;
const banks: readonly (readonly [Machine, Machine][])[] = [
  [
    ['Generator', 'Cooling bank'],
    ['Reactor', 'Oxygen garden'],
    ['Filtration', 'Generator'],
    ['Cooling bank', 'Reactor'],
  ],
  [
    ['Generator', 'Filtration'],
    ['Oxygen garden', 'Reactor'],
    ['Cooling bank', 'Oxygen garden'],
    ['Filtration', 'Oxygen garden'],
  ],
];

const consoles = [
  { x: -1.84, z: -1.6, circuit: 'power', label: 'Main power' },
  { x: 1.84, z: -5.6, circuit: 'air', label: 'Air supply' },
  { x: -1.84, z: -9.6, circuit: 'water', label: 'Water supply' },
  { x: 1.84, z: -12.25, circuit: 'test', label: 'Diagnostics' },
] as const;

export function plan(variant = 0): KitPlan {
  const bays = banks[variant];
  if (!bays) throw RangeError('Unknown utility layout');
  const p = kitPlan('15', powerName, 12, 6, 16);
  p.spawn = [0, 0, -0.52];
  p.floor.push(tread(0, 0, -6, 12, 16));
  p.feeds.push('power', 'water', 'air');
  p.pieces.push(
    { model: 'Plant deck', at: [0, 0, -6], layer: 'deck', explode: [0, 0, 2.4] },
    { model: 'Light wells', at: [0, 0, -6], layer: 'roof', explode: [0, 2.6, -2] },
    { model: 'Girders', at: [0, 0, -6], explode: [0, 1.3, -1] },
  );
  p.obstacles.push(box(0, 5.56, -6, 12, 0.88, 16), box(0, 4.14, -6, 3.6, 2.16, 0.22));
  p.signs.push({
    text: variant === 0 ? 'GENERATION  /  15' : 'RESERVE  /  15',
    at: [0, 3.45, -5.868],
    width: 3.37,
  });
  for (const s of [-1, 1]) {
    p.pieces.push({
      model: 'Curtain wall',
      at: [s * 5.91, 0, -6],
      turn: (-s * Math.PI) / 2,
      explode: [s * 2.7, 0.45, -2],
    });
    p.obstacles.push(box(s * 5.81, 3, -6, 0.38, 6, 16));
    for (const z of [-2, -6, -10]) p.obstacles.push(box(s * 5.48, 2.64, z, 0.72, 5.28, 0.28));
  }
  for (const [i, pair] of bays.entries())
    for (const [j, model] of pair.entries()) {
      const s = j === 0 ? -1 : 1;
      const z = i === 0 ? 0 : -4 * i;
      const [depth, height, width] = equipment[model];
      const at: [number, number, number] = [4.04 * s, 0, z];
      const turn = (-s * Math.PI) / 2;
      const explode: [number, number, number] = [s * 1.14, 0.6, 0.85 * s];
      p.pieces.push({
        at,
        model,
        turn,
        explode,
        solid: [depth, height, width],
        solidOffset: [0, height / 2, 0],
      });
      if (model === 'Reactor')
        p.pieces.push({ at, model: 'Plasma', turn, explode, poweredBy: 'power' });
    }
  for (const { x, z, circuit, label } of consoles) {
    const at: [number, number, number] = [x, 0, z];
    const explode: [number, number, number] = [0, 0.4, 1.42];
    p.pieces.push({
      model: 'Switchboard',
      at,
      explode,
      solid: [1.18, 1.52, 0.62],
      solidOffset: [0, 0.76, 0],
    });
    const poweredBy: Utility = circuit === 'test' ? 'power' : circuit;
    p.pieces.push({ model: 'Indicator', at, explode, poweredBy });
    p.signs.push({ text: label, width: 1.025, at: [x, 1.35, z + 0.297] });
    const approach: [number, number, number] = [Math.sign(x) * 1.48, 0, z + 1.08];
    if (circuit === 'test') {
      p.anchors.push({
        id: circuit,
        kind: 'use',
        label: 'Run system check',
        range: 1.62,
        at: approach,
        needs: ['power', 'air', 'water'],
        result: 'All three feeds online',
      });
    } else {
      p.anchors.push({
        id: circuit,
        circuit,
        kind: 'switch',
        label,
        at: approach,
        range: 1.82,
        needs: circuit === 'power' ? [] : ['power'],
      });
    }
  }
  return p;
}
