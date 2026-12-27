import {
  arcades,
  arcadeZ,
  blossoms,
  coffee,
  entranceZ,
  fountainZ,
  palms,
  taxis,
} from '@/engine/planetary/heliosStreet';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import type { Point } from '@/features/stations/terminalGeometry';
import { marina, solarObservatory } from './heliosSolar';
import type { UrbanKit } from './urbanKit';

const ivory = '#f9e1b5',
  tile = '#dcb489',
  bronze = '#b86b33',
  gold = '#ecb253',
  wood = '#87422b',
  ink = '#242431',
  teal = '#10464c',
  amber = '#ffce76',
  glass = '#1a5362';
const tau = Math.PI * 2;
const sides = [-1, 1] as const;

function arcade(k: UrbanKit, venue: (typeof arcades)[number], near: boolean) {
  const { m, light } = k;
  const { id, side: s } = venue;
  const x = (u: number) => s * u;
  const angle = (-s * Math.PI) / 2;
  k.source(`urbanVenue/Solar arcade#${id}`);
  m.box(tile, x(18.86), 5.87, arcadeZ, 0.3, 11.74, 20);
  for (const dir of sides) {
    const z = arcadeZ + 9.85 * dir;
    m.box(ivory, x(14), 5.74, z, 10, 11.48, 0.3);
    m.box(teal, x(14), 8.43, z, 8.7, 3.8, 0.38);
    m.box(glass, x(14), 2.88, z, 7.36, 4.92, 0.36);
    m.box(bronze, x(14), 4.97, z, 8.56, 0.23, 0.6);
  }
  m.box(ivory, x(12.54), 6.2, arcadeZ, 13.55, 0.56, 20.52);
  m.box(teal, x(12.94), 8.66, arcadeZ, 12, 4.66, 20);
  m.box(tile, x(12.58), 11.35, arcadeZ, 13.44, 1.3, 20.4);
  m.box(bronze, x(12.58), 10.75, arcadeZ, 13.72, 0.16, 20.62);
  m.box(ivory, x(12.58), 11.97, arcadeZ, 13.93, 0.36, 20.78);
  for (const [z, d] of [
    [-15.45, 5.5],
    [-3.45, 10.5],
  ] as const) {
    k.glass.box(glass, x(9), 2.86, z, 0.06, 5.72, d);
    m.box(teal, x(9), 0.43, z, 0.27, 0.87, d);
    m.box(wood, x(9), 4.8, z, 0.41, 2.4, d);
    light.box(amber, x(8.76), 3.64, z, 0.06, 0.12, d);
  }
  m.box(wood, x(9), 4.8, entranceZ, 0.42, 2.4, 4);
  for (let i = 0; i < 5; i++) {
    const z = arcadeZ - 10 + i * 5,
      px = x(6.45);
    m.drum(ivory, px, z, 0, 3.68, 0.47, 0.357, near ? 12 : 6);
    m.box(ivory, x(6.64), 9, z, 0.8, 5.23, 0.77);
    if (near) {
      for (const y of [0.23, 0.52, 3.21, 3.48])
        m.drum(
          y === 0.52 || y === 3.21 ? bronze : tile,
          px,
          z,
          y - 0.064,
          y + 0.064,
          0.55,
          0.55,
          10,
        );
      for (let j = 0; j < 9; j++) {
        const a = (tau * j) / 9;
        m.beam(
          '#e2bd96',
          [px + 0.442 * Math.sin(a), 0.34, z + 0.442 * Math.cos(a)],
          [px + 0.366 * Math.sin(a), 3.26, z + 0.366 * Math.cos(a)],
          0.064,
        );
      }
    }
    m.box(tile, px, 4.75, z, 0.73, 2.63, 0.8);
    if (i === 4) break;
    // Arched fascia and vaulted soffit spring from the same stone capitals.
    const n = near ? 16 : 6;
    const at = (step: number, d: number, r = 2.12): Point => [
      x(6.45 + d),
      3.45 + r * Math.sin((step * Math.PI) / n),
      z + 2.5 - r * Math.cos((step * Math.PI) / n),
    ];
    for (let j = 0; j < n; j++) {
      for (const dir of sides) {
        const a = at(j, 0.36 * dir),
          b = at(j + 1, 0.36 * dir);
        const top = (p: Point): Point => [p[0], 6.03, p[2]];
        if (dir * s < 0) m.face(ivory, a, b, top(b), top(a));
        else m.face(ivory, b, a, top(a), top(b));
      }
      m.face(tile, at(j, 0.36 * s), at(j + 1, 0.36 * s), at(j + 1, -0.36 * s), at(j, -0.36 * s));
      if (near) {
        const a = at(j, -0.38),
          b = at(j + 1, -0.38),
          c = at(j + 1, -0.38, 2.235),
          d = at(j, -0.38, 2.235);
        if (s > 0) m.face(gold, a, b, c, d);
        else m.face(gold, b, a, d, c);
      }
    }
    for (const e of [0, 1.25, 2.5, 3.75]) {
      const pz = z + e;
      if (Math.abs(pz - entranceZ) > 1.9) m.box(bronze, x(9), 2.4, pz, 0.27, 4.8, 0.105);
      m.box(gold, x(6.9), 8.56, pz, 0.25, 4.3, 0.09);
    }
    light.box(amber, x(6.9), 7.03, z + 2.5, 0.18, 0.13, 4.64);
    m.box(ink, x(7.43), 5.16, z + 2.5, 0.07, 1.54, 0.07);
    light.drum(amber, x(7.43), z + 2.5, 4.12, 4.6, 0.24, 0.31, 8);
    m.drum(bronze, x(7.43), z + 2.5, 4.6, 4.72, 0.34, 0.14, 8);
  }
  m.box(teal, x(6.45), 4.72, entranceZ, 0.51, 0.95, 4.23);
  if (!near) return;
  k.sign(s < 0 ? 'SUNROOM' : 'MERIDIAN', x(6.16), 4.72, entranceZ, 3.35, 0.49, angle);
  m.box(wood, x(14), 0.54, -4.7, 6, 1.08, 1.15);
  m.box(ivory, x(14), 1.09, -4.7, 6.17, 0.12, 1.32);
  m.box(bronze, x(14), 0.76, -4.7, 6.14, 0.097, 1.26);
  m.box(ink, x(14), 1.95, -0.38, 7.4, 3.9, 0.72);
  m.box(wood, x(14), 1.64, -0.8, 7.4, 3.18, 0.19);
  for (let j = 0; j < 4; j++) {
    const y = 0.67 + 0.66 * j;
    m.box(tile, x(14), y, -1.03, 7.41, 0.076, 0.39);
    light.box(amber, x(14), y - 0.07, -1.13, 7.35, 0.045, 0.12);
    for (let i = 0; i < 14; i++) {
      const px = x(10.73 + i * 0.49);
      if (s < 0) m.drum(i % 3 ? bronze : ivory, px, -1.05, y + 0.04, y + 0.29, 0.178, 0.115, 7);
      else m.box(i % 3 ? teal : tile, px, y + 0.23, -1.09, 0.34, 0.39, 0.2);
    }
  }
  for (const i of [12, 16]) {
    m.box(teal, x(i), 0.86, -16.65, 3, 1.05, 0.29);
    m.box(wood, x(i), 0.24, -16.3, 3, 0.48, 1.08);
    for (let j = -1; j <= 1; j++) m.box('#c66035', x(i + j), 0.52, -16.22, 0.954, 0.21, 0.94);
  }
  for (const i of [11, 17]) {
    m.drum(bronze, x(i), -14.5, 0, 0.76, 0.14, 0.08);
    m.box(ivory, x(i), 0.81, -14.5, 1.4, 0.11, 1.1);
    m.drum(teal, x(i), -14.5, 0.87, 1.12, 0.11, 0.14);
  }
  for (let i = 0; i < 10; i++) {
    if (s < 0) m.drum(i % 2 ? tile : bronze, x(11.62 + i * 0.5), -4.9, 1.15, 1.37, 0.18, 0.26, 7);
    else m.box(teal, x(11.62 + i * 0.5), 1.243, -4.91, 0.35, 0.19, 0.52);
  }
  k.glass.box(glass, x(14), 1.47, -5.24, 5.92, 0.66, 0.05);
  for (const offset of [-7, -2.5, 2.5, 7]) {
    const z = arcadeZ + offset;
    m.box(wood, x(14), 5.71, z, 9.52, 0.38, 0.72);
    light.box(amber, x(14), 5.49, z, 8.87, 0.09, 0.43);
    m.box(teal, x(18.64), 2.42, z, 0.21, 3.48, 3.92);
    for (const y of [1.02, 3.8]) m.box(gold, x(18.5), y, z, 0.21, 0.078, 3.82);
  }
  // Amber glass pendants, coffered floor edging and a framed display
  // wall behind the lounge keep the entry aisle clear toward reception.
  for (const dir of sides) {
    const u = x(14 + dir * 3.1);
    m.box(bronze, u, 0.017, arcadeZ, 0.087, 0.021, 16.3);
    m.box(wood, u + 0.16, 0.017, arcadeZ, 0.12, 0.021, 16.3);
    for (const z of [-8, -14, -2]) {
      m.drum(ink, u, z, 4, 5.92, 0.025, 0.025, 6);
      m.drum(bronze, u, z, 3.98, 4.24, 0.39, 0.067, 12);
      light.drum('#ffd985', u, z, 3.72, 4, 0.28, 0.36, 12);
      m.drum(gold, u, z, 3.58, 3.72, 0.09, 0.282, 12);
    }
    m.box(tile, x(14), 0.018, arcadeZ + dir * 8.15, 6.17, 0.026, 0.23);
    for (const dx of [-1, 0, 1]) {
      const px = x(14 + dir * 2 + dx * 0.92);
      m.box(teal, px, 2.45, -17.84, 0.858, 3.82, 0.15);
      m.box(bronze, px, 2.23, -17.72, 0.721, 2.96, 0.14);
      m.box(glass, px, 2.23, -17.6, 0.627, 2.86, 0.13);
      for (let j = 0; j < 7; j++)
        light.box(
          j % 2 ? amber : '#ffb38b',
          px,
          1.46 + j * 0.21,
          -17.52,
          0.41 + 0.14 * Math.sin(j),
          0.073,
          0.04,
        );
    }
  }
  for (const z of [-8.71, -12.68]) {
    m.box(wood, x(9), 1.83, z, 0.48, 3.61, 0.19);
    light.box('#ffe0a6', x(9), 2.27, z, 0.51, 1.59, 0.07);
  }
  for (let i = 0; i < 29; i++)
    m.box(bronze, x(11.25 + i * 0.196), 0.48, -5.297, 0.071, 0.809, 0.085);
  light.box(amber, x(14), 0.92, -5.294, 5.92, 0.069, 0.056);
  for (const u of [11.1, 14, 16.9]) m.box(bronze, x(u), 1.47, -5.297, 0.052, 0.77, 0.081);
  m.box(gold, x(14), 1.81, -5.297, 5.91, 0.068, 0.07);
  m.box(teal, x(14), 3.64, -0.88, 7, 0.89, 0.34);
  k.sign(s < 0 ? 'HAND BAKED' : 'TOURS', x(14), 3.62, -1.067, 4.43, 0.57, Math.PI);
  if (s < 0) {
    for (let i = 0; i < 10; i++) {
      const u = x(11.62 + i * 0.5);
      m.drum(ivory, u, -4.9, 1.37, 1.433, 0.198, 0.16, 9);
      oval(k, '#bc3740', u, 1.47, -4.89, 0.063, 0.071, 0.074, 6);
    }
  } else {
    for (const u of [12, 16]) {
      m.box(ink, x(u), 1.84, -4.31, 1.5, 0.9, 0.16);
      m.box(teal, x(u), 1.84, -4.44, 1.32, 0.82, 0.133);
      for (let i = 0; i < 6; i++)
        light.box(
          i % 2 ? amber : '#87d7d1',
          x(u),
          1.62 + i * 0.093,
          -4.52,
          0.64 + 0.26 * Math.sin(i),
          0.04,
          0.018,
        );
      m.box(slate, x(u), 1.32, -4.31, 0.13, 0.43, 0.13);
    }
  }
  k.sign(s < 0 ? 'PATISSERIE' : 'PORT TRAVEL', x(18.49), 2.24, entranceZ, 3.28, 0.6, angle);
}

