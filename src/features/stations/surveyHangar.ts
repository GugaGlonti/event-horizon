import { lobbyZ } from '@/engine/stations/solara';
import { pier } from './solaraExterior';
import { solaraHall } from './solaraHall';
import { component, type Point, PortBatch } from './terminalGeometry';

const chalk = '#efe8da',
  steel = '#8e9ba8',
  ink = '#192430',
  dark = '#34424f',
  teal = '#113d48',
  orange = '#d66728',
  yellow = '#ee9e24',
  warm = '#ffb74c',
  ice = '#c4f9ff';

function shell(m: PortBatch, l: PortBatch) {
  m.box(dark, 0, 13, -84, 170, 146, 128);
  m.box(ink, 0, 32, -1, 170, 42, 38);
  m.box('#505967', 0, -48, 70, 180, 16, 340);
  m.box(steel, 0, 68.8, 70, 209, 33.6, 340);
  m.box(ink, 0, 51.3, 70, 170, 2, 340);
  for (const s of [-1, 1]) {
    m.box(ink, 90 * s, -1, 244, 10, 73, 3);
    m.box(steel, 90 * s, -1, 245, 8.4, 71, 2);
    m.box(teal, 90 * s, -1, 246.2, 5.6, 70, 1);
    for (let i = 0; i < 5; i++) {
      m.box(steel, 90 * s, 14 * i - 31, 247, 9, 2, 1.4);
      l.box(warm, 90 * s, 14 * i - 28, 247, 1.85, 3.8, 1.4);
    }
    m.box(chalk, 97 * s, 45, 244, 5, 36, 3);
    m.box(teal, 90 * s, 50, 245, 5, 25, 2);
    m.beam(chalk, [97 * s, 63, 244], [81 * s, 79, 244], 5, 3);
    m.beam(steel, [81 * s, 46, 243], [71 * s, 56, 243], 2.7, 1);
    for (let i = 0; i < 6; i++) m.box(steel, s * (14 * i + 7), 82.3, 243.6, 1.2, 7, 0.6);
    m.box(orange, 98 * s, 2, 245, 1.24, 57, 0.8);
  }
  m.box(teal, 0, 65, 241, 174, 25, 4);
  m.box(chalk, 0, 82, 241, 174, 9, 5);
  m.box(ink, 0, 49, 241, 141, 8, 4);
  l.box(warm, 0, 45, 242, 131, 0.65, 2.4);
  m.box(chalk, 0, -49, 241, 203, 12, 4);
  l.box('#ffdc95', 0, -42.2, 241, 197, 1, 3);
  m.box(dark, 0, 22, lobbyZ - 1.6, 170, 27, 6);
  // Overhead cable gantry, with a continuous light cove above the glass wall.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = s * (6 + 12 * i);
      m.box(ink, x, 25, 18.55, 11.3, 18, 1.5);
      m.box(steel, x, 25, 19.5, 10, 1.5, 1.2);
      m.beam(dark, [x - 5, 17, 20], [x + 5, 33, 20], 2, 1.8);
      m.beam(dark, [x - 5, 33, 20], [x + 5, 17, 20], 2, 2);
      l.box(ice, x, 31, 21, 6, 0.47, 1.3);
    }
    m.beam(chalk, [s * 44, 10, 19], [s * 55, 0, 19], 4.6, 4);
    l.beam(warm, [s * 45, 8, 21.2], [s * 53, 0, 21.2], 0.54, 0.6);
    m.box(steel, s * 59, -12, 18, 2, 52, 5);
    l.box(warm, s * 58.8, -12, 20.6, 0.65, 32, 1);
    m.box(yellow, s * 63, 34, 41, 7, 3, 44);
  }
  m.box(chalk, 0, 11, 19, 93, 3, 4);
  m.box(teal, 0, 14.4, 19, 144, 3.8, 4);
  l.box('#ffca65', 0, 9.3, 21, 88, 0.62, 0.7);
  m.box(yellow, 0, 28, 44, 124, 3.3, 6);
  m.box(ink, 0, 28, 47, 120, 1.8, 1);
  for (let i = -6; i <= 6; i++) {
    m.box(yellow, 9 * i, 28, 47.5, 0.42, 3.5, 0.6);
    l.box(warm, 9 * i, 26.2, 46, 3, 0.43, 1);
  }
  for (const s of [-1, 1]) {
    m.box(steel, s * 95, 6, 70, 20, 92, 340);
    m.box(dark, s * 85, 5, 70, 1, 90, 340);
    m.box(ink, s * 95, -45, 70, 20, 19, 340);
    m.box(teal, s * 91, -3, 241, 16, 79, 4);
    m.box(chalk, s * 103, -6, 241, 9, 93, 5);
    m.beam(chalk, [s * 103, 38, 241], [s * 103, 65, 241], 9, 5);
    m.beam(chalk, [s * 105, 63, 241], [s * 85, 83, 241], 9, 5);
    m.box(teal, s * 92, 48, 240.4, 14, 32, 4);
    m.beam(teal, [s * 92, 42, 241], [s * 73, 61, 241], 17, 4.2);
    m.beam(ink, [s * 84, 30, 242], [s * 64, 50, 242], 5, 4);
    l.box(warm, s * 84, -4, 242.8, 0.7, 66, 2.1);
    l.beam(warm, [s * 84, 29, 244], [s * 64, 49, 244], 0.88);
    m.box(chalk, s * 97, -16, lobbyZ - 20, 14, 48, 28);
    m.box(ink, s * 70, -14, lobbyZ - 15, 32, 54, 34);
    m.box(chalk, s * 55, -14, lobbyZ + 1, 5, 49, 5);
    for (let i = 0; i < 7; i++) {
      const z = 24 + i * 34;
      m.box(teal, s * 105.3, 9, z, 1.3, 89, 17);
      m.box(chalk, s * 104, 16, z, 6, 133, 4);
      m.box(chalk, s * 53, 85.8, z, 107, 1.2, 4);
      m.box(ink, s * 53, 86.5, z + 10, 29, 0.8, 10);
      for (let j = 0; j < 5; j++) m.box(steel, s * (42 + j * 5.5), 87.2, z + 10, 2, 1.2, 9);
      m.box(i % 2 ? steel : '#667888', s * 82.6, -4, z, 4, 72, 5);
      m.beam(steel, [s * 83, 30, z], [s * 64, 49, z], 5, 5);
      m.box(steel, s * 32, 49, z, 65, 4.8, 5);
      m.box(ink, s * 80.3, -4, z, 1, 68, 4.4);
      l.box(warm, s * 79.65, 11, z, 0.55, 25, 1.6);
      l.box(warm, s * 79.65, -27, z, 0.55, 11, 1.6);
      l.beam(warm, [s * 79, 30, z], [s * 65, 44, z], 1, 2.3);
      m.box(ink, s * 83, 11, z + 17, 3.8, 14, 27);
      for (let k = 0; k < 6; k++) m.box(steel, s * 80.9, 6 + k * 2, z + 17, 0.8, 0.6, 26);
      m.box(dark, s * 83, -20, z + 17, 3.6, 33, 27);
      m.box(yellow, s * 80.6, -7, z + 17, 1, 0.7, 29);
      for (let k = 0; k < 3; k++) {
        const x = s * (9 + k * 19);
        m.box(ink, x, 48, z + 17, 6, 4, 30);
        l.box(ice, x, 45.8, z + 17, 1.3, 0.7, 22);
        m.beam(steel, [x - 7, 50, z + 2], [x + 7, 50, z + 32], 2);
      }
    }
    for (const y of [27, 24, 21]) m.box(y === 24 ? orange : ink, s * 81, y, 130, 3, 2, 220);
    m.box(ink, s * 64, 42, 125, 5, 6, 224);
    m.box(yellow, s * 64, 39, 125, 5.6, 1.1, 224);
    for (let i = 0; i < 29; i++) {
      const z = 40 + i * 7;
      m.box(dark, s * 32, -39.93, z, 3.2, 0.12, 6.87);
      l.box('#5befff', s * 32, -39.81, z, 1.34, 0.16, 6.65);
      l.box('#f5ffff', s * 32, -39.71, z, 0.43, 0.06, 5.96);
      m.box(yellow, s * 33.9, -39.96, z, 0.16, 0.04, 6.8);
    }
    for (let j = 0; j < 14; j++) {
      const x = s * (4 + 7 * j);
      m.box(ink, x, -49, 243.2, 5, 5, 1.2);
      l.box(warm, x, -49, 244, 3.5, 0.77, 0.8);
    }
  }
  m.box(yellow, 0, 40, 78, 132, 5, 10);
  m.box(ink, 0, 40, 83.1, 127, 3, 1);
  m.box(yellow, 0, 36.7, 78, 132, 2, 11);
  for (let i = -6; i <= 6; i++) {
    m.box(yellow, i * 10, 40, 83.8, 1, 4, 1);
    m.beam(yellow, [i * 10 - 5, 38, 83.6], [i * 10, 42, 83.6], 0.65);
    l.box(warm, i * 10, 35.6, 78, 4, 0.55, 1.1);
  }
  m.box(ink, 0, -38.1, 70, 17, 3.85, 17);
  m.box(steel, 0, -36.04, 70, 17, 0.665, 17);
}

