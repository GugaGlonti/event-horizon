import { Vector3 } from 'three';
import { eclipseAxis, eclipseShield } from '@/engine/stations/eclipse';
import {
  brass,
  bronze,
  coupling,
  dark,
  type EclipseBatch,
  iron,
  ivory,
  shell,
} from './eclipseParts';
import type { Point } from './terminalGeometry';

// The station's X coordinate measures progress along the optical bench.
// Cross sections and pipe radii are perpendicular to the actual beam.
export const trussAxis = new Vector3()
  .fromArray(eclipseAxis(eclipseShield.x))
  .sub(new Vector3().fromArray(eclipseAxis(0)))
  .normalize();
const up = new Vector3(0, 0, 1).cross(trussAxis).normalize();
const side = new Vector3().crossVectors(trussAxis, up);

export const trussStart = 12,
  trussPitch = 96;

const spans = 7;
const bays = 6;
const pitch = trussPitch / bays;
export const collarSlices = 20;
const end = trussStart + spans * trussPitch;
const steel = '#9b9996',
  nickel = '#d1c9ba',
  copper = '#ce7431';
const corners = [
  [8, 7],
  [-8, 7],
  [-8, -7],
  [8, -7],
] as const;

function at(x: number, y = 0, z = 0): Point {
  const [, h, d] = eclipseAxis(x);
  return [x + up.x * y + side.x * z, h + up.y * y + side.y * z, d + up.z * y + side.z * z];
}
// Revolve the cross-section with an open centre. The two lips, inset gasket
// and inner wall all meet on the same loops, including on the far side.
function collar(k: EclipseBatch, x: number, index: number) {
  k.source('Spine coupling', index);
  const { m, light } = k;
  coupling(m, (dx) => at(x + dx), collarSlices, [
    [-2.7, 9.5, iron],
    [-2.7, 12.1, nickel],
    [-2.1, 12.4, steel],
    [-1.28, 12.4, bronze],
    [-1.12, 11.9, dark],
    [1.12, 11.9, brass],
    [1.28, 12.4, nickel],
    [2.7, 12.4, steel],
    [2.7, 9.5, dark],
    [-2.7, 9.5, dark],
  ]);
  for (const [y, z] of corners) {
    m.beam(steel, at(x - 4.2, y, z), at(x + 4.2, y, z), 1.92);
  }
  if (index % 2 === 0) {
    const tip = at(x, 17);
    for (const d of [-1, 1]) {
      const foot = index === spans ? at(x - 7, 8, 7 * d) : at(x + 7 * d, 8, 7);
      m.beam(steel, foot, tip, 0.54);
    }
    m.beam(iron, at(x, 11), tip, 0.82);
    light.box('#ff301b', ...tip, 1.26, 1.26, 1.26);
  }
}

export function instrumentTruss(k: EclipseBatch) {
  const { m } = k;
  k.source('Optical bench', 'bus');
  shell(m, '#292627', at(-46), at(end), 2.85, 2.85, 16);
  // Longitudinal chords carry the triangular web. Keep the warm supply and
  // return exposed on the window side, clear of the diagonals behind them.
  for (const [y, z] of corners) shell(m, nickel, at(-46, y, z), at(end, y, z), 0.58, 0.58, 10);
  for (const [id, y, z, r, paint] of [
    ['supply', 1.72, 9.05, 1.42, copper],
    ['return', -1.46, 9.05, 1.14, '#9d4f22'],
    ['upper', 6.8, -1.7, 1.15, steel],
    ['lower', -5.5, -4, 1.08, bronze],
    ['rear', 0, -6, 1.33, iron],
  ] as const) {
    k.source('Instrument pipe', id);
    shell(m, paint, at(-46, y, z), at(end, y, z), r, r, z > 0 ? 28 : 14);
    if (id !== 'supply' && id !== 'return') continue;
    // The lines are only 3.18 m apart. The nuts share a saddle but keep
    // separate compression seals with clearance between the two rims.
    coupling(m, (x) => at(x, y, z), 10, [
      [-44.7, r + 0.26, dark],
      [-41.5, r + 0.26, nickel],
      [-41.27, r + 0.29, brass],
      [-40.1, r + 0.29, nickel],
      [-39.84, r + 0.12, bronze],
      [-39.2, r + 0.12, dark],
      [-39.2, r - 0.02, dark],
    ]);
    for (let x = trussStart + 2 * pitch; x < end; x += 2 * pitch) {
      if ((x - trussStart) % trussPitch === 0) continue;
      shell(m, bronze, at(x - 1.6, y, z), at(x + 1.6, y, z), r + 0.19, r + 0.19, 8);
    }
  }
  for (let i = 0; i < spans * bays; i++) {
    const x = trussStart + i * pitch;
    k.source('Truss bay', i);
    for (const [j, [y, z]] of corners.entries()) {
      const [h, d] = corners[(j + 1) % 4] ?? corners[0];
      const flip = (i + j) % 2;
      // Both ends terminate inside the chords. Omit their hidden caps.
      shell(
        m,
        j % 2 ? steel : '#afa596',
        at(x, flip ? y : h, flip ? z : d),
        at(x + pitch, flip ? h : y, flip ? d : z),
        0.45,
        0.45,
        4,
      );
      if (i % 2 === 0 && j !== 0) shell(m, iron, at(x, y, z), at(x, h, d), 0.56, 0.56, 4);
    }
    if (i % 2 === 0) {
      m.beam(steel, at(x, -7.95, 7), at(x, 7.95, 7), 1.17);
      m.beam(iron, at(x, -3.6, 8), at(x, 3.6, 8), 1.83);
      if (i % bays !== 0) {
        m.beam(steel, at(x, -3.15, 10.6), at(x, 3.15, 10.6), 1.26, 0.62);
        for (const d of [-1, 1]) {
          m.beam(steel, at(x, 3.15 * d, 10.6), at(x, 4.4 * d, 7), 0.91);
          m.beam(brass, at(x, 3.15 * d, 10.55), at(x, 3.15 * d, 11.19), 0.73);
        }
      }
    }
  }
  for (let i = 0; i <= spans; i++) collar(k, trussStart + i * trussPitch, i);

  k.source('Instrument adapter', 'receiver');
  receiver(k);
  shell(m, dark, at(3), at(11), 10.85, 10.85, 20, true);
  shell(m, brass, at(5), at(6), 11, 11, 20);
  shieldAdapter(k);
}