function kiosk(k: UrbanKit) {
  const { m, light } = k;
  k.source('urbanBespoke/Coffee kiosk#espresso');
  const { x, z } = coffee;
  m.drum(teal, x, z, 0, 1.31, 1.31, 1.31, 24);
  m.drum(ivory, x, z, 1.29, 1.42, 1.52, 1.57, 24);
  m.drum(wood, x, z, 2.59, 3.21, 1.87, 1.87, 32);
  m.drum(tile, x, z, 3.21, 3.42, 1.82, 0.97, 32);
  for (const y of [0.19, 1.2, 2.59, 3.21])
    m.drum(gold, x, z, y, y + 0.055, y < 2 ? 1.34 : 1.9, y < 2 ? 1.34 : 1.9, 32);
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    m.drum(bronze, x + 1.24 * Math.sin(a), z + 1.24 * Math.cos(a), 1.37, 2.61, 0.045);
    light.drum(amber, x + 1.52 * Math.sin(a), z + 1.52 * Math.cos(a), 2.48, 2.62, 0.13, 0.14, 8);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i - 2.5) * 0.152 + 0.79;
    k.sign(
      'COFFEE'.charAt(i),
      x + 1.88 * Math.sin(a),
      2.91,
      z + 1.88 * Math.cos(a),
      0.237,
      0.312,
      a,
      '#fff3cf',
    );
  }
  m.box(wood, x, 1.75, z, 1.14, 0.64, 0.85);
  for (let i = 0; i < 20; i++) {
    const a = (tau * i) / 20;
    m.yawBox(bronze, [x + 1.31 * Math.sin(a), 0.73, z + 1.31 * Math.cos(a)], 0.052, 0.96, 0.04, a);
  }
  light.drum('#ffe5a9', x, z, 2.54, 2.57, 1.81, 1.81, 26);
  for (const s of sides) {
    m.box(slate, x + s * 0.31, 2.1, z + 0.414, 0.34, 0.21, 0.128);
    m.box(gold, x + s * 0.31, 1.865, z + 0.488, 0.095, 0.34, 0.072);
    m.drum(ivory, x + s * 0.34, z + 0.628, 1.47, 1.736, 0.108, 0.13, 10);
  }
  for (const dir of sides) {
    m.drum(ink, x + dir * 0.32, z, 2.06, 2.41, 0.21, 0.25, 12);
    m.drum(ivory, x + dir * 0.32, z + 0.68, 1.4, 1.67, 0.092, 0.13, 8);
  }
  for (let j = 0; j < 8; j++) {
    const a = j * 0.17 + 0.28;
    m.drum(
      j % 2 ? bronze : tile,
      x + 1.14 * Math.sin(a),
      z + 1.14 * Math.cos(a),
      1.42,
      1.57,
      0.14,
      0.09,
      7,
    );
  }
}

