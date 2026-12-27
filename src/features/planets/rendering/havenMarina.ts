import { coralGardens, pens } from '@/engine/planetary/havenStreet';
import type { Point, PortBatch } from '@/features/stations/terminalGeometry';
import { bouquet, palm } from './havenBotany';
import type { UrbanKit } from './urbanKit';

const ivory = '#f9ebce',
  navy = '#192f38',
  brass = '#ce9759',
  teal = '#1e5d60',
  yellow = '#ffa51b',
  amber = '#ffcd68',
  metal = '#99a8a4';
const turn = Math.PI * 2;
function ring(
  m: PortBatch,
  paint: string,
  x: number,
  z: number,
  y: number,
  r: number,
  step: number,
  count: number,
) {
  // The float has a pitched crown and a submerged base. Share the profile at joints
  // so adjacent segments meet cleanly without internal end caps.
  const at = (i: number, offset: number, rise: number): Point => [
    x + (r + offset * step) * Math.cos((i * turn) / count),
    y + rise * step,
    z + (r + offset * step) * Math.sin((i * turn) / count),
  ];
  for (let i = 0; i < count; i++) {
    const c = i % 3 === 0 ? ivory : paint;
    for (const d of [-0.54, 0.54]) {
      m.face(c, at(i, d, -0.68), at(i + 1, d, -0.68), at(i + 1, 0, 0.63), at(i, 0, 0.63));
    }
  }
}

// A rounded, chine-built taxi. The motor and stern face the shelter, clear of the ferry line.
function launch(k: UrbanKit, pad: number, near: boolean) {
  k.source('urbanBespoke/Water taxi#launch');
  const { m, light } = k;
  const x = -175.5,
    z = pad + 135.34;
  const turns = near ? 24 : 12;
  function band(paint: string, y: number, h: number, bottom: number, top: number, w: number) {
    const at = (i: number, f: number, height: number): Point => {
      const angle = (i * turn) / turns,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const round = (n: number) => Math.sign(n) * Math.abs(n) ** 0.57;
      return [x + round(c) * w * f, y + height, z + round(s) * 1.69 * f];
    };
    for (let i = 0; i < turns; i++) {
      const skin = paint === yellow || paint === '#ffbd3e' ? light : m;
      skin.face(paint, at(i, bottom, 0), at(i, top, h), at(i + 1, top, h), at(i + 1, bottom, 0));
      m.face(paint, at(i, top, h), [x, y + h, z], at(i + 1, top, h));
    }
  }
  band('#884020', -1.42, 0.78, 0.85, 0.96, 4.76);
  band(navy, -0.64, 0.18, 1, 1, 4.77);
  band(yellow, -0.46, 0.61, 0.985, 0.964, 4.75);
  band('#ffbd3e', 0.15, 0.12, 0.968, 0.948, 4.75);
  band(navy, 0.27, 0.12, 0.889, 0.85, 4.39);
  band('#23454d', 0.39, 0.83, 0.851, 0.724, 4.39);
  band(yellow, 1.22, 0.144, 0.757, 0.736, 4.41);
  band(ivory, 1.364, 0.086, 0.694, 0.64, 4.28);
  m.box(navy, x - 0.65, 1.51, z, 2.1, 0.15, 1.06);
  for (let i = -3; i <= 3; i++)
    m.beam(
      yellow,
      [x + i * 1.04, 0.244, z + 1.481 - Math.abs(i) ** 3 * 0.011],
      [x + i * 0.89, 1.221, z + 1.244 - Math.abs(i) ** 3 * 0.009],
      0.089,
    );
  for (const d of [-1, 1]) {
    m.beam(yellow, [x + d * 3.76, 0.33, z], [x + d * 3.21, 1.224, z], 0.086);
    light.box(amber, x + 4.543 * d, -0.099, z, 0.12, 0.146, 0.871);
    m.box(metal, x, 0.123, z + 1.644 * d, 8.07, 0.045, 0.045);
  }
  if (!near) return;
  for (const d of [-1, 1]) {
    m.beam(yellow, [x + 3.45, 0.31, z + d * 0.943], [x + 2.931, 1.22, z + d * 0.819], 0.095);
    light.box('#ffdc83', x + 2.9 * d, 1.341, z + 0.894, 1.1, 0.071, 0.089);
  }
  for (let i = -2; i <= 2; i++) {
    m.box('#345d61', x + i * 1.07, 0.835, z + 1.344, 0.809, 0.496, 0.019);
    m.box(brass, x + i * 1.07, 0.98, z + 1.362, 0.87, 0.027, 0.02);
  }
  light.box('#fcca27', x, 0.797, z + 1.398, 0.99, 1.004, 0.095);
  m.box(navy, x, 0.876, z + 1.455, 0.754, 0.498, 0.045);
  m.box(metal, x - 0.39, 0.363, z + 1.46, 0.107, 0.099, 0.056);
  m.box(navy, x - 2, -0.088, z + 1.639, 2.09, 0.366, 0.038);
  k.sign('TAXI', x - 2, -0.084, z + 1.667, 1.53, 0.252);
  for (const d of [-1, 1]) {
    m.beam(
      '#72564a',
      [x - 3.64 * d, -0.19, z - 1.32],
      [-179.5 - d * 2.7, 0.61, pad + 132.79],
      0.038,
    );
  }
}

