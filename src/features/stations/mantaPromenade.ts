import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { mantaBay, mantaPads } from '@/engine/stations/mantaHangar';
import {
  galleryBays,
  galleryEdge,
  galleryTrees,
  promenadeY,
  rampRun,
  rampX,
  rampZ,
  galleryRoof as roof,
} from '@/engine/stations/mantaPromenade';
import { tree } from './havenGarden';
import { arcade } from './mantaArcade';
import { component, type Point, PortBatch } from './terminalGeometry';

const bone = '#f3dfc5',
  bronze = '#996535',
  iron = '#2d313a',
  amber = '#ffb453',
  light = '#ffefc2';
const y = promenadeY;
function boardingRamp(m: PortBatch, l: PortBatch, pad: (typeof mantaPads)[number]) {
  component('mantaPromenade/Platform steps', m, l);
  const [x0, padY, z0] = pad.position;
  const top = padY + surveyDeckY;
  const X = x0 + rampX,
    Z = z0 + rampZ;
  const count = 48,
    rise = (top - mantaBay.deck) / count;
  for (let i = 0; i < count; i++) {
    const z = Z + ((i + 0.5) * rampRun) / count,
      h = top - (i + 0.5) * rise;
    m.box(bone, X, h - 0.1, z, 3, 0.2, rampRun / count);
    m.box(bronze, X, h - 0.013, z - 0.1, 3, 0.03, 0.046);
  }
  for (const x of [X - 1.5, X + 1.5]) {
    for (const h of [-0.3, 0.14, 0.97])
      m.beam(iron, [x, top + h, Z], [x, mantaBay.deck + h, Z + rampRun], h < 0 ? 0.6 : 0.11);
    l.beam('#93ffff', [x, top + 1.05, Z], [x, mantaBay.deck + 1.05, Z + rampRun], 0.07);
    for (let j = 0; j <= 6; j++)
      m.box(bronze, x, top + 0.53 - ((top - mantaBay.deck) * j) / 6, Z + j * 2, 0.09, 1.06, 0.09);
  }
}

function seats(m: PortBatch, l: PortBatch, x: number, z: number) {
  component('mantaPromenade/Window seating', m, l);
  const end = Math.sign(z);
  m.drum(bone, x, z, y, 1.3, 0.6, 0.4);
  m.drum(bronze, x, z, y, y + 0.28, 0.64, 0.64);
  for (const s of [-1, 1]) {
    m.beam(bone, [x, 1.12, z], [x + s * 2.7, roof, z], 0.72);
    m.beam(bronze, [x, 1.08, z + end * 0.37], [x + s * 2.65, roof, z + end * 0.37], 0.08);
    const a = x + s * 2.4;
    m.box(iron, a, y + 0.21, z, 3.54, 0.38, 0.72);
    m.box(bronze, a, y + 0.4, z, 3.58, 0.07, 0.92);
    for (let i = -2; i <= 2; i++) {
      const b = a + i * 0.7;
      m.box('#bc7135', b, y + 0.51, z, 0.66, 0.18, 0.88);
      m.box('#96552a', b, y + 0.83, z - end * 0.37, 0.66, 0.58, 0.22);
      m.box(bone, b, y + 1.1, z - end * 0.36, 0.66, 0.14, 0.24);
    }
    l.box(amber, a, y + 0.29, z + end * 0.37, 3.38, 0.035, 0.035);
  }
  m.beam(bronze, [x, 0.48, z], [x, 0.48, z + end * 0.84], 0.09);
  globe(l, x, 0.13, z + end * 0.84, 0.35);
}

function globe(l: PortBatch, x: number, h: number, z: number, r: number) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8 - 0.5) * Math.PI,
      b = a + Math.PI / 8;
    l.drum(
      light,
      x,
      z,
      h + r * Math.sin(a),
      h + r * Math.sin(b),
      r * Math.cos(a),
      r * Math.cos(b),
      12,
    );
  }
}

function planting(m: PortBatch, l: PortBatch, side: number) {
  component('mantaPromenade/Planted lounges', m, l);
  for (const p of galleryTrees)
    for (const d of [-1, 1]) {
      const x = side * p.x,
        z = d * p.z;
      m.box(iron, x, y + 0.09, z, 1.47, 0.18, 1.47);
      m.box(bone, x, y + 0.51, z, 1.58, 0.78, 1.58);
      m.box(bronze, x, y + 0.91, z, 1.6, 0.09, 1.6);
      m.box('#35271b', x, y + 0.96, z, 1.46, 0.06, 1.46);
      tree(m, x, y + 0.94, z, 3.7 + 0.6 * Math.sin(x));
      const a = x + (p.x === 86.25 ? 0 : 3 * side),
        b = z - (p.x === 86.25 ? 4 * d : 0);
      m.drum(bronze, a, b, 2.4, roof, 0.055, 0.055, 6);
      m.drum(iron, a, b, 2.31, 2.57, 0.29, 0.12, 12);
      globe(l, a, 1.84, b, 0.58);
    }
}

