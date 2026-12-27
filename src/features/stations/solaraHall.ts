import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { lobbyZ, surveyBerth, surveyHall } from '@/engine/stations/solara';
import { tree } from './havenGarden';
import type { PortBatch } from './terminalGeometry';

const chalk = '#eee7d7',
  bronze = '#a96539',
  iron = '#29323d',
  petrol = '#123742',
  gold = '#ffd07d',
  ice = '#87ffff';
const floor = surveyBerth[1] + surveyDeckY;
const { gate, waitingRows, waitingZ, halfWidth } = surveyHall;
const front = lobbyZ,
  back = surveyBerth[2] + surveyHall.back;

function gallery(m: PortBatch, l: PortBatch, g: PortBatch) {
  const end = surveyBerth[2] + surveyHall.mouth,
    z = (front + end) / 2,
    d = end - front;
  m.box(iron, gate, floor - 2.36, z, 6.25, 4.52, d);
  m.box('#87969d', gate, floor - 0.1, z, 6, 0.2, d);
  m.box(petrol, gate, floor + 3.45, z, 6.3, 0.26, d);
  for (const s of [-1, 1]) {
    const x = gate + s * 2.85;
    g.box('#72bddd', x, floor + 1.9, z, 0.09, 3, d);
    m.box(chalk, x, floor + 0.29, z, 0.27, 0.58, d);
    l.box(gold, x, floor + 0.61, z, 0.32, 0.07, d);
    l.box(ice, gate + 1.26 * s, floor + 0.015, z, 0.085, 0.02, d);
    m.box(petrol, gate + 2.25 * s, floor + 1.62, end, 1.52, 3.24, 0.18);
    m.box(chalk, gate + 1.53 * s, floor + 1.62, end, 0.18, 3.24, 0.28);
    l.box(ice, gate + 1.43 * s, floor + 1.62, end, 0.045, 3.24, 0.31);
    for (let i = 0; i < 10; i++) {
      const p = front + (i * d) / 9;
      m.box(iron, x, floor + 1.82, p, 0.21, 3.62, 0.25);
      if (s === 1) l.box('#ffe0a6', gate, floor + 3.29, p, 3, 0.08, 0.2);
    }
  }
  m.box(iron, gate, floor + 2.87, end, 3, 0.82, 0.32);
  m.box(iron, gate, floor + 3.58, front, 6, 1.1, 0.55);
  l.box(ice, gate, floor + 3, front, 5.7, 0.11, 0.63);
  m.box(iron, 17.5, floor - 2.36, 65.4, 9, 4.5, 9.3);
}
function seating(m: PortBatch, l: PortBatch) {
  for (const x of waitingRows) {
    const z = waitingZ + surveyBerth[2];
    m.box(iron, x, floor + 0.22, z, 5.7, 0.44, 1.24);
    m.box('#b4663f', x, floor + 0.72, z - 0.5, 5.78, 0.51, 0.27);
    for (let i = -2; i <= 2; i++) m.box('#188888', x + 1.14 * i, floor + 0.47, z, 1.08, 0.18, 1.13);
    m.box(bronze, x, floor + 8, z - 2, 1.42, 16, 1.4);
    l.box(gold, x, floor + 8, z - 1.23, 0.17, 15.9, 0.14);
    m.drum(petrol, x, z - 2, floor, floor + 1.3, 0.74);
  }
}

