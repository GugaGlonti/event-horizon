import { quayChairs, quayShops } from '@/engine/planetary/havenStreet';
import type { Point } from '@/features/stations/terminalGeometry';
import { bouquet } from './havenBotany';
import type { UrbanKit } from './urbanKit';

const ivory = '#f3dfb9',
  pearl = '#fff5dd',
  wood = '#87482c',
  gold = '#bd8649',
  trim = '#472d28',
  sea = '#145852',
  amber = '#ffca66',
  ink = '#192e32';
const bakes = ['#e48a39', '#ffc462', '#bd5929', '#ef9447'];

function lantern(k: UrbanKit, x: number, y: number, z: number) {
  const { m, light } = k;
  m.drum(trim, x, z, y + 0.22, y + 0.28, 0.166, 0.117, 10);
  m.drum(trim, x, z, y - 0.28, y - 0.22, 0.116, 0.166, 10);
  light.drum('#ffdc83', x, z, y - 0.225, y + 0.23, 0.127, 0.127, 10);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    m.box(gold, x + 0.136 * Math.sin(a), y, z + 0.136 * Math.cos(a), 0.019, 0.48, 0.019);
  }
  m.drum(gold, x, z, y - 0.014, y + 0.018, 0.156, 0.156, 10);
}
function awning(k: UrbanKit, z: number, near: boolean, cafe: boolean) {
  const { m, light } = k;
  for (let i = 0; i < 24; i++) {
    const a = z - 4.92 + i * 0.41,
      b = a + 0.41;
    const color = i % 2 ? ivory : cafe ? '#ea5932' : '#157874';
    const p = (u: number, v: number): Point => [
      -4.02 + 2.36 * u,
      4.3 - 0.61 * u + 0.22 * Math.sin(u * Math.PI),
      v,
    ];
    for (let j = 0; j < 3; j++) {
      const l = j / 3,
        r = (j + 1) / 3;
      m.face(color, p(l, a), p(l, b), p(r, b), p(r, a));
      m.face(color, p(l, a), p(r, a), p(r, b), p(l, b));
    }
    m.face(color, p(1, b), p(1, a), [-1.66, 3.53, a], [-1.66, 3.53, b]);
    m.face(color, [-1.66, 3.53, a], [-1.66, 3.43, (a + b) / 2], [-1.66, 3.53, b]);
  }
  m.box(gold, -1.69, 3.66, z, 0.095, 0.105, 9.86);
  light.box(amber, -2.16, 3.68, z, 0.086, 0.055, 9.52);
  if (!near) return;
  for (let i = 0; i < 13; i++) {
    const v = z - 4.77 + i * 0.79;
    m.box(sea, -1.83, 3.825, v, 0.45, 0.25, 0.825);
    bouquet(m, -1.831, 3.93, v, 0.46 + 0.1 * Math.sin(i), true, 11);
  }
  for (let i = 0; i <= 4; i++) {
    const at = z - 4.83 + i * 2.415;
    m.beam(trim, [-3.95, 3.23, at], [-1.73, 3.66, at], 0.064);
    m.beam(gold, [-3.92, 3.66, at], [-1.75, 3.66, at], 0.041);
    if (i % 2 === 0) {
      m.box(gold, -2.39, 3.334, at, 0.04, 1.14, 0.04);
      lantern(k, -2.39, 2.64, at);
    }
  }
}

