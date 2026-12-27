import { eclipseRoom, keel, liftHalf } from '@/engine/stations/eclipse';
import { amber, brass, bronze, dark, type EclipseBatch, hot, iron, ivory } from './eclipseParts';

const { mastX: x, mastZ: z } = keel;
const low = keel.y + keel.deck,
  high = eclipseRoom[1];
const gate = z + liftHalf;

// The upper and lower doors slide vertically in the same guide channels.
export function liftShaft(k: EclipseBatch) {
  const { m, light } = k;
  const h = high - low;
  const mid = (low + high) / 2 + 2;
  k.source('Observatory lift', 'guides');
  m.box(iron, x, mid, gate, 6, h - 4, 0.18);
  m.box(iron, x, mid, z - 3.18, 6.4, h + 4, 0.22);
  for (const d of [-1, 1]) {
    m.box(bronze, x + 3.1 * d, mid, z, 0.2, h + 4, 6.4);
    m.box(iron, x + d * 2.35, mid, gate, 1.5, h + 4, 0.24);
    for (const level of [low, high]) {
      m.box(brass, x + d * 1.67, level + 2, gate + 0.15, 0.19, 4.1, 0.19);
      light.box(amber, x + d * 1.67, level + 2, gate + 0.26, 0.068, 3.8, 0.06);
      m.box(dark, x + d * 2.34, level + 2, gate + 0.2, 1.1, 4, 0.09);
      for (let i = 0; i < 3; i++) {
        const y = level + 1.6 + i * 0.38;
        const sign = level === low ? 1 : -1;
        light.beam(
          amber,
          [x + 2.34 * d - 0.32, y, gate + 0.26],
          [x + 2.34 * d, y + 0.21 * sign, gate + 0.26],
          0.064,
        );
        light.beam(
          amber,
          [x + 2.34 * d + 0.32, y, gate + 0.26],
          [x + 2.34 * d, y + 0.21 * sign, gate + 0.26],
          0.064,
        );
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const y = low + 5 + i * 5.4;
    light.box(amber, x, y, gate - 0.11, 4, 0.14, 0.05);
  }
}
export function liftCar(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Observatory lift', 'cabin');
  m.box(iron, x, low - 0.08, z, 6, 0.17, 6);
  m.box(ivory, x, low + 4.08, z, 6, 0.16, 6);
  m.box(iron, x, low + 2, z - 2.92, 6, 4, 0.16);
  for (const d of [-1, 1]) {
    m.box(ivory, x + d * 2.87, low + 2, z, 0.17, 4, 5.9);
    m.box(brass, x + d * 2.68, low + 1, z, 0.1, 0.11, 5.7);
    light.box(hot, x + d * 1.65, low + 3.98, z, 0.31, 0.06, 5);
    light.box(amber, x + d * 2.73, low + 0.24, z, 0.046, 0.09, 5.9);
    m.box(bronze, x + d * 2.23, low + 2, z + 2.81, 1.18, 4, 0.13);
    light.box(amber, x + d * 1.69, low + 2, z + 2.73, 0.09, 3.88, 0.05);
    for (let i = 0; i < 5; i++) {
      m.box(dark, x + d * (i + 0.5) * 0.51, low + 2, z - 2.81, 0.49, 3.31, 0.11);
      light.box(amber, x + d * (i + 0.5) * 0.51, low + 2.94, z - 2.74, 0.35, 0.15, 0.06);
    }
  }
}
export function liftDoor(k: EclipseBatch, upper: boolean) {
  const { m, light } = k;
  const y = upper ? high : low;
  k.source('Observatory lift', upper ? 'upper' : 'lower');
  m.box(bronze, x, y + 2, gate, 3.22, 4, 0.16);
  for (const d of [-1, 1]) {
    m.box(ivory, x, y + 2, gate + 0.09 * d, 2.88, 3.72, 0.05);
    m.box(iron, x, y + 2.31, gate + 0.13 * d, 2.82, 0.59, 0.05);
    light.box(amber, x, y + 2.31, gate + 0.17 * d, 2.55, 0.13, 0.04);
  }
}