export function pier(k: UrbanKit, pad: number, near: boolean) {
  const { m, light, glass } = k;
  k.source('urbanBespoke/Quay landing#stop');
  const x = -179.5,
    z = pad + 127;
  m.box('#cfbea4', -200.5, -0.344, pad + 121.75, 36, 1.471, 15.5);
  m.box('#cbbb9d', x, -0.35, z - 0.5, 7, 1.495, 13);
  for (const d of [-1, 1]) {
    m.box(navy, x + d * 3.461, -0.349, z - 0.5, 0.18, 1.48, 13);
    m.box(amber, x + d * 3.34, 0.414, z - 0.5, 0.08, 0.019, 13);
    for (let j = 0; j < 4; j++)
      m.drum(navy, x + d * 3.394, z - 5.73 + j * 3.82, -1.34, 0.5, 0.18, 0.18, 9);
    for (const v of [-4.76, 4.76]) {
      m.drum(metal, x + d * 2.33, z + v, 0.38, 3.36, 0.145, 0.145, 10);
      m.drum(teal, x + d * 2.33, z + v, 0.365, 0.65, 0.245, 0.21, 10);
    }
    m.box(navy, x + 3.278 * d, 0.919, z + 5.741, 0.151, 1.071, 0.151);
  }
  for (const h of [0.72, 1.094, 1.43]) {
    m.box(brass, x, h, z + 5.82, 6.85, 0.055, 0.062);
    m.box(metal, x + 3.35, h, z - 0.5, 0.066, 0.059, 12.964);
    m.box(metal, x - 3.226, h, z + 4.271, 0.066, 0.059, 3.14);
    m.box(metal, x - 4.1, h, z + 2.384, 1.867, 0.059, 0.071);
  }
  for (let i = 0; i < 7; i++) m.box(metal, x + 3.35, 0.917, z - 6.65 + i * 2.06, 0.08, 1.056, 0.08);
  for (let i = 0; i < 5; i++)
    m.box(metal, x + 3.23 - i * 1.614, 0.929, z + 5.82, 0.094, 1.069, 0.093);
  for (let i = 0; i < 6; i++) m.box(metal, x + 2.48, 1.67, z - 4.75 + 1.9 * i, 0.092, 2.61, 0.09);
  glass.box('#97c2bc', x + 2.59, 1.723, z, 0.023, 2.49, 9.52);
  m.box(wood, x + 2.03, 0.878, z + 0.6, 0.86, 0.197, 6.28);
  m.box(teal, x + 2.394, 1.244, z + 0.6, 0.13, 0.716, 6.28);
  for (let i = -1; i <= 1; i++)
    m.box(navy, x + 2.028, 0.632, z + 0.6 + i * 2.57, 0.71, 0.48, 0.126);
  // Barrel roof, opal soffit and arched exposed ribs.
  const arc = (i: number, v: number): Point => [
    x - 3 * Math.cos(0.1 * Math.PI * i),
    2.96 + 0.77 * Math.sin(0.1 * Math.PI * i),
    z + v,
  ];
  for (let i = 0; i < 10; i++) {
    const a = arc(i, -5.7),
      b = arc(i, 5.7),
      c = arc(i + 1, 5.7),
      d = arc(i + 1, -5.7);
    m.face(ivory, a, b, c, d);
    m.face(teal, d, c, b, a);
    for (const v of [-5.72, 0, 5.72]) m.beam(metal, arc(i, v), arc(i + 1, v), 0.155);
  }
  for (const d of [-1, 1]) light.box(amber, x + 2.43 * d, 3.03, z, 0.123, 0.164, 11.38);
  if (near) {
    for (const d of [-1, 1]) {
      const u = x + d * 2.39;
      m.box(teal, u, 0.613, z + 5.88, 1.06, 0.412, 0.493);
      for (const offset of [-0.28, 0.25])
        bouquet(m, u + offset, 0.834, z + 5.89, 0.438, true, 10, light);
    }
    m.box(navy, x, 3.05, z + 5.73, 3.25, 0.594, 0.125);
    k.sign('WATER TAXI', x, 3.054, z + 5.8, 2.86, 0.365);
    for (const d of [-1, 1]) {
      const at = (i: number): Point => [
        x + d * 2.39 + 0.381 * Math.cos((i * Math.PI) / 8),
        1.58 + 0.381 * Math.sin((i * Math.PI) / 8),
        z + 5.98,
      ];
      for (let i = 0; i < 16; i++) m.beam(i % 4 === 0 ? ivory : '#ed5026', at(i), at(i + 1), 0.124);
    }
  }
  launch(k, pad, near);
}

