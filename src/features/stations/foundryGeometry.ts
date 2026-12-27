import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Uint8BufferAttribute,
} from 'three';
import {
  chimneys,
  cranePiers,
  craneRails,
  excavators,
  foundryLocks,
  foundryRoom,
  freightTrack,
  oreDepth,
  oreProfile,
} from '@/engine/stations/foundry';
import { surveyHall } from '@/engine/stations/solara';
import { foundryHall } from './foundryHall';
import { solaraSpan } from './solaraFrames';
import { component, type Point, PortBatch } from './terminalGeometry';

const rust = '#9d4634',
  red = '#733528',
  iron = '#43434a',
  steel = '#867767',
  silver = '#ad9f8c',
  coal = '#27262a',
  black = '#16171b',
  amber = '#ffb351',
  white = '#ffefc9',
  yellow = '#ee9e1d';
const sides = [-1, 1];

// Independent cut faces share vertices at the rim. Radial jitter is a
// fraction of a cell so triangles stay in order around the asteroid.
function asteroid() {
  const m = new BufferGeometry();
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const sources: { id: string; start: number }[] = [];
  const n = 176,
    rings = 44;
  const palette = ['#634d41', '#6a5747', '#836856', '#574943', '#766154'].map((c) => new Color(c));
  const jitter = (n: number) => {
    const x = Math.sin(n * 137.75) * 42346.53;
    return x - Math.floor(x) - 0.5;
  };
  const point = (i: number, j: number, back: boolean): Point => {
    i %= n;
    const r = (j + (j === 0 || j === rings ? 0 : jitter(i + 207 * j) * 0.72)) / rings;
    const p = oreProfile(((i + 0.52 * jitter(i + 479 * j)) * Math.PI * 2) / n);
    const x = -19 + (p.x + 19) * r,
      y = 11 + (p.y - 11) * r;
    const sample = oreDepth(x, y, r);
    const ore = jitter(i + 293 * j) * Math.min(14, r * 49);
    return [x, y, (back ? sample.back : sample.front) + ore];
  };
  // One indexed lattice per face. Both halves reuse the outer ring, so
  // lighting is continuous across the limb without a separate seam strip.
  for (const back of [false, true]) {
    const base = positions.length / 3;
    if (import.meta.env.DEV)
      sources.push({
        id: `foundry/Excavated ore body#${back ? 'rear' : 'quarry'}`,
        start: indices.length,
      });
    const index = (i: number, j: number) =>
      j === 0 ? base : (j === rings ? 0 : base) + 1 + n * (j - 1) + (i % n);
    for (let j = 0; j <= rings; j++)
      for (let i = 0; i < (j === 0 ? 1 : n); i++) {
        if (j !== rings || !back) {
          positions.push(...point(i, j, back));
          const tint = palette[(i * 167 + j * 37 + i * j) % palette.length] ?? palette[0];
          if (!tint) throw Error('Missing ore tint');
          colors.push(Math.round(tint.r * 255), Math.round(tint.g * 255), Math.round(tint.b * 255));
        }
        if (!j) continue;
        const a = index(i, j),
          b = index(i + 1, j),
          c = index(i + 1, j - 1),
          d = index(i, j - 1);
        indices.push(a, back ? c : b, back ? b : c);
        if (j > 1) indices.push(a, back ? d : c, back ? c : d);
      }
  }
  m.setIndex(indices);
  m.setAttribute('position', new Float32BufferAttribute(positions, 3));
  m.setAttribute('color', new Uint8BufferAttribute(colors, 3, true));
  m.computeVertexNormals();
  m.setAttribute(
    'normal',
    new Int8BufferAttribute(
      Int8Array.from(m.getAttribute('normal').array, (v) => Math.round(v * 127)),
      3,
      true,
    ),
  );
  if (import.meta.env.DEV) m.userData.sources = sources;
  m.computeBoundingSphere();
  return m;
}

