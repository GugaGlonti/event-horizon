import type { BufferGeometry } from 'three';
import {
  eclipseArrays,
  eclipseAxis,
  eclipseBerths,
  eclipseGates,
  eclipsePods,
  eclipseRoom,
  eclipseShield,
  eclipseSpan,
} from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  dark,
  EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
  shell,
  turn,
} from './eclipseParts';
import { orreryRoom } from './eclipseRoom';
import { placeSolaraArray, solaraSpan } from './solaraFrames';
import { type Point, PortBatch } from './terminalGeometry';

const sides = [-1, 1];
const { x: X, y: Y, z: Z, radius: R } = eclipseShield;
function shield(k: EclipseBatch) {
  const { m, light } = k;
  const p = (a: number, r: number, d = 0): Point => [
    X + d,
    Y + r * Math.cos(a),
    Z + r * Math.sin(a),
  ];
  k.source('Occulting segments', 'disc');
  const count = 96;
  for (let i = 0; i < count; i++) {
    const a = (turn * i) / count,
      b = (turn * (i + 1)) / count;
    // Faceted carbon leaves, an opaque core and a thin folded leading edge.
    m.face('#231e1f', p(a, R, -2.4), p(b, R, -2.4), p(b, R, 2.4), p(a, R, 2.4));
    for (const d of sides) {
      const c = ['#1b191e', '#1a181b', '#1b191c', '#1d1b20'][i % 4] ?? dark;
      m.face(c, p(a, 18, 3 * d), p(b, 18, 3 * d), p(b, R, 2.4 * d), p(a, R, 2.4 * d));
      m.face(
        '#0e0e12',
        p(a, 25, 3.2 * d),
        p(a + 0.003, 25, 3.2 * d),
        p(a + 0.003, R, 2.67 * d),
        p(a, R, 2.67 * d),
      );
      if (i % 12 === 0) m.beam('#a08468', p(a, 22, d * 4), p(a, R, d * 4), 0.84);
      if (d === -1) {
        for (const r of [46, 95, 134, 170]) {
          m.face(
            '#2a2626',
            p(a, r, -3.3),
            p(b, r, -3.3),
            p(b, r + 0.31, -3.3),
            p(a, r + 0.31, -3.3),
          );
        }
      }
    }
  }
  k.source('Occulter lattice', 'perimeter');
  for (let i = 0; i < count; i++) {
    const a = (turn * i) / count,
      b = (turn * (i + 1)) / count;
    for (const d of sides) {
      m.beam(brass, p(a, 187, d * 4.9), p(b, 187, d * 4.9), 1.25);
      m.beam(gold, p(a, 194, d * 4.9), p(b, 194, d * 4.9), 1.18);
      m.beam(brass, p(a, i % 2 ? 187 : 194, d * 4.9), p(b, i % 2 ? 194 : 187, d * 4.9), 0.94);
      light.beam(i % 6 === 0 ? hot : '#d98136', p(a, 194.64, d * 4.9), p(b, 194.64, d * 4.9), 0.43);
    }
    m.beam(iron, p(a, 194, 5), p(a, 194, -5), 0.96);
    if (i % 12 === 0) {
      m.beam(bronze, p(a, R, -6), p(a, R, 6), 4.3);
      m.beam(ivory, p(a, R), p(a, 199), 1.38);
      light.box('#ff2d18', ...p(a, 199), 2.52, 2.52, 2.52);
    }
  }
  k.source('Shadow motor', 'iris');
  for (const [a, b, r, c] of [
    [-60, 27, 19, iron],
    [-46, -28, 22, bronze],
    [-34, -16, 23, ivory],
    [-18, 19, 25, dark],
    [-22, -19, 26, brass],
    [20, 27, 22, ivory],
    [-58, -55, 19.5, gold],
    [-43, -39, 23.2, dark],
  ] as const) {
    shell(m, c, p(0, 0, a), p(0, 0, b), r, r, 40, true);
  }
  for (let i = 0; i < 5; i++) {
    const r = 11.2 + i * 1.55,
      x = X - 65 + i;
    shell(m, i % 2 ? brass : dark, [x, Y, Z], [x + 1.15, Y, Z], r, r + 1.6, 32);
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * turn) / 32;
    light.box(i % 4 ? amber : hot, ...p(a, 17.92, -60.12), 0.34, 0.66, 0.66);
    m.beam(iron, p(a, 24, -15), p(a, 34, -4), 1.47);
    light.box(i % 2 ? amber : '#976049', ...p(a, 23, -22.3), 1.1, 1.3, 1.3);
  }
}

