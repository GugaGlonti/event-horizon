import { haven } from '@/engine/stations/haven';
import type { PortBatch } from './terminalGeometry';

const white = '#f1eddd',
  blue = '#253951',
  ink = '#16232a',
  jade = '#23b19c',
  orange = '#d96a31',
  amber = '#ffd07e';

function rover(m: PortBatch, light: PortBatch, x: number, z: number, medic: boolean) {
  m.box(ink, x, 0.58, z, 5.1, 0.05, 10.4);
  m.box(white, x, 2.1, z, 4.4, 1.9, 9.3);
  m.box(blue, x, 3.54, z + 2, 4, 1.45, 3.8);
  m.box(white, x, 4.39, z + 2, 4.25, 0.25, 4.13);
  m.box(medic ? jade : orange, x, 2.25, z, 4.53, 0.39, 9.46);
  if (medic) m.box(white, x, 3.77, z - 2.27, 4.3, 1.5, 4.68);
  for (const s of [-1, 1]) {
    light.box(amber, x + s * 1.52, 2, z + 4.68, 0.78, 0.45, 0.18);
    light.box(medic ? '#68e2ff' : amber, x + s, 4.68, z + 2, 0.85, 0.27, 0.68);
    m.box(white, x + s * 1.94, 3.62, z + 3.94, 0.18, 1.37, 0.19);
    for (const end of [-1, 1]) m.box(ink, x + s * 2.08, 1.46, z + end * 2.82, 0.77, 1.79, 1.72);
  }
}

// A fixed ambulance craft on a separate service stand. Both flight berths
// remain available to the station simulation at all times.
function shuttle(m: PortBatch, light: PortBatch) {
  const { shuttleX: x, shuttleZ: z } = haven;
  m.box(ink, x, 2.18, z, 11, 0.05, 18);
  m.box(white, x, 6.1, z - 2, 7.8, 5.8, 14);
  m.box(blue, x, 6.3, z + 5.88, 7.6, 4.03, 5);
  m.box(white, x, 4.35, z + 6.85, 7.89, 1.91, 7);
  m.box(white, x, 6.72, z + 8.87, 7.67, 0.66, 3.6);
  m.box(white, x, 8.87, z, 7.9, 0.45, 13);
  m.box(jade, x, 4.53, z + 10.41, 7.9, 0.55, 0.18);
  m.box(ink, x, 4.06, z + 10.54, 4.5, 0.4, 0.21);
  m.box(jade, x, 9.15, z - 1, 4.95, 0.1, 1.5);
  m.box(jade, x, 9.15, z - 1, 1.5, 0.1, 5);
  for (const s of [-1, 1]) {
    const tx = x + 5.2 * s;
    m.box(white, tx, 5.46, z - 4, 4.62, 3.21, 12);
    m.box(jade, tx, 5.51, z - 4, 4.77, 0.67, 12.12);
    m.box(ink, tx, 5.34, z + 2, 3.92, 2.36, 0.33);
    m.box(white, tx, 7.59, z - 6, 1.25, 2.3, 4.38);
    m.beam(white, [x + 3.75 * s, 8.8, z + 5.5], [x + 3.75 * s, 5.4, z + 10.31], 0.52);
    m.beam(blue, [x + 3.5 * s, 8.38, z + 6], [x + 3.5 * s, 7.17, z + 9.54], 0.86);
    light.box(amber, tx, 6.02, z + 2.2, 2.43, 0.17, 0.13);
    for (const dz of [-5, 6]) {
      m.box(ink, x + 3.1 * s, 2.94, z + dz, 0.99, 1.73, 2.19);
      m.box(orange, x + 8.2 * s, 2.16, z + dz, 0.28, 0.05, 8.6);
    }
    light.box('#ffffff', x + s * 3, 5, z + 10.42, 0.84, 0.42, 0.18);
  }
}

function cargo(m: PortBatch, x: number, y: number, z: number, paint: string) {
  m.box(paint, x, y, z, 5.2, 3.02, 5.8);
  for (const s of [-1, 1]) {
    m.box(blue, x + s * 2, y, z, 0.32, 3.17, 5.94);
    m.box(ink, x, y + 1.47 * s, z, 5.32, 0.19, 5.96);
  }
  m.box('#d9d4bf', x, y, z + 2.95, 2.5, 1.57, 0.14);
  m.box(ink, x, y + 0.31, z + 3.05, 1.7, 0.3, 0.14);
}
export function serviceYard(m: PortBatch, light: PortBatch) {
  shuttle(m, light);
  rover(m, light, haven.clinic, -48, true);
  rover(m, light, haven.supply + 2, 6, false);
  cargo(m, haven.supply + 2, 2.13, -2, orange);
  for (let i = 0; i < 4; i++) {
    const x = haven.supply + 1 + i * 5.7;
    cargo(m, x, 2.12, -32, i % 2 ? white : orange);
    if (i !== 1) cargo(m, x, 5.23, -32, i % 2 ? orange : white);
    cargo(m, x, 2.12, -38, i % 2 ? blue : white);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      m.box('#edce92', side * 113, 0.57, 43 - i * 11, 0.38, 0.04, 5.62);
      m.box('#455459', side * 137, 0.56, 45 - i * 13, 55, 0.02, 0.15);
    }
    for (let i = 0; i < 7; i++) {
      const x = side * (8 + i * 12);
      m.box('#334853', x, 0.57, -66, 0.22, 0.025, 31);
      m.box(white, x, 0.93, -51, 9.6, 0.76, 1.32);
      light.box(amber, x, 1.33, -51, 3.6, 0.07, 0.5);
    }
  }
}