// The lower lounge has an unobstructed cross aisle. The mezzanine, stairs
// behind the rear glazing and travellers upstairs are scenery.
export function solaraHall(m: PortBatch, l: PortBatch, g: PortBatch) {
  gallery(m, l, g);
  seating(m, l);
  const mid = (front + back) / 2;
  m.box(iron, 0, -38, mid, 110, 4.65, 25);
  m.box('#bc9d76', 0, floor - 0.16, mid, 104, 0.32, 24);
  m.box('#704329', 0, -15, back - 11, 105, 44, 1);
  m.box(petrol, 0, -15, front + 0.2, 107, 6.8, 2.1);
  l.box('#ffb050', 0, -18.54, front, 106, 0.22, 2.1);
  m.box(chalk, 0, -15, mid, 108, 5, 24);
  m.box(chalk, 0, 6, mid, 110, 5, 25);
  for (const s of [-1, 1]) {
    const edge = gate + s * 2.85,
      x = (s * halfWidth + edge) / 2,
      w = Math.abs(s * halfWidth - edge);
    g.pane('#ffce8b', x, (floor - 18.5) / 2, front, w, -18.5 - floor);
    m.box(petrol, x, floor + 0.35, front, w, 0.7, 0.45);
    m.box(chalk, s * 53.5, -15, mid, 3, 44, 25);
    l.box(gold, s * 51.7, -15, front - 0.56, 0.34, 41, 0.6);
    m.box(bronze, s * 29, -3, front - 2, 1, 16, 1);
    m.box(iron, s * 2.8 + gate, floor + 1.6, front, 0.31, 3.21, 0.4);
    l.box(ice, s * 2.57 + gate, floor + 1.6, front, 0.14, 3.21, 0.41);
    for (let i = 0; i < 24; i++) {
      m.box(chalk, s * (7 + i * 0.68), floor + 0.86 + i * 0.94, back - 5, 0.72, 1.15, 6);
      l.box(gold, s * (7 + i * 0.68), floor + 1.38 + i * 0.94, back - 1.97, 0.69, 0.1, 0.12);
    }
    m.beam(bronze, [s * 7, floor + 2.4, back - 1.9], [s * 23, floor + 24.5, back - 1.9], 0.27);
    for (const x of [s * 39, s * 23]) {
      m.drum(bronze, x, front - 7, -12.5, -11, 2.2);
      tree(m, x, -11, front - 7, 11);
    }
    for (const x of [s * 44, s * 30]) {
      tree(m, x, floor, back - 5, 14);
    }
    for (let k = 0; k < 12; k++) {
      const x = s * (2 + 3.97 * k + 1.17 * Math.sin(k * 2.1)),
        h = 2.15 + 0.7 * Math.sin(k * 2);
      m.box(k % 3 ? iron : '#b55334', x, -12.5 + h / 2, front - 2.3, 0.9, h, 0.68);
      m.box('#754935', x, -12.3 + h, front - 2.3, 0.57, 0.64, 0.57);
    }
  }
  g.pane('#ffce8b', 0, -4, front, 104, 15.5);
  g.pane('#ffce8b', gate, -25.5, front, 5.7, 10);
  g.pane('#f7c37a', 0, -27, back, 104, 17);
  for (let i = -13; i <= 13; i++) {
    const x = i * 4;
    m.box(iron, x, -4, front, 0.24, 16, 0.46);
    if (Math.abs(x - gate) > 2.85) m.box(iron, x, -27, front, 0.31, 17, 0.46);
    m.box(bronze, x, -27, back, 0.23, 17, 0.28);
    l.box('#ffc074', x, -15, back - 10, 0.45, 40, 0.5);
  }
  // Recessed arrivals desk and glazed entry on the far side of the lower hall.
  m.box(petrol, 0, floor + 5, back - 6, 13, 10, 3);
  for (const s of [-1, 1]) {
    m.box(bronze, 5.9 * s, floor + 4, back - 3, 1, 8, 4);
    l.box(gold, 5.9 * s, floor + 4, back - 0.8, 0.4, 8, 0.6);
    m.box(chalk, s * 35, -10, front - 5, 10, 2, 3);
  }
  m.box(chalk, 0, floor + 1.6, back - 2.6, 10, 3.2, 4);
  l.box(gold, 0, floor + 2.9, back - 0.5, 10, 0.4, 0.4);
  l.box(gold, 0, floor + 8, back - 0.5, 14, 0.4, 0.4);
  for (const y of [-11.1, -9.6, -7.95]) m.box(bronze, 0, y, front - 1, 102, 0.14, 0.22);
  for (const y of [-19.32, 1.4]) {
    for (const x of [-39, -20, 0, 20, 39]) {
      for (let j = 0; j < 20; j++) {
        const a = (j * Math.PI) / 10,
          b = ((j + 1) * Math.PI) / 10,
          r = x === 0 ? 9 : 6;
        l.beam(
          '#fff2b0',
          [x + r * Math.cos(a), y, mid + r * Math.sin(a)],
          [x + r * Math.cos(b), y, mid + r * Math.sin(b)],
          0.48,
        );
      }
    }
    l.box('#ffb050', 0, y, mid - 10, 101, 0.48, 2);
  }
}