export function mantaPromenade() {
  const m = new PortBatch(),
    l = new PortBatch(),
    g = new PortBatch();
  for (const pad of mantaPads) boardingRamp(m, l, pad);
  for (const side of [-1, 1]) {
    arcade(m, l, g, side);
    planting(m, l, side);
    component(`mantaPromenade/Observation hall#${side}`, m, l, g);
    if (side === 1)
      for (const end of [-1, 1]) {
        // Low contact rail at the two pressure boundaries, below the flight path.
        for (const h of [0.13, 0.88]) m.box(bronze, 0, mantaBay.deck + h, end * 92, 146, 0.1, 0.1);
        l.box(amber, 0, mantaBay.deck + 1, end * 92, 146, 0.06, 0.06);
        for (let i = -12; i <= 12; i++)
          m.box(iron, i * 6, mantaBay.deck + 0.5, end * 92, 0.1, 1, 0.1);
      }
    const window = (x: number, z: number, X: number, Z: number) => {
      const at = (u: number, h: number): Point => [x + (X - x) * u, h, z + (Z - z) * u];
      g.face('#91b5bd', at(0, y), at(1, y), at(1, roof), at(0, roof));
      for (const h of [y + 0.12, y + 0.83, roof - 0.23]) {
        m.beam(h === y + 0.83 ? bronze : iron, at(0, h), at(1, h), h === y + 0.83 ? 0.075 : 0.48);
      }
      m.beam(bone, at(0, y + 0.34), at(1, y + 0.34), 0.19);
      l.beam(amber, at(0, roof - 0.52), at(1, roof - 0.52), 0.12);
      m.box(bronze, x, 2, z, 0.23, 8, 0.23);
      m.box(iron, x, 2, z, 0.11, 8, 0.33);
    };
    for (let i = 1; i < galleryEdge.length; i++) {
      const a = galleryEdge[i - 1],
        b = galleryEdge[i];
      if (!a || !b) continue;
      const x = side * a.x,
        X = side * b.x;
      m.face('#dbbea0', [x, y, -a.z], [x, y, a.z], [X, y, b.z], [X, y, -b.z]);
      m.face(bone, [x, roof, a.z], [x, roof, -a.z], [X, roof, -b.z], [X, roof, b.z]);
      for (const s of [-1, 1]) {
        window(x, s * a.z, X, s * b.z);
        for (const h of [y, roof]) {
          m.beam(iron, [x, h, s * a.z], [X, h, s * b.z], 0.38, 1.9);
        }
        for (const d of [1.5, 1.8, 7]) {
          m.beam(bronze, [x, y, s * (a.z - d)], [X, y, s * (b.z - d)], 0.07);
        }
        m.beam(iron, [x, roof - 0.05, s * (a.z - 3.6)], [X, roof - 0.05, s * (b.z - 3.6)], 0.34);
        l.beam(light, [x, roof - 0.24, s * (a.z - 3.6)], [X, roof - 0.24, s * (b.z - 3.6)], 0.17);
      }
      m.box(bone, x, roof - 0.04, 0, 0.4, 0.18, 2 * a.z);
      for (let z = 0; z < a.z - 7; z += 12) {
        for (const end of z === 0 ? [1] : [-1, 1]) {
          m.drum(iron, x, z * end, roof - 0.36, roof - 0.07, 0.7, 0.92, 12);
          l.drum(light, x, z * end, roof - 0.44, roof - 0.28, 0.6, 0.6, 12);
          l.box(light, x, roof - 0.45, z * end, 0.86, 0.04, 0.86);
        }
      }
    }
    const tip = galleryEdge.at(-1);
    if (tip) window(tip.x * side, -tip.z, tip.x * side, tip.z);
    for (const bay of galleryBays)
      for (const end of [-1, 1]) seats(m, l, bay.x * side, end * bay.z);
    component('mantaPromenade/Central colonnade', m, l);
    // Flared columns with brass collars along the centre of each wing.
    for (let x = 112; x <= 384; x += 32) {
      m.drum(bone, x * side, 0, y, 2.1, 0.68, 0.5, 24);
      m.drum(bronze, x * side, 0, y, y + 0.26, 0.74, 0.74, 24);
      m.drum(bone, x * side, 0, 2.1, roof - 0.64, 0.5, 1.35, 24);
      m.drum(bronze, x * side, 0, roof - 0.64, roof, 1.35, 2.8, 24);
      l.drum(light, x * side, 0, roof - 0.81, roof - 0.75, 1.28, 1.35, 24);
    }
  }
  return { gallery: m.build(true), glass: g.build(), guide: l.build() };
}