function moduleBay(
  m: PortBatch,
  l: PortBatch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: string,
) {
  m.box(red, x, y, z, w, h, d);
  const face = z + d / 2;
  m.box(iron, x, y + h * 0.5, z, w + 2.6, 1.8, d + 2.6);
  m.box(steel, x, y - h * 0.5, z, w + 4, 2, d + 4);
  const count = Math.ceil(w / 10);
  for (let i = 0; i < count; i++) {
    const px = x - w * 0.5 + (w * (i + 0.5)) / count;
    m.box(tint, px, y, face, w / count - 0.28, h - 1.6, 0.74);
    m.box(black, px, y + h * 0.24, face + 0.34, w / count - 0.8, 4.32, 0.68);
    for (let j = 0; j < 4; j++)
      l.pane(
        (j + i) % 7 ? amber : '#aa6e42',
        px + ((j - 1.5) * (w / count - 0.8)) / 4,
        y + h * 0.24,
        face + 0.72,
        (w / count - 1.63) / 4,
        2.77,
      );
    m.box(steel, px, y + h * 0.24 - 2, face + 0.7, w / count, 0.27, 1.2);
    if (i % 3 === 0) m.box(steel, px, y + h * 0.5 + 1, z + d * 0.33, 3, 2, 5);
  }
  if (h > 30) {
    for (let i = 0; i < count; i++) {
      const px = x - w * 0.5 + (w * (i + 0.5)) / count;
      m.box(coal, px, y + 0.015 * h, face + 0.412, w / count - 0.605, 4.02, 0.216);
      for (let j = 0; j < 4; j++)
        l.pane(
          (i + j) % 3 ? amber : '#976545',
          px + ((j - 1.5) * (w / count - 0.88)) / 4,
          y + 0.015 * h,
          face + 0.63,
          (w / count - 2) / 4,
          2.26,
        );
      m.box(steel, px, y + 0.015 * h - 2.32, face + 0.28, w / count, 0.433, 3.61);
      m.beam(
        iron,
        [px, y - h * 0.5 + 1.13, face + 1.5],
        [px, y + 0.015 * h - 2.32, face + 1.5],
        0.914,
      );
    }
  }
  for (const s of sides) {
    m.box(iron, x + (s * w) / 2, y, face, 1.44, h, 2);
    l.box(amber, x + s * (w / 2 + 0.24), y + h * 0.16, z, 1.39, 2, d * 0.83);
    for (let j = 0; j < 7; j++)
      m.box(coal, x + s * (w / 2 + 0.36), y, z + (d * (j - 3)) / 7, 1.38, h, 1.18);
  }
}

