import { rimeShops } from '@/engine/planetary/rimeStreet';
import type { UrbanKit } from './urbanKit';

const cream = '#f3dfb2',
  copper = '#c78043',
  rust = '#a44524',
  dark = '#29242a',
  wood = '#75452b',
  warm = '#ffb54d';
const turn = Math.PI / 2;

function banquet(k: UrbanKit) {
  const { m, light } = k;
  // A second, shallow pastry case faces the lane behind the heated bench.
  m.box(wood, -4.25, 0.586, -1.299, 0.668, 1.174, 1.65);
  light.box('#ffc568', -4.25, 1.183, -1.299, 0.684, 0.029, 1.661);
  for (const yy of [1.207, 1.548]) {
    m.box(copper, -4.25, yy, -1.299, 0.711, 0.034, 1.666);
    for (let i = 0; i < 4; i++) goods(k, -4.179, yy + 0.018, -1.887 + i * 0.392, true, i);
  }
  light.box('#ffd892', -4.515, 1.581, -1.299, 0.041, 0.813, 1.66);
  light.drum('#ffda71', -4.26, -1.283, 2.117, 2.467, 0.334, 0.082);
  m.drum(copper, -4.26, -1.283, 2.468, 4.454, 0.032);
  m.drum(brassPaint, -4.26, -1.283, 2.101, 2.134, 0.361);
  const x = -4.89,
    z = 0.783;
  m.drum(dark, x, z, 0, 0.724, 0.092);
  m.drum(wood, x, z, 0.717, 0.811, 0.555);
  m.drum(copper, x, z, 0.786, 0.804, 0.564);
  for (const d of [-1, 1]) {
    const at = z + d * 0.932;
    m.drum(dark, x, at, 0, 0.468, 0.096);
    m.drum(rust, x, at, 0.437, 0.561, 0.361);
    m.box(rust, x, 0.728, at + d * 0.296, 0.665, 0.461, 0.117);
    m.drum(cream, x, z + d * 0.259, 0.807, 0.915, 0.082);
    m.drum(wood, x, z + d * 0.259, 0.914, 0.919, 0.068);
  }
  m.drum(copper, x, z, 2.1, 3.892, 0.027);
  light.drum('#ffda74', x, z, 1.971, 2.316, 0.337, 0.099);
  m.drum(wood, x, z, 1.938, 1.976, 0.35);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    m.beam(
      brassPaint,
      [x + 0.335 * Math.sin(a), 1.959, z + 0.335 * Math.cos(a)],
      [x + 0.089 * Math.sin(a), 2.32, z + 0.089 * Math.cos(a)],
      0.016,
    );
  }
}
const brassPaint = '#996334';

function goods(k: UrbanKit, x: number, y: number, z: number, bread: boolean, index: number) {
  const { m } = k;
  if (!bread) {
    m.box(index % 2 === 0 ? '#a5805d' : '#745749', x, y + 0.128, z, 0.37, 0.242, 0.356);
    m.box(cream, x + 0.189, y + 0.149, z + 0.065, 0.023, 0.091, 0.119);
    m.box(copper, x, y + 0.237, z - 0.061, 0.391, 0.039, 0.036);
    return;
  }
  m.drum(index % 2 ? '#e49538' : '#d08233', x, z, y, y + 0.086, 0.148, 0.179, 7);
  m.drum('#f3b455', x, z, y + 0.086, y + 0.193, 0.179, 0.076, 7);
  m.box(cream, x + 0.079, y + 0.17, z, 0.036, 0.035, 0.134);
}