function bistro(k: UrbanKit, x: number, z: number) {
  const { m, light } = k;
  m.drum(trim, x, z, 0.015, 0.072, 0.37, 0.31, 12);
  m.drum(gold, x, z, 0.065, 0.75, 0.054, 0.047, 8);
  m.drum(gold, x, z, 0.72, 0.776, 0.659, 0.661, 20);
  m.drum(pearl, x, z, 0.776, 0.804, 0.653, 0.644, 20);
  m.drum('#ffdfae', x - 0.28, z, 0.805, 1, 0.08, 0.105, 8);
  bouquet(m, x - 0.28, 1, z, 0.26, true, 16, light);
  for (const dir of [-1, 1]) {
    const cz = z + dir * 0.837;
    m.drum(wood, x, cz, 0.4, 0.466, 0.304, 0.294, 11);
    m.drum('#d18846', x, cz, 0.466, 0.5, 0.28, 0.28, 10);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.beam(
          gold,
          [x + 0.237 * a, 0.012, cz + 0.228 * b],
          [x + 0.173 * a, 0.429, cz + 0.173 * b],
          0.03,
        );
    for (let i = -3; i <= 3; i++) {
      const off = 0.081 * i;
      const h = 0.98 - 0.015 * i * i;
      const back = cz + dir * (0.28 - 0.011 * i * i);
      m.beam(wood, [x + off, 0.46, back], [x + off, h, back + 0.063 * dir], 0.026);
      if (i !== 3)
        m.beam(
          '#cb8e4a',
          [x + off, h, back + 0.063 * dir],
          [x + off + 0.081, 0.98 - 0.015 * (i + 1) ** 2, cz + dir * (0.343 - 0.011 * (i + 1) ** 2)],
          0.052,
        );
    }
    m.drum(ivory, x + 0.08, z + dir * 0.34, 0.805, 0.83, 0.145, 0.16, 12);
    m.drum(pearl, x + 0.08, z + dir * 0.34, 0.83, 0.948, 0.072, 0.081, 10);
    m.drum('#592b18', x + 0.08, z + dir * 0.34, 0.947, 0.951, 0.067, 0.067, 10);
  }
  m.drum(ivory, x + 0.21, z, 0.81, 0.834, 0.185, 0.195, 12);
  for (let i = -2; i <= 2; i++)
    light.drum(
      '#ed9139',
      x + 0.21 + i * 0.05,
      z + i * i * 0.016,
      0.834,
      0.929 - 0.011 * i * i,
      0.068,
      0.04,
      7,
    );
}
function display(k: UrbanKit, z: number, near: boolean, cafe: boolean) {
  const { m, light, glass } = k;
  const mid = z - 2.17;
  m.box(wood, -4.64, 0.381, mid, 1.3, 0.76, 5.08);
  m.box(gold, -4.64, 0.695, mid, 1.35, 0.094, 5.12);
  m.box(ink, -4.64, 0.781, mid, 1.39, 0.102, 5.15);
  glass.box('#9bcabb', -4.019, 1.326, mid, 0.022, 1, 5.06);
  for (const dir of [-1, 1]) m.box(trim, -4.48, 1.37, mid + dir * 2.53, 1.12, 1.11, 0.102);
  for (let i = 0; i < 3; i++) {
    const h = 0.845 + i * 0.442;
    m.box(gold, -4.58, h, mid, 1.146, 0.053, 5.04);
    light.box('#ffe3a2', -3.985, h + 0.027, mid, 0.079, 0.056, 5);
    if (near)
      for (let j = 0; j < 13; j++) {
        const v = mid - 2.28 + 0.38 * j;
        if (!cafe) {
          if (!i && j % 2 === 0) bouquet(m, -4.32, 0.89, v, 0.32);
          continue;
        }
        light.drum(ivory, -4.321, v, h + 0.03, h + 0.061, 0.143, 0.151, 8);
        const paint = bakes[(i + j) % 4] ?? '#d87941';
        light.drum(paint, -4.321, v, h + 0.06, h + 0.165, 0.133, 0.119, 8);
        m.drum(i === 1 ? '#ffe5bc' : '#f3a043', -4.321, v, h + 0.155, h + 0.211, 0.123, 0.075, 8);
        if (i === 1) m.drum('#df3543', -4.321, v, h + 0.21, h + 0.26, 0.045, 0.024, 6);
      }
  }
}
function sign(k: UrbanKit) {
  const { m, light } = k;
  const x = -1.95,
    z = -4.06,
    y = 2.68;
  m.box(wood, -2.5, 3.82, z, 3.57, 0.14, 0.145);
  for (const u of [-3.23, -0.68]) m.box(gold, u, 3.48, z, 0.057, 0.76, 0.058);
  m.box(gold, x, y, z, 3.55, 0.96, 0.16);
  m.box(pearl, x, y, z, 3.46, 0.889, 0.18);
  m.box('#123f3e', x, y, z, 3.34, 0.765, 0.205);
  k.sign('HAVEN QUAY', x - 0.268, y, z + 0.108, 2.37, 0.337);
  k.sign('HAVEN QUAY', x, y, z - 0.108, 2.78, 0.358, Math.PI);
  for (const v of [-0.115, 0, 0.115])
    for (let i = 0; i < 8; i++) {
      const p = (j: number): Point => [
        -0.858 + j * 0.059,
        y + v + Math.sin(j * 0.92) * 0.031,
        z + 0.112,
      ];
      light.beam('#ffdc93', p(i), p(i + 1), 0.024);
    }
}
function interior(k: UrbanKit, z: number, cafe: boolean) {
  const { m, light } = k;
  m.box('#a66a44', -11.48, 1.48, z, 0.9, 2.92, 9.5);
  for (let i = 0; i < 4; i++) {
    const h = 0.67 + 0.58 * i;
    m.box(trim, -11.02, h, z, 0.48, 0.084, 9.45);
    light.box('#ffcf7e', -10.83, h - 0.06, z, 0.056, 0.042, 9.21);
    for (let j = 0; j < 15; j++) {
      const v = z - 4.25 + 0.604 * j;
      const paint = [ivory, sea, gold, '#a54430'][(i + j) % 4] ?? ivory;
      m.drum(paint, -10.98, v, h + 0.042, h + 0.34, 0.142, 0.118, 6);
      m.drum(gold, -10.98, v, h + 0.34, h + 0.38, 0.12, 0.12, 6);
    }
  }
  m.box(sea, -8.1, 0.55, z + 4.05, 4.2, 1.08, 1.27);
  m.box(pearl, -8.1, 1.09, z + 4.05, 4.32, 0.09, 1.39);
  for (let i = 0; i < 14; i++) m.box(gold, -10.05 + 0.3 * i, 0.57, z + 3.405, 0.044, 0.88, 0.064);
  m.box(ink, -7.21, 1.36, z + 4.11, 0.78, 0.453, 0.38);
  light.box('#7bd0b8', -7.21, 1.39, z + 3.911, 0.622, 0.289, 0.027);
  for (let i = 0; i < 3; i++) {
    const u = -9.52 + i * 0.42;
    m.drum(cafe ? '#b8b2a1' : gold, u, z + 4.11, 1.142, 1.58, 0.164, 0.159, 10);
    if (!cafe) bouquet(m, u, 1.56, z + 4.11, 0.274);
  }
  if (!cafe) {
    m.box(wood, -8, 0.55, z - 2.4, 3.8, 1.06, 2.51);
    for (let j = -2; j <= 2; j++)
      for (const dz of [-0.55, 0.55])
        bouquet(m, -8 + j * 0.703, 1.06, z - 2.4 + dz, 0.47, j % 2 === 0);
  }
  for (const u of [-6.5, -9.6]) {
    m.box(trim, u, 3.76, z, 0.27, 0.25, 9.71);
    for (const v of [-2.3, 1.43]) {
      m.box(gold, u, 3.302, z + v, 0.05, 1, 0.05);
      lantern(k, u, 2.784, z + v);
    }
  }
}