function refinery(m: PortBatch, l: PortBatch) {
  component('foundry/Furnace blocks', m, l);
  moduleBay(m, l, -192, 42, -5, 98, 69, 106, rust);
  moduleBay(m, l, -102, 95, -23, 76, 45, 103, red);
  moduleBay(m, l, -168, 166, -55, 142, 36, 102, rust);
  moduleBay(m, l, -104, 194, -97, 98, 27, 84, rust);
  moduleBay(m, l, 189, 38, -21, 68, 84, 108, red);
  moduleBay(m, l, 50, 109, -10, 86, 22, 121, rust);
  moduleBay(m, l, -63, 57, -12, 56, 37, 93, steel);
  for (let i = 0; i < 4; i++) {
    const x = -221 + i * 26;
    component(`foundry/Separator silo#${i}`, m, l);
    m.drum(iron, x, 28, 76, 86, 7, 11);
    m.drum(silver, x, 28, 86, 135, 11);
    m.drum(steel, x, 28, 135, 141, 11, 6);
    for (const y of [86, 111, 118, 134])
      m.drum(y === 111 ? rust : iron, x, 28, y, y + (y === 111 ? 6 : 0.78), 11.29);
    for (const s of sides) {
      m.box(iron, x + s * 11.85, 109, 38, 1.28, 65, 1.18);
      m.box(steel, x + s * 10, 90, 34, 0.91, 38, 0.96);
    }
    m.box(steel, x, 139, 15, 26.2, 2.6, 65);
    m.box(black, x, 143, 16, 26.24, 5.48, 59);
    for (let j = 0; j < 8; j++)
      l.pane(j % 5 ? amber : white, x - 11.3 + j * 3.23, 143, 45.55, 2.65, 3.21);
    m.box(iron, x, 146.6, 16, 26.24, 1.7, 62);
    l.box(amber, x, 137, 43, 12, 0.45, 1.4);
  }
  component('foundry/Refractory louvers', m, l);
  for (let i = 0; i < 7; i++) {
    const x = -224 + i * 12;
    m.beam(silver, [x, -8, 68], [x, 25, 48], 1.6, 1.6);
    for (let j = 0; j < 14; j++) m.box(iron, x + 5.9, -8 + j * 2.39, 68 - j * 1.41, 11, 1.66, 2.41);
  }
  component('foundry/Fume ducts', m, l);
  for (let j = 0; j < 3; j++) {
    const h = j * 8;
    const path: Point[] = [
      [-221, 71 - h, 54],
      [-145, 71 - h, 54],
      [-132 + h, 79 - h, 54],
      [-132 + h, 117 - h, 54],
      [-125 + h, 125 - h, 54],
      [-46, 125 - h, 54],
      [-38, 117 - h, 54],
      [-38, 87, 54],
    ];
    for (const [i, p] of path.entries()) {
      const q = path[i + 1];
      if (!q) continue;
      const dx = q[0] - p[0],
        dy = q[1] - p[1],
        len = Math.hypot(dx, dy);
      const at = (a: number, v: number, t: number): Point => [
        p[0] + dx * t - ((Math.sin(a) * dy) / len) * v,
        p[1] + dy * t + ((Math.sin(a) * dx) / len) * v,
        p[2] + Math.cos(a) * v,
      ];
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6,
          b = a + Math.PI / 6;
        m.face(
          j === 1 ? rust : steel,
          at(a, 3.8, -0.028),
          at(b, 3.8, -0.028),
          at(b, 3.8, 1.028),
          at(a, 3.8, 1.028),
        );
        for (let t = 0; t < 1; t += 20 / len)
          m.face(
            iron,
            at(a, 4.17, t),
            at(b, 4.17, t),
            at(b, 4.17, t + 1.6 / len),
            at(a, 4.17, t + 1.6 / len),
          );
      }
    }
  }
  component('foundry/Excavator terraces', m, l);
  for (const [x, y, z] of excavators) {
    m.box(iron, x, y - 2, z - 48, 34, 4, 126);
    m.box(yellow, x, y + 1, z, 14, 2, 7);
    m.box(yellow, x + 2, y + 5, z, 8, 7.2, 6);
    m.box(black, x + 2, y + 6, z + 3.1, 6.8, 3.9, 0.55);
    l.box(amber, x + 2, y + 6, z + 3.5, 5.5, 2.92, 0.26);
    m.beam(yellow, [x - 4, y + 1, z], [x - 10, y + 17, z], 2.35);
    m.beam(yellow, [x - 10, y + 17, z], [x - 24, y + 3, z], 1.6);
    m.beam(steel, [x, y + 1, z], [x - 10, y + 14, z], 0.81);
    l.box(white, x - 10, y + 17, z, 1.5, 1.6, 2.9);
    for (const s of sides) {
      m.box(iron, x + 14 * s, y + 4, z + 12, 0.53, 8, 0.53);
      l.box(amber, x + 14 * s, y + 8, z + 12, 1.66, 1.22, 1.66);
    }
  }
  component('foundry/Vent stacks', m, l);
  for (const [x, y, z] of chimneys) {
    m.drum(coal, x, z, y - 79, y, 5.1, 2.9);
    for (let j = 0; j < 4; j++) {
      m.drum(rust, x, z, y - 12 * j - 1.5, y - 12 * j, 5);
      l.box(amber, x, y - 12 * j, z + 4, 1.45, 1.7, 1.48);
    }
    m.drum(steel, x, z, y, y + 11, 0.45);
    l.box('#ff522b', x, y + 11, z, 1.1, 1.1, 1.1);
  }
}

function loadingDeck(m: PortBatch, l: PortBatch, x: number, w: number, y: number, front: number) {
  const depth = front + 66,
    mid = front - depth / 2;
  m.box(iron, x, y - 2, mid, w, 4, depth);
  m.box(black, x, y - 7, mid, w - 3, 7, depth - 2);
  for (const s of sides) {
    const edge = x + s * (w * 0.5 - 0.46);
    m.box(steel, edge, y - 9, mid, 1.68, 1.18, depth);
    m.box(steel, edge, y - 1.7, mid, 1.86, 2.41, depth);
    for (let j = 0; j < 13; j++) {
      const z = -66 + (depth * j) / 13;
      m.beam(steel, [edge, y - 8.8, z], [edge, y - 1, z + depth / 26], 0.86);
      m.beam(steel, [edge, y - 1, z + depth / 26], [edge, y - 8.8, z + depth / 13], 0.86);
      l.box(j % 3 === 0 ? white : amber, edge + s * 0.806, y - 1, z + 5, 0.67, 0.95, 2.15);
      m.box(yellow, edge, y + 0.118, z + 5, 0.65, 0.26, 6.32);
    }
  }
  for (let j = 0; j < 6; j++) {
    const u = x + w * ((j + 0.5) / 6 - 0.5);
    m.box(steel, u, y - 1.18, front, 1.22, 2.5, 2);
    m.beam(steel, [u - w / 12, y - 8.5, front], [u, y - 2, front], 0.626);
    m.beam(steel, [u, y - 2, front], [u + w / 12, y - 8.5, front], 0.626);
    m.box(steel, u, y - 8.5, front, w / 6, 0.848, 0.88);
    l.box(amber, u, y - 0.84, front + 1, 2.21, 0.46, 0.39);
  }
}

