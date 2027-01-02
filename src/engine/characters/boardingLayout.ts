import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { routes } from './boardingRoutes';
import { surveyDeckY } from './deck';
import { floorY, hingeZ } from './ternDeck';

export function box(x: number, y: number, z: number, w: number, h: number, d: number): Box {
  return { center: new Vector3(x, y, z), half: new Vector3(w / 2, h / 2, d / 2) };
}

// A separate proxy for paws and the camera. The five metre flight sphere
// stays in the simulation. Keep the space beneath the outer wings open.
const struts = [
  box(0, -0.83, -2.225, 0.33, 1.14, 0.2),
  ...[-1, 1].map((s) => box(1.88 * s, -0.92, 0.695, 0.34, 0.96, 0.23)),
];
const hullBoxes = [
  ...struts,
  box(0, -0.19, 1.49, 1.56, 0.8, 4.05),
  box(0, -0.08, -1.47, 1.3, 0.56, 1.9),
  box(0, 0.02, -3.18, 0.79, 0.52, 1.52),
  ...[-1, 1].flatMap((s) => [
    box(1.86 * s, 0, 2.02, 1.15, 1.12, 3.54),
    box(1.49 * s, -0.14, 0.11, 0.85, 0.55, 1.22),
    box(1.05 * s, -0.04, -0.65, 0.84, 0.32, 1),
    box(0.85 * s, -0.04, -1.39, 0.44, 0.32, 0.48),
    box(1.85 * s, -0.12, 0.53, 1.26, 0.38, 1.86),
    box(2.94 * s, -0.2, 1.87, 1.55, 0.24, 1.78),
    box(2.83 * s, -0.4, 1.29, 0.24, 0.2, 1.31),
  ]),
];
export interface BoardingLayout {
  model: ShipModelId;
  name: string;
  code: string;
  seatX: number;
  seatY: number;
  seatZ: number;
  sillY: number;
  entryZ: number;
  entryX: number;
  hingeZ: number;
  hingeY: number;
  shell: string;
  struts: readonly Box[];
  hull: readonly Box[];
  crossing: readonly Box[];
}

// The broad walking boxes include the wing lip. During a jump the paws can
// stand on the measured upper skin. Keep the undersides and gear unchanged.
const jumpBoxes = hullBoxes.map((part) => {
  const { center: c, half: h } = part;
  if (Math.abs(c.x) < 0.8 || c.y < -0.3 || h.y > 0.5) return part;
  const bottom = c.y - h.y;
  const top = Math.abs(c.x) > 2.5 ? -0.12 : 0;
  return box(c.x, (bottom + top) / 2, c.z, 2 * h.x, top - bottom, 2 * h.z);
});

export const peregrine: BoardingLayout = {
  model: 'peregrine',
  name: SHIP_MODELS.peregrine.name,
  code: 'P-8',
  seatX: 0,
  seatY: 0.251,
  seatZ: -1.434,
  sillY: 0.67,
  entryZ: -1.434,
  entryX: 3.35,
  hingeY: 0.49,
  hingeZ: -0.45,
  shell: 'Porcelain',
  struts,
  crossing: jumpBoxes,
  hull: [
    ...hullBoxes,
    box(0, 0.4, 1.47, 1.52, 0.38, 4),
    box(0, 0.4, -1.46, 1.26, 0.38, 1.94),
    box(0, 1.53, -0.21, 1.2, 2.16, 0.76),
  ],
};

type Mount = readonly [x: number, y: number, z: number];
function pair(x: number, y: number, z: number, w: number, h: number, d: number) {
  return [box(-x, y, z, w, h, d), box(x, y, z, w, h, d)];
}

