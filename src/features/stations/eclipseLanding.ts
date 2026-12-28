import {
  armEdge,
  armPoint,
  armWidth,
  arrivals,
  eclipseDeck,
  eclipsePads,
  structuralPod,
} from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  dark,
  type EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
} from './eclipseParts';
import type { Point } from './terminalGeometry';

const { mastX: X, mastZ: Z, y, deck, thickness } = eclipseDeck;
const floor = y + deck;

function arm(k: EclipseBatch, id: string) {
  const { m, light } = k;

  const at = (x: number, z: number, h = 0): Point => [...armPoint(id, x, z, deck + h)];
  const graphite = '#39383b';
  k.source('Landing arm', id);
  for (let i = 1; i < armEdge.length; i++) {
    const a = armEdge[i - 1],
      b = armEdge[i];
    if (!a || !b) continue;
    const [z, w] = a,
      [end, r] = b;
    m.face(graphite, at(-w, z), at(-r, end), at(r, end), at(w, z));
    m.face(
      dark,
      at(-w, z, -thickness),
      at(w, z, -thickness),
      at(r, end, -thickness),
      at(-r, end, -thickness),
    );
    for (const d of [-1, 1]) {
      const strip = (paint: string, u: number, v: number, h: number, j: number) => {
        const pos = (width: number, t: number, offset: number, level: number) =>
          at(d * (width - Math.min(width * 0.94, offset)), t, level);
        m.face(paint, pos(w, z, u, h), pos(r, end, u, h), pos(r, end, v, j), pos(w, z, v, j));
      };
      strip(brass, 0.83, 0.65, 0.012, 0.055);
      strip(ivory, 0.65, 0.14, 0.055, 0.055);
      strip(gold, 0.14, 0, 0.055, -0.18);
      strip(bronze, 0, 0, -0.18, -0.48);
      strip(dark, 0, 0, -0.48, -thickness);
      strip(brass, 0, 0, -thickness, -thickness - 0.18);
    }
  }
  k.source('Deck panels', id);
  function paint(c: string, x: number, z: number, w: number, l: number, h = 0.024) {
    m.face(
      c,
      at(x - w / 2, z - l / 2, h),
      at(x + w / 2, z - l / 2, h),
      at(x + w / 2, z + l / 2, h),
      at(x - w / 2, z + l / 2, h),
    );
  }
  for (let t = 4; t < 70; t += 4) {
    const w = armWidth(t) - 0.84;
    paint('#241f23', 0, t, w * 2, 0.085, 0.009);
    for (const d of [-1, 1]) {
      const x = d * (armWidth(t) - 0.34);
      if (t % 12 === 0) {
        m.box(bronze, ...at(x, t, 0.092), 0.84, 0.21, 0.84);
        light.box(amber, ...at(x, t, 0.29), 0.62, 0.28, 0.62);
      }
    }
  }
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    const a = Math.abs(x) > 2 ? 16 : 2;
    paint('#262427', x, (a + 63) / 2, 0.077, 63 - a, 0.011);
  }
  light.box(hot, ...at(0, arrivals.tip - 0.65, 0.2), 0.78, 0.49, 0.78);
  if (id === 'berth-1') for (let t = 1; t < 43; t += 2.4) paint(gold, 0, t, 0.15, 1.58);
  // A low stencil follows each pad's own outward heading.
  const mark = (x: number, digit: number) => {
    const strokes = ['abcdef', 'bc', 'abged', 'abgcd'][digit] ?? '';
    for (const [letter, dx, dz] of [
      ['a', 0, 1.36],
      ['b', 0.84, 0.68],
      ['c', 0.84, -0.68],
      ['d', 0, -1.36],
      ['e', -0.84, -0.68],
      ['f', -0.84, 0.68],
      ['g', 0, 0],
    ] as const)
      if (strokes.includes(letter))
        paint(ivory, x + dx, 62 + dz, dx ? 0.34 : 1.75, dx ? 1.31 : 0.34);
  };
  mark(-1.22, 0);
  mark(id === 'berth-1' ? 0.55 : 1.22, id === 'port-west' ? 3 : id === 'port-east' ? 2 : 1);
  paint(gold, 0, 57.65, 0.28, 2.7);
  for (const d of [-1, 1])
    m.face(
      gold,
      at(0, 59.45, 0.028),
      at(d * 1.25, 57.9, 0.028),
      at(d * 1.25, 57.36, 0.028),
      at(0, 58.82, 0.028),
    );
}

