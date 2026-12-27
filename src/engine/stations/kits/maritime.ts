import { box } from '@/engine/characters/boardingLayout';
import type { Mass } from '@/engine/stations/destination';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const variants = ['Tidal marina', 'Underwater gallery'] as const;
export const channel = -0.53;
export const galleryDepth = 3.9,
  incline = 7.5,
  centre = -10;
export const fingers = [-4, -11, -18] as const;
export const pens = [-3.9, -8, -18.7] as const;
export const labZ = -13.36;
export const railRuns = [
  [-1, 2, -3],
  [-1, -5, -10],
  [-1, -12, -17],
  [-1, -19, -22],
  [1, 2, labZ + 2.6],
  [1, labZ - 2.6, -22],
] as const;
export const surveyX = 1.86;
export const portals = [-9.48, -15.58] as const;

function marina(p: KitPlan) {
  p.spawn = [0, 0, -1.34];
  p.floor.push(tread(0, 0, centre, 5, 24), tread(5.5, 0, labZ, 6, 5.2));
  p.pieces.push(
    { model: 'Boardwalk', at: [0, 0, centre], layer: 'deck', explode: [0, 1.3, 0] },
    { model: 'Sound', at: [0, channel, centre] },
    { model: 'Seawall', at: [0, 0, centre], explode: [0, 0.8, -2] },
    { model: 'Pontoons', at: [5.5, 0, labZ], layer: 'deck', explode: [2, 1.8, 0] },
    { model: 'Field lab', at: [5.5, 0, labZ], explode: [2, 3, 0] },
    { model: 'Observatory', at: [5.5, 0, labZ], layer: 'roof', explode: [2, 4.2, 0] },
    {
      model: 'Sampler',
      at: [surveyX, 0, -2],
      solid: [0.92, 1.47, 0.56],
      solidOffset: [0, 0.735, 0],
      explode: [1, 1.4, 1.5],
    },
    {
      model: 'Cradle',
      at: [5.45, channel - 0.27, pens[0]],
      travel: [0, 1.36, 0],
      drive: 'net',
      explode: [2, 2, 1],
    },
  );
  p.drives.push({
    id: 'net',
    kind: 'switch',
    label: 'Hoist oyster cradle',
    at: [0.87, 0, -1.36],
    range: 1.75,
    seconds: 1.8,
    needs: ['power'],
  });
  for (const z of fingers) {
    p.floor.push(tread(-5.3, 0, z, 5.6, 2));
    p.pieces.push({ model: 'Pier', at: [-5.3, 0, z], explode: [-2.2, 2, 0] });
    p.obstacles.push(box(-8.02, 0.52, z, 0.16, 1.04, 2));
    for (const s of [-1, 1]) p.obstacles.push(box(-5.3, 0.52, z + s * 0.92, 5.6, 1.04, 0.16));
  }
  for (const z of [-7.5, -14.5])
    p.pieces.push({ model: 'Launch', at: [-5.4, channel, z], explode: [-1, 1, 1] });
  for (const z of pens)
    p.pieces.push({ model: 'Nursery', at: [5.45, channel, z], explode: [2, 0.8, 1] });
  for (const [side, a, b] of railRuns)
    p.obstacles.push(box(side * 2.424, 0.51, (a + b) / 2, 0.152, 1.02, a - b));
  p.obstacles.push(
    box(8.36, 1.79, labZ, 0.28, 3.58, 5.2),
    box(5.47, 3.42, labZ, 5.97, 0.26, 5.2),
    box(7.43, 0.625, labZ, 1.07, 1.25, 2.1),
  );
  for (const s of [-1, 1]) {
    p.obstacles.push(
      box(5.5, 1.75, labZ + 2.495 * s, 6, 3.5, 0.21),
      box(2.62, 1.7, labZ + 2.01 * s, 0.25, 3.4, 1.18),
    );
  }
  for (const z of portals) {
    p.obstacles.push(box(0, 3.54, z, 5, 0.88, 0.29));
    for (const s of [-1, 1]) p.obstacles.push(box(2.396 * s, 1.55, z, 0.282, 3.1, 0.29));
  }
  p.anchors.push(
    {
      id: 'probe',
      label: 'Read salinity probe',
      kind: 'use',
      at: [6.16, 0, labZ],
      range: 1.29,
      needs: ['power'],
      result: 'Salinity sample logged',
    },
    {
      id: 'scientist',
      label: 'Marine biologist',
      kind: 'staff',
      at: [5.22, 0, labZ - 1.42],
      range: 1.1,
    },
  );
  p.signs.push(
    { text: 'Tidal marina', at: [0, 3.546, portals[0] + 0.16], width: 3.26 },
    { text: 'Ocean research', at: [2.462, 2.941, labZ], turn: -Math.PI / 2, width: 3.26 },
    { text: 'Shellfish farm', at: [surveyX, 1.221, -1.712], width: 0.847 },
  );
  p.site = {
    masses: [
      ...portals.map<Mass>((z, i) => ({ id: `portal-${i}`, at: [0, 2, z], size: [5, 4, 0.28] })),
      { id: 'walk', at: [0, -0.339, centre], size: [5, 0.678, 24] },
      { id: 'pavilion', at: [5.5, 1.67, labZ], size: [6, 3.87, 5.2] },
      { id: 'radome', at: [6.79, 4.23, labZ - 1.05], size: [2.01, 1.52, 2.01], landmark: true },
      { id: 'outer-wall', at: [-8.68, 0.085, centre], size: [0.57, 1.89, 24] },
      ...fingers.map<Mass>((z, i) => ({
        id: `finger-${i}`,
        at: [-5.3, -0.25, z],
        size: [5.6, 0.5, 2],
      })),
      ...pens.map<Mass>((z, i) => ({
        id: `farm-${i}`,
        at: [5.45, 0.62, z],
        size: [3.92, 2.84, 3.92],
      })),
      ...[-7.5, -14.5].map<Mass>((z, i) => ({
        id: `boat-${i}`,
        at: [-5.4, 0.39, z],
        size: [2.68, 2, 4.25],
      })),
    ],
    marks: [
      { id: 'farm-control', kind: 'mission', at: [0.87, 0, -1.36] },
      { id: 'laboratory', kind: 'entrance', at: [2.82, 0, labZ], turn: -Math.PI / 2 },
      { id: 'salinity', kind: 'conversation', at: [6.16, 0, labZ], turn: -Math.PI / 2 },
      { id: 'marina', kind: 'camera', at: [-6, 1.82, -4] },
      { id: 'pontoon', kind: 'route', at: [-6.64, 0, -11] },
    ],
  };
}

