import { ironMeridian } from '@/engine/stations/foundry';
import { type Point, PortBatch } from './terminalGeometry';

const rust = '#903a28',
  red = '#753029',
  dark = '#251f22',
  bronze = '#735044',
  iron = '#423a38',
  steel = '#897265',
  ochre = '#d69736',
  white = '#ffeac2';
const sides = [-1, 1];

// The three closed pressure sections share an octagonal frame with the
// exposed cargo racks. Work in metres along the F1 centreline until baking.
function ring(z: number, w: number, h: number, y = 0): Point[] {
  const bevel = Math.min(w, h) * 0.42;
  return [
    [-w, y + h - bevel, z],
    [-w + bevel, y + h, z],
    [w - bevel, y + h, z],
    [w, y + h - bevel, z],
    [w, y - h + bevel, z],
    [w - bevel, y - h, z],
    [-w + bevel, y - h, z],
    [-w, y - h + bevel, z],
  ];
}
function shell(m: PortBatch, paint: string, a: Point[], b: Point[]) {
  for (const [i, p] of a.entries()) {
    const k = (i + 1) % a.length;
    const q = a[k],
      r = b[k],
      s = b[i];
    if (q && r && s) m.face(i === 5 ? iron : paint, p, q, r, s);
  }
}

function moduleHull(m: PortBatch, l: PortBatch, start: number, end: number, panels: number) {
  const pitch = (end - start) / panels;
  shell(m, dark, ring(start, 21.4, 14.4), ring(end, 21.4, 14.4));
  for (const z of [start, end]) {
    shell(m, iron, ring(z, 21.8, 14.8), ring(z, 2, 2));
    m.box(dark, 0, 0, z, 5, 5, 0.31);
  }
  for (let i = 0; i < panels; i++) {
    const a = start + pitch * i,
      b = a + pitch;
    const paint = i % 3 === 2 ? red : rust;
    shell(m, paint, ring(a + 0.32, 22, 15), ring(b - 0.32, 22, 15));
    for (const z of [a + 0.24, b - 0.24])
      shell(m, bronze, ring(z - 0.19, 22.17, 15.17), ring(z + 0.19, 22.17, 15.17));
    for (const s of sides) {
      const x = 22 * s;
      m.box(iron, x, 2, a + pitch / 2, 0.27, 0.39, pitch - 0.34);
      m.box('#a74c35', x, -3.6, a + pitch / 2, 0.44, 7, pitch - 1.6);
      m.box(dark, x + s * 0.3, -4, a + 1.6, 0.18, 0.64, 1.24);
      m.box(steel, x + s * 0.3, 6.6, a + 1.6, 0.18, 0.67, 0.9);
      m.box(iron, 8 * s, 15, a + pitch / 2, 1.3, 0.46, pitch - 0.67);
      if (i % 2 === 0) {
        m.box(iron, x + s * 0.2, 5.4, a + pitch / 2, 0.43, 2.1, 4.2);
        l.box('#ffb34e', x + s * 0.43, 5.5, a + pitch / 2, 0.12, 0.57, 2.73);
      }
    }
  }
}

