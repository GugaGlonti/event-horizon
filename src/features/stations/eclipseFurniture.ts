import { eclipseDeck } from '@/engine/stations/eclipse';
import {
  archiveFittings,
  type Fitting,
  structuralFittings,
} from '@/engine/stations/eclipseInterior';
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

const teak = '#985a37',
  oak = '#c28852',
  leather = '#b25433',
  seam = '#633628',
  paper = '#ffdfab',
  ink = '#142734';
const pair = [-1, 1];

// The local +Z face is the front of a cabinet or chair. Rotate the small
// details with their parent and bake the whole room into the existing draws.
export class Joinery {
  readonly kit: EclipseBatch;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly m: PortBatch;
  readonly light: PortBatch;
  private cos: number;
  private sin: number;
  constructor(kit: EclipseBatch, x: number, z: number, yaw = 0) {
    this.kit = kit;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.m = kit.m;
    this.light = kit.light;
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
  }
  at(x: number, y: number, z: number): Point {
    return [this.x + x * this.cos + z * this.sin, y, this.z - x * this.sin + z * this.cos];
  }
  offset(x: number, z: number, angle = 0) {
    const [u, , v] = this.at(x, 0, z);
    return new Joinery(this.kit, u, v, this.yaw + angle);
  }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.m.yawBox(c, this.at(x, y, z), w, h, d, this.yaw);
  }
  front(c: string, x: number, y: number, z: number, w: number, h: number, b = this.m) {
    b.face(
      c,
      this.at(x - w / 2, y - h / 2, z),
      this.at(x + w / 2, y - h / 2, z),
      this.at(x + w / 2, y + h / 2, z),
      this.at(x - w / 2, y + h / 2, z),
    );
  }
  top(c: string, x: number, y: number, z: number, w: number, d: number, b = this.m) {
    b.face(
      c,
      this.at(x - w / 2, y, z - d / 2),
      this.at(x - w / 2, y, z + d / 2),
      this.at(x + w / 2, y, z + d / 2),
      this.at(x + w / 2, y, z - d / 2),
    );
  }
  drum(
    c: string,
    x: number,
    z: number,
    y: number,
    end: number,
    r: number,
    s = r,
    n = 10,
    b = this.m,
  ) {
    const [u, , v] = this.at(x, y, z);
    b.drum(c, u, v, y, end, r, s, n);
  }
  // With the underside against a plinth, these bevels need no bottom cap.
  pad(c: string, x: number, y: number, z: number, w: number, h: number, d: number, bevel: number) {
    const a = w / 2,
      b = d / 2,
      r = bevel;
    const ring = [
      [-a + r, -b],
      [a - r, -b],
      [a, -b + r],
      [a, b - r],
      [a - r, b],
      [-a + r, b],
      [-a, b - r],
      [-a, -b + r],
    ] as const;
    for (const [i, [u, v]] of ring.entries()) {
      const [l, t] = ring[(i + 1) % 8] ?? ring[0];
      const p = this.at(x + u, y + h, z + v),
        q = this.at(x + l, y + h, z + t);
      this.m.face(c, this.at(x + u, y, z + v), p, q, this.at(x + l, y, z + t));
      this.m.face(c, p, this.at(x, y + h, z), q);
    }
  }
}