const wood = '#93553b';
export function bridge(k: UrbanKit, pad: number) {
  const { m, light } = k;
  k.source('urban/Canal crossing#arch');
  const z = pad + 117;
  for (const d of [-1, 1]) {
    const edge = z + d * 2.887;
    const at = (j: number): Point => [-185 + j * 1.1, 0.16 - 0.016 * (j - 10) ** 2, edge];
    for (let i = 0; i < 20; i++) m.beam(ivory, at(i), at(i + 1), 0.36, 0.41);
    for (const [a, b] of d === 1 ? ([[-175.86, -162.65]] as const) : ([[-184, -162.65]] as const)) {
      const n = Math.ceil((b - a) / 1.92);
      for (let i = 0; i <= n; i++)
        m.drum(brass, a + ((b - a) * i) / n, edge, 0.314, 1.447, 0.066, 0.057, 7);
      for (const h of [0.734, 1.061, 1.438])
        m.box(metal, (a + b) * 0.5, h, edge, b - a, 0.057, 0.057);
      light.box(amber, (a + b) * 0.5, 0.277, edge + d * 0.219, b - a, 0.046, 0.041);
    }
  }
}

export function lagoon(k: UrbanKit, pad: number) {
  const { m, light } = k;
  for (const [i, [x, dz, r]] of coralGardens.entries()) {
    const z = pad + dz;
    k.source(`urban/Coral gardens#${i}`);
    m.drum('#625749', x, z, -2, 2, r, r * 0.973, 21);
    m.drum('#338266', x, z, 2, 2.6, 0.98 * r, 0.96 * r, 21);
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4 + i,
        reach = r * (0.798 + 0.063 * Math.sin(i + 2.3 * j));
      const xx = x + Math.sin(a) * reach,
        zz = z + Math.cos(a) * reach;
      m.drum(
        j % 2 ? '#524a39' : '#856e53',
        xx,
        zz,
        -1.42,
        3 + Math.sin(j) * 1.35,
        r * 0.23,
        r * 0.14,
        6,
      );
      if (j % 3 === 0) palm(m, xx, 2.5, zz, 10 + Math.sin(7 * i + j) * 1.58, false);
      if (j % 2 === 0) bouquet(m, xx, 2.97, zz, 3.72, true, 7);
    }
    m.drum(teal, x, z, 2.58, 4.48, 14.4, 14.32, 16);
    light.drum(amber, x, z, 4.48, 5.023, 14.3, 14.3, 16);
    m.drum(ivory, x, z, 5.02, 6.58, 15.37, 15.1, 16);
    const p = (j: number, b: number, rib = 0): Point => [
      x + (14 + rib) * Math.cos((b * Math.PI) / 12) * Math.sin((j * Math.PI) / 8),
      6.58 + (12 + rib) * Math.sin((b * Math.PI) / 12),
      z + (14 + rib) * Math.cos((b * Math.PI) / 12) * Math.cos((j * Math.PI) / 8),
    ];
    for (let j = 0; j < 16; j++)
      for (let b = 0; b < 6; b++) {
        // Alternate ceramic sun baffles and tinted glazing above a continuous window band.
        const panel = b === 0 ? '#396c78' : (j + i) % 4 < 2 ? '#eee5d5' : '#64acaa';
        if (b === 5) m.face(ivory, p(j, b), p(j + 1, b), [x, 18.58, z]);
        else m.face(panel, p(j, b), p(j + 1, b), p(j + 1, b + 1), p(j, b + 1));
        if (j % 2 === 0) {
          for (const shoulder of [j - 0.034, j + 0.034]) {
            const a = p(shoulder, b),
              c = p(j, b, 0.26),
              d = p(j, b + 1, 0.26);
            if (b === 5) m.face(brass, a, c, d);
            else m.face(brass, a, c, d, p(shoulder, b + 1));
          }
        }
      }
  }
  for (const [i, [x, dz]] of pens.entries()) {
    k.source(`urban/Aquaculture#${i}`);
    const z = pad + dz;
    ring(m, teal, x, z, -0.75, 14.9, 0.584, 21);
    for (let j = 0; j < 7; j++) {
      const a = (j * turn) / 7,
        xx = x + 14.9 * Math.sin(a),
        zz = z + 14.9 * Math.cos(a);
      m.drum(j % 2 ? ivory : yellow, xx, zz, -1.22, 0.16, 0.598, 0.438, 6);
      light.drum(amber, xx, zz, 0.16, 0.39, 0.2, 0.2, 6);
    }
  }
}
