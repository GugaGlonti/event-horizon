import { Vector3 } from 'three';
import {
  gardenBanks,
  gardenBeds,
  gardenDeck,
  lookout,
  pavilion,
} from '@/engine/planetary/northGardens';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { installation, portModels } from '@/engine/stations/portModules';
import { install, type Panels } from '@/features/characters/portParts';
import { tree } from '@/features/stations/havenGarden';
import type { Point } from '@/features/stations/terminalGeometry';
import type { UrbanKit } from './urbanKit';

const ivory = '#f3e5c8',
  bronze = '#ac693d',
  tile = '#a9957d',
  slate = '#34414c',
  ember = '#ffbf64',
  mint = '#84e7d2',
  snow = '#e2eff7',
  bronzeGreen = '#195151';

// Bake the production panels into the district's existing draws. Preserve
// the seat rake and the individual self-lit footlights.
function furniture(
  city: UrbanKit,
  p: UrbanPlan,
  model: 'Street shelter' | 'Waiting bank',
  key: string,
  x: number,
  y: number,
  z: number,
  yaw = 0,
) {
  const parts: Panels = [];
  install(parts, p.profile, installation(model, key, x, z, yaw, y));
  city.source(`urbanKit/${portModels[model]}#gardens-${key}`);
  const local = new Vector3();
  for (const { matrix, color, lit } of parts) {
    const at = (i: number): Point =>
      local
        .set((i & 1) - 0.5, ((i >> 1) & 1) - 0.5, ((i >> 2) & 1) - 0.5)
        .applyMatrix4(matrix)
        .toArray();
    const m = lit ? city.light : city.m;
    const paint = `#${color.getHexString()}`;
    for (const [a, b, c, d] of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
      [0, 1, 5, 4],
      [2, 6, 7, 3],
    ] as const)
      m.face(paint, at(a), at(b), at(c), at(d));
  }
}

// Low rosettes with alternating folded leaves and flowers, also used as
// frost-resistant ground cover beneath the Rime conifers.
function rosette(
  city: UrbanKit,
  x: number,
  y: number,
  z: number,
  r: number,
  i: number,
  cold: boolean,
) {
  const { m } = city;
  for (let k = 0; k < 8; k++) {
    const a = 2.4 * k + i,
      u = r * Math.cos(a),
      v = r * Math.sin(a),
      s = 0.74 + 0.25 * Math.sin(i + k * 3);
    const l: Point = [x + u * 0.44 - v * 0.24, y + r * 0.47, z + v * 0.44 + u * 0.24];
    const h: Point = [x + u * 0.44 + v * 0.24, y + r * 0.47, z + v * 0.44 - u * 0.24];
    const tip: Point = [x + u * s, y + r * (1.44 - s), z + v * s];
    const root: Point = [x, y, z];
    const green = cold ? (k % 2 ? '#628581' : '#496865') : k % 3 ? '#3e7d48' : '#82a740';
    m.face(green, root, l, tip);
    m.face(cold ? snow : k % 2 ? '#95bb4d' : '#5f983e', root, tip, h);
  }
  if (i % 3 !== 1) {
    const c = cold ? '#ec7763' : i % 2 ? '#fea346' : '#ef6684';
    // Five petals share a point in the foliage. No hidden stem or end caps.
    const tip = (k: number): Point => [
      x + 0.35 * r * Math.sin(i + k * Math.PI * 0.4),
      y + r * (0.9 + 0.08 * Math.sin(k * 2)),
      z + 0.35 * r * Math.cos(i + k * Math.PI * 0.4),
    ];
    for (let k = 0; k < 5; k++) {
      const a = tip(k),
        b = tip(k + 1);
      m.face(c, [x, y + 0.39 * r, z], a, b);
      m.face(k % 2 ? c : ember, [x, y + r, z], b, a);
    }
  }
}