function receiver({ m }: EclipseBatch) {
  // Seat the drum in the tapered nose, with a recessed seal behind the
  // polished shoulder. The stays land on the outer part of the taper.
  coupling(m, at, 24, [
    [-44.6, 12.34, steel],
    [-43.25, 12.34, nickel],
    [-42.8, 11.9, iron],
    [-42.8, 10.1, dark],
    [-42.2, 9.8, dark],
    [-40.85, 9.8, brass],
    [-40.55, 10.07, nickel],
    [-39.4, 10.07, steel],
    [-38.4, 8.6, iron],
    [3.1, 8.6, iron],
  ]);
  for (const [y, z] of corners) {
    coupling(m, (x) => at(x, y, z), 8, [
      [-43.12, 1.48, iron],
      [-42.12, 1.48, steel],
      [-41.6, 1.16, brass],
      [-40.2, 1.16, nickel],
      [-39.92, 0.88, dark],
      [-39.04, 0.88, steel],
      [-38.8, 0.57, dark],
    ]);
  }
  for (const d of [-1, 1]) {
    m.box(iron, ...at(-42.28, 0.25, 10.1 * d), 1.46, 8.35, 2.4);
    for (const y of [-3.32, 3.8]) {
      m.box(brass, ...at(-41.49, y, 10.43 * d), 0.42, 0.68, 0.68);
    }
    for (const y of [-1, 1]) {
      m.beam(steel, at(-43, 11.44 * y, 3.2 * d), at(-38.3, 8.06 * y, 2.46 * d), 0.85, 1.08);
      m.box(brass, ...at(-42.68, 11.35 * y, 1.55 * d), 0.51, 0.59, 0.59);
    }
  }
}

function shieldAdapter(k: EclipseBatch) {
  const { m } = k;
  k.source('Instrument adapter', 'shield');
  shell(m, iron, at(end - 1), at(end + 4), 10.9, 10.9, 20, true);
  // The axis meets the centre of the disc behind the motor. Seat the short
  // reducer in the forward socket, which faces straight down station X.
  const { x, y, z } = eclipseShield;
  const socket = (offset: number): Point => [x + offset, y, z];
  const base = at(end + 4);
  const nose = socket(-63);
  const reducer = (t: number): Point => [
    base[0] + (nose[0] - base[0]) * t,
    base[1] + (nose[1] - base[1]) * t,
    base[2] + (nose[2] - base[2]) * t,
  ];
  shell(m, ivory, reducer(-0.14), nose, 9.3, 7.5, 24);
  for (const t of [0.18, 0.47, 0.76]) {
    const r = 9.6 - t * 1.6;
    shell(m, t === 0.18 ? brass : iron, reducer(t - 0.03), reducer(t + 0.03), r, r - 0.1, 20);
  }
  shell(m, iron, socket(-68), socket(-62), 9.35, 10.7, 24, true);
  shell(m, brass, socket(-68.1), socket(-67.4), 9.55, 9.55, 24);
}
