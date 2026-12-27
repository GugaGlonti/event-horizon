import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const habitationName = 'Habitation & Accommodation';
export const residences = ['Panorama hotel', 'Crew quarters', 'Sky apartment'] as const;

export function plan(variant = 0): KitPlan {
  if (!residences[variant]) throw new RangeError('Unknown residence');
  const crew = variant === 1;
  const apartment = variant === 2;
  const p = kitPlan('11', habitationName, 10, 4, 12);
  p.spawn = [1, 0, crew ? -0.42 : -1.9];
  p.floor.push(tread(0, 0, -4, 10, 12));
  p.pieces.push(
    { model: 'Deck', at: [0, 0, -4], layer: 'deck', explode: [0, -0.08, 0] },
    { model: 'Skylight', at: [0, 0, -4], layer: 'roof', explode: [4, 2.25, -2.5] },
    { model: 'Panorama', at: [-5, 0, -4], explode: [-2.85, 0, 0] },
    { model: 'Lining', at: [5, 0, -4], explode: [2.85, 0, 0] },
  );
  p.obstacles.push(
    box(0, 3.8, -4, 10, 0.4, 12),
    box(-4.89, 2, -4, 0.22, 4, 12),
    box(4.89, 2, -4, 0.22, 4, 12),
  );
  for (const z of [-2, -6]) p.obstacles.push(box(0, 3.42, z, 2, 0.4, 2));
  if (crew) {
    for (const [i, z] of [-0.42, -3.73].entries()) {
      p.pieces.push({ model: 'Sleep pod', at: [3.05, 0, z], explode: [1, 0.62, i ? -1 : 1] });
      p.obstacles.push(
        box(3.05, 0.26, z, 2.03, 0.52, 2.8),
        box(3.95, 1.19, z, 0.22, 1.34, 2.8),
        box(3.05, 1.94, z, 2.03, 0.23, 2.8),
      );
      for (const s of [-1, 1]) p.obstacles.push(box(3.05, 1.17, z + s * 1.29, 2.03, 1.34, 0.22));
      p.anchors.push({
        id: `pod-${i}`,
        kind: 'sleep',
        label: `Sleep in pod 0${i + 1}`,
        at: [1.14, 0, z],
        range: 1.04,
        pose: [3, 0.52, z + 0.05],
        yaw: 0,
        needs: ['air'],
      });
      p.signs.push({
        text: `CREW / 0${i + 1}`,
        at: [1.995, 1.985, z],
        width: 1.06,
        turn: -Math.PI / 2,
      });
    }
  } else {
    const z = -2;
    p.pieces.push({ model: 'Suite bed', at: [2.9, 0, z], explode: [0.85, 0.4, 0.6] });
    p.obstacles.push(
      box(2.9, 0.295, z, 2.05, 0.59, 2.44),
      box(2.9, 1.55, z - 1.22, 3.35, 3.1, 0.19),
    );
    for (const s of [-1, 1]) {
      p.obstacles.push(
        box(2.9 + s * 1.328, 0.32, z - 0.8, 0.57, 0.64, 0.58),
        box(2.9 + s * 1.328, 0.994, z - 0.8, 0.37, 0.71, 0.37),
      );
    }
    p.anchors.push({
      id: 'bed',
      kind: 'sleep',
      label: 'Rest on bed',
      at: [1, 0, -1.9],
      range: 0.91,
      pose: [2.9, 0.59, z + 0.12],
      yaw: 0,
    });
    p.signs.push({
      text: apartment ? 'RESIDENCE 11' : 'PANORAMA / 11',
      at: [2.9, 2.56, z - 1.05],
      width: 1.89,
    });
  }
  // Wet room with a walk-in opening toward the centre aisle.
  p.pieces.push({ model: 'Washroom', at: [3.11, 0, -7.77], explode: [1.21, 0.38, -1.5] });
  p.obstacles.push(
    box(3.11, 1.46, -5.95, 3.27, 2.92, 0.1),
    box(3.11, 1.46, -9.59, 3.27, 2.92, 0.1),
    box(1.52, 1.46, -8.65, 0.1, 2.92, 1.88),
    box(4.31, 0.445, -6.66, 0.86, 0.89, 1.18),
    box(2.13, 0.34, -9.04, 0.74, 0.68, 0.94),
    box(3.52, 1.14, -8.97, 0.06, 2.28, 1.13),
  );
  p.pieces.push({
    model: 'Privacy',
    at: [1.386, 1.311, -6.854],
    solid: [0.115, 2.619, 1.666],
    drive: 'bath-screen',
    travel: [0, 0, -1.69],
    explode: [0.78, 0.38, -1.5],
  });
  p.drives.push({
    kind: 'switch',
    label: 'Bath privacy screen',
    id: 'bath-screen',
    at: [1.45, 0, -6.854],
    range: 1.168,
    seconds: 0.88,
  });
  p.anchors.push(
    {
      id: 'basin',
      kind: 'use',
      label: 'Run washbasin',
      at: [3.1, 0, -6.88],
      range: 0.8,
      needs: ['water'],
      result: 'Basin rinsed',
    },
    {
      id: 'shower',
      kind: 'use',
      label: 'Start rain shower',
      at: [4.13, 0, -8.42],
      range: 0.82,
      needs: ['water', 'power'],
      result: 'Shower running',
    },
  );
  p.signs.push({ text: 'BATH / 11', at: [2.27, 2.49, -5.872], width: 1.32 });
  function seat(z: number) {
    p.pieces.push({
      model: 'Window seat',
      at: [-3.88, 0, z],
      turn: Math.PI / 2,
      explode: [-1.65, 0.31, -0.23 * (z + 4)],
    });
    p.obstacles.push(box(-3.88, 0.24, z, 1.13, 0.48, 2.7), box(-4.31, 0.841, z, 0.27, 0.754, 2.7));
    for (const s of [-1, 1]) p.obstacles.push(box(-3.88, 0.6, z + s * 1.24, 1.11, 0.25, 0.22));
    p.anchors.push({
      id: `seat${z}`,
      kind: 'sit',
      label: 'Sit by window',
      at: [-2.52, 0, z],
      range: 1.02,
      pose: [-3.78, 0.48, z],
      yaw: -Math.PI / 2,
    });
  }
  seat(-1.75);
  p.pieces.push({
    model: 'Wardrobe',
    at: [-4.25, 0, -4.4],
    turn: Math.PI / 2,
    explode: [-1.75, 0.42, 0],
    solid: [0.93, 2.52, 1.75],
    solidOffset: [0, 1.26, 0],
  });
  if (variant === 0) seat(-7.74);
  else {
    p.pieces.push({
      model: 'Galley',
      at: [-4.26, 0, -7.75],
      turn: Math.PI / 2,
      explode: [-1.67, 0.42, -1.33],
      solid: [0.97, 2.5, 3.47],
      solidOffset: [0, 1.25, 0],
    });
    p.anchors.push({
      id: 'coffee',
      kind: 'use',
      label: 'Brew coffee',
      at: [-3, 0, -8.69],
      range: 1,
      needs: ['power', 'water'],
      result: 'Coffee brewed',
    });
  }
  if (apartment) {
    p.pieces.push({
      model: 'Screen',
      at: [1.54, 0, 0.62],
      explode: [0.59, 0.52, 1.88],
      solid: [0.13, 2.6, 2.14],
      solidOffset: [0, 1.3, 0],
    });
    p.pieces.push({
      model: 'Bar',
      at: [-2.67, 0, -6.03],
      solid: [2.16, 0.94, 0.691],
      solidOffset: [0, 0.47, 0],
      explode: [-0.54, 0.32, -0.28],
    });
  }
  return p;
}
