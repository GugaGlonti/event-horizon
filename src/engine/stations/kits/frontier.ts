import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const frontierName = 'Frontier & Extreme Environments';
export const sites = ['Rime Survey', 'Caldera Station'] as const;

export function plan(variant = 0): KitPlan {
  const name = sites[variant];
  if (!name) throw new RangeError('Unknown frontier station');
  const ice = variant === 0;
  const right = ice ? 1 : -1;
  const p = kitPlan('21', frontierName, 16, 9.6, 24);
  p.endProfile = { width: 12, height: 5 };
  p.spawn = [0, 0, -0.52];
  p.floor.push(tread(0, 0, -10, 12, 12));
  const drop = ice ? 1.26 : 4.62;
  p.site = {
    environment: ice ? 'ice' : 'volcanic',
    masses: [
      { id: ice ? 'skids' : 'piers', at: [0, -drop / 2, -10], size: [12, drop, 24] },
      { id: 'habitat', at: [0, 1.9, -10], size: [12, 3.8, 12] },
      { id: 'glasshouse', at: [0, 5.08, -10], size: [11.64, 2.56, 11.64], landmark: true },
      { id: 'crown', at: [0, 7.53, -10], size: [8.84, 2.34, 8.84] },
      { id: 'aerial', at: [right * 4.28, 7.05, -1], size: [2.24, 5.1, 2.24], landmark: true },
    ],
    marks: [
      { id: 'sluice', kind: 'entrance', at: [0, 0, 1.18] },
      { id: 'crossing', kind: 'route', at: [0, 0, -10] },
      { id: 'receiver', kind: 'mission', at: [right * 3.48, 0, -9.18] },
      { id: 'field-tech', kind: 'conversation', at: [right * 2.35, 0, -7.2] },
      { id: 'refuge', kind: 'cover', at: [-right * 3.92, 0, -11.57] },
      { id: 'observatory', kind: 'camera', at: [0, 1.74, -5.22] },
    ],
  };
  p.pieces.push(
    { model: 'Heated deck', layer: 'deck', at: [0, 0, -10], explode: [0, 0, 2] },
    { model: 'Foundation', at: [0, 0, -10], explode: [0, -0.48, 0] },
    { model: 'Habitat', at: [0, 0, -10], explode: [0, 0.46, 0] },
    { model: 'Geodesic dome', layer: 'roof', at: [0, 3.8, -10], explode: [0, 2.68, -1.7] },
    { model: 'Beacon', at: [right * 4.28, 4.52, -1], explode: [2.13 * right, 1.56, 0] },
  );
  for (const s of [-1, 1]) {
    const z = -10 + 9 * s;
    p.floor.push(tread(0, 0, z, 6, 6));
    p.pieces.push(
      {
        model: 'Insulated link',
        at: [0, 0, z],
        turn: s === 1 ? 0 : Math.PI,
        explode: [0, 0.59, s * 1.95],
      },
      { model: 'Shield', layer: 'roof', at: [0, 0, z], explode: [0, 1.92, s * 1.95] },
    );
    p.site.masses.push({
      id: s === 1 ? 'approach' : 'outbound',
      at: [0, 2.48, z],
      size: [12, 4.96, 6],
    });
    p.obstacles.push(
      box(0, 4.4, z, 6, 1.2, 6),
      box(s * 5.91, 1.91, -10, 0.18, 3.82, 12),
      box(s * 4.36, 2.28, -1, 3.28, 4.56, 6),
      box(s * 4.36, 2.28, -19, 3.28, 4.56, 6),
      box(s * 2.66, 1.51, -3.82, 0.54, 3.02, 0.37),
      box(s * 2.66, 1.51, -16.18, 0.54, 3.02, 0.37),
    );
    p.obstacles.push(box(0, 3.38, -10 + s * 6.18, 5.36, 0.98, 0.38));
    for (const x of [-6.91, 6.91])
      p.site.masses.push({
        id: `fin-${s === 1 ? 'fore' : 'aft'}-${x > 0 ? 'east' : 'west'}`,
        at: [x, ice ? 2.16 : 4.18, z],
        size: [2.17, ice ? 4.6 : 1.6, 5.6],
        role: 'arm',
      });
  }
  // Keep the high dome open for the inspection camera. Only its perimeter is low.
  p.obstacles.push(box(0, 8.44, -10, 11.6, 0.38, 11.6));
  for (const x of [-4.85, 4.85])
    for (const z of [-5.15, -14.85]) p.obstacles.push(box(x, 3.78, z, 2.3, 0.28, 2.3));
  p.signs.push(
    { text: name, at: [0, 3.335, -3.607], width: 3.26 },
    { text: ice ? 'Drift shelter' : 'Heat shelter', at: [0, 3.335, -15.954], width: 3.26 },
  );
  // The wash arch travels around the pilot. Its path remains open even on loss of power.
  p.drives.push({
    id: 'wash',
    label: ice ? 'Decon sweep' : 'Ash purge',
    kind: 'switch',
    at: [0, 0, -0.52],
    range: 2.08,
    seconds: 1.6,
    needs: ['power', 'air'],
  });
  p.pieces.push({
    model: 'Decon arch',
    at: [0, 0, -2.74],
    drive: 'wash',
    travel: [0, 0, 3.26],
    explode: [0, 0.58, 2.89],
    solid: [4.66, 0.47, 0.32],
    solidOffset: [0, 3.14, 0],
  });
  for (const x of [-2.366, 2.366])
    p.pieces.push({
      model: 'Jet bank',
      at: [x, 0, -2.74],
      drive: 'wash',
      travel: [0, 0, 3.26],
      explode: [0, 0.58, 2.89],
      solid: [0.365, 2.96, 0.355],
      solidOffset: [0, 1.48, 0],
    });

  p.drives.push({
    id: 'shutter',
    label: ice ? 'Storm screen' : 'Sun screen',
    kind: 'switch',
    at: [-right * 2.84, 0, -8.51],
    range: 2.06,
    seconds: 1.13,
  });
  for (const s of [-1, 1])
    p.pieces.push({
      model: 'Shutter',
      at: [-right * 5.631, 1.925, -10 + s * 4.28],
      turn: (right * Math.PI) / 2,
      solid: [0.17, 2.54, 2.81],
      drive: 'shutter',
      travel: [0, 0, -s * 2.865],
      explode: [-right * 1.84, 0.49, 0],
    });
  p.pieces.push(
    {
      model: 'Relay desk',
      at: [right * 3.914, 0, -10.65],
      solid: [3.42, 2.68, 1.32],
      solidOffset: [0, 1.34, 0],
      explode: [right * 1.29, 0.55, 0],
    },
    {
      model: 'Storm bunk',
      at: [-right * 3.754, 0, -13.21],
      solid: [3.08, 2.52, 1.72],
      solidOffset: [0, 1.26, 0],
      explode: [-right * 1.34, 0.52, 0],
    },
    {
      model: 'Field cache',
      at: [-right * 3.98, 0, -6.14],
      solid: [2.48, 1.26, 1.46],
      solidOffset: [0, 0.63, 0],
      explode: [-right * 1.35, 0.69, 0],
    },
  );
  p.signs.push({
    text: ice ? 'Survey relay' : 'Seismic relay',
    width: 1.86,
    at: [right * 3.914, 2.12, -10.934],
  });
  p.anchors.push(
    {
      id: 'tuner',
      kind: 'use',
      label: 'Tune receiver',
      at: [right * 3.914, 0, -9.14],
      range: 1.74,
      needs: ['power'],
      result: ice ? 'Ridge dishes locked' : 'Caldera sensors linked',
    },
    {
      id: 'rest',
      kind: 'sleep',
      label: 'Shelter in bunk',
      at: [-right * 3.754, 0, -11.59],
      range: 1.34,
      pose: [-right * 3.754, 0.558, -13.15],
      yaw: Math.PI / 2,
    },
  );
  return p;
}