export function heliosDistrict(
  k: UrbanKit,
  city: UrbanKit,
  p: UrbanPlan,
  near: boolean,
  landmark = true,
) {
  if (landmark) solarObservatory(city, near);
  marina(city, p.pad / 0.64, near);
  k.source('urban/Boulevard#central');
  k.m.box('#c7a984', 0, -0.17, -31, 42, 0.34, 82);
  for (const venue of arcades) arcade(k, venue, near);
  k.source('urban/Promenade#street');
  sidewalk(k);
  for (const [i, [x, z]] of taxis.entries()) cab(k, x, z, i, near);
  landscape(k, near);
  esplanade(k, near);
  if (near) {
    kiosk(k);
    central(k);
  }
}

function oval(
  k: UrbanKit,
  paint: string,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  n = 8,
) {
  const at = (i: number, j: number): Point => {
    const a = (i * tau) / n,
      t = (j * Math.PI) / 4;
    return [
      x + rx * Math.sin(a) * Math.sin(t),
      y + ry * Math.cos(t),
      z + rz * Math.cos(a) * Math.sin(t),
    ];
  };
  for (let i = 0; i < n; i++) {
    k.m.face(paint, at(i, 1), at(i + 1, 1), at(i, 0));
    for (let j = 1; j < 3; j++)
      k.m.face(paint, at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j));
    k.m.face(paint, at(i + 1, 3), at(i, 3), at(i, 4));
  }
}

