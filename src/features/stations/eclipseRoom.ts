import { instruments } from './eclipseDesk';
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
  rust,
  shell,
  turn,
} from './eclipseParts';
import type { Point } from './terminalGeometry';

const wall = '#e9dcbd',
  wood = '#674330',
  bark = '#391f18',
  leather = '#9a4832';
const sides = [-1, 1];
function portal(k: EclipseBatch) {
  const { m, light, glass } = k;
  k.source('Panoramic pressure window', '01');
  const q = (x: number, r: number, a: number): Point => [
    x,
    3.8 + r * Math.cos(a),
    -0.91 + r * Math.sin(a),
  ];
  const layers = [
    [17.02, 7.35, dark],
    [17.04, 5.84, iron],
    [16.98, 5.68, brass],
    [17, 5.59, '#5c3223'],
    [17.05, 5.42, rust],
    [17.23, 5.03, bronze],
    [17.26, 4.91, gold],
    [17.29, 4.8, ivory],
    [17.95, 4.52, brass],
    [18, 4.44, dark],
    [18.41, 4.38, brass],
    [18.54, 4.34, wall],
    [19.85, 4.66, iron],
    [20, 5, ivory],
    [19.7, 7.35, dark],
  ] as const;
  for (let i = 0; i < 64; i++) {
    const a = (i * turn) / 64,
      b = ((i + 1) * turn) / 64;
    for (let j = 1; j < layers.length; j++) {
      const A = layers[j - 1],
        B = layers[j];
      if (!A || !B) continue;
      m.face(A[2], q(A[0], A[1], a), q(A[0], A[1], b), q(B[0], B[1], b), q(B[0], B[1], a));
    }
    if (i % 2 === 0) {
      m.beam(brass, q(17.23, 4.86, a), q(18.47, 4.25, a), 0.055);
      m.box(iron, ...q(17.19, 4.91, a), 0.12, 0.117, 0.117);
      m.box(gold, ...q(17.11, 4.91, a), 0.043, 0.061, 0.061);
    }
    glass.face('#d1a888', q(18.6, 4.38, a), q(18.6, 4.38, b), q(18.6, 0, 0));
  }
  m.box(dark, 18.3, 0.16, 0, 2.95, 0.32, 11.46);
  m.box(brass, 16.79, 0.341, 0, 0.12, 0.08, 9.8);
  for (const d of sides)
    for (let i = 0; i < 3; i++) light.box('#ff4520', 16.784, 0.18, d * (2 + i), 0.04, 0.073, 0.27);
}
function cabin(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Pressure shell', 'observer');
  m.box(iron, 0, -0.8, 0, 40, 1.56, 24);
  m.box('#554c48', 0, -0.04, 0, 39.97, 0.08, 23.99);
  m.box(iron, 0, 10.58, 0, 40, 1, 24);
  for (const d of sides) {
    if (d < 0) m.box(ivory, 0, 5, -11.8, 40, 10, 0.4);
    m.box(wall, d * 11.44, 5, 11.88, 17.11, 10, 0.24);
    m.box(brass, d * 2.9, 1.68, 11.82, 0.1, 3.36, 0.45);
    m.box(dark, d * 19.72, 5, d === 1 ? 9.12 : 0, 0.51, 10, d === 1 ? 5.8 : 24);
    m.box(iron, d * 3.1, 3.44, 8.94, 0.2, 6.88, 6.13);
    m.box('#e9d8b8', d * 3.03, 2.14, 8.98, 0.16, 4.28, 5.92);
    for (let j = 0; j < 4; j++) m.box(bronze, d * 2.923, 2.09, 6 + 1.92 * j, 0.114, 4.18, 0.104);
    light.box(amber, d * 2.93, 0.44, 9, 0.03, 0.065, 5.7);
    m.box(brass, d * 1.62, 0.008, 8.98, 0.035, 0.01, 6.05);
  }
  m.box(ivory, 0, 7.11, 11.8, 6, 7.6, 0.4);
  m.box(dark, 0, 4.49, 9.1, 6.01, 0.33, 6);
  for (let i = 0; i < 4; i++) light.box(amber, 0, 4.27, 6.49 + i * 1.53, 3.3, 0.058, 0.094);
  m.box(ivory, -3.22, 5, 0, 0.47, 10, 12.58);
  m.box(bronze, -1.47, 5, -5.95, 3.14, 10, 0.31);
  m.box(iron, 19.4, 5, -8.92, 1.2, 10, 6.4);
  // The barrel is open on its starboard side at the gallery threshold.
  const at = (x: number, r: number, a: number): Point => [
    x,
    4.06 + r * Math.cos(a),
    r * Math.sin(a),
  ];
  for (let i = 0; i < 6; i++) {
    const x = 3 + i * 2.35;
    k.source('Quilted pressure bay', i);
    for (let j = -15; j < 15; j++) {
      const a = j * 0.16,
        b = (j + 1) * 0.16;
      const c = i % 2 ? '#62584c' : '#bfae92';
      const e = at(x + 1.17, 5.99, a + 0.08);
      const A = at(x, 6.17, a),
        B = at(x + 2.35, 6.17, a),
        C = at(x + 2.35, 6.17, b),
        D = at(x, 6.17, b);
      m.face(c, A, B, e);
      m.face(c, B, C, e);
      m.face(c, C, D, e);
      m.face(c, D, A, e);
    }
    for (const [x0, x1, r, s, c] of [
      [-0.18, 0.18, 5.83, 5.83, ivory],
      [-0.29, -0.18, 6.19, 5.83, iron],
      [0.18, 0.29, 5.83, 6.19, brass],
      [-0.11, -0.08, 5.822, 5.822, bronze],
      [0.09, 0.12, 5.822, 5.822, brass],
    ] as const)
      for (let j = -15; j < 15; j++) {
        const a = j * 0.134,
          b = (j + 1) * 0.134;
        m.face(c, at(x + x0, r, a), at(x + x1, s, a), at(x + x1, s, b), at(x + x0, r, b));
      }
  }
  // Outer protection, glass-band service galleries and the book alcoves behind the door.
  m.box(ivory, 0, 1.83, -5.98, 6, 3.62, 0.25);
  m.box(wall, 0.02, 6, -3.04, 6.15, 7.25, 6);
  m.box(ivory, 0.03, 7.51, 2.94, 6.15, 5, 6);
  for (const d of sides) {
    if (d < 0) m.box(iron, 7.84, 3.92, d * 8.92, 23.95, 7.82, 5.86);
    if (d === 1) m.box(dark, 10.6, 3.11, 9, 14.9, 6.22, 5.94);
    if (d < 0)
      for (let i = 0; i < 12; i++) {
        const x = -17.5 + i * 3.09;
        m.box(bronze, x, 4.24, -12.1, 2.88, 3.64, 0.35);
        light.box('#ce8039', x, 4.24, -12.31, 2.49, 3.11, 0.032);
      }
  }
  for (const d of sides) {
    for (const z of [1.71, 3.3, 3.48, 4.12]) {
      m.box(z === 3.48 ? brass : iron, 9, 0.009, d * z, 17.8, 0.016, z === 3.48 ? 0.047 : 0.079);
    }
    for (let i = 0; i < 32; i++) {
      m.box(dark, 0.56 * i + 0.12, 0.013, 3.82 * d, 0.035, 0.02, 0.56);
    }
  }
  for (let i = 0; i < 18; i++) m.box('#332f31', i + 0.47, 0.005, 0, 0.016, 0.009, 9);
  portal(k);
}
function library(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Leather banquette', 'reading');
  m.box(dark, 10, 0.26, -4.88, 12, 0.51, 1.23);
  m.box(brass, 10, 0.54, -4.88, 12, 0.064, 1.25);
  for (let i = 0; i < 22; i++) {
    const x = 4.31 + i * 0.54;
    m.box(i % 2 ? rust : leather, x, 0.661, -4.83, 0.529, 0.227, 1.12);
    shell(m, leather, [x - 0.264, 0.665, -4.27], [x + 0.264, 0.665, -4.27], 0.11, 0.11, 10, true);
    m.box(leather, x, 1.1, -5.16, 0.524, 0.7, 0.27);
    shell(m, leather, [x - 0.262, 1.426, -5.16], [x + 0.262, 1.426, -5.16], 0.136, 0.136, 10, true);
    if (i % 4 === 0) {
      light.box('#ff3d14', x, 0.292, -4.25, 0.134, 0.13, 0.06);
      light.box(hot, x, 0.293, -4.21, 0.06, 0.062, 0.015);
    }
  }
  // A folded wool throw draped over the near end of the reading bench.
  for (let i = 0; i < 20; i++) {
    const x = 7.8 + i * 0.067;
    const c = i % 6 === 0 ? bronze : '#c3ae87';
    const y = 0.841 + 0.047 * Math.sin(i * 1.77);
    m.box(c, x, y, -4.58, 0.075, 0.132, 0.79);
    m.box(c, x, y - 0.22, -4.179, 0.073, 0.51, 0.101);
    m.beam(c, [x, y - 0.478, -4.18], [x, y - 0.57 - 0.055 * Math.cos(i), -4.14], 0.032);
  }
  for (const x of [7.28, 12.3]) {
    const cushion = (u: number): Point => [x + u, 1.016, -4.75];
    shell(m, '#80523c', cushion(-0.31), cushion(0.31), 0.273, 0.273);
    for (const d of sides) {
      shell(m, '#ad8c63', cushion(d * 0.302), cushion(d * 0.317), 0.28, 0.28);
      shell(m, '#775748', cushion(d * 0.317), cushion(d * 0.374), 0.278, 0.145);
      shell(m, '#664839', cushion(d * 0.374), cushion(d * 0.343), 0.145, 0.022);
      shell(m, brass, cushion(d * 0.337), cushion(d * 0.363), 0.044, 0.044, 8, true);
    }
  }
  for (const x of [4.1, 15.92]) m.box(ivory, x, 0.555, -4.81, 0.16, 1.1, 1.3);
  for (const z of [-5.47, 3.79]) {
    m.box(bronze, 16.79, 2.6, z, 0.41, 1.3, 0.51);
    light.drum('#ffba54', 16.43, z, 2.075, 3.125, 0.19, 0.19, 12);
    for (const h of [2.04, 2.27, 2.9, 3.12])
      m.drum(brass, 16.43, z, h, h + 0.055, 0.228, 0.228, 12);
    for (const d of sides) m.box(iron, 16.28, 2.6, z + 0.114 * d, 0.04, 1.09, 0.042);
  }
  const books = ['#9d5736', '#563638', '#294348', '#634530', '#a37d4d', '#31433c'];
  for (const x of [1.07, 6.75, 11.4, 15.02]) {
    k.source('Reading shelf', x);
    m.box(bark, x, 2.44, -5.37, 2.12, 2.03, 0.15);
    for (const d of sides) m.box(wood, x + d * 1.075, 2.45, -5.2, 0.102, 2.03, 0.5);
    for (let j = 0; j < 4; j++) {
      const y = 1.56 + 0.61 * j;
      m.box(wood, x, y, -5.18, 2.25, 0.076, 0.49);
      m.box(brass, x, y, -4.94, 2.25, 0.024, 0.021);
      light.box(amber, x, y - 0.048, -5.08, 1.98, 0.027, 0.077);
      if (j === 3) continue;
      for (let b = 0; b < 14; b++) {
        const xx = x - 0.958 + b * 0.144;
        const h = 0.31 + 0.185 * (0.5 + 0.5 * Math.cos(b * 4.2 + j + x));
        m.box(books[(b + 2 * j) % 6] ?? wood, xx, y + 0.044 + h / 2, -5.128, 0.137, h, 0.296);
        for (const d of sides)
          m.box(brass, xx, y + 0.04 + h * 0.5 + d * 0.095, -4.975, 0.093, 0.017, 0.021);
      }
    }
    m.drum(bronze, x, -5.11, 3.416, 3.76, 0.17, 0.24, 12);
    for (let j = 0; j < 13; j++) {
      const reach = 0.65 + 0.5 * Math.cos(j * 0.81);
      const origin: Point = [x, 3.76, -5.08];
      let last = origin;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6,
          xx = x + Math.sin(j * 2.37) * t * 0.67,
          y = 3.76 + 0.35 * Math.sin(4 * t) - reach * t * t,
          z = -5.08 + t * 0.6;
        const now: Point = [xx, y, z];
        const d = i % 2 ? 0.13 : -0.13;
        m.face(
          j % 2 ? '#456029' : '#789348',
          last,
          [xx + d, y + 0.058, z + 0.045],
          [xx + 0.66 * d, y - 0.149, z + 0.1],
          now,
        );
        last = now;
      }
    }
  }
  for (const d of sides)
    for (const x of [4.3, 9.1, 13.66, 16.23]) {
      k.source('Brass sconce', `${d}-${x}`);
      const z = d * 4.96;
      m.box(bronze, x, 2.23, z + d * 0.33, 0.42, 1.27, 0.23);
      light.drum(amber, x, z, 1.79, 2.71, 0.161, 0.161, 12);
      for (const h of [1.77, 1.94, 2.55, 2.71]) m.drum(brass, x, z, h, h + 0.047, 0.178, 0.178, 12);
      for (const dx of [-0.118, 0.118])
        m.box(dark, x + dx, 2.24, z - d * 0.115, 0.024, 1.01, 0.027);
    }
}
export function orreryRoom(k: EclipseBatch) {
  cabin(k);
  library(k);
  instruments(k);
}