export function meridianParts() {
  const m = new PortBatch(),
    l = new PortBatch();
  const [width, height, length] = ironMeridian.size;
  const bow = ironMeridian.z - length / 2,
    stern = bow + length;
  const [a, b, c, d] = ironMeridian.rows;
  moduleHull(m, l, bow + 3, a - 12, 7);
  moduleHull(m, l, b + 12, c - 12, 3);
  moduleHull(m, l, d + 12, stern - 5, 5);
  for (const [first, last] of [
    [a, b],
    [c, d],
  ] as const) {
    const start = first - 12,
      end = last + 12,
      mid = (start + end) / 2;
    // The top of the cargo bed is three metres above the ship datum.
    m.box(dark, 0, -6.1, mid, 37, 17.8, end - start);
    for (const z of [first, last]) {
      for (const s of sides) {
        m.box(iron, s * 10, 2, z, 15.5, 2, 20);
        for (const k of sides) m.box(ochre, s * 17.6, 3.54, z + k * 9.5, 0.84, 1.1, 0.94);
      }
    }
    for (const side of sides) {
      for (const y of [-12, -6, 1, 8]) {
        m.box(y === -6 ? bronze : iron, side * 20, y, mid, 1.68, 1.67, end - start);
        m.box(y === 1 ? ochre : steel, side * 21, y, mid, 0.52, 0.49, end - start);
      }
      m.box(steel, side * 18, 14, mid, 0.56, 0.58, end - start);
      for (let j = 0; j <= 6; j++) {
        const z = start + ((end - start) * j) / 6;
        m.box(j % 3 ? iron : red, side * 21, -1, z, 2.31, 18, 1.51);
        m.beam(steel, [side * 21, 8, z], [side * 17.96, 14, z], 0.97, 1.26);

        if (j < 6) {
          m.beam(bronze, [side * 20, -11, z], [side * 20, 0, z + (end - start) / 6], 0.97);
          l.box('#ffc45b', side * 22.3, -4, z, 0.27, 0.57, 1.11);
        }
      }
    }
  }
  // An uninterrupted service walk ties the cages and the pressure hulls together.
  for (const s of sides) {
    const x = s * 23;
    m.box(iron, x, -2, ironMeridian.z, 3.8, 1, length - 16);
    for (const y of [-1, 0.14])
      m.box(ochre, x + s * 1.72, y, ironMeridian.z, 0.18, 0.18, length - 16);
    for (let i = 0; i < 40; i++) {
      const z = bow + 9 + i * 6;
      m.box(steel, x + s * 1.7, -0.85, z, 0.23, 2.58, 0.23);
      if (i % 2 === 0) m.beam(bronze, [s * 20, -6, z], [x + s * 1.6, -2, z], 0.83);
      if (i % 4 === 0) l.box(white, x + s * 1.72, 0.34, z, 0.3, 0.39, 0.69);
    }
  }
  for (const z of [bow + 26, stern - 28]) {
    m.box(red, 0, 16.3, z, 25, 3, 16);
    m.box('#1f2025', 0, 18, z, 21, 2.7, 12);
    m.box(steel, 0, 19.65, z, 22, 0.86, 13);
    for (const s of sides) {
      for (let i = -3; i <= 3; i++) l.box('#ffbb65', i * 2.8, 18.3, z + s * 6.05, 2.1, 0.82, 0.22);
      for (let i = -2; i <= 2; i++) m.box(bronze, 10.6 * s, 18, z + i * 2.5, 0.4, 2.6, 0.53);
    }
  }
  // Recessed drive machinery behind a heavy replaceable crash frame.
  shell(m, red, ring(stern - 5, 22, 15), ring(stern - 1, 20.8, 14));
  shell(m, bronze, ring(stern - 1, 20.8, 14), ring(stern, 19.8, 13));
  shell(m, steel, ring(stern, 19.8, 13), ring(stern, 18.7, 11.9));
  shell(m, iron, ring(stern, 18.7, 11.9), ring(stern - 4.9, 18, 11));
  m.box(dark, 0, 0, stern - 4.6, 35, 20, 0.78);
  for (const x of [-9, 9])
    for (const y of [-5, 5]) {
      m.box(iron, x, y, stern - 3.6, 13, 8, 2);
      m.box('#171619', x, y, stern - 2.5, 11, 6, 0.47);
      for (let i = -1; i <= 1; i++) m.box(bronze, x, y + i * 1.54, stern - 2.17, 9, 0.39, 0.39);
      l.box('#ff902e', x, y - 2.5, stern - 2.15, 3, 0.32, 0.5);
    }
  m.box(steel, 0, 0, stern - 0.8, 38, 0.96, 1.32);
  for (const x of [-16, 0, 16]) m.box(bronze, x, 0, stern - 0.9, 1.26, 22, 1.58);
  shell(m, red, ring(bow, 16, 11), ring(bow + 3, 22, 15));
  shell(m, iron, ring(bow, 16, 11), ring(bow, 3, 3));
  m.box(dark, 0, 0, bow + 0.4, 7, 7, 0.8);
  const bake = (batch: PortBatch, lit = false) =>
    batch
      .build(!lit)
      .translate(0, 0, -ironMeridian.z)
      .scale(1 / width, 1 / height, 1 / length);
  return { body: bake(m), lamps: bake(l, true) };
}
