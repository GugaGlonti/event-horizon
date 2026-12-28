import { eclipseRoom, keel, liftHalf } from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  dark,
  type EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
  shell,
} from './eclipseParts';
import { floorDial } from './elevatorInlay';
import type { PortBatch } from './terminalGeometry';

// Flush insets on both sides of the mast. Keep the tall repeated bands
// within the observatory geometry budget by leaving buried faces out.
function sidePanel(
  m: PortBatch,
  paint: string,
  dx: number,
  y: number,
  dz: number,
  w: number,
  h: number,
) {
  const a = z + dz - w / 2,
    b = a + w;
  const bottom = y - h / 2,
    top = y + h / 2;
  m.face(paint, [x + dx, bottom, a], [x + dx, top, a], [x + dx, top, b], [x + dx, bottom, b]);
}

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
  // Bridge the door track at both stops without entering the car's sweep.
  for (const y of [low, high]) m.box(brass, x, y - 0.02, gate, 3.2, 0.046, 0.36);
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
        for (const dir of [-1, 1]) {
          const u = x + d * 2.34;
          const v = gate + 0.26;
          light.face(
            amber,
            [u, y + 0.21 * sign, v],
            [u + dir * 0.32, y, v],
            [u + dir * 0.32, y + 0.074, v],
            [u, y + 0.21 * sign + 0.074, v],
          );
        }
      }
    }
    for (const t of [-1, 1]) {
      m.box(brass, x + d * 3.205, mid, z + t * 2.94, 0.066, h + 4, 0.15);
      m.pane(bronze, x + d * 2.75, mid, z - 3.302, 0.12, h + 4);
    }
  }
  for (let i = 0; i < 16; i++) {
    const y = low + 5 + i * 5.4;
    light.pane(amber, x, y, gate - 0.12, 4, 0.14);
    m.pane(iron, x, y + 0.28, z - 3.304, 5.94, 0.18);
    for (const d of [-1, 1]) {
      sidePanel(m, dark, 3.21 * d, y + 0.28, 0, 5.75, 0.28);
      sidePanel(m, brass, 3.215 * d, y + 0.28, 0, 5.7, 0.046);
      sidePanel(light, amber, 3.22 * d, y + 0.28, 2.36, 0.48, 0.1);
      m.pane(bronze, x + d * 1.37, y + 1.75, gate - 0.1, 0.046, 2.92);
    }
  }
}
export function liftCar(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Observatory lift', 'cabin');
  m.box(iron, x, low - 0.085, z, 5.96, 0.17, 5.6);
  m.box(ivory, x, low + 4.08, z, 5.96, 0.16, 5.6);
  floorDial(m, x, low + 0.005, z, 1.76, brass, dark, gold, 8);
  floorDial(m, x, low + 4.166, z, 1.87, bronze, iron, brass, 8);
  m.box(iron, x, low + 2, z - 2.72, 5.96, 4, 0.16);
  for (const d of [-1, 1]) {
    m.box(ivory, x + d * 2.87, low + 2, z, 0.17, 4, 5.57);
    m.box(brass, x + d * 2.59, low + 0.008, z, 0.05, 0.01, 5.55);
    shell(
      m,
      brass,
      [x + d * 2.65, low + 1, z - 2.54],
      [x + d * 2.65, low + 1, z + 2.64],
      0.056,
      0.056,
      10,
    );
    for (const t of [-1, 1]) {
      m.box(bronze, x + d * 2.73, low + 1, z + t * 2.32, 0.16, 0.12, 0.08);

      sidePanel(m, bronze, d * 2.962, low + 2, t * 2.66, 0.19, 4);
      sidePanel(m, brass, d * 2.966, low + 2, t * 2.66, 0.041, 3.8);
      m.pane(brass, x + d * 2.23 + t * 0.46, low + 2, z + 2.784, 0.06, 3.93);
    }
    for (const y of [0.29, 3.7]) {
      sidePanel(m, bronze, d * 2.965, low + y, 0, 5.59, 0.17);
      sidePanel(m, gold, d * 2.97, low + y, 0, 5.57, 0.04);
      sidePanel(m, iron, d * 2.772, low + y, 0, 5.58, 0.42);
    }
    for (let j = -2; j <= 2; j++) {
      const centre = j * 1.04;
      sidePanel(m, brass, d * 2.78, low + 2.21, centre, 0.966, 2.38);
      sidePanel(m, '#b3a38b', d * 2.774, low + 2.21, centre, 0.902, 2.31);
      sidePanel(m, ivory, d * 2.768, low + 2.21, centre, 0.842, 2.23);
      sidePanel(m, bronze, d * 2.961, low + 2, centre, 0.03, 3.31);
      if (j % 2) {
        sidePanel(m, dark, d * 2.762, low + 2.21, centre, 0.23, 1.63);
        sidePanel(light, hot, d * 2.756, low + 2.21, centre, 0.096, 1.48);
      }
    }
    m.pane(dark, x + d * 2.23, low + 2, z + 2.785, 0.66, 3.31);
    m.pane(brass, x + d * 2.23, low + 2, z + 2.79, 0.59, 3.22);
    m.pane(bronze, x + d * 2.23, low + 2, z + 2.795, 0.54, 3.17);
    light.pane(amber, x + d * 1.69, low + 2, z + 2.79, 0.075, 3.88);
    light.box(hot, x + d * 1.65, low + 3.98, z, 0.31, 0.06, 5);
    light.box(amber, x + d * 2.73, low + 0.24, z, 0.046, 0.09, 5.57);
    m.box(bronze, x + d * 2.23, low + 2, z + 2.71, 1.18, 4, 0.13);
    light.box(amber, x + d * 1.69, low + 2, z + 2.63, 0.09, 3.88, 0.05);
    for (let i = 0; i < 5; i++) {
      m.box(dark, x + d * (i + 0.5) * 0.51, low + 2, z - 2.61, 0.49, 3.31, 0.11);
      const u = x + d * (i + 0.5) * 0.51;
      light.pane(amber, u, low + 2.94, z - 2.54, 0.35, 0.15);
      m.pane(brass, u, low + 1.81, z - 2.54, 0.024, 1.62);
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
    light.pane(amber, x, y + 2.31, gate + 0.17 * d, 2.55, 0.13);
    for (const dir of [-1, 1]) {
      m.pane(brass, x + 1.3 * dir, y + 2, gate + 0.12 * d, 0.055, 3.7);
      m.pane(bronze, x + 1.16 * dir, y + 2, gate + 0.12 * d, 0.022, 3.64);
    }
    for (const h of [0.31, 0.45, 3.56, 3.69])
      m.pane(brass, x, y + h, gate + 0.123 * d, 2.58, 0.036);
    for (let i = -4; i <= 4; i++) {
      m.pane(iron, x + i * 0.24, y + 1.23, gate + 0.12 * d, 0.028, 1.18 - 0.08 * Math.abs(i));
      m.pane(gold, x + i * 0.24, y + 3.06, gate + 0.12 * d, 0.054, 0.61 - 0.08 * Math.abs(i));
    }
  }
}