// Authored in ship metres, +X starboard, -Z forward. Gear mounts correspond to
// AP_gear_* in the production models. Leave gaps beneath high wings and bridges.
function layout(
  model: Exclude<ShipModelId, 'peregrine'>,
  shell: string,
  hingeY: number,
  hingeZ: number,
  sillY: number,
  nose: Mount,
  rear: Mount,
  parts: Box[],
  portX = -rear[0],
): BoardingLayout {
  const { name, camera } = SHIP_MODELS[model];
  const seatX = camera[0],
    seatY = camera[1] - 0.62,
    seatZ = camera[2] + 0.136;
  const mounts: Mount[] = [nose, [portX, rear[1], rear[2]], rear];
  const legs = mounts.map(([x, y, z]) =>
    box(x, (surveyDeckY + y) / 2, z, 0.35, y - surveyDeckY, 0.32),
  );
  // The coarse walking proxies enclose the high edges of sloped skins.
  // Trim only their tops at authored contacts for the transfer sweep.
  // Retain every underside and gear box, and the full shell for walking.
  const contacts = Object.values(routes[model]).flatMap((lane) => lane.holds);
  const crossing = parts
    .map((part) => {
      const { center: c, half: h } = part;
      const bottom = c.y - h.y;
      let top = c.y + h.y;
      if (Math.abs(c.x - seatX) <= h.x + 0.65 && Math.abs(c.z - seatZ) <= h.z + 0.65)
        top = Math.min(top, seatY);
      for (const point of contacts) {
        const dx = model === 'nomad' ? point.x - c.x : Math.abs(point.x) - Math.abs(c.x);
        if (Math.abs(dx) <= h.x + 0.15 && Math.abs(point.z - c.z) <= h.z + 0.15)
          top = Math.min(top, point.y);
      }
      if (top === c.y + h.y) return part;
      return top > bottom
        ? box(c.x, (bottom + top) / 2, c.z, h.x * 2, top - bottom, h.z * 2)
        : null;
    })
    .filter((part) => part !== null);
  const { exit } = routes[model];
  return {
    model,
    name,
    code: name.slice(0, name.indexOf(' ')),
    seatX,
    seatY,
    seatZ,
    sillY,
    hingeY,
    hingeZ,
    shell,
    entryX: exit.x,
    entryZ: exit.z,
    struts: legs,
    // The full hull keeps walkers out while the hatch is sealed. During transit the
    // aisle replaces the central box. Both engines and the struts remain solid.
    crossing: model === 'tern' ? [...legs, ...parts.slice(1)] : [...legs, ...crossing],
    hull: [...legs, ...parts],
  };
}