function gallery(p: KitPlan) {
  p.spawn = [0, -galleryDepth, -8.19];
  p.floor.push(tread(0, -galleryDepth, centre, 5, 6));
  p.pieces.push(
    { model: 'Gallery', at: [0, -galleryDepth, centre], explode: [0, 1.32, 0] },
    { model: 'Promenade', at: [0, -galleryDepth, centre], layer: 'deck', explode: [0, 0.76, 0] },
    { model: 'Reef', at: [0, -galleryDepth, centre] },
    { model: 'Sound', at: [0, channel, centre], layer: 'roof', explode: [0, 2.22, 0] },
    {
      model: 'Sampler',
      at: [surveyX, -galleryDepth, -9],
      solid: [0.92, 1.47, 0.56],
      solidOffset: [0, 0.735, 0],
      explode: [1, 1.7, 0],
    },
  );
  p.obstacles.push(box(0, -galleryDepth + 2.88, centre, 5, 0.24, 6));
  const masses: NonNullable<KitPlan['site']>['masses'] = [
    {
      id: 'dive-tube',
      at: [0, -galleryDepth + 1.328, centre],
      size: [5.22, 3.27, 6],
      landmark: true,
    },
  ];
  // Both ramps rise away from the dry central tube. The water stops at the outer glazing.
  for (const s of [-1, 1]) {
    const z = centre + s * (3 + incline / 2);
    p.floor.push(
      tread(0, -galleryDepth / 2, z, 5, incline, (-s * galleryDepth) / incline),
      tread(0, 0, centre + s * 11.25, 5, 1.5),
    );
    p.pieces.push({
      model: 'Ramp',
      at: [0, -galleryDepth / 2, z],
      turn: s === 1 ? 0 : Math.PI,
      explode: [0, 1.7, s * 1.6],
    });
    p.obstacles.push(
      box(s * 2.417, -0.47, centre, 0.272, 7.17, 24),
      box(0, 2.91, centre + s * 11.25, 5, 0.25, 1.5),
    );
    for (let i = 0; i < 10; i++) {
      const off = (i + 0.5) / 10;
      p.obstacles.push(
        box(
          0,
          -galleryDepth * (1 - off) + 2.742,
          centre + s * (3 + off * incline),
          5,
          0.23,
          incline / 10,
        ),
      );
    }
    for (let i = 0; i < 3; i++)
      masses.push({
        id: `slope-${s === 1 ? 'north' : 'south'}-${i}`,
        at: [
          0,
          -galleryDepth * (1 - (i + 0.5) / 3) + 1.4,
          centre + s * (3 + ((i + 0.5) * incline) / 3),
        ],
        size: [5.2, 4.43, 2.5],
      });
  }
  p.anchors.push({
    id: 'sensor',
    kind: 'use',
    label: 'Log reef survey',
    at: [0.91, -galleryDepth, -8.24],
    range: 1.4,
    needs: ['power'],
    result: 'Reef transect recorded',
  });
  p.signs.push({ text: 'Reef survey', at: [surveyX, -galleryDepth + 1.221, -8.712], width: 0.847 });
  p.site = {
    masses,
    marks: [
      { id: 'survey', kind: 'mission', at: [0.91, -galleryDepth, -8.24] },
      { id: 'view', kind: 'camera', at: [0, -galleryDepth + 1.35, centre], turn: Math.PI / 2 },
      { id: 'ascent', kind: 'route', at: [0, -galleryDepth, -12.58] },
    ],
  };
}
export function plan(variant = 0): KitPlan {
  if (!variants[variant]) throw new RangeError('Unknown waterfront layout');
  const p = kitPlan('22', 'Maritime & Waterfront Construction', 18, 6, 24);
  p.endProfile = { width: 12, height: 5 };
  if (variant === 0) marina(p);
  else gallery(p);
  return p;
}