export function seat(j: Joinery, wide = false) {
  const size = wide ? 1.7 : 0.88;
  j.drum(dark, 0, 0, 0, 0.11, size * 0.49, size * 0.39, 8);
  j.drum(brass, 0, 0, 0.11, 0.48, size * 0.17, size * 0.11, 6);
  j.pad(rust, 0, 0.42, 0, size, 0.23, size * 0.93, 0.13);
  j.pad(leather, 0, 0.64, -size * 0.38, size, wide ? 0.86 : 0.49, size * 0.27, 0.1);
  if (wide) {
    for (const d of pair) j.box(seam, d * 0.74, 0.76, 0, 0.23, 0.38, 1.43);
    j.pad(oak, 0, 1.18, -0.41, 1.08, 0.27, 0.23, 0.09);
  }
}
export function plant(j: Joinery, base: number, size: number) {
  j.drum(bronze, 0, 0, base, base + 0.38 * size, 0.21 * size, 0.29 * size);
  j.drum(brass, 0, 0, base + 0.36 * size, base + 0.4 * size, 0.306 * size);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      r = 0.28 + 0.36 * Math.sin(i * 7.7) ** 2;
    const p = (u: number, v: number, h: number) =>
      j.at(
        (Math.sin(a) * u + Math.cos(a) * v) * size,
        base + (0.4 + h) * size,
        (Math.cos(a) * u - Math.sin(a) * v) * size,
      );
    const mid = 0.74 - r * 0.65;
    const l = p(r * 0.6, -0.13, mid),
      right = p(r * 0.6, 0.13, mid);
    const end = p(r, 0, 1.05 - r * 1.57),
      root = p(0, 0, 0);
    j.m.face(i % 2 ? '#7b963e' : '#587634', root, l, end);
    j.m.face(i % 3 ? '#a1aa57' : '#698438', root, end, right);
  }
}
export function lamp(j: Joinery, y: number, h: number) {
  j.drum(brass, 0, 0, y, y + 0.08, 0.32, 0.24);
  j.drum(gold, 0, 0, y + 0.08, y + h - 0.09, 0.045, 0.035, 6);
  j.drum(hot, 0, 0, y + h - 0.4, y + h - 0.08, 0.39, 0.22, 12, j.light);
  j.drum(brass, 0, 0, y + h - 0.43, y + h - 0.39, 0.4, 0.4, 12);
  j.drum(brass, 0, 0, y + h - 0.09, y + h, 0.23, 0.096);
}
export function folio(j: Joinery, h: number) {
  j.box(seam, 0, h + 0.04, 0, 0.78, 0.08, 0.53);
  for (const d of pair) {
    j.top(paper, d * 0.189, h + 0.084, 0, 0.36, 0.49);
    for (let i = 0; i < 6; i++)
      j.top(teak, d * 0.19, h + 0.088, i * 0.054 - 0.15, 0.24 + 0.045 * Math.cos(i), 0.012);
  }
}
export function shelf(j: Joinery, w: number, h: number) {
  j.box(seam, 0, h / 2, 0, w, h, 0.86);
  for (const d of pair) j.box(teak, d * (w / 2 - 0.078), h / 2, 0, 0.156, h, 0.96);
  const rows = h > 2 ? 3 : 2;
  for (let i = 0; i < rows; i++) {
    const y = h - 0.2 - 0.55 * i;
    j.front(dark, 0, y - 0.2, 0.439, w - 0.28, 0.47);
    j.front(gold, 0, y + 0.052, 0.442, w - 0.3, 0.026, j.light);
    const count = Math.floor((w - 0.4) / 0.18);
    for (let l = 0; l < count; l++) {
      const x = (l - (count - 1) / 2) * 0.18;
      const a = 0.32 + 0.11 * Math.sin(2.34 * l + i) ** 2;
      j.front(
        [teak, '#587271', rust, oak, bronze][(l * 3 + i) % 5] ?? oak,
        x,
        y - 0.43 + a / 2,
        0.449,
        0.166,
        a,
      );
      j.front(gold, x, y - 0.34, 0.455, 0.117, 0.023);
    }
  }
  if (rows === 3)
    for (let i = -2; i <= 2; i++) {
      const x = (i * (w - 0.4)) / 5;
      j.front(teak, x, 0.4, 0.44, (w - 0.4) / 5 - 0.03, 0.55);
      j.front(brass, x, 0.47, 0.45, 0.29, 0.15);
      j.front(paper, x, 0.47, 0.46, 0.21, 0.073);
    }
  plant(j.offset(w * 0.31, 0), h, 0.8);
}
export function sofa(j: Joinery) {
  j.box(seam, 0, 0.3, 0, 5.48, 0.43, 1.28);
  j.front(brass, 0, 0.27, 0.65, 5.24, 0.044);
  for (let i = -2; i <= 2; i++) {
    j.pad(i % 2 ? leather : rust, i, 0.49, 0.13, 0.989, 0.24, 1.01, 0.099);
    j.pad(leather, i, 0.53, -0.41, 0.989, 0.92, 0.44, 0.092);
  }
  for (const s of pair) {
    j.pad(rust, 2.565 * s, 0.5, 0, 0.34, 0.52, 1.34, 0.1);
    j.offset(s * 1.87, -0.02, s * 0.23).pad(
      s < 0 ? '#d8ac78' : '#c78357',
      0,
      0.71,
      0,
      0.8,
      0.62,
      0.32,
      0.13,
    );
  }
}
function mess(j: Joinery) {
  for (const s of pair) {
    j.box(iron, s * 1.44, 0.48, 0, 0.32, 0.94, 1.94);
    j.box(brass, s * 1.44, 0.08, 0, 0.59, 0.13, 2.18);
    for (const x of [-1.46, 0, 1.46]) seat(j.offset(x, s * 1.62, s > 0 ? Math.PI : 0));
    seat(j.offset(s * 2.34, 0, (-s * Math.PI) / 2));
  }
  j.pad(brass, 0, 0.89, 0, 4.27, 0.095, 2.48, 0.23);
  j.pad(teak, 0, 0.98, 0, 4.32, 0.14, 2.52, 0.26);
  for (let i = -3; i <= 3; i++) j.top(seam, 0, 1.124, i * 0.31, 4.05, 0.012);
  plant(j, 1.125, 0.82);
  for (const s of pair) {
    j.drum(ivory, s * 1.5, -s * 0.81, 1.125, 1.16, 0.28);
    j.drum('#ece3cf', s * 1.1, -s * 0.89, 1.125, 1.4, 0.125);
    j.drum(seam, s * 1.1, -s * 0.89, 1.4, 1.405, 0.1);
  }
}

