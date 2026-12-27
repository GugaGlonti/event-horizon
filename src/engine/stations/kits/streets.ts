import { box } from '@/engine/characters/boardingLayout';
import type { Street } from '@/engine/planetary/cityPlan';
import { type ConstructionData, instance } from '../destination';
import { rotate } from '../structureFrame';
import { type KitPlan, kitPlan, tread } from '../structureKit';

export const layouts = ['Civic boulevard', 'Market promenade'] as const;
export const blockSize = { width: 17.6, height: 8.8, length: 24, road: 5.6 } as const;
const mid = 2 - blockSize.length / 2;
const clockZ = mid - 2.1;

function arcade(p: KitPlan, site: ConstructionData, s: number, z: number) {
  const turn = (-s * Math.PI) / 2;
  const x = s * 6.3;
  const side = s < 0 ? 'west' : 'east';
  const id = `${side}-entry`;
  p.pieces.push({ model: 'Arcade', at: [x, 0, z], turn, explode: [s * 2.7, 0.8, 0] });
  p.drives.push({
    id,
    label: 'Arcade entry',
    kind: 'auto',
    at: [x, 0, z],
    range: 2.4,
    seconds: 0.49,
  });
  p.obstacles.push(
    box(s * 8.62, 1.56, z, 0.24, 3.12, 8.52),
    box(x, 2.973, z, 0.26, 0.54, 2.26),
    box(s * 6.45, 3.34, z, 4.52, 0.38, 8.56),
  );
  for (const t of [-1, 1]) {
    p.obstacles.push(
      box(x, 1.59, z + t * 2.68, 0.22, 3.18, 3.16),
      box(s * 7.45, 1.59, z + t * 4.18, 2.35, 3.18, 0.16),
      box(s * 4.48, 1.59, z + t * 3.94, 0.37, 3.18, 0.36),
    );
    p.pieces.push({
      model: 'Leaf',
      at: [x, 1.35, z + t * 0.55],
      turn,
      drive: id,
      travel: [0, 0, t * 1.1],
      solid: [0.097, 2.7, 1.1],
      explode: [-s * 1.6, 0.4, t * 0.54],
    });
  }
  p.signs.push({
    text: s === -1 ? 'Civic arcade' : 'Arcade 19',
    at: [s * 3.842, 3.48, z],
    turn,
    width: 2.58,
  });
  site.masses.push(
    { id: `${side}-row`, at: [s * 7.47, 4.34, z], size: [2.52, 8.68, 8.54] },
    { id: `${side}-portico`, at: [s * 5.25, 3.46, z], size: [2.15, 0.62, 8.54] },
  );
  site.marks?.push({ id: `${side}-door`, kind: 'entrance', at: [s * 5.03, 0, z], turn: -turn });
}

function shelter(p: KitPlan, site: ConstructionData, s: number) {
  const x = s * 5.2,
    z = -3.76;
  const turn = (-s * Math.PI) / 2;
  p.pieces.push({ model: 'Transit stop', at: [x, 0, z], turn, explode: [s * 1.24, 0.54, 1.45] });
  p.obstacles.push(
    box(s * 6.125, 1.36, z, 0.16, 2.72, 4.4),
    box(x, 2.789, z, 2.2, 0.35, 4.74),
    box(s * 5.587, 0.533, z, 0.837, 1.066, 2.72),
  );
  for (const d of [-1, 1]) p.obstacles.push(box(s * 5.57, 1.32, z + d * 2.16, 1.21, 2.64, 0.132));
  for (let i = 0; i < 3; i++) {
    const seatZ = z + (i - 1) * 0.84;
    p.anchors.push({
      id: `bench-${i}`,
      label: 'Wait for tram',
      kind: 'sit',
      at: [s * 4.39, 0, seatZ],
      range: 0.8,
      pose: [s * 5.48, 0.514, seatZ],
      yaw: -turn,
    });
  }
  p.signs.push({ text: 'Tram 19', at: [s * 4.08, 2.797, z], turn, width: 2.07 });
  // The stop flag extends above the roofline when a request is latched.
  p.drives.push({
    id: 'signal',
    kind: 'switch',
    label: 'Tram stop signal',
    at: [s * 1.53, 0, -1.23],
    range: 1.88,
    needs: ['power'],
    seconds: 0.72,
  });
  p.pieces.push(
    {
      model: 'Semaphore',
      at: [s * 3.23, 0, -1.63],
      explode: [s * 0.73, 1.15, 0],
      solid: [0.38, 1.43, 0.38],
      solidOffset: [0, 0.715, 0],
    },
    {
      model: 'Flag',
      at: [s * 3.23, 0, -1.63],
      drive: 'signal',
      travel: [0, 1.39, 0],
      explode: [s * 0.73, 2.54, 0],
    },
  );
  site.masses.push({ id: 'stop', at: [s * 5.2, 1.47, z], size: [2.2, 2.94, 4.75] });
  site.marks?.push({ id: 'platform', kind: 'boarding', at: [s * 3.6, 0, z], turn: -turn });
}