export function cafes(k: UrbanKit, near: boolean) {
  const { m, light } = k;
  for (const { id, z } of quayShops) {
    const cafe = id === 'sunrise';
    k.source(`urbanVenue/Quayside pavilion#${id}`);
    m.box('#bd8d66', -8, -0.091, z, 8, 0.206, 10);
    m.box(ivory, -8, 3.966, z, 8.35, 0.291, 10.06);
    m.box(wood, -11.9, 1.989, z, 0.2, 3.97, 10);
    for (const d of [-1, 1]) m.box(ivory, -8, 1.989, z + 4.9 * d, 8, 3.97, 0.2);
    m.box(ivory, -4.1, 3.47, z, 0.26, 0.95, 10);
    for (const dz of [-4.78, 0.57, 4.03]) {
      m.box(ivory, -4.036, 1.73, z + dz, 0.36, 3.45, 0.382);
      m.box(gold, -3.84, 1.8, z + dz, 0.041, 3.14, 0.079);
      if (near) lantern(k, -3.675, 1.96, z + dz);
    }
    m.box(sea, -4.1, 1.76, z + 4.52, 0.23, 3.52, 0.96);
    m.box(wood, -4.07, 2.951, z + 2.28, 0.31, 0.152, 3.44);
    light.box(amber, -3.973, 2.858, z + 2.28, 0.154, 0.059, 3.25);
    for (const d of [-1, 1])
      m.beam(
        wood,
        [-3.97, 2.46, z + 2.28 + d * 1.51],
        [-3.97, 2.952, z + 2.28 + d * 1.05],
        0.131,
        0.17,
      );
    m.box(sea, -8, 5.83, z, 7.92, 3.56, 9.98);
    light.box('#ffca7b', -3.94, 5.51, z, 0.047, 0.96, 9.92);
    light.box('#ffa961', -4.21, 2.77, z - 2.14, 0.14, 0.08, 4.91);
    if (near) {
      for (const dz of [-4.3, 0.52, 3.92]) {
        m.drum(ivory, -3.523, z + dz, 0.012, 0.664, 0.225, 0.327, 9);
        bouquet(m, -3.523, 0.66, z + dz, 0.648, true, 22);
      }
    }
    m.box('#366766', -7.98, 5.83, z, 8.08, 2.3, 10.04);
    m.box(pearl, -8, 7.64, z, 8.37, 0.62, 10.27);
    m.box(ivory, -8, 4.51, z, 8.5, 0.85, 10.29);
    for (let i = -4; i <= 4; i++) {
      m.box(gold, -3.893, 6, z + i * 1.11, 0.131, 2.12, 0.071);
      if (near) bouquet(m, -3.689, 4.9, z + i * 1.09, 0.75, true, 10);
    }
    if (near) {
      // Warm transom panes light both sides of the counter without extra lamps.
      for (let j = 0; j < 7; j++) {
        m.box(gold, -4.02, 2.526, z - 4.39 + j * 0.743, 0.16, 0.724, 0.713);
        light.box(
          j % 3 ? '#ffc365' : '#ffdf95',
          -3.928,
          2.526,
          z - 4.39 + j * 0.743,
          0.046,
          0.59,
          0.63,
        );
      }
    }
    display(k, z, near, cafe);
    awning(k, z, near, cafe);
    if (near) interior(k, z, cafe);
    if (cafe) sign(k);
    if (near && cafe) {
      m.box(wood, -2.79, 0.587, -1.38, 0.69, 1.11, 0.108);
      m.box(ink, -2.79, 0.61, -1.316, 0.59, 0.925, 0.039);
      k.sign('CAFE', -2.79, 0.901, -1.29, 0.467, 0.134);
      for (let j = 0; j < 6; j++)
        light.box(
          '#ffe3c3',
          -2.79,
          0.733 - j * 0.088,
          -1.29,
          0.32 + 0.1 * Math.sin(j),
          0.014,
          0.016,
        );
      for (const u of [-3.1, -2.48]) m.beam(wood, [u, 0.01, -1.67], [u, 1, -1.38], 0.058);
      for (const [x, v] of quayChairs) bistro(k, x, v);
    }
  }
}