export const boardingLayouts = {
  peregrine,
  tern: layout(
    'tern',
    'Composite',
    floorY,
    hingeZ,
    floorY,
    [0, -0.78, -2.39],
    [2.65, -0.58, 1.1],
    [box(0, 0.35, -0.52, 3.98, 2.56, 6.3), ...pair(2.86, 0.04, 0.31, 1.56, 1.53, 5.57)],
  ),
  mule: layout(
    'mule',
    'Composite',
    0.46,
    -1.34,
    1.14,
    [0, -0.3, -2.52],
    [2.24, -0.46, 0.66],
    [
      box(0, 0.12, 1.38, 2.76, 2, 4.36),
      box(0, 0.33, -2.08, 1.5, 1.54, 2.68),
      ...pair(2.23, -0.03, 0.71, 1.46, 1.62, 5.67),
    ],
  ),
  wayfarer: layout(
    'wayfarer',
    'Porcelain',
    0.66,
    -0.38,
    1.3,
    [0, -0.39, -1.75],
    [2.49, 0.17, 0.38],
    [
      box(0, 0.21, 1.15, 2.18, 1.9, 4.2),
      box(0, 0.23, -1.47, 1.65, 2.38, 2.44),
      box(0, 0.08, -2.84, 0.91, 0.9, 0.68),
      ...pair(2.1, 0.2, 0.14, 2.52, 0.64, 2.78),
      ...pair(3.09, 0.44, -0.53, 0.77, 0.73, 2.74),
    ],
  ),
  bastion: layout(
    'bastion',
    'Composite',
    0.65,
    0.62,
    1.69,
    [0, -0.51, -2.17],
    [2.08, -0.77, 0.76],
    [
      box(0, 0.03, 0.62, 2.45, 1.6, 5.8),
      box(0.1, 0.46, -1.54, 1.48, 1.97, 3.28),
      ...pair(2.08, 0.16, 0.4, 1.98, 2.36, 5.98),
      ...pair(2, 0.1, -2.81, 1.32, 1.62, 0.76),
    ],
  ),
  osprey: layout(
    'osprey',
    'MarinePaint',
    0.55,
    0.3,
    1.04,
    [0, -0.35, -1.79],
    [1.24, -0.34, 0.86],
    [
      box(0, 0.09, 0.42, 1.68, 1.42, 5.82),
      box(0, 0.14, -2.79, 0.92, 0.73, 1.38),
      ...pair(1.34, 0.12, 1.27, 1.19, 0.48, 3.29),
      ...pair(2.4, 0.54, 2.18, 1.43, 1.54, 1.9),
    ],
  ),
  gantry: layout(
    'gantry',
    'SafetyAmber',
    0.6,
    -0.43,
    1.38,
    [0, -0.1, -1.64],
    [2.42, -0.82, 0.63],
    [
      box(0, 0.78, 0, 2.42, 0.95, 5.57),
      ...pair(2.43, -0.25, 0.06, 1.43, 1.42, 6.27),
      ...pair(1.53, 0.42, -0.93, 0.94, 1.07, 0.7),
      ...pair(1.53, 0.42, 1.78, 0.94, 1.07, 0.7),
    ],
  ),
  parallax: layout(
    'parallax',
    'Porcelain',
    0.42,
    0.17,
    1.36,
    [0, -0.39, -2.31],
    [1.81, 0.31, 1.71],
    [
      box(0, 0, 1.68, 2, 1.65, 4.39),
      box(0, 0.25, -1.21, 1.69, 1.78, 2.43),
      box(0, 0, -2.93, 1.06, 0.89, 1.2),
      ...pair(3.19, 0.69, -0.38, 0.86, 0.86, 2.77),
      ...pair(1.91, 0.38, -1.63, 2.43, 0.54, 0.68),
      ...pair(1.82, 0.56, 1.69, 2.08, 0.54, 0.69),
    ],
  ),
  harrow: layout(
    'harrow',
    'Composite',
    0.62,
    0.77,
    1.12,
    [0, -0.43, -1.64],
    [1.79, -0.61, 0.68],
    [
      box(0, 0.06, 0.59, 2.28, 1.54, 5.89),
      ...pair(1.77, 0, 0.8, 1.3, 1.58, 5.07),
      ...pair(1.59, 0, -2.68, 0.88, 0.95, 2.11),
      ...pair(2.76, -0.59, 2.22, 1.13, 0.73, 1.58),
    ],
  ),
  rampart: layout(
    'rampart',
    'Composite',
    1.04,
    -0.38,
    1.88,
    [0, -0.72, -2.76],
    [2.47, -0.43, 0.71],
    [
      box(0, -0.03, 0.47, 4.32, 1.94, 5.35),
      box(0, -0.11, -2.94, 2.95, 1.48, 1.86),
      box(0, -0.18, 3.48, 2.89, 1.42, 0.95),
      box(0, 1.18, 0.09, 1.85, 1.04, 3.46),
      ...pair(2.56, 0.53, 0, 1.36, 1.31, 4.91),
    ],
  ),
  swift: layout(
    'swift',
    'Porcelain',
    0.61,
    1.16,
    0.99,
    [0, -0.35, -2.18],
    [1.58, -0.26, 0.56],
    [
      box(0, 0.08, 1.28, 3.04, 1.26, 4.65),
      box(0, 0.07, -1.78, 1.47, 0.84, 2.6),
      box(0, 0.16, -3.65, 0.63, 0.39, 1.34),
      ...pair(2.49, 0, 0.99, 2.1, 0.74, 2.93),
    ],
  ),
  nomad: layout(
    'nomad',
    'SafetyAmber',
    0.61,
    -0.92,
    1.2,
    [-0.86, -0.34, -2.81],
    [2.35, -0.67, 0.77],
    [
      box(-0.74, 0.19, -1.84, 1.91, 1.47, 3.28),
      box(0.34, -0.63, 1.26, 4.27, 0.29, 3.8),
      box(0.38, 0.34, 1.33, 4.52, 2.23, 3.5),
      ...pair(1.81, -0.31, 3.14, 1.04, 1, 0.63),
      ...pair(2.4, -0.55, 0.88, 0.55, 0.32, 3.9),
    ],
    -2.16,
  ),
  finch: layout(
    'finch',
    'MarinePaint',
    0.57,
    0.48,
    1.16,
    [0, -0.43, -1.76],
    [1.59, -0.22, 1.06],
    [
      box(0, 0.13, 0.65, 1.9, 1.65, 4.88),
      box(0, 0.18, -2.32, 1.24, 1.03, 1.31),
      ...pair(2.15, 0.14, 0.64, 2.09, 0.63, 2.12),
    ],
  ),
} satisfies Record<ShipModelId, BoardingLayout>;