function shopFit(k: UrbanKit, i: number, near: boolean) {
  const shop = rimeShops[i];
  if (!shop) return;
  const { back, end, start, door } = shop;
  const { m, light, glass } = k;
  const z = (start + end) / 2,
    d = start - end,
    w = -3.8 - back,
    x = back + w / 2;
  const bakery = i === 0;
  k.source(`urbanVenue/${shop.name}#${shop.id}`);
  m.box(wood, x, -0.182, z, w, 0.357, d);
  m.box('#6a4330', back, 2.4, z, 0.19, 4.8, d);
  m.box('#70422c', x, 4.619, z, w, 0.43, d);
  m.box('#fbf6fa', x, 4.935, z, w + 0.14, 0.251, d + 0.127);
  m.box(dark, x, 4.432, z, w + 0.12, 0.175, d + 0.1);
  for (const a of [start, end]) {
    m.box(bakery ? rust : '#526478', x, 2.242, a, w, 4.509, 0.18);
    m.box(cream, x, 0.379, a, w + 0.058, 0.677, 0.24);
    for (const u of [back + 0.22, x, -4.047]) m.box(cream, u, 2.244, a, 0.253, 4.581, 0.285);
    const v = a + (a === start ? 0.118 : -0.118);
    m.box(dark, x, 2.148, v, w - 0.694, 2.351, 0.121);
    light.box('#ffc45b', x, 2.127, v + (a === start ? 0.072 : -0.072), w - 0.871, 2.161, 0.046);
    for (let j = 1; j <= 4; j++)
      m.box(wood, back + 0.4 + (j * (w - 0.8)) / 5, 2.111, v, 0.067, 2.262, 0.232);
    m.box(copper, x, 2.678, v, w - 0.683, 0.054, 0.226);
  }
  for (const [a, b] of [
    [end, door - 1.11],
    [door + 1.11, start],
  ] as const) {
    const u = (a + b) / 2,
      len = b - a;
    m.box(wood, -3.8, 0.311, u, 0.263, 0.633, len);
    m.box(copper, -3.8, 0.619, u, 0.294, 0.082, len);
    m.box(wood, -3.8, 3.573, u, 0.231, 1.715, len);
    m.box(bakery ? rust : '#47626b', -3.654, 3.178, u, 0.18, 0.738, len);
    m.box('#efe4cb', -3.639, 3.58, u, 0.209, 0.081, len);
    glass.box('#efb16b', -3.8, 1.673, u, 0.037, 2.075, len);
    const n = Math.max(1, Math.ceil(len / 1.316));
    for (let j = 0; j <= n; j++)
      m.box(brassPaint, -3.8, 1.697, a + (j * len) / n, 0.122, 2.117, 0.089);
    m.box(wood, -3.8, 2.436, u, 0.094, 0.069, len);
    if (len > 3) {
      k.sign(
        bakery ? 'BAKERY' : 'POST',
        -3.551,
        3.171,
        bakery && a === end ? -0.779 : u,
        1.86,
        0.326,
        turn,
        '#ffe4b2',
      );
      for (const t of [-1, 1])
        for (const y of [3.104, 3.239])
          light.box(
            '#ffce8f',
            -3.55,
            y,
            (bakery && a === end ? -0.779 : u) + t * 1.177,
            0.044,
            0.052,
            0.377,
          );
    }
    if (near) {
      for (let j = 0; j < Math.ceil(len * 3.4); j++) {
        const v = a + ((j + 0.5) * len) / Math.ceil(len * 3.4);
        m.drum('#ecf2ff', -3.673, v, 0.641, 0.679 + Math.cos(j * 2.347) * 0.024, 0.164, 0.081, 6);
      }
    }
  }
  for (const s of [-1, 1]) {
    m.box('#502e24', -3.771, 1.479, door + s * 1.143, 0.387, 2.978, 0.188);
    light.box(warm, -3.551, 1.557, door + s * 1.143, 0.057, 1.992, 0.066);
  }
  m.box(rust, -3.8, 3.611, door, 0.263, 1.804, 2.313);
  m.box(dark, -3.649, 3.164, door, 0.183, 0.728, 2.227);
  k.sign(bakery ? 'FRESH BREAD' : 'RIME POST', -3.542, 3.167, door, 1.783, 0.197, turn);
  m.box(copper, -3.651, 2.804, door, 0.535, 0.096, 2.404);
  light.box(warm, -3.518, 2.749, door, 0.174, 0.059, 1.851);

  // Open counter with a lit glass cabinet, under-counter grilles and a brass rail.
  const run = d - 2.86;
  m.box(wood, back + 1.331, 0.46, z, 1.117, 0.938, run);
  m.box(cream, back + 1.331, 0.929, z, 1.18, 0.098, run + 0.063);
  m.box(copper, back + 1.869, 0.712, z, 0.11, 0.105, run + 0.013);
  light.box(warm, back + 1.913, 0.207, z, 0.031, 0.111, run - 0.132);
  glass.box('#efcc99', back + 1.522, 1.189, z, 0.701, 0.503, run - 0.162);
  m.box(copper, back + 1.525, 1.438, z, 0.735, 0.056, run - 0.148);
  m.box(dark, back + 0.256, 1.413, z, 0.51, 2.799, d - 0.388);
  m.box(wood, back + 0.182, 3.446, z, 0.164, 1.319, d - 0.391);
  for (const y of [0.743, 1.301, 1.862, 2.425]) {
    m.box(brassPaint, back + 0.402, y, z, 0.557, 0.071, d - 0.523);
    light.box('#df853c', back + 0.548, y + 0.271, z, 0.052, 0.483, d - 0.618);
    light.box(warm, back + 0.688, y - 0.034, z, 0.036, 0.044, d - 0.66);
  }
  for (let q = 0; q < 3; q++) {
    const v = end + ((q + 0.5) * d) / 3;
    m.drum(copper, back + 1.58, v, 2.763, 4.594, 0.039, 0.039, 6);
    light.drum('#ffbb49', back + 1.58, v, 2.532, 2.84, 0.298, 0.087, 12);
    m.drum(wood, back + 1.58, v, 2.498, 2.54, 0.311, 0.311, 12);
  }
  if (!near) return;
  if (bakery) {
    const u = -1.602,
      v = -1.831;
    for (const dx of [-0.644, 0.644]) m.drum(copper, u + dx, v, 2.589, 4.483, 0.033, 0.033, 8);
    m.box(copper, u, 2.566, v, 1.966, 0.582, 0.126);
    m.box('#682e19', u, 2.566, v + 0.068, 1.891, 0.514, 0.064);
    k.sign('BAKERY', u, 2.568, v + 0.11, 1.502, 0.263, 0, '#ffd979');
    for (let i = 0; i < 9; i++)
      m.drum(
        '#e8effb',
        u + (i - 4) * 0.214,
        v,
        2.855,
        2.929 + Math.sin(i) * 0.026,
        0.144,
        0.093,
        6,
      );
  }
  for (let j = 0; j < Math.ceil(run / 0.518) - 1; j++) {
    const v = z - run / 2 + 0.496 + j * 0.518;
    goods(k, back + 1.522, 0.99, v, bakery, j);
    m.box(copper, back + 1.881, 1.192, v - 0.26, 0.04, 0.47, 0.035);
    m.box('#472923', back + 1.894, 0.532, v, 0.012, 0.335, 0.043);
  }
  for (const y of [0.782, 1.342, 1.905, 2.467]) {
    for (let j = 0; j < Math.floor((d - 1.44) / 0.555); j++)
      goods(k, back + 0.673, y, end + 0.978 + j * 0.555, bakery, j);
  }
  for (const s of [-1, 1]) {
    const v = z + s * (d / 2 - 0.936);
    m.box('#e1b481', x, 3.36, v, w - 0.43, 0.188, 0.243);
    light.box('#ffe69a', x, 3.253, v, w - 0.514, 0.064, 0.125);
  }
  for (let j = 0; j < 12; j++)
    m.box('#95604a', x, -0.011, z + ((j - 5.5) * d) / 12, w, 0.021, d / 12 - 0.014);
  if (bakery) banquet(k);
}

export function rimeStores(k: UrbanKit, near: boolean) {
  for (let i = 0; i < rimeShops.length; i++) shopFit(k, i, near);
}
