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
import type { Point, PortBatch } from './terminalGeometry';

function globe(m: PortBatch, c: string, x: number, y: number, z: number, r: number) {
  const n = r < 0.1 ? 8 : 16;
  for (let i = 0; i < n / 2; i++) {
    const a = turn * (i / n - 0.25),
      b = a + turn / n;
    shell(
      m,
      c,
      [x, y + r * Math.sin(a), z],
      [x, y + r * Math.sin(b), z],
      Math.max(0.00001, r * Math.cos(a)),
      Math.max(0.00001, r * Math.cos(b)),
      n,
    );
  }
}
function orrery(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Brass orrery', 'heliostat');
  const x = 10.63,
    z = 0.23;
  for (const [h, r, c] of [
    [0.98, 0.784, bronze],
    [1.04, 0.82, brass],
    [1.07, 0.788, dark],
    [1.14, 0.704, gold],
    [1.19, 0.483, iron],
    [1.25, 0.331, bronze],
    [1.3, 0.24, brass],
  ] as const) {
    m.drum(c, x, z, h, h + 0.066, r, r, 24);
  }
  m.drum(brass, x, z, 1.31, 1.925, 0.058, 0.043, 18);
  for (let i = 0; i < 6; i++)
    m.drum(i % 2 ? gold : bronze, x, z, 1.38 + i * 0.055, Math.SQRT2 + i * 0.055, 0.107, 0.116, 16);
  globe(m, '#f9b350', x, 1.94, z, 0.153);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.35,
      r = 0.31 + i * 0.107;
    const xx = x + r * Math.sin(a),
      zz = z + r * Math.cos(a);
    const y = Math.SQRT2 + i * 0.035;
    m.beam(brass, [x, y, z], [xx, y, zz], 0.018);
    m.drum(gold, xx, zz, y - 0.067, y + 0.142, 0.012, 0.014, 8);
    globe(
      m,
      [ivory, brass, rust, '#8eaaab', gold, '#bcc6b9', bronze][i] ?? brass,
      xx,
      y + 0.167,
      zz,
      0.038 + i * 0.0057,
    );
    m.drum(brass, xx, zz, y - 0.051, y + 0.046, 0.024, 0.024, 8);
  }
  for (let i = 0; i < 36; i++) {
    const a = (turn * i) / 36;
    const point = (r: number): Point => [x + r * Math.cos(a), 1.142, z + r * Math.sin(a)];
    m.beam(i % 3 ? brass : ivory, point(0.705), point(0.774), 0.007);
    if (i % 4 === 0) light.box(amber, ...point(0.751), 0.021, 0.009, 0.021);
  }
}