export function plan(variant = 0): KitPlan {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown street layout');
  const { width, height, length } = blockSize;
  const p = kitPlan('19', 'Urban Streets & Public Spaces', width, height, length);
  p.endProfile = { width: 12, height: 5 };
  p.floor.push(tread(0, 0, mid, width, length));
  const site: ConstructionData = {
    masses: [{ id: 'paving', at: [0, -0.106, mid], size: [width, 0.212, length] }],
    marks: [
      { id: 'crossing', kind: 'route', at: [0, 0, mid] },
      { id: 'street-view', kind: 'camera', at: [0, 1.66, 0] },
      { id: 'arcade-square', kind: 'conversation', at: [0, 0, mid - 1.6] },
    ],
  };
  p.site = site;
  const hand = variant === 0 ? 1 : -1;
  p.pieces.push(
    { model: 'Boulevard', at: [0, 0, mid], layer: 'deck', explode: [0, -0.67, 0] },
    { model: 'Clock', at: [0, 0, clockZ], explode: [0, 2.12, 0] },
  );
  p.signs.push({
    text: variant ? 'Market square' : 'Civic square',
    at: [0, 3.68, clockZ + 0.165],
    width: 3.26,
  });
  p.obstacles.push(
    box(0, 4.2, clockZ, 7.53, 0.81, 0.38),
    box(0, 3.68, clockZ, 3.42, 0.746, 0.34),
    box(0, 5.27, clockZ, 1.97, 1.94, 0.39),
  );
  for (const s of [-1, 1]) {
    const z = mid + s * hand * 5.96;
    arcade(p, site, -s, z);
    p.pieces.push({
      model: 'Streetlight',
      at: [s * 3.24, 0, mid],
      turn: s > 0 ? Math.PI : 0,
      explode: [s * 1.2, 0.52, 0],
    });
    for (const d of [-1, 1])
      p.obstacles.push(box(s * 3.24, 2.24, mid + d * 3.89, 0.344, 4.48, 0.344));
    p.obstacles.push(
      box(s * 3.69, 2.19, clockZ, 0.29, 4.38, 0.33),
      box(s * 8.678, 0.728, mid, 0.18, 1.456, 3.46),
      box(s * 8.678, 0.728, z, 0.18, 1.456, 8.66),
    );
    p.pieces.push({
      model: 'Alley',
      at: [s * 8.678, 0, mid],
      turn: (-s * Math.PI) / 2,
      explode: [s * 3.2, 1.56, 0],
    });
    site.marks?.push({
      id: s < 0 ? 'west-alley' : 'east-alley',
      kind: 'route',
      at: [s * 7.58, 0, mid],
    });
  }
  site.masses.push({ id: 'clock', at: [0, 4.84, clockZ], size: [7.59, 2.74, 0.4], landmark: true });
  shelter(p, site, hand);
  for (const d of [-1, 1]) {
    const x = -hand * (variant === 1 ? 6.08 : 5.34);
    const z = -16 + d * 2.18;
    p.pieces.push({
      model: 'Plaza garden',
      at: [x, 0, z],
      solid: [1.89, 1.06, 1.89],
      solidOffset: [0, 0.53, 0],
      explode: [-hand * 2.52, 0.86, d * 1.6],
    });
    p.obstacles.push(box(x, 1.64, z, 0.46, 1.5, 0.46), box(x, 2.84, z, 1.95, 1.44, 1.95));
  }
  if (variant === 1) {
    p.pieces.push({
      model: 'Fruit stall',
      at: [5.87, 0, -16],
      turn: -Math.PI / 2,
      solid: [1.2, 1.18, 2.1],
      solidOffset: [0, 0.59, 0],
      explode: [1.2, 1.8, 0],
    });
    for (const d of [-1, 1]) p.obstacles.push(box(6.32, 1.59, -16 + d * 0.96, 0.097, 1.62, 0.097));
    p.obstacles.push(box(5.87, 2.42, -16, 1.6, 0.38, 2.25));
    p.signs.push({
      text: 'Citrus stand',
      at: [5.039, 2.348, -16],
      width: 1.76,
      turn: -Math.PI / 2,
    });
    p.anchors.push({
      id: 'citrus',
      kind: 'use',
      label: 'Browse fruit',
      at: [4.16, 0, -16],
      range: 0.89,
      result: 'Blood oranges, limes and pomelos',
    });
    site.masses.push({ id: 'stall', at: [5.87, 1.3, -16], size: [1.6, 2.6, 2.25] });
  }
  return p;
}

/** Lay a pedestrian-scale section on a cityPlan road in the same city tangent frame.
 * Roads run along local +X and include 0.12 road widths of joint overlap at each end.
 * The kit's longitudinal axis is -Z and its origin sits two metres past the entry. */
export function placeOnStreet(key: string, road: Street, variant = 0, offset = 0) {
  const p = plan(variant);
  const [length, thickness, width] = road.size;
  if (
    !Number.isFinite(offset) ||
    width < p.width ||
    2 * Math.abs(offset) + p.length > length - 0.24 * width
  )
    throw new RangeError('Street section does not fit between intersections');
  const turn = 2 * Math.atan2(road.orientation[1], road.orientation[3]) - Math.PI / 2;
  const [dx, , dz] = rotate([0, 0, -mid - offset], turn);
  const [x, y, z] = road.center;
  return instance(key, p, [x + dx, y + thickness / 2, z + dz], turn);
}
