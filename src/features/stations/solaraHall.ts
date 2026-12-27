import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { lobbyZ, surveyBerth, surveyHall } from '@/engine/stations/solara';
import { tree } from './havenGarden';
import { solaraSpan } from './solaraFrames';
import { component, type Point, type PortBatch } from './terminalGeometry';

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

function seating(m: PortBatch, l: PortBatch) {
  for (const x of waitingRows) {
    if (import.meta.env.DEV) component(`solaraHall/Waiting area#${x}`, m, l);
    const z = waitingZ + surveyBerth[2];
    m.box(iron, x, floor + 0.22, z, 5.7, 0.44, 1.24);
    m.box('#b4663f', x, floor + 0.72, z - 0.5, 5.78, 0.51, 0.27);
    m.box(bronze, x, floor + 0.37, z + 0.622, 5.63, 0.045, 0.02);
    for (let i = -2; i <= 2; i++) {
      const centre = x + 1.14 * i;
      m.box('#188888', centre, floor + 0.47, z, 1.08, 0.18, 1.13);
      m.box('#d37444', centre, floor + 0.736, z - 0.349, 1.067, 0.364, 0.088);
      l.box(gold, centre, floor + 0.16, z + 0.626, 0.842, 0.037, 0.023);
    }
    for (let i = 0; i < 6; i++) {
      const centre = x + (i - 2.5) * 1.14;
      m.box(petrol, centre, floor + 0.541, z, 0.068, 0.36, 0.078);
      m.box(chalk, centre, floor + 0.699, z - 0.023, 0.09, 0.078, 0.647);
    }
    m.box(bronze, x, floor + 8, z - 2, 1.42, 16, 1.4);
    l.box(gold, x, floor + 8, z - 1.23, 0.17, 15.9, 0.14);
    m.drum(petrol, x, z - 2, floor, floor + 1.3, 0.74);
    for (const s of [-1, 1]) {
      m.box(petrol, x + s * 0.576, floor + 8, z - 1.296, 0.149, 15.92, 0.061);
      m.beam(
        bronze,
        [x + s * 0.551, floor + 13.54, z - 2],
        [x + s * 3.351, floor + 15.901, z - 2],
        0.32,
        0.427,
      );
    }
  }
}

// The illuminated orbit appears at both ends of the long glazed hall. The
// medallion and its brass fins fit inside the collision liner at walking height.
function endWall(m: PortBatch, l: PortBatch, s: number) {
  const x = s * halfWidth,
    y = floor + 5.721,
    z = (front + back) / 2;
  for (const k of [-1, 1]) {
    const edge = z + k * 5.96;
    m.box(petrol, x - s * 0.068, y, edge, 0.116, 11.44, 1.272);
    l.box(gold, x - s * 0.132, y, edge, 0.018, 10.96, 0.104);
    m.box(bronze, x - s * 0.091, y, edge + k * 0.851, 0.078, 11.44, 0.221);
  }
  m.box(petrol, x - s * 0.033, y, z, 0.097, 11.44, 11.245);
  m.box(iron, x - s * 0.082, y, z, 0.023, 9.556, 9.556);
  const orbit = (a: number, r: number): Point => [
    x - s * 0.119,
    y + Math.sin(a) * r,
    z + Math.cos(a) * r,
  ];
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10,
      b = ((i + 1) * Math.PI) / 10;
    l.beam(gold, orbit(a, 2.447), orbit(b, 2.447), 0.041, 0.139);
    m.beam(bronze, orbit(a, 2.925), orbit(a, i % 5 === 0 ? 4.219 : 3.433), 0.039, 0.256);
    l.face('#ffbc6e', orbit(s * b, 1.224), orbit(0, 0), orbit(s * a, 1.224));
  }
  for (const h of [0.172, 1.126]) {
    m.box(bronze, x - s * 0.082, floor + h, z, 0.11, 0.08, 23.5);
    l.box(gold, x - s * 0.141, floor + h, z, 0.012, 0.033, 23.4);
  }
}