function central(k: UrbanKit) {
  const { m, light } = k;
  k.source('urbanBespoke/Helios Central sign#sun');
  const x = -2.44,
    z = -3.86;
  m.box(teal, x, 1.63, z, 0.39, 3.26, 0.3);
  m.box(bronze, x, 0.22, z, 0.83, 0.44, 0.74);
  m.box(teal, x, 2.77, z, 1.12, 1.82, 0.38);
  for (let i = -5; i <= 5; i++) {
    const h = Math.sqrt(0.56 ** 2 - (i * 0.1) ** 2);
    m.box(teal, x + i * 0.1, 3.67 + h * 0.5, z, 0.11, h, 0.38);
  }
  for (const s of sides) m.box(gold, x + s * 0.57, 2.73, z, 0.042, 1.84, 0.43);
  for (const y of [1.91, 3.05]) m.box(gold, x, y, z, 1.17, 0.071, 0.42);
  k.sign('HELIOS', x, 2.71, z + 0.211, 0.95, 0.25);
  k.sign('CENTRAL', x, 2.32, z + 0.211, 1.02, 0.25);
  for (let j = 0; j < 20; j++) {
    const a = (tau * j) / 20;
    const at = (r: number, t: number): Point => [
      x + r * Math.sin(t),
      3.58 + r * Math.cos(t),
      z + 0.23,
    ];
    light.face(amber, at(0, a), at(0.16, a + tau / 20), at(0.16, a));
    light.face(amber, at(0.18, a - 0.05), at(0.18, a + 0.05), at(j % 2 ? 0.34 : 0.426, a));
    if (j < 5 || j >= 15) m.beam(bronze, at(0.58, a), at(0.58, a + tau / 20), 0.034);
  }
  // A box CRT above two tiers of broadsheets under a folded brass hood.
  k.source('urbanBespoke/Newsstand#daily');
  const u = 3.97,
    v = -3.74;
  m.box(wood, u, 1.22, v, 1.56, 2.44, 0.81);
  m.box(teal, u, 2.44, v, 1.68, 0.22, 0.93);
  m.box(ink, u, 1.84, v + 0.42, 1.31, 0.86, 0.12);
  m.box('#36536a', u, 1.84, v + 0.49, 1.07, 0.62, 0.09);
  k.sign('NEWS', u, 1.86, v + 0.55, 0.79, 0.19, 0, '#8bdff1');
  for (const s of sides) m.box(gold, u + s * 0.751, 1.23, v + 0.427, 0.047, 2.34, 0.1);
  for (const y of [0.42, 0.97]) {
    m.box(bronze, u, y - 0.22, v + 0.51, 1.48, 0.08, 0.28);
    for (let i = -1; i <= 1; i++) {
      const p = u + i * 0.47;
      m.box(ivory, p, y, v + 0.54, 0.423, 0.389, 0.038);
      m.box(slate, p, y + 0.114, v + 0.568, 0.356, 0.049, 0.021);
      for (let j = 0; j < 4; j++)
        m.box(slate, p, y + 0.03 - 0.046 * j, v + 0.568, 0.32, 0.014, 0.024);
    }
  }
  k.source('urban/Promenade bench#news');
  for (let i = 0; i < 6; i++) {
    m.box(wood, 3.21 + i * 0.129, 0.52, 0.06, 0.113, 0.1, 2.22);
    m.box(wood, 3.87 + i * 0.034, 0.59 + i * 0.114, 0.06, 0.13, 0.098, 2.22);
  }
  for (const s of sides) {
    m.box(bronze, 3.62, 0.26, 0.06 + s * 0.84, 0.58, 0.52, 0.087);
    m.box(gold, 3.65, 0.83, 0.06 + s * 1.03, 0.86, 0.087, 0.11);
    m.box(gold, 3.24, 0.66, 0.06 + s * 1.03, 0.087, 0.36, 0.11);
    k.source(`urban/Flower garden#${s}`);
    const p = s * 2.61;
    m.box(tile, p, 0.25, 1.23, 2.13, 0.5, 1.13);
    m.box(ivory, p, 0.5, 1.23, 2.27, 0.14, 1.19);
    for (let i = 0; i < 29; i++) {
      const px = p + 0.95 * Math.sin(1.74 * i),
        pz = 1.23 + 0.41 * Math.cos(i * 3.47);
      const y = 0.67 + 0.119 * Math.sin(i * 3.67);
      oval(k, i % 2 ? '#4b7028' : '#1c462c', px, y, pz, 0.19, 0.28, 0.16, 6);
      for (let j = 0; j < 6; j++) {
        const a = i * 0.89 + j * 1.04;
        const leaf = (d: number, offset: number, h: number): Point => [
          px + d * Math.sin(a + offset),
          y + h,
          pz + d * Math.cos(a + offset),
        ];
        const p = leaf(0, 0, 0.03),
          l = leaf(0.245, -0.34, 0.16),
          r = leaf(0.245, 0.34, 0.16),
          tip = leaf(0.41, 0, 0.25 * Math.sin(a));
        m.face(j % 2 ? '#689221' : '#396025', p, l, tip, r);
        m.face('#244c28', p, r, tip, l);
      }
      if (i % 2 === 0) {
        for (let j = 0; j < 5; j++)
          oval(
            k,
            i % 3 ? '#ed5263' : '#ff9997',
            px + 0.093 * Math.sin(j * 1.257),
            y + 0.23,
            pz + 0.093 * Math.cos(j * 1.257),
            0.091,
            0.074,
            0.09,
            5,
          );
        oval(k, gold, px, y + 0.26, pz, 0.061, 0.071, 0.061, 5);
      }
    }
  }
}
const slate = '#42505b';
function sidewalk(k: UrbanKit) {
  const { m } = k;
  m.box('#70625a', 2.24, 0.009, -30.8, 8.62, 0.016, 81);
  for (let i = -2; i < 18; i++) {
    const z = -i * 4;
    if (i < 6) m.box('#8d7965', 0, 0.009, z, 42, 0.014, 0.024);
    for (const s of sides) {
      m.box(ivory, 2.24 + s * 4.32, 0.031, z, 0.22, 0.06, 3.97);
      m.box(gold, 2.24 + s * 3.97, 0.024, z, 0.067, 0.012, 3.92);
    }
    m.box('#ded2b1', 2.23, 0.02, z, 0.092, 0.008, 2.4);
  }
  for (const x of [-5, -3, 8, 10]) m.box('#887568', x, 0.006, -5, 0.018, 0.009, 30);
  for (const z of [-5.62, -25.5]) {
    for (let i = 0; i < 9; i++) m.box('#fff0cb', 2.24, 0.032, z + i * 0.53, 7.88, 0.019, 0.306);
  }
}

