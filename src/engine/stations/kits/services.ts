import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const serviceName = 'Service Corridors';
export const serviceBays = ['Coolant loop', 'Air exchange'] as const;
const systems = [
  [
    ['Utility rack', 'Utility rack'],
    ['Extractor', 'Manifold'],
    ['Manifold', 'Utility rack'],
  ],
  [
    ['Manifold', 'Utility rack'],
    ['Utility rack', 'Extractor'],
    ['Extractor', 'Utility rack'],
    ['Utility rack', 'Manifold'],
  ],
] as const;

export function plan(variant = 0): KitPlan {
  const bays = systems[variant];
  if (!bays) throw new RangeError('Unknown service corridor');
  const length = bays.length * 4,
    centre = 2 - length / 2;
  const p = kitPlan('05', serviceName, 6, 4, length);
  p.spawn = [0, 0, 0.2];
  p.floor.push(tread(0, 0, centre, 6, length));
  p.pieces.push(
    { model: 'Walkway', at: [0, 0, centre], layer: 'deck', explode: [0, 0, 2.2] },
    { model: 'Cable tray', at: [0, 0, centre], layer: 'roof', explode: [0, 2.24, -2.4] },
    { model: 'Ribs', at: [0, 0, centre], explode: [0, 0.62, 0] },
  );
  p.obstacles.push(box(0, 3.91, centre, 6, 0.18, length), box(0, 3.45, centre, 3.52, 0.74, length));
  for (const side of [-1, 1]) {
    p.pieces.push({
      model: 'Lining',
      at: [side * 2.82, 0, centre],
      turn: (-side * Math.PI) / 2,
      explode: [side * 2.5, 0, -2.4],
    });
    p.obstacles.push(box(side * 2.89, 1.76, centre, 0.22, 3.52, length));
  }
  for (const [i, pair] of bays.entries()) {
    const z = i === 0 ? 0 : -i * 4;
    if (i > 0) {
      for (const s of [-1, 1]) p.obstacles.push(box(s * 2.45, 1.5, z + 2, 1.1, 3, 0.32));
      p.obstacles.push(box(0, 3.4, z + 2, 3.8, 1.2, 0.3));
    }
    for (const [index, model] of pair.entries()) {
      // Local +Z points into the passage. The cassette and lining have separate collision volumes.
      const s = index === 0 ? -1 : 1;
      const turn = (-s * Math.PI) / 2;
      const depth = model === 'Manifold' ? 0.75 : model === 'Extractor' ? 0.44 : 0.51;
      p.pieces.push({
        model,
        at: [s * 2.82, 0, z],
        turn,
        explode: [s * 1.12, 0.5, s * 0.85],
        solid: [depth, 3, 3.58],
        solidOffset: [(-s * depth) / 2, 1.5, 0],
      });
      if (model === 'Extractor') {
        const drive = `screen-${i}`;
        p.drives.push({
          id: drive,
          label: 'Fan guard',
          kind: 'switch',
          at: [s * 1.78, 0.44, z],
          range: 2.08,
          seconds: 0.88,
        });
        p.pieces.push({
          model: 'Guard',
          at: [s * 2.3, 1.21, z],
          turn,
          drive,
          travel: [0, 1.74, 0],
          solid: [0.12, 1.6, 1.76],
        });
      }
    }
  }
  return p;
}
