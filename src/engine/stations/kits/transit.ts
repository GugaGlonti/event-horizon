import { box } from '@/engine/characters/boardingLayout';
import { type KitPlan, kitPlan, tread } from '@/engine/stations/structureKit';

export const variants = ['Residential line', 'Airport express'] as const;
export const carWidth = 4.8,
  carDepth = 6,
  platformDepth = 8;
export const nearDock = 2 - platformDepth - carDepth / 2;
export const walkwayLength = 3.2,
  walkwayWidth = 2.5;
export const cabinSide = 2.238;

export function plan(variant = 0): KitPlan {
  if (!variants[variant]) throw new RangeError('Unknown transit service');
  const express = variant === 1;
  const dz = express ? -14 : -20;
  const p = kitPlan('16', 'Public Transportation', 12, 5.6, platformDepth * 2 + carDepth - dz);
  // Face the same direction at both stops. A symmetric through-car can be boarded
  // from either end. Its single live support is the only tread between platforms.
  p.spawn = [0, 0, express ? nearDock : -1.28];
  p.drives.push({
    id: 'line',
    label: 'Call / ride tram',
    kind: 'tram',
    at: [0, 0, nearDock],
    range: 4.85,
    seconds: express ? 2.8 : 4.5,
    tram: { width: carWidth, depth: carDepth, dz },
  });
  const centre = nearDock + dz / 2;
  const track = carDepth - dz;
  p.pieces.push(
    {
      model: 'Chassis',
      drive: 'line',
      travel: [0, 0, dz],
      at: [0, 0, nearDock],
      layer: 'deck',
      explode: [0, 1.05, 1],
    },
    {
      model: 'Car roof',
      drive: 'line',
      travel: [0, 0, dz],
      at: [0, 0, nearDock],
      layer: 'roof',
      explode: [0, 3.8, 0.8],
      solid: [4.66, 0.35, 5.98],
      solidOffset: [0, 3.02, 0],
    },
    { model: 'Guideway', at: [0, 0, centre], explode: [0, 1.24, 0] },
    { model: 'Tunnel', at: [0, 0, centre], layer: 'roof', explode: [0, 4.6, -4] },
  );
  for (const s of [-1, 1]) {
    p.pieces.push({
      model: 'Carriage',
      at: [s * cabinSide, 0, nearDock],
      turn: s === 1 ? 0 : Math.PI,
      drive: 'line',
      travel: [0, 0, dz],
      solid: [0.85, 2.95, 5.96],
      solidOffset: [-0.27 * s, 1.475, 0],
      explode: [3 * s, 1.05, 0.8],
    });
    p.obstacles.push(box(s * 3.1, 1.95, centre, 0.18, 4.4, track));
  }
  p.obstacles.push(box(0, 4.09, centre, 6.12, 0.34, track));
  for (const s of [1, -1]) {
    const z = centre + (s * (track + platformDepth)) / 2;
    const turn = s === 1 ? 0 : Math.PI;
    const dock = z - 4 * s;
    const stop = s === 1 ? 'A' : 'B';
    const destination = s === 1 ? 'Residential' : 'Interchange';
    const beltX = express ? -1.94 * s : 0;
    const beltZ = z - 1.28 * s;
    p.floor.push(tread(0, 0, z, p.width, platformDepth));
    p.pieces.push(
      { model: 'Platform', at: [0, 0, z], turn, layer: 'deck', explode: [0, 0, 2.9 * s] },
      { model: 'Station', at: [0, 0, z], turn, explode: [0, 1.2, 2.9 * s] },
      { model: 'Concourse', at: [0, 0, z], turn, layer: 'roof', explode: [0, 3.8, 3 * s] },
      { model: 'Walkway', at: [beltX, 0, beltZ], turn, explode: [-1.6 * s, 0.9, 3.4 * s] },
    );
    p.signs.push(
      { text: `${stop}  /  ${destination}`, at: [0, 4.23, dock + 0.42 * s], turn, width: 4.45 },
      { text: 'Route map', at: [2.32 * s, 1.46, z + 0.695 * s], turn, width: 1.04 },
      { text: 'Waiting area', at: [-4.25 * s, 2.54, dock + 0.218 * s], turn, width: 2.33 },
    );
    p.anchors.push(
      {
        id: `map-${stop}`,
        kind: 'use',
        label: 'Check route map',
        at: [1.14 * s, 0, z + 1.12 * s],
        range: 1.5,
        needs: ['power'],
        result: `Line 16 · ${destination} · Board and press E to travel`,
      },
      {
        id: `seat-${stop}`,
        kind: 'sit',
        label: 'Wait on platform',
        at: [-4.05 * s, 0, z],
        pose: [-5.096 * s, 0.472, z],
        yaw: (-s * Math.PI) / 2,
        range: 0.96,
      },
    );
    p.belts.push({
      at: [beltX, 0, beltZ],
      width: walkwayWidth,
      depth: walkwayLength,
      speed: express ? 1.6 : 0.62,
    });
    for (const side of [-1, 1]) {
      p.obstacles.push(
        box(5.83 * side, 2.8, z, 0.34, 5.6, platformDepth),
        box(side * 4.25, 2.7, dock + 0.081 * s, 3.5, 5.4, 0.162),
        box(beltX + side * 1.35, 0.476, beltZ, 0.172, 0.952, walkwayLength),
      );
    }
    p.obstacles.push(
      box(0, 5.32, z, 12, 0.56, platformDepth),
      box(0, 4.45, dock + 0.21 * s, 5, 0.9, 0.42),
      box(2.32 * s, 0.89, z + 0.433 * s, 1.16, 1.78, 0.5),
      box(-5.116 * s, 0.53, z, 1.012, 1.06, 3.25),
    );
  }
  return p;
}
