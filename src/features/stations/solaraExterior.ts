import { habitat, solarWing } from '@/engine/stations/solara';
import { placeSolaraArray } from './solaraFrames';
import { component, type Point, PortBatch } from './terminalGeometry';

const bone = '#ece7db',
  silver = '#a7b3ba',
  ink = '#192635',
  teal = '#124958',
  gold = '#de8939',
  amber = '#ffc36b';

// Revolve a continuous stepped cross section. Glazing faces both the courtyard and space.
function wheel(m: PortBatch, light: PortBatch) {
  const { z, y, radius, halfDepth } = habitat;
  const point = (a: number, r: number, h: number): Point => [
    (radius + r) * Math.cos(a),
    y + h,
    z + (radius + r) * Math.sin(a),
  ];
  const band = (
    batch: PortBatch,
    paint: string,
    r: number,
    h: number,
    toR: number,
    toH: number,
  ) => {
    for (let i = 0; i < 128; i++) {
      const a = (i * Math.PI) / 64,
        b = ((i + 1) * Math.PI) / 64;
      batch.face(paint, point(a, r, h), point(a, toR, toH), point(b, toR, toH), point(b, r, h));
    }
  };
  band(m, bone, 16, 19, -16, 19);
  band(m, silver, -16, -19, 16, -19);
  for (const s of [-1, 1]) {
    const edge = s * halfDepth;
    const strip = (paint: string, r: number, h: number, d: number, t: number, batch = m) => {
      if (s === 1) band(batch, paint, r, h, d, t);
      else band(batch, paint, -d, t, -r, h);
    };
    strip(silver, 16, -19, 22, -14);
    strip(teal, 22, -14, 22, -10);
    strip(amber, 22, -10, 22, -3, light);
    strip(teal, 22, -3, 22, 0);
    strip(bone, 22, 0, 22, 1);
    strip(amber, 22, 1, 22, 9, light);
    strip(ink, 22, 9, 22, 11);
    strip(bone, 22, 11, 22, 14);
    strip(bone, 22, 14, 16, 19);
    band(m, gold, s * 11 + 0.6, 19.15, s * 11 - 0.6, 19.15);
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      const at = (d: number, h: number) => point(a, edge + s * d, h);
      const rib = (r: number, h: number, d: number, t: number, w: number) => {
        m.beam(i % 2 ? silver : bone, at(r, h), at(d, t), 2.6, w);
      };
      rib(0, -14, 0, 14, 5);
      rib(0, 14, -6, 19, 5);
      rib(0, -14, -6, -19, 5);
      if (s === 1) m.beam(bone, point(a, -16, 19), point(a, 16, 19), 2.2, 5);
      if (i % 2 === 0) {
        const pod = (
          batch: PortBatch,
          color: string,
          w: number,
          h: number,
          level: number,
          d: number,
        ) => {
          batch.yawBox(color, point(a, edge + s * 4, level), w, h, d, -a - Math.PI / 2);
        };
        pod(m, teal, 22, 22, 0, 8);
        for (const h of [-12, 0, 12]) {
          pod(m, bone, 24, 3.7, h, 12);
          pod(light, amber, 14, 0.7, h - 1, 12.4);
        }
        for (const h of [-6, 6]) pod(light, amber, 20, 6.8, h, 8.4);
      }
    }
  }
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      m.box(teal, s * 181, 105, z + k * 13, 214, 17, 3);
      m.box(teal, k * 13, 105, z + s * 181, 3, 17, 214);
      light.box(amber, s * 181, 106, z + k * 14.6, 214, 5, 0.5);
      light.box(amber, k * 14.6, 106, z + s * 181, 0.5, 5, 214);
      m.box(silver, s * 181, 117, z + k * 10, 214, 1.3, 1.5);
      m.box(silver, k * 10, 117, z + s * 181, 1.5, 1.3, 214);
    }
    m.box(bone, s * 181, 105, z, 214, 22, 25);
    m.box(bone, 0, 105, z + s * 181, 25, 22, 214);
    for (let i = 0; i < 8; i++) {
      m.box(silver, s * (100 + 25 * i), 105, z, 3, 24, 30);
      m.box(silver, 0, 105, z + s * (100 + 25 * i), 30, 24, 3);
    }
  }
}
function command(m: PortBatch, l: PortBatch) {
  const z = habitat.z;
  m.drum(silver, 0, z, 68, 88, 84, 94, 64);
  for (const [y, r, h] of [
    [88, 94, 21],
    [109, 92, 20],
    [129, 73, 22],
    [151, 51, 18],
    [169, 32, 14],
  ] as const) {
    m.drum(ink, 0, z, y, y + 3, r - 4, r, 64);
    m.drum(bone, 0, z, y + 3, y + 5, r, r, 64);
    l.drum(amber, 0, z, y + 5, y + h - 5, r - 3, r - 2, 64);
    m.drum(teal, 0, z, y + h - 5, y + h - 3, r, r, 64);
    m.drum(bone, 0, z, y + h - 3, y + h, r, r - 6, 64);
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      m.box(silver, (r - 2) * Math.cos(a), y + h / 2, z + (r - 2) * Math.sin(a), 2.2, h - 4, 2.2);
    }
  }
  m.drum(bone, 0, z, 183, 192, 25, 12);
  for (const x of [-35, -19, 0, 19, 35]) {
    const base = Math.abs(x) > 30 ? 169 : 182,
      top = x === 0 ? 241 : 205 - 0.4 * x;
    m.drum(teal, x, z, base, base + 11, 5, 3);
    m.drum(silver, x, z, base + 11, top, 1.9, 0.72, 8);
    l.box('#ff3423', x, top, z, 2.3, 2.3, 2.3);
    for (let h = base + 15; h < top - 4; h += 7) m.box(gold, x, h, z, 4, 1.4, 4);
  }
  for (const s of [-1, 1]) {
    m.drum(silver, s * 61, z, 150, 157, 6, 6);
    m.drum(bone, s * 61, z, 157, 164, 9, 6);
    m.drum(bone, s * 61, z, 164, 166, 6, 2);
  }
}
function solar(m: PortBatch, s: number) {
  const p = solarWing;
  m.box(silver, s * 93, 141, -166, 13, 11, 128);
  m.box(ink, p.x * s, 144, p.z, p.span, 5, 6);
  // Four panels on each side of the drive shaft, with a 4 m service gap.
  const pitchX = p.span / 4,
    pitchZ = p.depth / 2;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 2; j++) {
      const u = (i - 1.5) * pitchX,
        v = (j - 0.5) * pitchZ;
      placeSolaraArray(
        m,
        [s * p.x + u, p.y - v * Math.sin(p.pitch), p.z + v * Math.cos(p.pitch)],
        `${s}-${i}-${j}`,
      );
    }
}
export function pier(m: PortBatch, l: PortBatch, s: number) {
  const x = s * 290;
  m.box(ink, x, -19, 83, 74, 16, 80);
  m.box(bone, x, -13, 83, 75, 5, 81);
  m.box('#455569', x, -10, 83, 73, 2, 79);
  m.box(silver, x, 1, 44, 52, 22, 18);
  m.box(teal, x, 1, 53, 45, 17, 1);
  m.box(ink, x, -2, 54, 23, 14, 1.5);
  l.pane(amber, x, 6.6, 54, 39, 1.4);
  for (const side of [-1, 1]) {
    m.box(bone, x + side * 32, -3, 59, 8, 12, 17);
    m.box(teal, x + side * 32, 7, 59, 1.5, 10, 1.5);
    l.box('#ff4836', x + side * 32, 13, 59, 2, 2, 2);
    l.box('#ffd487', x + side * 31, -15, 123.6, 9, 1, 1);
    for (let i = 0; i < 6; i++) {
      m.box(gold, x + side * 35, -8.4, 70 + i * 9, 2, 1, 4);
      l.box(amber, x + side * 34, -7.8, 70 + i * 9, 1, 0.4, 3);
    }
    m.box(bone, s * 180, -12 + side * 9, 56, 158, 4.2, 25);
  }
  m.box(teal, s * 180, -12, 56, 158, 16, 19);
  for (let i = 0; i < 10; i++) {
    const a = 102 + i * 15,
      b = i % 2 ? 7 : -7;
    m.beam(silver, [s * a, -12 + b, 67], [s * (a + 15), -12 - b, 67], 2, 2);
    l.box(amber, s * a, -2, 68, 5, 1, 1);
  }
  m.box(teal, s * 245, 67, 62, 17, 150, 19);
  for (const k of [-1, 1]) {
    m.box(silver, s * 245 + k * 6, 67, 72, 2, 144, 2);
    l.box(amber, s * 245 + k * 4, 68, 71.8, 1, 123, 1);
    m.beam(silver, [s * 245, 104, 62], [s * (245 + k * 14), 139, 62], 5, 13);
    m.box(silver, x + k * 30, -17, 123.5, 12, 10, 2);
    l.box(amber, x + k * 30, -17, 125, 8, 2, 1.3);
    m.box(teal, x + k * 30, -17, 125, 1.3, 6, 1.5);
    for (let i = 0; i < 4; i++) {
      m.box(silver, x + k * (4 + i * 6), -18, 123, 4, 8, 2);
      l.box(amber, x + k * (4 + i * 6), -18, 124.4, 2, 1, 1);
    }
  }

  for (let j = 0; j < 10; j++) m.box(bone, s * 245, j * 14, 62, 21, 2, 22);
}
export function solaraExterior() {
  const m = new PortBatch(),
    l = new PortBatch();
  m.section('ring');
  l.section('ring');
  if (import.meta.env.DEV) component('solaraExterior/Habitation ring', m, l);
  wheel(m, l);
  m.section('command');
  l.section('command');
  if (import.meta.env.DEV) component('solaraExterior/Command hub', m, l);
  command(m, l);
  m.section('solar');
  l.section('solar');
  for (const s of [-1, 1]) {
    if (import.meta.env.DEV) m.source(`solaraExterior/Array mount#${s}`);
    solar(m, s);
  }
  return { hull: m.build(true), windows: l.build() };
}