function cabinet(j: Joinery, workshop: boolean) {
  const w = workshop ? 9.6 : 8.28;
  const count = workshop ? 8 : 10,
    pitch = (w - 0.18) / count;
  j.box(iron, 0, 0.6, 0, w, 1.14, 2.1);
  j.box(brass, 0, 1.16, 0, w, 0.12, 2.26);
  j.box(workshop ? oak : ivory, 0, 1.26, 0, w, 0.12, 2.33);
  j.box(teak, 0, 2.09, -0.98, w, 1.64, 0.18);
  j.box(bronze, 0, 2.73, -0.48, w, 0.49, 1.04);
  j.front(amber, 0, 2.49, 0.05, w - 0.14, 0.046, j.light);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * pitch;
    j.front(workshop ? teak : ivory, x, 2.76, 0.05, pitch - 0.05, 0.4);
    j.front(brass, x, 2.64, 0.06, 0.38, 0.043);
    const rows = workshop ? 3 : 1;
    for (let r = 0; r < rows; r++) {
      const y = 1.09 - ((r + 0.5) * 0.94) / rows;
      j.front(workshop ? teak : '#ccb798', x, y, 1.06, pitch - 0.04, 0.94 / rows - 0.036);
      j.box(brass, x, y + 0.22 / rows, 1.107, 0.48, 0.067, 0.092);
    }
  }
  if (workshop) {
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * 0.69;
      j.front(iron, x, 2, -0.876, 0.084, 0.72);
      j.box(i % 2 ? rust : brass, x, 1.77, -0.82, 0.16, 0.25 + (i % 3) * 0.075, 0.15);
    }
    j.pad(dark, 0, 1.32, 0.37, 2.3, 0.09, 1.2, 0.18);
    j.drum(iron, 0, 0.3, 1.41, 2.05, 0.35, 0.14);
    const lens = (x: number) => j.at(x, 2.06 + x * 0.12, 0.48 + x * 0.31);
    shell(j.m, dark, lens(-1.36), lens(1.05), 0.15, 0.29, 12, true);
    for (const x of [-0.85, 0, 0.86])
      shell(j.m, brass, lens(x), lens(x + 0.14), 0.31, 0.31, 12, true);
    shell(j.m, '#538785', lens(1.05), lens(1.07), 0.25, 0.24, 12, true);
    lamp(j.offset(-3.74, 0.45), 1.32, 1.13);
    folio(j.offset(2.93, 0.39, -0.19), 1.32);
    j.drum(dark, 0, 2.12, 0, 0.12, 0.52, 0.4);
    j.drum(brass, 0, 2.12, 0.12, 0.75, 0.1);
    j.drum(rust, 0, 2.12, 0.75, 0.98, 0.58);
  } else {
    j.top(iron, 0.78, 1.329, 0.04, 2.32, 1.96);
    for (const d of pair) {
      for (const s of pair) j.drum(dark, 0.78 + s * 0.56, 0.04 + d * 0.46, 1.33, 1.39, 0.375);
      j.top(iron, -2.16 + d * 0.72, 1.33, 0.1, 1.38, 1.56);
      j.top(dark, -2.16 + d * 0.72, 1.34, 0.1, 1.21, 1.4);
      j.box(dark, 3.27 + d * 0.63, 2.04, 0.3, 0.38, 0.12, 0.22);
    }
    j.box(brass, -2.16, 1.64, -0.66, 0.12, 0.64, 0.12);
    j.box(brass, -2.16, 1.96, -0.28, 0.12, 0.12, 0.86);
    j.drum(dark, 3.27, 0.3, 1.32, 1.46, 0.59);
    j.drum('#ccc6b3', 3.27, 0.3, 1.46, 2.46, 0.5, 0.53, 16);
    j.drum(brass, 3.27, 0.3, 2.46, 2.6, 0.55, 0.32, 16);
    j.box(dark, 3.27, 1.59, 0.926, 0.13, 0.16, 0.47);
    for (let i = 0; i < 4; i++) j.drum(ivory, 2.42, i * 0.36 - 0.32, 1.32, 1.62, 0.14);
  }
}
function station(j: Joinery) {
  j.box(iron, 0, 0.51, -0.55, 3.43, 1, 1.53);
  j.pad(ivory, 0, 0.94, -0.52, 3.54, 0.18, 1.87, 0.21);
  j.box(ivory, 0, 1.49, -0.99, 3.44, 0.76, 0.8);
  for (const d of pair) {
    const x = d * 0.786;
    j.front(iron, x, 1.49, -0.575, 1.53, 0.69);
    j.front('#4b2314', x, 1.49, -0.56, 1.32, 0.56, j.light);
    for (let i = 0; i < 26; i++) {
      const u = i / 25 - 0.5;
      const h =
        d > 0
          ? 0.34 * Math.exp(-32 * u * u) + 0.04
          : 0.21 + 0.15 * Math.sin(i * 0.83) * Math.cos(i * 0.53);
      j.front(amber, x + u * 1.07, 1.31 + h, -0.547, 0.046, 0.028, j.light);
    }
    j.front(gold, x, 1.67, -0.547, 1.15, 0.017, j.light);
    j.top(dark, x, 1.128, -0.1, 1.17, 0.54);
    for (let i = 0; i < 8; i++)
      for (let r = 0; r < 3; r++)
        j.top(
          i === 0 ? amber : ivory,
          x + i * 0.131 - 0.46,
          1.14,
          0.065 - r * 0.14,
          0.11,
          0.107,
          i === 0 ? j.light : j.m,
        );
    const wing = j.offset(d * 1.48, 0.4, -d * 0.36);
    wing.box(ivory, 0, 0.63, 0, 0.52, 1.24, 1.5);
    wing.top(iron, 0, 1.256, 0, 0.42, 1.02);
    for (let b = 0; b < 6; b++) {
      wing.top(
        b === 0 ? amber : gold,
        0,
        1.26,
        b * 0.14 - 0.34,
        0.34,
        0.076,
        b === 0 ? j.light : j.m,
      );
    }
  }
  seat(j.offset(0, 1.22, Math.PI));
}
function chart(j: Joinery) {
  // A low plinth and two saddles leave the window sightline open beneath the chart.
  j.drum(bronze, 0, 0, 0, 0.37, 1.85, 1.64, 24);
  for (const d of pair) j.box(iron, d * 0.94, 0.63, 0, 0.45, 0.61, 2.4);
  j.drum(gold, 0, 0, 0.12, 0.21, 1.87, 1.87, 24);
  j.drum(brass, 0, 0, 0.89, 1.14, 1.89, 2.21, 40);
  j.drum('#1e4758', 0, 0, 1.14, 1.16, 2.07, 2.07, 40, j.light);
  const at = (a: number, r: number, y = 1.17) => j.at(Math.sin(a) * r, y, Math.cos(a) * r);
  for (let i = 0; i < 40; i++) {
    const a = (turn * i) / 40,
      b = (turn * (i + 1)) / 40;
    for (const r of [0.47, 0.94, 1.41, 1.92])
      j.light.face('#b5a27f', at(a, r), at(b, r), at(b, r + 0.018), at(a, r + 0.018));
    if (i % 5 === 0) {
      j.offset(0, 0, a).top('#b5a27f', 0, 1.172, 0.96, 0.019, 1.92, j.light);
      j.offset(0, 0, a).box(gold, 0, 0.56, 1.78, 0.15, 0.95, 0.22);
    }
    const r = 0.28 + 1.57 * Math.sin(i * 7.7) ** 2;
    j.offset(0, 0, a).top(hot, 0, 1.18, r, 0.046, 0.046, j.light);
    j.offset(0, 0, a).top(amber, 0, 1.18, 1.99, 0.029, 0.087, j.light);
  }
}
function furnish(j: Joinery, f: Fitting) {
  const facing = j.offset(0, 0, (f.facing * Math.PI) / 2);
  switch (f.kind) {
    case 'galley':
    case 'optics':
      return cabinet(facing, f.kind === 'optics');
    case 'mess':
      return mess(j);
    case 'plant':
      return plant(j, 0, f.width);
    case 'lamp':
      return lamp(j, 0, f.height);
    case 'archive':
    case 'shelf':
      return shelf(f.facing < 0 ? j.offset(0, 0, Math.PI) : j, f.width, f.height);
    case 'sofa':
      return sofa(facing);
    case 'recliner':
      return seat(facing, true);
    case 'console':
      return station(j.offset(0, 0, f.facing * 0.86));
    case 'chart':
      return chart(j);
    case 'locker':
      j.box(iron, 0, 1.52, 0, 3.23, 3.04, 2.14);
      for (let i = -1; i <= 1; i++) {
        j.front(ivory, i * 1.03, 1.55, 1.08, 0.99, 2.82);
        j.box(brass, i * 1.03 + 0.32, 1.41, 1.13, 0.067, 0.37, 0.103);
        j.front(bronze, i * 1.03, 2.6, 1.09, 0.42, 0.16);
        j.front(paper, i * 1.03, 2.6, 1.1, 0.32, 0.084);
        for (let l = 0; l < 5; l++)
          for (const y of [0.34, 2.02]) j.front(dark, i * 1.03, y + 0.092 * l, 1.09, 0.58, 0.048);
      }
      break;
    case 'study':
      for (const d of pair) j.box(teak, d * 0.95, 0.47, -0.68, 0.43, 0.94, 1.22);
      j.box(oak, 0, 0.965, -0.68, 2.45, 0.13, 1.31);
      lamp(j.offset(-0.74, -0.9), 1.03, 0.81);
      folio(j.offset(0.13, -0.45), 1.03);
      for (let i = 0; i < 4; i++)
        j.box(i % 2 ? teak : ink, 0.57 + i * 0.14, 1.26, -1.03, 0.122, 0.46, 0.39);
      seat(j.offset(0, 0.7, Math.PI));
      break;
    case 'coffee':
      for (const [w, d, y, c] of [
        [6.2, 7.27, 0.026, seam],
        [6, 7.07, 0.03, '#d7b280'],
        [5.72, 6.79, 0.034, teak],
        [5.65, 6.72, 0.038, '#cca377'],
      ] as const)
        j.top(c, 0, y, 0, w, d);
      for (let i = -15; i <= 15; i++) j.top('#b48a63', 0, 0.041, i * 0.21, 5.63, 0.02);
      j.box(seam, 0, 0.24, 0, 1.12, 0.45, 2.42);
      j.pad(oak, 0, 0.43, 0, 1.34, 0.11, 2.85, 0.11);
      folio(j.offset(0, 0.57, -0.36), 0.54);
      j.drum(brass, 0.17, -0.53, 0.54, 0.65, 0.32, 0.4);
      j.drum(ivory, -0.32, -0.93, 0.54, 0.81, 0.13);
  }
}
export function furnishings(k: EclipseBatch) {
  for (const f of [...structuralFittings, ...archiveFittings]) {
    k.source(f.kind[0]?.toUpperCase() + f.kind.slice(1), `${f.x}-${f.z}`);
    furnish(new Joinery(k, f.x, f.z - eclipseDeck.roomZ), f);
  }
  k.source('Bridge inlay', 'upper');
  const j = new Joinery(k, 0, -eclipseDeck.roomZ);
  for (let z = -23; z < eclipseDeck.roomZ - 5; z += 1.65) j.top(brass, 0, 0.018, z, 0.105, 0.91);
}