function cab(k: UrbanKit, x: number, z: number, i: number, near: boolean) {
  k.source(`urban/Sun taxi#${i}`);
  const { m, light } = k;
  const paint = '#ed8a22';
  m.box(ink, x, 0.3, z, 1.94, 0.37, 4.87);
  m.box(ivory, x, 0.58, z, 2.16, 0.65, 4.94);
  m.box(paint, x, 0.91, z, 2.14, 0.28, 4.88);
  m.box(glass, x, 1.28, z - 0.11, 1.88, 0.57, 2.21);
  for (const s of sides) {
    const l = z - 0.11 + s * 1.52;
    const h = z - 0.11 + s * 1.09;
    m.face(
      glass,
      [x - s * 0.98, 1.04, l],
      [x + s * 0.98, 1.04, l],
      [x + s * 0.92, 1.6, h],
      [x - s * 0.92, 1.6, h],
    );
    for (const t of sides) {
      m.beam(bronze, [x + t * 0.98, 1.04, l], [x + t * 0.92, 1.6, h], 0.068);
      m.face(glass, [x + t * 0.94, 1.05, h], [x + t * 0.94, 1.05, l], [x + t * 0.94, 1.6, h]);
    }
  }
  oval(k, paint, x, 1.589, z - 0.11, 1.33, 0.142, 1.67, 12);
  light.box(amber, x, 1.81, z, 0.79, 0.24, 0.31);
  for (const s of sides) {
    m.box(slate, x, 0.46, z + s * 2.47, 2.13, 0.16, 0.17);
    m.box(ink, x, 0.69, z + s * 2.47, 1.07, 0.33, 0.09);
    for (const t of sides) {
      light.box(s > 0 ? '#ffebc1' : '#ff6433', x + t * 0.79, 0.74, z + s * 2.48, 0.39, 0.2, 0.11);
      if (!near) continue;
      oval(k, ink, x + s * 1.056, 0.363, z + t * 1.63, 0.19, 0.365, 0.382, 10);
      oval(k, gold, x + s * 1.211, 0.363, z + t * 1.63, 0.058, 0.227, 0.228, 8);
      oval(k, paint, x + s * 0.84, 0.797, z + t * 1.57, 0.356, 0.32, 0.978, 10);
    }
    if (!near) continue;
    m.box(bronze, x + s * 0.98, 1.29, z - 0.31, 0.091, 0.77, 0.1);
    for (let j = 0; j < 20; j++)
      m.box(ink, x + s * 1.083, 0.69 + (j % 2) * 0.091, z - 1 + j * 0.104, 0.034, 0.09, 0.102);
  }
}

