import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Uint8BufferAttribute,
} from 'three';
import { foundryApron } from '@/engine/characters/foundryApron';
import {
  benchLights,
  chimneys,
  craneRails,
  dockZ,
  excavators,
  foundryLocks,
  foundryRoom,
  foundrySides,
  freightTrack,
  loadingPier,
  oreBay,
  oreGrid,
  oreSample,
  pierEdges,
  pierTowers,
  quarrySill,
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

// Both halves reuse the two poles and the vertices along the limb.
function asteroid() {
  const m = new BufferGeometry();
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const sources: { id: string; start: number }[] = [];
  const { rows, front, rear } = oreGrid;
  const palette = ['#524742', '#64574f', '#776053', '#403b40', '#72665e'].map((c) => new Color(c));
  const stride = front + rear;
  const vertex = (i: number, j: number) => {
    if (j === 0) return 0;
    if (j === rows) return 1 + (rows - 1) * stride;
    return 1 + (j - 1) * stride + (i % stride);
  };
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < (j === 0 || j === rows ? 1 : stride); i++) {
      const back = i > front;
      const p = back ? oreSample(stride - i, j, rear) : oreSample(i, j, front);
      positions.push(p.x, p.y, back ? p.back : p.front);
      const tint = palette[(i * 167 + j * 37 + i * j) % palette.length];
      if (!tint) throw Error('Missing ore tint');
      colors.push(Math.round(tint.r * 255), Math.round(tint.g * 255), Math.round(tint.b * 255));
    }
  }
  for (const back of [false, true]) {
    if (import.meta.env.DEV)
      sources.push({
        id: `foundry/Excavated ore body#${back ? 'rear' : 'quarry'}`,
        start: indices.length,
      });
    for (let j = 0; j < rows; j++)
      for (let i = back ? front : 0; i < (back ? stride : front); i++) {
        const a = vertex(i, j),
          b = vertex(i + 1, j);
        const c = vertex(i + 1, j + 1),
          d = vertex(i, j + 1);
        if (a !== b) indices.push(a, b, c);
        if (c !== d) indices.push(a, c, d);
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
  moduleBay(m, l, 34, oreBay.ceiling + 30, -10, 74, 18, 122, rust);
  moduleBay(m, l, -105, 66, -2, 74, 18, 110, red);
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
  m.box(coal, -182, -10, 42, 88, 4, 58);
  m.box(steel, -182, -9, 70, 88, 2, 2);
  m.beam(silver, [-140, -8, 68], [-140, 25, 48], 1.6);
  for (let i = 0; i < 5; i++) {
    const x = -222 + i * 20;
    m.box(iron, x, -23, 54, 4, 25, 5);
    m.beam(steel, [x, -11, 68], [x, -28, 54], 2, 2);
    l.box(amber, x, -12.1, 69, 4.1, 0.86, 1);
  }
  for (let i = 0; i < 7; i++) {
    const x = -224 + i * 12;
    m.beam(silver, [x, -8, 68], [x, 25, 48], 1.6, 1.6);
    for (let j = 0; j < 14; j++) m.box(iron, x + 5.9, -8 + j * 2.39, 68 - j * 1.41, 11, 1.66, 2.41);
  }
  component('foundry/Fume ducts', m, l);
  m.box(coal, -223, 64, 51, 9, 29, 14);
  for (const x of [-229, -218]) m.box(steel, x, 64, 54, 1.6, 29, 10);
  for (const x of [-204, -170, -149]) m.box(iron, x, 65, 50, 1.4, 27, 7);
  for (let j = 0; j < 3; j++) {
    const h = j * 9;
    // Concentric bends finish on separate sockets, including the return
    // drops that used to occupy the same vertical line.
    const path: Point[] = [
      [-221, 73 - h, 54],
      [-149 + h, 73 - h, 54],
      [-139 + h, 83 - h, 54],
      [-139 + h, 116 - h, 54],
      [-129 + h, 126 - h, 54],
      [-78 - h, 126 - h, 54],
      [-68 - h, 116 - h, 54],
      [-68 - h, 79, 54],
    ];
    m.box(iron, -222, 73 - h, 50, 5, 8, 16);
    m.drum(iron, -68 - h, 54, 77, 82, 4.4);
    // Two adjacent tubes share the same miter ring at each bend. The
    // bisector is stretched to keep the duct radius through the joint.
    const rings = path.map(([x, y, z], i) => {
      const before = path[i - 1],
        after = path[i + 1];
      const incoming = before ? Math.atan2(y - before[1], x - before[0]) : 0;
      const outgoing = after ? Math.atan2(after[1] - y, after[0] - x) : incoming;
      const angle = (incoming + outgoing) / 2;
      const scale = 1 / Math.cos((incoming - outgoing) / 2);
      return (a: number, r: number): Point => [
        x - r * scale * Math.sin(a) * Math.sin(angle),
        y + r * scale * Math.sin(a) * Math.cos(angle),
        z + r * Math.cos(a),
      ];
    });
    for (const [i, start] of rings.entries()) {
      const end = rings[i + 1];
      if (!end) continue;
      const [x, y] = start(0, 0),
        [x2, y2] = end(0, 0);
      const length = Math.hypot(x2 - x, y2 - y);
      const at = (a: number, t: number): Point => {
        const u = start(a, 4.18),
          v = end(a, 4.18);
        return [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
      };
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6,
          b = a + Math.PI / 6;
        m.face(j === 1 ? rust : steel, start(a, 3.8), start(b, 3.8), end(b, 3.8), end(a, 3.8));
        for (let t = 0; t < 1; t += 20 / length) {
          const stop = Math.min(1, t + 1.6 / length);
          m.face(iron, at(a, t), at(b, t), at(b, stop), at(a, stop));
        }
      }
    }
  }
  m.box(coal, -77, 77, 44, 31, 5, 31);
  component('foundry/Control room supports', m, l);
  for (const x of [3, 24, 45, 66]) {
    m.box(iron, x, oreBay.ceiling + 19, 33, 5, 5, 36);
    l.box(amber, x, oreBay.ceiling + 19, 51.2, 2.4, 1.1, 1);
  }
  component('foundry/Pipe service gallery', m, l);
  m.box(coal, -115, 55, 44, 56, 3, 56);
  m.box(steel, -115, 56.6, 72, 56, 1, 1.2);
  for (const y of [58, 60]) m.box(yellow, -115, y, 72, 56, 0.38, 0.38);
  for (let i = 0; i < 7; i++) {
    const x = -138 + 8 * i;
    m.box(iron, x, 58, 72, 0.71, 5, 0.72);
    m.beam(iron, [x, 54, 71], [x, 52, 57], 1.2, 1.6);
    if (i % 3 === 0) {
      m.box(coal, x, 61, 72, 4, 2, 2);
      l.box(white, x, 61, 73.1, 3.2, 1.22, 0.44);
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
  component('foundry/Blast face lighting', m, l);
  for (const { level, start, count } of benchLights) {
    for (let i = 0; i < count; i++) {
      const x = start + i * 24;
      const end = quarrySill(level, x + 24);
      const { y, z } = quarrySill(level, x);
      m.beam(steel, [x, y, z], [x + 24, end.y, z], 1.2, 2);
      m.beam(yellow, [x, y + 1, z], [x + 24, end.y + 1, z], 0.46, 0.64);
      m.box(iron, x, y + 1, z, 0.72, 10, 0.87);
      m.box(coal, x, y + 5.4, z, 6, 2.1, 2.5);
      for (const side of sides) l.box(amber, x + side * 1.41, y + 5.4, z + 1.24, 2.23, 1.43, 0.43);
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

function bayEntrance(m: PortBatch, l: PortBatch) {
  const { left, right, ceiling, front } = oreBay;
  const west = left - 64,
    east = right + 12;
  const mid = (west + east) / 2,
    span = east - west;
  const panel = (west + left) / 2;
  component('foundry/Bay 07', m, l);
  m.box(iron, 0, 39, oreBay.back - 16, 421, 126, 32);
  m.box(iron, mid, ceiling + 9, -33, span + 10, 18, 172);
  m.box(coal, mid, ceiling + 4, front - 9, span - 8, 8, 16);
  m.box(iron, mid, ceiling + 17, front - 9, span - 12, 2, 17);
  for (let i = 0; i < 20; i++) {
    const x = west + 10 + 14 * i;
    m.box(i % 3 ? steel : '#74695c', x, ceiling + 10, front - 4, 13.7, 12, 8);
    m.box(iron, x, ceiling + 15, front, 13.7, 0.67, 1);
    for (const side of sides) m.box(iron, x + side * 5.9, ceiling + 5.9, front, 0.7, 0.7, 0.44);
  }
  m.box(coal, mid, ceiling + 10, front + 0.18, 104, 9.3, 1.1);
  m.box(iron, panel, -18, -28, 64, 19, 174);
  m.box(iron, panel, (ceiling - 10) / 2, -33, 64, ceiling + 10, 174);
  m.box('#874537', panel, (ceiling - 8) / 2, front - 3, 60, ceiling + 8, 3);
  m.box(iron, right + 9, (ceiling - 10) / 2, -33, 18, ceiling + 10, 174);
  m.box(red, right + 7, 37, front - 2, 14, 90, 3);
  for (const side of sides) {
    const x = side < 0 ? west : east;
    m.box(steel, x, 31, front - 7, 9, 84, 16);
    m.beam(steel, [x, 71, front - 7], [x - side * 24, ceiling + 10, front - 7], 10, 16.6);
    m.box(iron, x + side * 5, 31, front - 5, 1.8, 84, 14);
    m.beam(iron, [x + side * 5, 72, front - 5], [x - side * 21, ceiling + 13, front - 5], 1.6, 14);
    for (let i = 0; i < 6; i++) {
      m.box(iron, x, -5 + i * 14, front + 1.1, 8.8, 0.43, 0.5);
      l.box(amber, x, -2 + i * 14, front + 1.52, 2.2, 1.01, 0.5);
    }
    const jamb = side < 0 ? left : right;
    m.box(iron, jamb, 42, front - 4, 4, 102, 8);
    m.beam(steel, [jamb, 71, front - 5], [jamb - 17 * side, ceiling + 2, front - 5], 5, 6);
    m.box(iron, panel + side * 25, 43, front - 1, 1.3, 94, 1.4);
    for (let j = 0; j < 9; j++) m.box(steel, panel + side * 25, 5 + 10 * j, front, 1.6, 1.6, 0.6);
  }
  for (let i = 0; i < 4; i++)
    m.beam(
      silver,
      [panel + 12 - 11 * i, 6, front - 1.1],
      [panel + 22 - 11 * i, 19, front - 1.1],
      5.3,
      0.4,
    );
  for (const y of [23, 73, 85]) m.box(red, panel, y, front - 1.27, 49, 0.62, 0.48);
  component('foundry/Floodlight coffers', m, l);
  for (let i = 0; i < 12; i++) {
    const z = -112 + i * 15;
    m.box(coal, (left + right) / 2, ceiling - 1.5, z, right - left, 3.2, 3.5);
    for (let j = 0; j < 7; j++) {
      const x = 3 + j * 29;
      m.box(iron, x, ceiling - 3.5, z, 10, 1.4, 4.7);
      l.box(i % 3 ? white : '#ffc476', x, ceiling - 4.55, z, 6.6, 1, 2.8);
    }
    for (const side of sides) {
      const x = side < 0 ? left + 2 : right - 2;
      m.box(steel, x, 49, z, 4, 80, 3);
      m.beam(iron, [x, 66, z], [x - side * 17, ceiling - 1, z], 3.7, 3.2);
      l.box(amber, x - side * 2, 53, z, 0.72, 3.1, 1.6);
    }
  }
}

function freightPier(m: PortBatch, l: PortBatch) {
  const { x, width, deck, front } = loadingPier;
  const length = front - oreBay.back,
    mid = front - length / 2;
  component(`foundry/Ore lock#${foundryLocks[0]}`, m, l);
  m.box(coal, x, deck - 6, mid, width - 2, 8, length);
  m.box(iron, x, deck - 1.6, mid, width, 3.2, length);
  // Longitudinal floor plates stop at the dock edge. Keep the end face open
  // between the chords so that the bracing reads against space.
  for (const side of sides) {
    const edge = x + side * (width / 2 - 0.6);
    m.box(steel, edge, deck - 2, mid, 1.3, 4.2, length);
    m.box(black, edge, deck - 4.1, mid, 1.51, 0.55, length);
    m.box(rust, edge, deck - 4.6, mid, 1.51, 0.48, length);
    for (let i = 0; i < 17; i++) {
      const z = front - 8 - i * 16;
      m.box(steel, edge, deck - 2, z, 1.55, 4, 1.18);
      m.box(iron, edge, deck - 2, z, 1.75, 2, 1.5);
      l.box(amber, edge, deck - 1.6, z, 1.86, 0.51, 0.77);
    }
  }
  component('foundry/Loading pier truss', m, l);
  for (const line of [pierEdges[0] + 3, pierEdges[1] - 3]) {
    for (const y of [-17, -38]) {
      const inset = y === -38 ? 34 : 0;
      m.box(iron, line, y, (front + 32 - inset) / 2, 3.2, 2.4, front - 34 - inset);
      for (const d of [-1.4, 1.4])
        m.box(steel, line, y + d, (front + 32 - inset) / 2, 4, 0.45, front - 34 - inset);
    }
    for (let i = 0; i < 8; i++) {
      const z = 30 + i * 20;
      m.box(iron, line, -27.5, z, 3.1, 22, 2.3);
      m.beam(steel, [line, -17, z], [line, -38, z + 10], 1.7, 2.2);
      m.beam(steel, [line, -38, z + 10], [line, -17, z + 20], 1.7, 2.2);
      m.box(coal, line, -36, z + 10, 4, 3.4, 4);
      l.box(amber, line, -35.1, z + 10, 4.1, 0.64, 1.2);
      m.box(iron, line, -12, z + 10, 5, 11, 4);
    }
    m.beam(iron, [line, -38, 180], [line, -17, front - 2], 3.4, 3);
    m.beam(steel, [line, -38, 180], [line, -17, front - 20], 1.47, 1.87);
  }
  for (const z of [50, 90, 130, 180]) {
    m.box(iron, x, -38, z, width - 3, 3, 3);
    for (const side of sides) m.beam(steel, [x + side * (width / 2 - 3), -38, z], [x, -17, z], 2.2);
    m.box(iron, x, -20, z, 5, 4, 3);
    l.box(amber, x, -19.8, z + 1.6, 3, 0.75, 0.4);
  }
  m.box(steel, x, -10, front, width, 4, 2);
  m.box(iron, x, -14, front, width, 4, 2.1);
  for (let i = 0; i < 7; i++) {
    const a = pierEdges[0] + (i * width) / 6;
    m.box(steel, a, -12, front, 1, 8, 2.5);
    l.box(i % 4 ? amber : white, a, -9, front + 1.4, 1.4, 0.51, 0.42);
  }
  for (const y of [-7, -5.85]) m.box(yellow, x, y, front, width, 0.17, 0.15);
  for (let i = 0; i <= 6; i++) {
    const a = pierEdges[0] + (i * width) / 6;
    m.box(steel, a, -6.84, front, 0.23, 2.38, 0.26);
    if (i % 3 === 0) {
      m.box(iron, a, -5.68, front, 1.65, 0.86, 1.6);
      l.box(white, a, -5.12, front, 1.5, 0.4, 1.5);
    }
  }
  component('foundry/Crane runway', m, l);
  const { start, end, left, right, eastRise } = craneRails;
  for (const rail of [left, right]) {
    const rise = rail === right ? eastRise : 0;
    m.box(coal, rail, rise - 7.7, (start + end) / 2, 4.8, 0.66, end - start);
    for (const s of sides) {
      m.box(steel, rail + s * 1.25, rise - 7.1, (start + end) / 2, 0.59, 0.78, end - start);
      m.box(yellow, rail + s * 2.7, rise - 7.92, (start + end) / 2, 0.27, 0.15, end - start);
    }
    for (const z of [start, end]) m.box(rust, rail, rise - 6.75, z, 4.8, 2.5, 1.9);
  }
  // The opposite rail cantilevers from the east abutment. No floor or
  // transverse truss spans the space beneath the vessel.
  const railMid = (start + end) / 2;
  m.box(iron, right, eastRise - 9.5, railMid, 8, 3, end - start + 2);
  m.box(coal, right, eastRise - 19, railMid, 6, 2, end - start + 2);
  for (const side of sides) {
    const line = right + side * 2.6;
    for (let i = 0; i < 10; i++) {
      const z = start + (i * (end - start)) / 10;
      const dz = (end - start) / 20;
      m.beam(steel, [line, eastRise - 10, z], [line, eastRise - 19, z + dz], 1.3);
      m.beam(steel, [line, eastRise - 19, z + dz], [line, eastRise - 10, z + 2 * dz], 1.3);
    }
  }
  m.box(iron, 138, -2, 23, 6, 28, 38);
  m.box(rust, right, eastRise - 14, end, 7, 11, 1.5);
  l.box(amber, right, eastRise - 11, end + 0.83, 4, 0.56, 0.34);
  component('foundry/Service catwalks', m, l);
  for (const side of sides) {
    const edge = x + (side * width) / 2;
    m.box(iron, edge, -8.8, front - 120, 2, 1.6, 240);
    for (const y of [-7, -5.9]) m.box(yellow, edge + side * 0.86, y, front - 120, 0.16, 0.15, 240);
    for (let i = 0; i <= 47; i++) {
      const z = front - 1 - i * 5;
      m.box(steel, edge + side * 0.86, -7, z, 0.24, 2.3, 0.24);
      if (i % 2 === 0) m.beam(steel, [edge, -9, z], [edge - side * 5, -14, z], 0.81);
      if (i % 4 === 0) {
        m.box(iron, edge, -5.4, z, 0.47, 5.6, 0.47);
        m.box(coal, edge, -2.61, z, 1.64, 0.74, 1.72);
        l.box(white, edge, -3.15, z, 1.78, 0.44, 1.86);
        m.box(i % 8 ? yellow : steel, edge, -6.91, z + 2, 1.8, 2, 2.5);
        l.box(amber, edge + side * 0.93, -6.5, z + 2, 0.2, 0.29, 1.3);
      }
    }
  }
  // Ship-side inspection towers rise just short of the swept hull.
  const a = pierEdges[1] - 4;
  for (const z of pierTowers) {
    for (const dz of [-3, 3]) {
      m.box(iron, a, 1, z + dz, 1, 18, 1);
      m.box(yellow, a - 1.3, 0.4, z + dz, 0.26, 17, 0.26);
    }
    for (let j = 0; j < 3; j++) m.beam(steel, [a, -8 + j * 6, z - 3], [a, -2 + j * 6, z + 3], 0.48);
    m.box(steel, a, 10, z, 5, 0.9, 8);
    for (const y of [11.4, 12.6]) m.box(yellow, a + 2, y, z, 0.22, 0.21, 8);
    for (const dz of [-3.8, 0, 3.8]) m.box(yellow, a + 2, 11.4, z + dz, 0.22, 2.47, 0.22);
    for (const dz of [-1, 1]) m.box(yellow, a + 1.1, 1, z + dz, 0.25, 18, 0.25);
    for (let j = 0; j < 16; j++) m.box(steel, a + 1.1, -7 + j * 1.1, z, 0.23, 0.22, 2.2);
    m.box(iron, a, 13, z, 0.44, 6, 0.44);
    l.box(white, a, 16, z, 1.67, 0.66, 1.54);
  }
}

// A single depth-tested point batch adds a soft lens halo to the brightest fixtures.
export function yardLights() {
  const points: number[] = [];
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 7; j++) points.push(3 + j * 29, oreBay.ceiling - 5.3, -112 + i * 15);
  for (const x of pierEdges) {
    for (let i = 0; i < 12; i++) points.push(x, -3.58, loadingPier.front - 1 - i * 20);
    for (let i = 0; i < 8; i++) points.push(x + Math.sign(loadingPier.x - x), -35.1, 40 + 20 * i);
  }
  for (const x of [...pierEdges, loadingPier.x]) points.push(x, -4.8, loadingPier.front + 0.9);
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

function landingTable(m: PortBatch, l: PortBatch, x: number) {
  const pad = x === 0 ? 'berth-1' : x < 0 ? 'port-west' : 'port-east';
  const apron = foundryApron(pad);
  const y = foundryRoom.y;
  component(`foundry/Landing table#${pad}`, m, l);
  // Raised loading table on a ribbed plinth. The gear sits at the top face,
  // while the flight sphere clears the recessed foundation below it.
  for (const t of apron.floor) {
    const u = x + t.x,
      z = dockZ + t.z;
    m.box(iron, u, t.height - 0.39, z, t.width, 0.78, t.depth);
    m.box(rust, u, t.height - 0.94, z, t.width - 0.08, 0.32, t.depth - 0.08);
    m.box(coal, u, -5.8, z, t.width - 0.58, 6.6, t.depth - 0.54);
    for (const side of sides) {
      const face = z + side * (t.depth / 2 - 0.23);
      for (let i = 1; i < t.width; i += 2) {
        const a = u - t.width / 2 + i;
        m.box(steel, a, -5.86, face, 0.32, 6.33, 0.47);
        l.box(amber, a, y - 0.47, face + side * 0.25, 0.52, 0.11, 0.12);
      }
    }
  }
  for (const { center, half } of apron.walls) {
    const u = x + center.x,
      z = dockZ + center.z;
    const alongX = half.x > half.z;
    const span = 2 * Math.max(half.x, half.z);
    const w = alongX ? span : 0.11,
      d = alongX ? 0.11 : span;
    // Flush amber sill across the departure axis. Guardrails elsewhere.
    if (center.z === 15) {
      for (let i = -12; i <= 12; i++) l.box(amber, x + i, y + 0.009, z - 0.18, 0.69, 0.018, 0.13);
      continue;
    }
    m.box(coal, u, y + 0.08, z, w, 0.16, d);
    for (const h of [0.59, 1.07]) m.box(yellow, u, y + h, z, w, 0.064, d);
    const count = Math.ceil(span / 2.4);
    for (let i = 0; i < count; i++) {
      const offset = (i / count - 0.5) * span;
      const a = u + (alongX ? offset : 0),
        b = z + (alongX ? 0 : offset);
      m.box(steel, a, y + 0.55, b, 0.11, 1.1, 0.11);
      if (i % 3 === 0) l.box(amber, a, y + 1.12, b, 0.19, 0.055, 0.19);
    }
  }
}

function yard(m: PortBatch, l: PortBatch) {
  for (const x of [0, ...foundrySides]) {
    component(`foundry/Boarding pier#${x}`, m, l);
    loadingDeck(m, l, x, x === 0 ? 51 : 56, -9, dockZ + 32);
    landingTable(m, l, x);
    component(`foundry/Berth canopy#${x}`, m, l);
    // Each berth is a separate recess under the steel sill.
    m.box(coal, x, 21, -40, 25, 60, 8);
    for (const side of sides) {
      const edge = x + side * (x === 0 ? 13 : 18);
      for (const z of [-29, -15, 0, 15, 30]) {
        m.box(iron, edge, 52, z, 3, 7, 5);
        l.box(amber, edge, 48.4, z, 1.3, 0.5, 2);
      }
    }
    m.box(steel, x, 54, -3, 46, 3, 88);
    for (const side of sides) {
      // The centre canopy cantilevers over the glazed passage to the canteen.
      if (x === 0 && side > 0) continue;
      const post = x + (side < 0 ? -14 : 23);
      for (const z of [-32, 33]) {
        m.box(iron, post, 21, z, 3.5, 63, 5);
        m.box(steel, post, 38, z, 4.2, 22, 6);
        m.beam(iron, [post, 39, z], [post - side * 8, 54, z], 3.7, 5.2);
        for (let i = 0; i < 6; i++) l.box(amber, post, -4 + 8 * i, z + 2.55, 1, 0.65, 0.38);
      }
    }
    m.box(coal, x + 4.5, 56, 37, 41, 9, 10);
    for (let j = 0; j < 8; j++) {
      m.box(iron, x - 13 + j * 5, 56, 42, 4.86, 7, 1);
      l.box(j % 3 === 0 ? amber : white, x - 13 + j * 5, 55, 42.56, 3.24, 0.84, 0.16);
    }
    for (let i = 0; i < 6; i++) m.box(iron, x, 2 + i * 7, -35, 25, 6.6, 1);
    l.box(amber, x, 44, -34.5, 26, 0.6, 1);
  }
  for (const x of foundryLocks.slice(1)) {
    component(`foundry/Ore lock#${x}`, m, l);
    loadingDeck(m, l, x, 79, -8, 82);
    m.box(iron, x, 14, -68, 19, 21, 30);
    m.box(steel, x, 14, -54, 15.1, 17, 2);
    l.box(amber, x, 21.4, -52.73, 14, 0.36, 0.52);
    m.box(iron, x, 26, -66, 78, 67, 5);
    m.box(black, x, 20, -62, 61, 51, 3);
    for (let j = 0; j < 6; j++) m.box(steel, x, 1 + j * 7.7, -60, 59, 6.88, 1.14);
    for (const s of sides) {
      m.box(rust, x + 36 * s, 23, -59, 8, 66, 21);
      l.box(white, x + 31 * s, 23, -49, 1, 39, 1);
    }
  }
  freightPier(m, l);
  bayEntrance(m, l);
  component('foundry/Dispatch gallery', m, l);
  // The mezzanine runs behind the lifting bridge, above its full travel.
  m.box(iron, 96, 70, -96.0, 158, 13, 6);
  m.box(black, 96, 71, -92.8, 154, 6, 1);
  for (let i = 0; i < 38; i++) {
    const x = 22 + i * 4;
    l.pane(i % 5 === 0 ? '#976545' : amber, x, 71, -92.19, 3.35, 3.41);
    if (i % 4 === 0) m.beam(steel, [x, 58, -98.0], [x, 64, -89.0], 1.28, 1.72);
  }
  m.box(steel, 96, 64, -93.0, 158, 1.1, 11);
  m.box(iron, 96, 75, -93.0, 158, 1.1, 9);
  component('foundry/Transfer lock', m, l);
  // Shallow blast shutter, with the ship's docking collar on its centre line.
  m.box(coal, foundryLocks[0], 24, -98.0, 82, 65, 2.2);
  for (let i = 0; i < 12; i++) {
    const y = -6 + i * 4.4;
    m.box(i % 3 ? iron : steel, foundryLocks[0], y, -96.8, 63, 4.14, 0.68);
    m.box(black, foundryLocks[0], y + 1.6, -96.33, 63, 0.22, 0.33);
    for (const s of sides) {
      m.box(rust, foundryLocks[0] + 35 * s, y, -96.33, 6, 4, 0.77);
      l.box(i % 3 ? amber : white, foundryLocks[0] + 32 * s, y, -95.89, 0.44, 2.79, 0.25);
    }
  }
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const y = -5 + 12 * i,
        x = foundryLocks[0] + 44 * s;
      m.box(steel, x, y, -97.0, 10, 8, 4);
      m.box(black, x, y, -94.95, 9, 5, 0.24);
      for (let j = 0; j < 4; j++)
        l.pane(j === 0 ? '#bc865d' : amber, x - 3 + 2 * j, y, -94.76, 1.79, 4.34);
      m.box(iron, x, y - 3, -95.0, 11, 0.74, 2.6);
    }
  }
  component('foundry/Freight dispatch', m, l);
  const wall = oreBay.right - 7;

  for (let i = 0; i < 6; i++) {
    const z = -104 + i * 12;
    m.box(iron, wall + 6, 21, z, 10, 56, 11.86);
    m.box(rust, wall + 1, 17, z, 1.1, 51, 10.8);
    for (let j = 0; j < 4; j++) {
      const y = 2 + j * 11;
      m.box(black, wall + 0.26, y, z, 0.73, 5.25, 10);
      m.box(steel, wall, y - 3, z, 3.8, 0.51, 12);
      for (let k = 0; k < 4; k++)
        l.box(k === j ? '#926349' : amber, wall - 0.19, y, z - 3.54 + 2.36 * k, 0.18, 3.61, 2.1);
    }
  }
  component('foundry/Freight railway', m, l);
  const t = freightTrack;
  const mid = (t.start + t.end) / 2,
    len = t.end - t.start;
  m.box(iron, t.x, t.y - 4.9, mid, t.width, 9, len);
  for (const side of sides) {
    m.box(steel, t.x + side * 2.2, t.y - 0.22, mid, 0.342, 0.44, len);
    for (let j = 0; j < Math.floor(len / 5.6); j++)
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
  solaraSpan(m, l, g, [x, y, dockZ + (surveyHall.front + surveyHall.mouth) * 0.5], '07');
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