function conifer(city: UrbanKit, x: number, y: number, z: number) {
  const { m } = city;
  m.drum('#70422c', x, z, y, y + 3.8, 0.205, 0.112, 8);
  for (let i = 0; i < 5; i++) {
    const t = y + 0.88 + i * 0.63;
    const r = 1.48 - 0.231 * i;
    m.drum(i % 2 ? '#1e574f' : '#224345', x, z, t, t + 1.23, r, 0.064, 9);
    m.drum(snow, x, z, t + 0.21, t + 1.25, r * 0.92, 0.062, 9);
    for (let k = 0; k < 5; k++) {
      const a = 2.4 * (k + i);
      city.light.box(
        ember,
        x + 0.87 * r * Math.cos(a),
        t + 0.017,
        z + 0.87 * r * Math.sin(a),
        0.09,
        0.102,
        0.09,
      );
    }
  }
}

function compass(city: UrbanKit, x: number, y: number, z: number, cold: boolean) {
  const { m, light } = city;
  city.source('urban/Compass pool#gardens');
  m.drum(slate, x, z, y, y + 0.32, 2.38, 2.48, 32);
  light.drum(ember, x, z, y + 0.32, y + 0.38, 2.48, 2.48, 32);
  m.drum(cold ? snow : ivory, x, z, y + 0.38, y + 0.51, 2.49, 2.49, 32);
  m.drum(bronzeGreen, x, z, y + 0.51, y + 0.52, 2.19, 2.19, 32);
  // A glazed compass replaces open water in the frozen district.
  (cold ? city.glass : city.water).drum(
    cold ? '#90d2ef' : '#277e88',
    x,
    z,
    y + 0.52,
    y + 0.535,
    2.12,
    2.12,
    32,
  );
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      u = Math.sin(a),
      v = Math.cos(a);
    const major = i % 4 === 0;
    (major ? light : m).yawBox(
      major ? ember : bronze,
      [x + 2.335 * u, y + 0.516, z + 2.335 * v],
      major ? 0.086 : 0.038,
      0.015,
      major ? 0.255 : 0.144,
      a,
    );
    if (!major) continue;
    const tip: Point = [x + u * (i % 8 ? 1.32 : 1.88), y + 0.552, z + v * (i % 8 ? 1.32 : 1.88)];
    const base: Point = [x, y + 0.83, z];
    for (const side of [-1, 1]) {
      const root: Point = [
        x + 0.55 * u + 0.255 * side * v,
        y + 0.55,
        z + 0.55 * v - 0.255 * side * u,
      ];
      m.face(side > 0 ? bronze : ivory, base, root, tip);
    }
  }
  m.drum(bronze, x, z, y + 0.54, y + 0.85, 0.44, 0.29);
  light.drum(cold ? mint : ember, x, z, y + 0.85, y + 1.03, 0.31, 0.31);
  m.drum(ivory, x, z, y + 1.03, y + 1.17, 0.37, 0.11);
}