function landscape(k: UrbanKit, near: boolean) {
  const { m, water } = k;
  for (const [i, [x, z]] of [...palms, ...blossoms].entries()) {
    const palm = i < palms.length;
    k.source(`urban/${palm ? 'Royal palm' : 'Blossom garden'}#${i}`);
    const h = (palm ? 8 : 4.7) + 1.2 * Math.sin(i * 8.46);
    m.drum(tile, x, z, 0, 0.68, 1.04, 0.99, 10);
    m.drum('#466526', x, z, 0.68, 0.85, 0.85, 0.96, 9);
    m.drum(wood, x, z, 0.7, h, 0.23, 0.147, 7);
    if (palm) {
      for (let q = 0; q < 14; q++) {
        const a = q * 2.4,
          r = 2.8 + 1.6 * Math.sin(a * 1.3);
        const at = (d: number, y: number, t: number): Point => [
          x + d * Math.sin(a + t),
          h + y,
          z + d * Math.cos(a + t),
        ];
        const p = at(0, 0, 0),
          tip = at(r, -1 + 1.8 * Math.sin(a * 1.74), 0),
          c = at(0.62 * r, 1.4, 0);
        for (const s of sides) {
          const edge = at(0.58 * r, 1.11, s * 0.331);
          const paint = s > 0 ? '#768736' : '#335528';
          m.face(paint, p, c, tip, edge);
          m.face(paint, p, edge, tip, c);
        }
      }
    } else {
      for (let j = 0; j < (near ? 16 : 6); j++) {
        const a = j * 2.4,
          r = 1.96 * Math.sin(j * 7.32);
        const px = x + r * Math.sin(a),
          pz = z + r * Math.cos(a),
          y = h + 0.76 * Math.sin(j * 2.28);
        if (j % 3 === 0) m.beam(wood, [x, h - 2, z], [px, y, pz], 0.126);
        oval(k, j % 3 ? '#db7191' : '#ffab9d', px, y, pz, 1.31, 1.12, 1.15, near ? 7 : 5);
        if (near) {
          for (let n = 0; n < 27; n++) {
            const t = n * 2.39,
              ly = 1 - (2 * n + 1) / 27;
            const size = 0.21 + 0.112 * Math.sin(n);
            const ring = Math.sqrt(1 - ly * ly);
            const point = (v: number, up: number): Point => [
              px + 1.33 * ring * Math.sin(t) + v * Math.cos(t),
              y + 1.133 * ly + up,
              pz + 1.29 * ring * Math.cos(t) - v * Math.sin(t),
            ];
            const p = point(-size, 0),
              q = point(size, 0),
              r = point(0.13, size * 0.91),
              s = point(-0.04, -size);
            m.face(n % 2 ? '#ff8e97' : '#ffe3bd', p, s, q, r);
            m.face(n % 2 ? '#bf536c' : '#f17da4', r, q, s, p);
          }
        }
      }
    }
  }
  k.source('urbanBespoke/Solar fountain#fountain');
  const z = fountainZ;
  m.drum(ivory, 0, z, 0, 0.88, 4.75, 4.64, 32);
  m.drum(bronze, 0, z, 0.67, 0.77, 4.81, 4.81, 32);
  water.drum('#52c9cf', 0, z, 0.89, 0.94, 4.43, 4.43, 32);
  m.drum(teal, 0, z, 0.93, 2.4, 1.13, 0.58);
  m.drum(ivory, 0, z, 2.36, 2.66, 0.61, 2.37, 24);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    const p = (u: number): Point => [
      Math.sin(a) * (1 - u) * 3.94,
      1 + u * 1.68 + Math.sin(Math.PI * u) * (i % 2 ? 2.45 : 3.58),
      z + Math.cos(a) * (1 - u) * 3.94,
    ];
    for (let j = 0; j < 6; j++) water.beam('#c9eeff', p(j / 6), p((j + 1) / 6), 0.136);
  }
}

