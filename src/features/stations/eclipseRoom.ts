import { orreryAxisHeight, orreryEndX, orreryMidX } from '@/engine/stations/eclipse';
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
function portal(k: EclipseBatch, aft: boolean) {
  const end = (x: number) => orreryEndX(x, aft);
  const { m, light, glass } = k;
  k.source('Panoramic pressure window', aft ? '02' : '01');
  const q = (x: number, r: number, a: number): Point => [
    end(x),
    orreryAxisHeight + r * Math.cos(a),
    r * Math.sin(a),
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
  for (const side of sides) {
    const z = side * 4.94;
    const y = orreryAxisHeight;
    m.box(bronze, end(16.79), y, z, 0.41, 1.3, 0.51);
    light.drum('#ffba54', end(16.43), z, y - 0.525, y + 0.525, 0.19, 0.19, 10);
    for (const h of [-0.56, -0.33, 0.28, 0.51])
      m.drum(brass, end(16.43), z, y + h, y + h + 0.055, 0.228, 0.228, 10);
    for (const d of sides) m.box(iron, end(16.28), y, z + 0.114 * d, 0.04, 1.09, 0.042);
  }
  m.box(iron, end(17.79), -0.25, 0, 1.62, 0.5, 5.2);
  m.box(dark, end(16.97), 0.04, 0, 0.42, 0.08, 11.46);
  m.box(brass, end(16.79), 0.081, 0, 0.12, 0.08, 9.8);
  for (const d of sides)
    for (let i = 0; i < 3; i++)
      light.box('#ff4520', end(16.784), 0.045, d * (2 + i), 0.04, 0.073, 0.27);
}
function cabin(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Pressure shell', 'observer');
  // The bridge enters from the structural tube on the port side.
  const length = 2 * (17 - orreryMidX);
  m.box('#554c48', orreryMidX, -0.037, 0, length, 0.08, 12.4);
  for (const d of sides) {
    m.box(brass, d * 2.9, 1.68, -6.1, 0.14, 3.36, 0.45);
    light.box(amber, d * 2.9, 1.88, -6.37, 0.1, 3.24, 0.08);
  }
  m.box(ivory, 0, 6.35, -6.17, 6.06, 4.65, 0.42);
  m.box(dark, 0, 4.2, -6.17, 6.12, 0.34, 0.65);
  light.box(amber, 0, 4.16, -6.52, 5.6, 0.09, 0.06);

  // The illuminated eclipse and chevrons face the incoming bridge.
  k.source('Observation window direction', 'bridge');
  m.box(brass, 0, 2.15, 5.94, 4.86, 2.5, 0.1);
  m.box(dark, 0, 2.15, 5.86, 4.72, 2.36, 0.1);
  const mark = (a: number, r: number): Point => [
    -0.66 + r * Math.cos(a),
    2.15 + r * Math.sin(a),
    5.79,
  ];
  for (let i = 0; i < 48; i++) {
    const a = (turn * i) / 48,
      b = (turn * (i + 1)) / 48;
    light.face(i < 20 ? hot : amber, mark(a, 0.81), mark(a, 0.9), mark(b, 0.9), mark(b, 0.81));
  }
  for (const x of [0.79, 1.42]) {
    for (const sign of sides)
      light.beam(amber, [x, 2.15 + sign * 0.47, 5.75], [x + 0.42, 2.15, 5.75], 0.13);
  }
  // The barrel is open on its port side at the gallery threshold.
  const at = (x: number, r: number, a: number): Point => [
    x,
    orreryAxisHeight + r * Math.cos(a),
    r * Math.sin(a),
  ];
  for (let i = -8; i < 6; i++) {
    const span = i < 0 ? 4.5 : 2.35;
    const x = (i < 0 ? -3 : 3) + i * span;
    k.source('Quilted pressure bay', i);
    const panels = i < 0 ? 9 : 12;
    for (let j = -panels; j < panels; j++) {
      const a = j * 0.2,
        b = (j + 1) * 0.2;
      const c = i % 2 ? '#62584c' : '#bfae92';
      const e = at(x + span / 2, 5.99, a + 0.1);
      const A = at(x, 6.17, a),
        B = at(x + span, 6.17, a),
        C = at(x + span, 6.17, b),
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
      for (let j = -12; j < 12; j++) {
        const a = j * 0.168,
          b = (j + 1) * 0.168;
        m.face(c, at(x + x0, r, a), at(x + x1, s, a), at(x + x1, s, b), at(x + x0, r, b));
      }
  }
  // Continue the curved liner above the side entrance without crossing the window axis.
  k.source('Bridge threshold', 'vault');
  for (let i = -10; i < 10; i++) {
    const a = (i * Math.PI) / 20;
    const b = ((i + 1) * Math.PI) / 20;
    m.face(wall, at(-3, 6.17, a), at(3, 6.17, a), at(3, 6.17, b), at(-3, 6.17, b));
  }
  m.box(iron, 10, 4.21, -6.24, 14, 8.42, 0.44);
  m.box(iron, -21, 4.21, -6.24, 36, 8.42, 0.44);
  m.box(dark, orreryMidX, 4.21, 6.24, length, 8.42, 0.44);
  k.source('Aft gallery', 'sidelights');
  for (const d of sides) {
    m.box(iron, -21, 1.56, d * 5.81, 36, 3.12, 0.86);
    m.box(bronze, -21, 0.42, d * 5.32, 36, 0.84, 0.23);
    for (const y of [0.86, 3.12]) m.box(brass, -21, y, d * 5.32, 36, 0.05, 0.26);
    light.box(amber, -21, 0.32, d * 5.19, 36, 0.055, 0.04);
    for (let i = 0; i < 8; i++) {
      const x = -5.25 - i * 4.5;
      m.box(brass, x, 2.4, d * 5.32, 0.41, 1.48, 0.24);
      light.box(amber, x, 2.4, d * 5.18, 0.25, 1.27, 0.11);
    }
  }
  k.source('Gallery deck', 'inlay');
  const strip = (color: string, x: number, y: number, z: number, w: number, depth: number) => {
    const p = (a: number, b: number): Point => [x + (a * w) / 2, y, z + (b * depth) / 2];
    m.face(color, p(-1, -1), p(-1, 1), p(1, 1), p(1, -1));
  };
  for (const d of sides) {
    for (const z of [1.71, 3.3, 3.48, 4.12]) {
      strip(
        z === 3.48 ? brass : iron,
        orreryMidX,
        0.017,
        d * z,
        length,
        z === 3.48 ? 0.047 : 0.079,
      );
    }
    for (let i = -69; i < 30; i++) {
      strip(dark, 0.56 * i + 0.12, 0.023, 3.82 * d, 0.035, 0.56);
    }
  }
  for (let i = -39; i < 17; i++) strip('#332f31', i + 0.47, 0.0095, 0, 0.016, 9);
  portal(k, false);
  portal(k, true);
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
  const books = ['#9d5736', '#563638', '#294348', '#634530', '#a37d4d', '#31433c'];
  for (const x of [6.75, 11.4, 15.02]) {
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
          m.pane(brass, xx, y + 0.04 + h * 0.5 + d * 0.095, -4.965, 0.093, 0.017);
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