function equipment(m: PortBatch, l: PortBatch) {
  // Maintenance gantry and parts racks on the port wall.
  m.box(ink, -74, -19, 52, 16, 42, 62);
  m.box(teal, -65, -9, 58, 4, 9, 58);
  m.box(steel, -64, -3, 58, 6, 2, 60);
  l.box(warm, -63, -14, 58, 4, 0.6, 56);
  for (let i = 0; i < 5; i++) {
    const z = 34 + 11 * i;
    m.box(steel, -65, -27, z - 5, 4, 25, 1);
    for (let j = 0; j < 4; j++) {
      const y = -37 + j * 5;
      m.box(steel, -64, y, z, 4, 0.6, 10);
      m.box(i % 2 ? dark : orange, -64, y + 2, z, 3, 3.1, 7);
      l.box(j % 2 ? warm : ice, -62.4, y + 2, z, 0.3, 0.39, 4);
    }
  }
  m.box(ink, -61, -37, 69, 4.2, 6, 4);
  l.box('#43ffac', -58.8, -35.6, 69, 0.18, 2.3, 3.2);
  const arm: Point[] = [
    [-79, 21, 59],
    [-60, 22, 59],
    [-52, 11, 59],
    [-58, 3, 59],
    [-57, -3, 59],
  ];
  for (let i = 1; i < arm.length; i++) {
    const a = arm[i - 1],
      b = arm[i];
    if (!a || !b) continue;
    m.beam(yellow, a, b, 3.2, 4);
    m.box(ink, ...b, 4.2, 4.2, 5);
    m.box(yellow, ...b, 2.4, 2.4, 5.6);
  }
  for (const s of [-1, 1]) {
    m.box(steel, 49 * s, -37, 51, 6, 4.5, 11);
    m.box(chalk, 49 * s, -33, 49, 5.8, 4, 5);
    m.box(teal, 49 * s, -33, 49, 6, 2.6, 5.2);
    l.box(ice, 49 * s, -36, 56.6, 4, 0.5, 0.3);
    for (const x of [-3, 3]) for (const z of [48, 54]) m.box(ink, 49 * s + x, -38.6, z, 1, 2.8, 3);
    for (let i = 0; i <= 6; i++) m.box(yellow, s * 55, -37.8, 64 + i * 4, 0.34, 4.4, 0.34);
    for (const y of [-36, -38]) m.box(yellow, s * 55, y, 76, 0.4, 0.36, 24);
  }
  // Glazed operations cabin on the starboard side above the freight train.
  const x = 70,
    z = 57;
  m.box(ink, x, 4, z, 25, 18, 44);
  m.box(chalk, x, -6, z, 27, 3, 46);
  m.box(chalk, x, 14, z, 27, 3, 46);
  l.box('#24506d', x, 5, z, 25.4, 12, 44.4);
  for (let i = 0; i < 7; i++) {
    const p = z - 18 + i * 6;
    m.box(ink, x - 12.8, 2.2, p, 0.44, 4.6, 4.8);
    l.box('#50b4d7', x - 13.08, 2.2, p, 0.21, 3.4, 3.75);
    for (let k = 0; k < 3; k++)
      l.box(k % 2 ? ice : '#12759f', x - 13.24, 1 + k, p - 0.27, 0.16, 0.41, 2.6 - k * 0.47);
    l.box('#a5dfea', x - 12.81, 10.4, p, 0.36, 0.33, 4);
    m.box(dark, x - 12.86, 7.3, p, 0.32, 0.21, 6);
  }
  for (let i = 0; i < 8; i++) m.box(ink, x - 12.8, 5, z - 21 + i * 6, 1, 13, 0.6);
  for (let i = 0; i < 5; i++) m.box(ink, x - 12 + i * 6, 5, z + 22.4, 0.65, 13, 0.7);
  for (let i = 0; i < 6; i++) l.box(warm, x - 12.9, -7.6, z - 18 + i * 7, 1, 0.5, 4.5);
  for (let i = 0; i < 18; i++) {
    const y = -39 + 1.84 * i,
      pz = 27 + 2.6 * i;
    m.box(steel, 60, y, pz, 7, 1.85, 2.63);
    m.box(yellow, 56.6, y + 2, pz, 0.22, 4, 0.22);
  }
  m.beam(yellow, [56.6, -35, 27], [56.6, -3.72, 71.2], 0.46);
  for (let i = 0; i < 2; i++) {
    const z = 34 + i * 29;
    m.box(steel, -61, -30, z, 2, 8, 9);
    m.box(ink, -59.86, -30, z, 0.4, 6.8, 8);
    l.box('#438eaf', -59.54, -30, z, 0.42, 5, 7);
    for (let j = 0; j < 4; j++) l.box(ice, -59.2, -28.3 - j, z - 1, 0.25, 0.25, 3.7 - j * 0.47);
    m.box(steel, -60, -34, z, 6, 0.58, 11);
    m.box(ink, -60, -37, z, 5, 5, 10);
  }
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < (i % 3 === 0 ? 1 : 2); j++) {
      const y = -36 + j * 8.15,
        pz = 74 + i * 11;
      m.box(ink, 70, y, pz, 18, 8, 10.6);
      m.box((i + j) % 2 ? orange : chalk, 70, y, pz, 18.3, 7, 9.3);
      m.box(ink, 60.7, y, pz, 0.5, 5.4, 6);
      m.box(dark, 60.3, y, pz, 0.44, 4.6, 5.3);
      l.box(warm, 60, y + 1.36, pz, 0.35, 0.5, 2);
    }
}

export function surveyHangar() {
  const m = new PortBatch(),
    l = new PortBatch(),
    g = new PortBatch();
  m.section('pier');
  l.section('pier');
  for (const s of [-1, 1]) {
    if (import.meta.env.DEV) component(`solaraExterior/Berthing pier#${s}`, m, l);
    pier(m, l, s);
  }
  m.section('hangar');
  l.section('hangar');
  if (import.meta.env.DEV) component('surveyHangar/Transfer shaft', m, l);
  m.drum(steel, 0, -100, 76, 176, 67, 65, 48);
  for (let k = 0; k < 6; k++)
    m.drum(k % 2 ? teal : chalk, 0, -100, 87 + k * 13, 91 + k * 13, 68, 68, 48);
  if (import.meta.env.DEV) component('surveyHangar/Hangar shell', m, l);
  shell(m, l);
  if (import.meta.env.DEV) component('surveyHangar/Service equipment', m, l);
  equipment(m, l);
  m.section('hall');
  l.section('hall');
  solaraHall(m, l, g);
  return { bay: m.build(true), lamps: l.build(), glass: g.build() };
}