function esplanade(k: UrbanKit, near: boolean) {
  const { m, light } = k;
  for (const s of sides) {
    for (const [i, z] of [-38, -59].entries()) {
      const x = s * 17,
        height = 12 + i * 7;
      k.source(`urban/Esplanade#${s}-${i}`);
      m.box(tile, x, height / 2, z, 7.8, height, 15);
      for (let y = 2; y < height; y += 3.5) {
        m.box(teal, x, y, z, 8, 2.1, 15.2);
        light.box(amber, x, y - 0.9, z, 8.12, 0.178, 15.45);
      }
      for (let j = 0; j <= 5; j++)
        m.box(ivory, x - 3.98 * s, height / 2, z - 7.5 + 3 * j, 0.53, height, 0.61);
      m.box(ivory, x, height, z, 8.91, 0.54, 16.3);
      m.box(gold, x, height - 0.49, z, 8.74, 0.284, 16.1);
      if (near) {
        for (const t of sides)
          m.box(tile, x + t * 2.99, height * 0.5 + 1, z + 7.61, 0.71, height + 2, 0.62);
        m.box(tile, x, height + 0.88, z, 3.54, 1.76, 9.3);
      }
    }
    for (const z of [-8, -32, -53]) {
      const x = s * 5.45;
      k.source(`urban/Esplanade lamp#${s}-${z}`);
      m.drum(ink, x, z, 0, 4.8, 0.14, 0.054, 8);
      m.drum(bronze, x, z, 0.06, 0.5, 0.21, 0.17, 8);
      m.drum(bronze, x, z, 4.63, 4.84, 0.086, 0.34, 8);
      light.drum(amber, x, z, 4.84, 5.3, 0.32, 0.25, 9);
      m.drum(teal, x, z, 5.29, 5.68, 0.37, 0.036, 10);
      if (z === -8) {
        m.box(bronze, x - s * 0.53, 4.37, z, 1.28, 0.074, 0.074);
        m.box('#ba5426', x - s * 0.57, 3.55, z, 0.87, 1.57, 0.06);
        for (let i = 0; i < 14; i++) {
          const a = (i * tau) / 14;
          light.beam(
            gold,
            [x - s * 0.57, 3.55, z + 0.042],
            [x - s * 0.57 + 0.32 * Math.cos(a), 3.55 + 0.32 * Math.sin(a), z + 0.043],
            0.023,
          );
        }
      }
    }
  }
}