export function landingDeck(k: EclipseBatch) {
  for (const id of eclipsePads) arm(k, id);
  const { m, light, glass } = k;
  const { front, rear, halfWidth: w, halfDoor: r, gates } = arrivals;
  const mid = Z + (front + rear) / 2,
    depth = rear - front;
  const roof = floor + 4;
  k.source('Arrivals gallery', 'canopy');
  m.box('#50433b', X, floor - thickness / 2, mid, 2 * w, thickness, depth);
  const pane = '#64c1d2';
  for (let i = 0; i <= 16; i++) {
    const x = X - w + (i * w) / 8;
    m.box(i % 2 ? brass : ivory, x, roof, mid, 0.18, 0.23, depth);
    if (i < 16)
      glass.face(
        pane,
        [x, roof, Z + front],
        [x + w / 8, roof, Z + front],
        [x + w / 8, roof, Z + rear],
        [x, roof, Z + rear],
      );
  }
  for (const d of [-1, 1]) {
    m.box(bronze, X + w * d, floor + 2, mid, 0.2, 4, depth);
    light.box(amber, X + (w - 0.12) * d, floor + 2, mid, 0.06, 2.35, 0.12);
    const z = mid + (d * depth) / 2;
    m.box(ivory, X, roof, z, 2 * w, 0.35, 0.38);
    m.box(brass, X, floor - 0.22, z, 2 * w, 0.34, 0.24);
    let start = -w;
    for (const x of [...gates, w + r]) {
      const width = x - r - start,
        cx = X + start + width / 2;
      glass.pane(pane, cx, floor + 2, z, width, 4, d);
      m.box(iron, cx, floor + 0.29, z, width, 0.58, 0.21);
      m.box(brass, cx, floor + 1, z, width, 0.085, 0.14);
      light.box(amber, cx, floor + 0.4, z, width, 0.07, 0.23);
      const n = Math.ceil(width / 3.5);
      for (let j = 1; j < n; j++)
        m.box(brass, X + start + (j * width) / n, floor + 2, z, 0.12, 4, 0.15);
      start = x + r;
    }
  }
  const link = -structuralPod.side - rear;
  for (const gate of gates) {
    k.source('Arrivals gallery', String(gate));
    const x = X + gate,
      z = Z + rear + link / 2;
    m.box('#554c48', x, floor - 0.21, z, 2 * r, 0.42, link);
    m.box(ivory, x, roof, z, 2 * r, 0.22, link);
    for (const d of [-1, 1]) {
      m.box(iron, x + d * r, floor + 2, z, 0.18, 4, link);
      light.box(amber, x + d * (r - 0.1), floor + 0.29, z, 0.05, 0.05, link);
    }
    for (const d of [-1, 1]) {
      const u = x + d * r;
      m.box(bronze, u, roof, mid, 0.37, 0.45, depth + 0.52);
      m.box(ivory, u, roof + 0.21, mid, 0.2, 0.09, depth + 0.38);
      m.box(iron, u, floor + 1.9, Z + front - 0.24, 0.42, 3.8, 0.32);
      light.box(amber, u, floor + 2, Z + front - 0.41, 0.115, 3.35, 0.045);
      m.box(brass, u, floor + 0.4, Z + front - 0.22, 0.55, 0.8, 0.64);
      m.box(brass, u - d * 0.26, floor + 0.014, z, 0.064, 0.028, link);
    }
    m.box(bronze, x, roof + 0.11, Z + front, 2 * r + 0.4, 0.57, 1.52);
    m.box(brass, x, roof + 0.42, Z + front, 2 * r, 0.16, 1.32);
    light.box(amber, x, roof + 0.51, Z + front, 2 * r - 0.74, 0.11, 0.86);
    for (const lip of [front, rear, -structuralPod.side]) {
      for (const d of [-1, 1]) m.box(brass, x + d * r, floor + 2, Z + lip, 0.32, 4, 0.41);
      m.box(bronze, x, roof - 0.14, Z + lip, 2 * r + 0.32, 0.53, 0.62);
      light.box(amber, x, roof - 0.18, Z + lip, 2 * r - 0.6, 0.24, 0.66);
    }
  }
}