// Printed ink and phosphor traces need a single strip on their local plane.
function stroke(m: PortBatch, c: string, a: Point, b: Point, w: number, vertical = false) {
  const u = vertical ? 1 : 0,
    dx = b[u] - a[u],
    dz = b[2] - a[2];
  const scale = (w * 0.5) / Math.hypot(dx, dz);
  const edge = (p: Point, k: number): Point => {
    const v: Point = [...p];
    v[u] -= k * dz * scale;
    v[2] += k * dx * scale;
    return v;
  };
  m.face(c, edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1));
}
function notebook(k: EclipseBatch) {
  const { m } = k;
  k.source('Astronomer’s log', 'folio');
  const x = 8.36,
    z = 0.529;
  m.box('#643b27', x, 0.995, z, 0.588, 0.043, 0.886);
  for (const d of [-1, 1]) {
    const page = (i: number, u: number, h = 0): Point => [
      x + u,
      1.034 + 0.093 * u + 0.046 * Math.sin(i * 0.44) + h,
      z + 0.054 * d * i,
    ];
    for (let j = 0; j < 8; j++) {
      m.face('#fae3b2', page(j, -0.266), page(j + 1, -0.266), page(j + 1, 0.262), page(j, 0.262));
      m.face(
        '#c2a172',
        page(j, -0.266),
        page(j + 1, -0.266),
        [x - 0.266, 1.01, z + 0.054 * d * (j + 1)],
        [x - 0.266, 1.01, z + 0.054 * d * j],
      );
    }
    for (let j = 0; j < 9; j++) {
      const a = -0.222 + j * 0.021;
      stroke(m, '#82715a', page(0.8, a, 0.004), page(6.7 + 0.51 * Math.sin(j), a, 0.012), 0.0025);
    }
    const at = (i: number, r: number) =>
      page(3.9 + (Math.cos(i) * r) / 0.054, 0.116 + Math.sin(i) * r, 0.006);
    for (let j = 0; j < 28; j++) {
      const a = (turn * j) / 28;
      stroke(m, '#795939', at(a, 0.075), at(a + turn / 28, 0.075), 0.0032);
      if (d < 0) stroke(m, bronze, at(a, 0.082), at(a, 0.12 + 0.008 * Math.cos(j)), 0.002);
      else stroke(m, '#8f704f', at(a, 0.108), at(a + turn / 28, 0.108), 0.0028);
    }
  }
  m.beam(dark, [8.15, 1, 1.054], [8.576, 1, 1.199], 0.026);
  m.beam(gold, [8.15, 1, 1.054], [8.09, 1, 1.031], 0.019);
}
function lamp(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Anglepoise', 'desk');
  const a: Point = [9.13, 1.14, 2.03],
    b: Point = [9.13, 1.88, 2.296],
    c: Point = [9.13, 2.3, 1.8];
  m.drum(iron, 9.13, 2.03, 0.984, 1.072, 0.22, 0.21, 16);
  m.drum(brass, 9.13, 2.03, 1.074, 1.16, 0.144, 0.08, 16);
  for (const d of [-1, 1]) {
    const bars = [a, b, c].map(([x, y, z]): Point => [x + d * 0.033, y, z]);
    if (bars[0] && bars[1] && bars[2]) {
      m.beam(brass, bars[0], bars[1], 0.031);
      m.beam(brass, bars[1], bars[2], 0.031);
    }
  }
  for (const [x, y, z] of [a, b, c]) {
    shell(m, brass, [x - 0.08, y, z], [x + 0.08, y, z], 0.081, 0.081, 16, true);
    shell(m, dark, [x - 0.095, y, z], [x - 0.081, y, z], 0.049, 0.049, 12, true);
  }
  const shade = (t: number): Point => [9.13 - 0.3 * t, 2.3 - 0.94 * t, 1.8 - 0.32 * t];
  shell(m, iron, c, shade(0.12), 0.048, 0.09);
  shell(m, '#b78353', shade(0.12), shade(0.252), 0.09, 0.205, 24);
  shell(m, brass, shade(0.252), shade(0.35), 0.205, 0.255, 24);
  shell(light, hot, shade(0.35), shade(0.36), 0.247, 0.247, 24, true);
}
function crt(k: EclipseBatch, x: number, y: number, z: number, dial: boolean) {
  const { m, light } = k;
  m.box('#a68c65', x, y, z, 0.386, 0.455, 0.521);
  m.box(bronze, x - 0.196, y, z, 0.018, 0.411, 0.475);
  m.box('#281d1b', x - 0.21, y + 0.035, z, 0.022, 0.28, 0.414);
  const q = (u: number, v: number): Point => [x - 0.224, y - 0.088 + v, z + u];
  for (let i = 0; i < 20; i++) {
    const u = (i - 10) * 0.018;
    if (dial) {
      const a = (turn * (i + 3)) / 52,
        b = a + turn / 52;
      const at = (t: number, r: number) => q(Math.cos(t) * r, Math.sin(t) * r - 0.054);
      stroke(light, amber, at(a, 0.139), at(b, 0.139), 0.008, true);
      stroke(light, '#ce7c28', at(a, 0.143), at(a, 0.19 + 0.038 * Math.cos(i)), 0.0031, true);
    } else {
      const peak = (j: number) =>
        0.056 + 0.17 * Math.max(Math.sin(j * 1.6), 0) ** 8 + 0.02 * Math.sin(j * 7);
      stroke(light, amber, q(u, peak(i)), q(u + 0.018, peak(i + 1)), 0.005, true);
    }
  }
  for (let i = 0; i < 4; i++) {
    const zz = z - 0.15 + 0.1 * i;
    shell(m, brass, [x - 0.201, y - 0.157, zz], [x - 0.24, y - 0.157, zz], 0.025, 0.022, 10, true);
    light.box(amber, x - 0.244, y - 0.157, zz, 0.005, 0.009, 0.008);
  }
}
export function instruments(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Orrery console', '01');
  const q = (a: number, y: number, r: number): Point => [
    10 + 0.72 * Math.sign(Math.cos(a)) + r * Math.cos(a),
    y,
    0.92 + r * Math.sin(a),
  ];
  const layers = [
    [0, 1.43, dark],
    [0.118, 1.43, bronze],
    [0.177, 1.56, iron],
    [0.226, 1.54, dark],
    [0.584, 1.54, brass],
    [0.618, 1.56, ivory],
    [0.849, 1.63, iron],
    [0.884, 1.645, gold],
    [0.91, 1.623, bronze],
    [0.978, 1.58, '#70513c'],
  ] as const;
  for (let i = 0; i < 48; i++) {
    const a = ((i + 0.5) * turn) / 48,
      b = ((i + 1.5) * turn) / 48;
    for (let j = 1; j < layers.length; j++) {
      const A = layers[j - 1],
        B = layers[j];
      if (!A || !B) continue;
      m.face(A[2], q(a, A[0], A[1]), q(a, B[0], B[1]), q(b, B[0], B[1]), q(b, A[0], A[1]));
    }
    m.face('#75523d', q(a, 0.978, 1.58), [10, 0.978, 0.92], q(b, 0.978, 1.58));
    if (i % 4 === 0) {
      for (let j = 0; j < 4; j++)
        light.beam(
          j % 2 ? amber : '#ffac41',
          q(a, 0.288 + j * 0.069, 1.56),
          q(b, 0.288 + j * 0.069, 1.56),
          0.038,
          0.017,
        );
      m.beam(bronze, q(a, 0.73, 1.607), q(b, 0.73, 1.607), 0.058);
    }
  }
  orrery(k);
  notebook(k);
  lamp(k);
  k.source('Tracking instruments', 'console');
  crt(k, 9.72, 1.219, 1.25, true);
  crt(k, 9.72, 1.219, 1.8, false);
  for (let i = 0; i < 4; i++) {
    const y = 1.026 + i * 0.076,
      x = 8.35 + i * 0.021;
    m.box(i % 2 ? bronze : rust, x, y, 1.758, 0.65, 0.071, 0.448);
    m.box('#cbbb94', x - 0.004, y, 1.746, 0.653, 0.048, 0.415);
    for (const d of [-1, 1]) m.box(brass, x + 0.217 * d, y, 1.526, 0.038, 0.071, 0.019);
  }
  for (let i = 0; i < 5; i++) {
    const x = 4.3 + i * 2.9;
    k.source('Receiver cabinet', i);
    m.box(iron, x, 1.3, 4.83, 2.82, 2.6, 1.29);
    m.box(ivory, x, 1.58, 4.14, 2.68, 1.91, 0.127);
    m.box(dark, x, 1.72, 4.062, 2.48, 1.34, 0.039);
    for (let j = 0; j < 5; j++) {
      const xx = x - 1 + 0.5 * j;
      // Open-backed bezels sit flush against the cabinet.
      shell(m, brass, [xx, 1.976, 4.044], [xx, 1.976, 4.004], 0.19, 0.153, 12);
      shell(m, ivory, [xx, 1.976, 4.004], [xx, 1.976, 4.003], 0.153, 0, 12);
      m.beam(dark, [xx, 1.976, 3.994], [xx + 0.1 * Math.sin(i + j), 2.079, 3.994], 0.013);
      for (let n = 0; n < 11; n++) {
        const a = (n - 5) * 0.381;
        const at = (r: number): Point => [xx + r * Math.sin(a), 1.976 + r * Math.cos(a), 4.002];
        m.face(iron, at(0.111), at(0.143), [
          xx + 0.005 + 0.142 * Math.sin(a),
          1.976 + 0.142 * Math.cos(a),
          4.002,
        ]);
      }
      for (let b = 0; b < 3; b++)
        light.pane(b === i % 3 ? amber : '#90512e', xx, 1.235 + b * 0.152, 4.025, 0.31, 0.05, -1);
    }
  }
}