// Mark the route back to Gate 01 along the open cross aisle. The bronze
// strips turn at the bridge instead of drawing a path through the glass.
function aisle(m: PortBatch, l: PortBatch) {
  const axis = front - 7;
  const halfLane = 1.927;
  m.box('#76503d', 0, floor + 0.003, axis, 103.41, 0.008, 2 * halfLane);
  m.box('#957662', 0, floor + 0.008, axis, 103.41, 0.008, 2 * halfLane - 0.276);
  for (const s of [-1, 1]) {
    const edge = s * (halfWidth - 0.295);
    const stop = gate + s * 1.26;
    const run = Math.abs(stop - edge);
    const mid = (edge + stop) / 2;
    m.box(petrol, mid, floor + 0.016, axis + halfLane, run, 0.009, 0.194);
    l.box(gold, mid, floor + 0.025, axis + halfLane, run, 0.009, 0.055);
    m.box(iron, stop, floor + 0.016, front - 2.536, 0.186, 0.009, 5.072);
    l.box(ice, stop, floor + 0.025, front - 2.536, 0.085, 0.009, 5.072);
    for (let i = 0; i < Math.floor(run / 4); i++) {
      const x = stop + s * (i * 4 + 1.751);
      for (const q of [-1, 1]) {
        // Inlaid chevrons laid flat. Each mark is one face.
        const tip = x - s * 0.289;
        const z = axis + q * 0.339;
        m.face(
          chalk,
          [tip + q * 0.071, floor + 0.018, axis],
          [tip - q * 0.071, floor + 0.018, axis],
          [x - q * 0.071, floor + 0.018, z],
          [x + q * 0.071, floor + 0.018, z],
        );
      }
    }
  }
  m.box(petrol, 0, floor + 0.016, axis - halfLane, 103.41, 0.009, 0.194);
  l.box(gold, 0, floor + 0.025, axis - halfLane, 103.41, 0.009, 0.055);
}

// The lower lounge has an unobstructed cross aisle. The mezzanine, stairs
// behind the rear glazing and travellers upstairs are scenery.
export function solaraHall(m: PortBatch, l: PortBatch, g: PortBatch) {
  const end = surveyBerth[2] + surveyHall.mouth;
  solaraSpan(m, l, g, [gate, floor, (front + end) / 2], '01');
  // The cantilever under the observation lounge belongs to this berth.
  if (import.meta.env.DEV) component('solaraHall/Lounge support', m);
  m.box(iron, 17.5, floor - 2.36, 65.4, 9, 4.5, 9.3);
  seating(m, l);
  if (import.meta.env.DEV) component('solaraHall/Concourse', m, l, g);
  const mid = (front + back) / 2;
  aisle(m, l);
  m.box(iron, 0, -38, mid, 110, 4.65, 25);
  m.box('#bc9d76', 0, floor - 0.16, mid, 104, 0.32, 24);
  m.box('#704329', 0, -15, back - 11, 105, 44, 1);
  m.box(petrol, 0, -15, front + 0.2, 107, 6.8, 2.1);
  l.box('#ffb050', 0, -18.54, front, 106, 0.22, 2.1);
  m.box(chalk, 0, -15, mid, 108, 5, 24);
  m.box(chalk, 0, 6, mid, 110, 5, 25);
  for (const s of [-1, 1]) {
    endWall(m, l, s);
    const edge = gate + s * 2.85,
      x = (s * halfWidth + edge) / 2,
      w = Math.abs(s * halfWidth - edge);
    g.pane('#ffce8b', x, (floor - 18.5) / 2, front, w, -18.5 - floor);
    m.box(petrol, x, floor + 0.35, front, w, 0.7, 0.45);
    m.box(bronze, x, floor + 0.714, front, w, 0.063, 0.52);
    l.box(gold, x, floor + 0.257, front - 0.229, w, 0.043, 0.023);
    m.box(iron, x, floor + 1.067, front - 0.165, w, 0.076, 0.085);
    m.box(bronze, x, floor + 1.107, front - 0.165, w, 0.027, 0.093);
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