function yard(m: PortBatch, l: PortBatch) {
  for (const x of [-140, 0, 140]) {
    component(`foundry/Boarding pier#${x}`, m, l);
    loadingDeck(m, l, x === 0 ? -2 : x, x === 0 ? 59 : 63, -9, 145);
  }
  for (const x of foundryLocks) {
    component(`foundry/Ore lock#${x}`, m, l);
    loadingDeck(m, l, x, x === 86 ? 86 : 79, -8, 158);
    if (x !== 86) {
      m.box(iron, x, 14, -68, 19, 21, 30);
      m.box(steel, x, 14, -54, 15.1, 17, 2);
      l.box(amber, x, 21.4, -52.73, 14, 0.36, 0.52);
    }
    m.box(iron, x, 26, -66, 78, 67, 5);
    m.box(black, x, 20, -62, 61, 51, 3);
    for (let j = 0; j < 6; j++) m.box(steel, x, 1 + j * 7.7, -60, 59, 6.88, 1.14);
    for (const s of sides) {
      m.box(rust, x + 36 * s, 23, -59, 8, 66, 21);
      l.box(white, x + 31 * s, 23, -49, 1, 39, 1);
    }
  }
  component('foundry/Bay 07', m, l);
  m.box(iron, 0, 30, -49, 421, 108, 32);
  m.box(iron, 81, 80, -13, 189, 25, 120);
  m.box(steel, 81, 82, 46, 194, 12, 8);
  m.box(coal, 84, 69, 43, 136, 3, 11);
  m.box(iron, -11, 27, 3, 48, 88, 93);
  m.box(rust, -11, 30, 50, 48, 80, 2.6);
  m.box(iron, 161, 29, 1, 31, 86, 85);
  m.box(rust, 161, 26, 44, 28, 72, 5);
  for (const x of [13, 147]) {
    m.box(steel, x, 31, 48, 3.3, 87, 7);
    const s = x === 13 ? 1 : -1;
    m.beam(steel, [x, 55, 48], [x + 19 * s, 78, 48], 5, 5);
    for (let i = 0; i < 4; i++)
      m.beam(silver, [x - s * (6 + 5 * i), -4, 51.58], [x - s * (1 + 5 * i), 5, 51.58], 1.8, 0.29);
  }
  for (let i = 0; i < 8; i++) {
    const z = -51 + i * 13;
    m.box(coal, 84, 65.3, z, 130, 3.2, 2.5);
    for (let j = 0; j < 6; j++) {
      const x = 27 + j * 21;
      m.box(iron, x, 64, z, 11, 1.1, 4.7);
      l.box(i % 3 ? white : '#bddfff', x, 63.4, z, 8.44, 0.28, 2.66);
    }
    for (const s of sides) m.box(steel, 83 + 62 * s, 34, z, 3.55, 48, 2.76);
  }
  component('foundry/Transfer lock', m, l);
  // Shallow blast shutter, with the ship's docking collar on its centre line.
  m.box(coal, 86, 24, -32, 82, 65, 2.2);
  for (let i = 0; i < 12; i++) {
    const y = -6 + i * 4.4;
    m.box(i % 3 ? iron : steel, 86, y, -30.8, 63, 4.14, 0.68);
    m.box(black, 86, y + 1.6, -30.33, 63, 0.22, 0.33);
    for (const s of sides) {
      m.box(rust, 86 + 35 * s, y, -30.33, 6, 4, 0.77);
      l.box(i % 3 ? amber : white, 86 + 32 * s, y, -29.89, 0.44, 2.79, 0.25);
    }
  }
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const y = -5 + 12 * i,
        x = 86 + 44 * s;
      m.box(steel, x, y, -31, 10, 8, 4);
      m.box(black, x, y, -28.95, 9, 5, 0.24);
      for (let j = 0; j < 4; j++)
        l.pane(j === 0 ? '#bc865d' : amber, x - 3 + 2 * j, y, -28.76, 1.79, 4.34);
      m.box(iron, x, y - 3, -29, 11, 0.74, 2.6);
    }
  }
  component('foundry/Freight dispatch', m, l);
  for (let i = 0; i < 6; i++) {
    const z = -24 + i * 12;
    m.box(iron, 140, 21, z, 10, 56, 11.86);
    m.box(rust, 135, 17, z, 1.1, 51, 10.8);
    for (let j = 0; j < 4; j++) {
      const y = 2 + j * 11;
      m.box(black, 134.26, y, z, 0.73, 5.25, 10);
      m.box(steel, 134, y - 3, z, 3.8, 0.51, 12);
      for (let k = 0; k < 4; k++)
        l.box(k === j ? '#926349' : amber, 133.81, y, z - 3.54 + 2.36 * k, 0.18, 3.61, 2.1);
    }
  }
  component('foundry/Crane runway', m, l);
  const { start, end, y, left, right, width } = craneRails;
  for (const x of [left, right]) {
    m.box(yellow, x, y - 2, (start + end) / 2, width, 4, end - start);
    m.box(steel, x, y - 0.25, (start + end) / 2, width + 0.42, 0.5, end - start);
    for (const z of cranePiers) {
      for (const s of sides) {
        m.beam(yellow, [x, -7, z + 8 * s], [x, y - 2, z + s], 3.54, 4.32);
        m.box(coal, x, -7, z + s * 8, 5.6, 2, 5.6);
        m.box(yellow, x, -5, z + s * 8, 5.4, 2.6, 5.2);
        l.box(amber, x + 2.8, -5, z + s * 8, 0.34, 0.63, 2.13);
      }
      m.box(yellow, x, y - 5.22, z, 5, 4.7, 14);
      m.box(black, x, y - 8.14, z, 5.4, 1.36, 9.15);
      l.box(white, x, y - 8.96, z, 2.7, 0.3, 5);
    }
  }
  component('foundry/Service catwalks', m, l);
  for (const x of [44, 128]) {
    m.box(coal, x, -7.95, 41, 3.1, 0.64, 217);
    for (const y of [-6.91, -5.77]) m.box(yellow, x - 1.4, y, 41, 0.114, 0.114, 217);
    for (let j = 0; j < 33; j++) {
      const z = -65 + j * 6.6;
      m.box(steel, x - 1.4, -6.79, z, 0.21, 2.27, 0.23);
      if (j % 2 === 0) {
        m.box(iron, x - 1.4, -5.71, z, 0.392, 0.61, 0.697);
        l.box(j % 3 ? amber : white, x - 1.4, -5.211, z, 0.322, 0.52, 0.496);
      }
    }
  }
  component('foundry/Freight railway', m, l);
  const t = freightTrack;
  const mid = (t.start + t.end) / 2,
    len = t.end - t.start;
  m.box(iron, t.x, t.y - 4.9, mid, t.width, 9, len);
  for (const side of sides) {
    m.box(steel, t.x + side * 2.2, t.y - 0.22, mid, 0.342, 0.44, len);
    for (let j = 0; j < 38; j++)
      l.box(amber, t.x + side * 4.77, t.y - 0.29, t.start + 3.1 + 5.6 * j, 0.18, 0.21, 1.57);
  }
}

export function foundryGeometry() {
  const m = new PortBatch(),
    l = new PortBatch(),
    g = new PortBatch();
  refinery(m, l);
  yard(m, l);
  const room = new PortBatch(),
    lighting = new PortBatch();
  const { x, y, z } = foundryRoom;
  g.section('exterior');
  solaraSpan(m, l, g, [x, y, 110 + (surveyHall.front + surveyHall.mouth) * 0.5], '07');
  g.section('hall');
  foundryHall(room, lighting, g);
  return {
    rock: asteroid(),
    steel: m.build(true),
    lamps: l.build(),
    room: room.build(true).translate(x, y, z),
    lighting: lighting.build().translate(x, y, z),
    glass: g.build(),
  };
}