function service(k: EclipseBatch) {
  const { m, light } = k;
  m.box(iron, X, Y, 236, 16, 120, 11);
  for (const y of eclipseGates) {
    k.source('Supply lock', y);
    const at = (z: number): Point => [X, y, z];
    shell(m, iron, at(182), at(222), 10, 10, 20, true);
    shell(m, ivory, at(206), at(249), 12, 12, 24, true);
    for (const z of [207, 216, 232, 244, 249]) {
      shell(m, z === 249 ? bronze : dark, at(z - 1), at(z + 0.7), 12.8, 12.8, 24);
      shell(m, z === 249 ? gold : brass, at(z - 0.3), at(z + 0.23), 13, 13, 24);
    }
    shell(m, dark, at(249), at(254), 11, 9, 24, true);
    m.box(iron, X, y, 253.6, 8, 7, 0.9);
    for (const d of sides) light.box(amber, X + 3.46 * d, y, 254.13, 0.37, 5.75, 0.11);
    for (let i = 0; i < 12; i++) {
      const a = (turn * i) / 12;
      light.box(
        i % 4 === 0 ? '#ff3f1a' : amber,
        X + 10 * Math.cos(a),
        y + 10 * Math.sin(a),
        252.4,
        0.93,
        0.93,
        0.86,
      );
    }
  }
}
function spine(k: EclipseBatch) {
  const { m, light } = k;
  const at = (x: number, a = 0, r = 0): Point => {
    const [, y, z] = eclipseAxis(x);
    return [x, y + r * Math.cos(a), z + r * Math.sin(a)];
  };
  k.source('Optical bench', 'bus');
  shell(m, iron, at(0), at(735), 6, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i * turn) / 6;
    shell(m, i % 2 ? bronze : '#aa7650', at(28, a, 6), at(724, a, 6), 1.54, 1.54, 8);
    m.beam(i % 2 ? ivory : brass, at(25, a, 10.5), at(732, a, 10.5), 1.18);
  }
  for (let i = 0; i < 28; i++) {
    const x = 27 + i * 24.5;
    k.source('Truss bay', i);
    for (let j = 0; j < 6; j++) {
      const a = (j * turn) / 6,
        b = a + turn / 6;
      m.beam('#a69c8c', at(x, a, 10.5), at(x, b, 10.5), 1);
      m.beam(
        i % 2 ? iron : '#b5ac9e',
        at(x, i % 2 ? a : b, 10.5),
        at(x + 24.5, i % 2 ? b : a, 10.5),
        1.1,
      );
    }
    if (i % 4 === 0) {
      shell(m, dark, at(x - 2), at(x + 2), 12, 12, 18, true);
      shell(m, brass, at(x - 0.8), at(x + 0.8), 12.37, 12.37, 18);
      m.beam(iron, at(x, 0, 11), at(x, 0, 17), 0.94);
      light.box('#ff441a', ...at(x, 0, 17), 1.2, 1.2, 1.2);
    }
  }
  k.source('Receiver', 'laboratory');
  shell(m, ivory, [-133, -30, -8], [43, -30, -8], 14, 14, 24, true);
  for (let i = 0; i < 11; i++) {
    const x = -130 + i * 16;
    shell(m, i % 3 ? iron : bronze, [x, -30, -8], [x + 2, -30, -8], 15, 15, 24);
    for (let j = 0; j < 3; j++) light.box(amber, x + 4 + j * 3, -30, 6.12, 2.1, 2.43, 0.2);
  }
  for (const [x, y, z] of eclipsePods) {
    k.source('Cryogenic pod', `${x}-${y}-${z}`);
    shell(m, ivory, [x - 27, y, z], [x + 27, y, z], 7.6, 7.6, 20);
    for (const d of sides) {
      shell(m, '#ccc4ad', [x + 27 * d, y, z], [x + 30 * d, y, z], 7.6, 5.5, 20, true);
      shell(m, dark, [x + 30 * d, y, z], [x + 30.7 * d, y, z], 4, 4, 16, true);
      for (const s of [7, 20, 26]) {
        shell(
          m,
          s === 20 ? brass : iron,
          [x + s * d, y, z],
          [x + (s + 1.12) * d, y, z],
          7.78,
          7.78,
          20,
        );
      }
    }
    for (let i = -1; i <= 1; i++) light.box(amber, x + i * 4, y, z + 7.61, 2.88, 1.26, 0.15);
  }
  cupola(k);
  k.source('Calibration array', 'outrigger');
  m.beam(iron, at(170), [170, -4, -93], 4);
  m.box(bronze, 170, 54, -93, 2.4, 116, 2.4);
  for (const d of sides) {
    for (const level of [52, 94]) {
      const z = -93 + d * 16;
      m.box('#232432', 170, level, z, 1.31, 39, 30);
      for (let j = 0; j <= 8; j++)
        m.box(j % 8 ? '#766452' : brass, 169.29, level, z + 3.75 * j - 15, 0.19, 40, 0.39);
      for (const s of sides) m.box(iron, 169.05, level + 19.5 * s, z, 0.77, 0.94, 31);
      light.box('#ff4427', 169, level + 19.8, z + 14 * d, 1.04, 1.04, 1.04);
    }
  }
  k.source('Power boom', 'spar');
  m.beam(iron, at(417), [417, -33, -142], 6);
  m.beam(iron, at(28), [28, 13, -65], 5);
  m.box(bronze, 417, -33, -142, 128, 3, 3);
  m.box(bronze, 28, 13, -65, 64, 3, 3);
  for (const [i, p] of eclipseArrays.entries()) {
    placeSolaraArray(m, [...p], String(i));
    light.box('#ff4023', p[0] - 30, p[1] + 8, p[2] - 18, 1.2, 1.2, 1.2);
  }
}
function cupola(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Wide-field receiver', 'cupola');
  const at = (a: number, y: number, r: number): Point => [
    -160 + r * Math.cos(a),
    y,
    -8 + r * Math.sin(a),
  ];
  shell(m, iron, [-160, 5, -8], [-122, -30, -8], 8, 8, 14, true);
  m.drum(bronze, -160, -8, 0, 9, 10, 22, 32);
  m.drum(iron, -160, -8, 8, 19, 24, 24, 32);
  m.drum(ivory, -160, -8, 19, 25, 24, 16, 32);
  m.drum('#beb4a6', -160, -8, 25, 28, 16, 6, 32);
  m.drum(brass, -160, -8, 28, 30, 5, 4, 16);
  m.drum(iron, -160, -8, 28, 44, 0.68, 0.44, 10);
  light.box('#ff301b', -160, 44, -8, 1.3, 1.3, 1.3);
  for (let i = 0; i < 32; i++) {
    const a = (i * turn) / 32,
      b = ((i + 1) * turn) / 32;
    light.face(
      i % 3 ? '#da8035' : '#eaa251',
      at(a + 0.018, 10, 24.2),
      at(a + 0.018, 17, 24.2),
      at(b - 0.018, 17, 24.2),
      at(b - 0.018, 10, 24.2),
    );
    m.beam(brass, at(a, 8, 24.15), at(a, 18.96, 24.15), 0.79);
    m.beam(iron, at(a, 19, 24.16), at(a, 25, 16.11), 0.47);
    m.beam(iron, at(a, 25, 16.11), at(a, 28, 6.12), 0.37);
    for (const y of [8.4, 18.6]) m.beam(brass, at(a, y, 24.4), at(b, y, 24.4), 0.84);
    const p = (s: number, x: number, r: number): Point => [
      x,
      -30 + r * Math.sin(s),
      -8 + r * Math.cos(s),
    ];
    m.face(
      i % 2 ? bronze : '#a55c32',
      p(a, -121, 14),
      p(b, -121, 14),
      p(b, -130, 34),
      p(a, -130, 34),
    );
    m.beam(iron, p(a, -121, 14), p(a, -130, 34), 0.75);
  }
}
function berths(k: EclipseBatch) {
  const { m, light, glass } = k;
  k.source('Docking cradle', 'crossbar');
  m.box(iron, 0, -30, 16, 22, 14, 54);
  m.box(dark, 0, -30, 44, 283, 12, 16);
  m.box(bronze, 0, -30, 52, 281, 3, 1);
  for (let i = 0; i < 20; i++)
    m.beam(ivory, [-140 + 14 * i, -35, 52], [-126 + 14 * i, -25, 52], 0.89);
  m.box(iron, 19.8, -16, 44, 15, 29, 18);
  for (const px of eclipseBerths) {
    k.source('External berth', px);
    m.box(iron, px, -23, 44, 23, 19, 24);
    m.box(dark, px, -17, 124, 61, 16, 95);
    m.box(iron, px, -23, 65, 21, 10, 42);
    for (const d of sides) {
      for (const h of [-22, -13]) m.box(bronze, px + d * 30.7, h, 124, 0.8, 1.8, 94);
      for (let j = 0; j < 10; j++) {
        m.box(iron, px + d * 30.81, -17, 80 + 9.65 * j, 1.43, 11, 0.85);
        light.box(
          j % 3 ? amber : '#ff5825',
          px + d * 30.72,
          -15.86,
          84.6 + j * 9.65,
          0.53,
          0.69,
          6.3,
        );
      }
    }
    m.box('#675849', px, -9.6, 124, 59, 1.35, 94);
    m.box(iron, px, -15.86, 171.51, 57, 9, 0.78);
    for (let i = 0; i < 9; i++) {
      const x = px + 6.03 * (i - 4);
      m.box(dark, x, -15.75, 171.98, 5.25, 4.2, 0.36);
      light.box(i % 4 ? amber : '#ff3c18', x, -15.39, 172.24, 3.98, 0.61, 0.18);
    }
    for (const d of sides) {
      m.box(dark, px + 28 * d, -5.76, 125, 4, 7.4, 81);
      for (let j = 0; j < 7; j++) {
        m.beam(
          iron,
          [px + d * 28, -2.16, 88 + 10.47 * j],
          [px + d * 28, 3.55, 98.47 + 10.47 * j],
          0.77,
        );
      }
      m.box(brass, px + 28 * d, 3.58, 125, 4, 0.21, 81);
      for (let j = 0; j < 8; j++) {
        const z = 88 + j * 10.47;
        light.box(j % 3 ? amber : hot, px + 28 * d, 3.72, z, 0.75, 0.2, 6);
        m.box(dark, px + 28 * d, 1, z, 4.12, 5, 1.64);
        m.box(iron, px + 30.2 * d, -4, z, 0.6, 9, 1.22);
        m.box(bronze, px + d * 30.22, -6.4, z + 3.1, 0.38, 1.93, 4.78);
        light.box(amber, px + d * 30.54, -6.4, z + 3.1, 0.26, 0.26, 3.98);
      }
      light.box('#ff4028', px + d * 28, 3.7, 165, 0.88, 0.84, 0.83);
      m.box(iron, px + d * 29, -12, 110, 4, 12, 71);
    }
    for (let j = 0; j < 20; j++) {
      const a = (turn * j) / 20,
        b = (turn * (j + 0.8)) / 20;
      const at = (angle: number): Point => [
        px + 21 * Math.cos(angle),
        -8.8,
        110 + 21 * Math.sin(angle),
      ];
      light.beam(j % 5 ? amber : hot, at(a), at(b), 0.1, 0.71);
    }
  }
  solaraSpan(m, light, glass, [...eclipseSpan], 'eclipse');
}
export interface EclipseMesh {
  name: string;
  material: 'metal' | 'light' | 'glass' | 'corona' | 'interior';
  geometry: BufferGeometry;
}
export function eclipseGeometry(): EclipseMesh[] {
  const pieces: EclipseMesh[] = [];
  function group(name: string, build: (k: EclipseBatch) => void, inside = false) {
    const kit = new EclipseBatch();
    kit.source('Structure', name);
    build(kit);
    for (const [batch, material] of [
      [kit.m, inside ? 'interior' : 'metal'],
      [kit.light, 'light'],
      [kit.glass, 'glass'],
    ] as const) {
      const geometry = batch.build(true);
      if (!geometry.index?.count) {
        geometry.dispose();
        continue;
      }
      if (inside) geometry.translate(...eclipseRoom);
      pieces.push({ name: `lab:${name}`, material, geometry });
    }
  }
  group('shield', shield);
  group('service', service);
  group('spine', spine);
  group('berths', berths);
  group('observatory', orreryRoom, true);
  const corona = new PortBatch();
  const q = (s: number, t: number): Point => [X, Y + 285 * s, Z + 285 * t];
  corona.face('#fff', q(-1, -1), q(1, -1), q(1, 1), q(-1, 1));
  pieces.push({ name: 'lab:shield', geometry: corona.build(true), material: 'corona' });
  return pieces;
}