export function drawGardens(city: UrbanKit, p: UrbanPlan) {
  const { m, light } = city;
  const {
    center: [x, y, z],
    width,
    depth,
  } = gardenDeck(p);
  const cold = p.profile === 'rime',
    tall = p.profile !== 'helios';
  const trim = cold ? '#b85026' : tall ? bronzeGreen : bronze;
  city.source('urban/Garden promenade#gardens');
  // The deck mesh is supplied by the common pedestrian network.
  for (const s of [-1, 1]) {
    m.box(trim, x, y + 0.002, z + s * 2.83, width - 0.8, 0.008, 0.21);
    m.box(
      cold ? '#8796a2' : tile,
      x,
      y + 0.002,
      z + s * 6.38,
      width - 0.48,
      0.009,
      depth / 2 - 3.23,
    );
    for (let i = -9; i <= 9; i++) {
      m.box(cold ? slate : '#917c61', x + i * 2, y + 0.009, z + s * 6.39, 0.026, 0.008, 6.69);
      light.box(i % 3 === 0 ? ember : mint, x + i * 2, y + 0.011, z + s * 2.83, 0.48, 0.012, 0.055);
    }
  }
  for (const [i, [u, v, turn]] of gardenBanks.entries()) {
    furniture(city, p, 'Waiting bank', `bench-${i}`, x + u, y, z + v, turn);
    city.source(`urban/Flower border#gardens-${i}`);
    const bed = z + v * 1.36;
    m.box(trim, x + u, y + 0.26, bed, 8.48, 0.52, 1.64);
    m.box(cold ? snow : ivory, x + u, y + 0.56, bed, 8.52, 0.11, 1.68);
    m.box(cold ? '#9aafb8' : '#3e653e', x + u, y + 0.627, bed, 8.24, 0.04, 1.4);
    for (let j = 0; j < 20; j++)
      rosette(
        city,
        x + u - 3.78 + j * 0.4,
        y + 0.645,
        bed + Math.sin(j * 2.7) * 0.33,
        0.44 + 0.12 * Math.sin(j),
        j + i,
        cold,
      );
  }
  if (tall) furniture(city, p, 'Street shelter', 'arbour', x + pavilion, y, z);
  for (const side of [-1, 1]) {
    const u = x + pavilion,
      v = z + 4.86 * side;
    city.source(`urban/Garden windbreak#gardens-${side}`);
    m.box(slate, u, y + 0.52, v, 3.8, 1.04, 0.87);
    m.box(trim, u, y + 1.08, v, 3.79, 0.084, 0.9);
    m.box(cold ? snow : ivory, u, y + 1.145, v, 3.72, 0.05, 0.79);
    for (let j = 0; j < 8; j++) rosette(city, u - 1.54 + j * 0.44, y + 1.167, v, 0.39, j, cold);
    const name =
      side > 0
        ? cold
          ? 'STAR COMPASS'
          : 'COMPASS POOL'
        : cold
          ? 'SNOW PINES'
          : tall
            ? 'BLOSSOM WALK'
            : 'NORTH GARDENS';
    city.sign(name, u, y + 0.61, v - side * 0.451, 3.38, 0.327, side > 0 ? Math.PI : 0);
    light.box(ember, u, y + 0.24, v - side * 0.445, 3.5, 0.044, 0.035);
  }
  if (tall) {
    city.source('urban/Garden canopy#gardens');
    if (cold) m.box(snow, x + pavilion, y + 3.759, z, 4.27, 0.102, 9.98);
    for (const side of [-1, 1]) {
      m.box(ivory, x + pavilion + side * 2.166, y + 3.621, z, 0.043, 0.121, 10);
      for (const t of [-1, 1]) {
        const px = x + pavilion + side * 2;
        m.beam(trim, [px, y + 2.42, z + t * 4.86], [px, y + 3.54, z + t * 3.67], 0.154);
        light.box(ember, px, y + 2.26, z + t * 4.86, 0.24, 0.46, 0.24);
      }
    }
    m.box(trim, x + pavilion - 2.04, y + 3.18, z, 0.19, 0.68, 5.67);
    city.sign('NORTH GARDENS', x + pavilion - 2.141, y + 3.18, z, 4.91, 0.413, -Math.PI / 2);
    m.box(trim, x + pavilion + 2.04, y + 3.18, z, 0.19, 0.68, 5.67);
    city.sign(p.line.name, x + pavilion + 2.141, y + 3.18, z, 4.63, 0.402, Math.PI / 2);
  }
  for (const [i, [u, v]] of gardenBeds.entries()) {
    city.source(`urban/Ornamental garden#gardens-${i}`);
    const a = x + u,
      b = z + v;
    m.drum(trim, a, b, y, y + 0.47, 1.58, 1.76, 16);
    light.drum(ember, a, b, y + 0.47, y + 0.53, 1.77, 1.77, 16);
    m.drum(cold ? snow : ivory, a, b, y + 0.53, y + 0.7, 1.77, 1.77, 16);
    m.drum(cold ? '#aabeca' : '#40683e', a, b, y + 0.7, y + 0.76, 1.53, 1.53, 16);
    if (cold) conifer(city, a, y + 0.76, b);
    else if (tall) tree(m, a, y + 0.76, b, 4.25, i === 0 || i === 3);
    else rosette(city, a, y + 0.76, b, 0.76, i, false);
    for (let j = 0; j < 13; j++) {
      const angle = (j * 2 * Math.PI) / 13;
      rosette(
        city,
        a + 1.1 * Math.sin(angle),
        y + 0.76,
        b + 1.1 * Math.cos(angle),
        0.5 + 0.082 * Math.cos(j * 2),
        i + j,
        cold,
      );
    }
  }
  compass(city, x + lookout, y, z, cold);
}
