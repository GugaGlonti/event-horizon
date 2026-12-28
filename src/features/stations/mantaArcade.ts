import { mantaBay } from '@/engine/stations/mantaHangar';
import {
  apronGate,
  banks,
  cabinHalf,
  doorHalf,
  galleryRoof,
  galleryX,
  mantaLifts,
  promenadeY,
  wingGate,
} from '@/engine/stations/mantaPromenade';
import { mantaGates } from '@/engine/stations/solara';
import { vaultAngle } from './mantaHull';
import { component, type Point, type PortBatch } from './terminalGeometry';

const ivory = '#f3dfc5',
  bronze = '#9c6035',
  dark = '#252028',
  panel = '#503b33',
  iron = '#393440',
  light = '#ffe5ad',
  amber = '#ffac49';
const { deck, radius, rear, throat } = mantaBay;
const front = apronGate;
const sill = promenadeY;
const top = galleryRoof;
const liningSteps = 12;
const liningHeight = (i: number) => deck + ((sill - deck) * i) / liningSteps;
const xAt = (y: number) =>
  front + (galleryX - front) * (1 - Math.max(0, (sill - y) / (sill - deck)) ** 1.55);

// Cast fillets at the inside of a panel, with a matching return into the wall.
function fillets(
  m: PortBatch,
  side: number,
  x: number,
  a: number,
  b: number,
  low: number,
  high: number,
  r: number,
  floor = true,
) {
  for (const z of [a, b])
    for (const y of floor ? [low, high] : [high]) {
      const dz = z === a ? 1 : -1,
        dy = y === low ? 1 : -1;
      const corner: Point = [side * x, y, z];
      const point = (i: number, d: number): Point => [
        side * (x + d),
        y + dy * r * (1 - Math.sin((i * Math.PI) / 16)),
        z + dz * r * (1 - Math.cos((i * Math.PI) / 16)),
      ];
      for (let i = 0; i < 8; i++) {
        m.face(ivory, corner, point(i, 0), point(i + 1, 0));
        m.face(bronze, point(i, 0), point(i, 0.48), point(i + 1, 0.48), point(i + 1, 0));
      }
    }
}

export function arcade(m: PortBatch, l: PortBatch, g: PortBatch, s: number) {
  const at = (x: number, y: number, z: number): Point => [s * x, y, z];
  const beam = (
    paint: string,
    x: number,
    y: number,
    z0: number,
    z1: number,
    h: number,
    w: number,
  ) => {
    m.box(paint, s * x, y, (z0 + z1) / 2, w, h, z1 - z0);
  };
  for (const [a, b] of [
    [rear, -68],
    [-52, -8],
    [8, 52],
    [68, throat],
  ] as const) {
    const lo = Math.max(a, -89),
      hi = Math.min(b, 89);
    const count = Math.round((b - a) / 9);
    component(`mantaArcade/Pressure lining#${a}`, m, l, g);
    for (let j = 0; j < count; j++) {
      const left = a + ((b - a) * j) / count,
        right = a + ((b - a) * (j + 1)) / count;
      const z = (left + right) / 2;
      const behindSupport = mantaGates.some((g) => g.side === s && Math.abs(g.z - z) < 4);
      for (let k = 0; k < liningSteps; k++) {
        const y = liningHeight(k),
          Y = liningHeight(k + 1);
        const edge = (z: number, h: number, d = 0) => at(xAt(h) - d, h, z);
        m.face(
          j % 2 ? panel : '#5a4339',
          edge(left, y),
          edge(right, y),
          edge(right, Y),
          edge(left, Y),
        );
        // The end rib wraps into the collar without an exposed panel seam.
        if (left !== rear) m.beam(dark, edge(left, y, 0.04), edge(left, Y, 0.04), 0.12);
        if (k === 1 || (!behindSupport && (k === 4 || k === 7 || k === 10))) {
          m.beam(dark, edge(z, y - 0.12, 0.13), edge(z, Y + 0.12, 0.13), 0.35, 1.32);
          l.beam(amber, edge(z, y, 0.34), edge(z, Y, 0.34), 0.1, 0.88);
          const h = (y + Y) / 2;
          l.fixtures?.add({
            id: `wall/${s}/${z}/${k}`,
            at: edge(z, h, 1.05),
            aim: [-s, 0, 0],
            paint: '#ffbf70',
            range: 20,
            output: 2.4,
            bounds: [
              [-85, deck - 0.1, rear],
              [85, sill, throat],
            ],
          });
          l.beam(light, edge(z, y + 0.15, 0.42), edge(z, Y - 0.15, 0.42), 0.1, 0.46);
        }
        // Rib widening at the foot and the sill.
        for (const dir of [-1, 1]) {
          const start = dir === 1 ? a : b;
          const lip = (h: number) =>
            start + dir * (0.65 + 3 * Math.exp(-Math.min(h - deck, sill - h) / 2.2));
          if (!j)
            m.face(
              ivory,
              edge(start, y, 0.12),
              edge(lip(y), y, 0.12),
              edge(lip(Y), Y, 0.12),
              edge(start, Y, 0.12),
            );
        }
      }
    }
    beam(iron, front, deck + 0.48, a, b, 0.96, 0.45);
    l.box(amber, s * (front - 0.25), deck + 0.81, (a + b) / 2, 0.1, 0.09, b - a);
    for (const y of [sill, top]) {
      beam(ivory, galleryX - 0.18, y, a, b, 1.05, 1.12);
      beam(dark, galleryX - 0.12, y + (y === top ? -0.65 : 0.65), lo, hi, 0.26, 0.4);
    }
    g.face(
      '#87adc4',
      at(galleryX, sill, lo),
      at(galleryX, top, lo),
      at(galleryX, top, hi),
      at(galleryX, sill, hi),
    );
    for (let i = 0; i <= Math.ceil((hi - lo) / 5); i++) {
      const z = lo + ((hi - lo) * i) / Math.ceil((hi - lo) / 5);
      m.box(iron, s * galleryX, 2, z, 0.24, 8, 0.16);
      m.box(bronze, s * (galleryX - 0.15), 2, z, 0.1, 8, 0.065);
    }
    fillets(m, s, galleryX - 0.75, lo, hi, sill + 0.5, top - 0.5, 2.1);
    for (const z of [lo, hi]) m.box(ivory, s * (galleryX - 0.22), 2, z, 0.96, 8, 0.74);
    if (a < lo) beam(ivory, galleryX, 2, a, lo, 8, 1);
    if (b > hi) beam(ivory, galleryX, 2, hi, b, 8, 1);
  }
  for (const bank of banks) {
    component(`mantaArcade/Lift pier#${bank}`, m, l);
    // Shoulders join each lift pair smoothly to the curved lining.
    for (const dir of [-1, 1]) {
      const z = bank + dir * 8;
      const edge = (v: number, y: number): Point =>
        at(front - 0.4 + (xAt(y) - front + 0.4) * v * v, y, z + dir * (v - 1) * 1.44);
      for (let k = 0; k < 16; k++) {
        const y = deck + ((top - deck) * k) / 16,
          Y = deck + ((top - deck) * (k + 1)) / 16;
        for (let i = 0; i < 8; i++)
          m.face(ivory, edge(i / 8, y), edge((i + 1) / 8, y), edge((i + 1) / 8, Y), edge(i / 8, Y));
      }
    }
    for (const z of [bank - 6.46, bank, bank + 6.46])
      m.box(ivory, s * (front - 0.12), -21, z, 0.64, 54, z === bank ? 2.36 : 0.35);
    m.box(ivory, s * 84, 2, bank, 0.55, 8, 2.4);
    // Flare the two shoulders into the existing ceiling ribs, keeping the
    // shaft openings tangent to the arch at the crown.
    const curve = (i: number, u: number): Point => {
      const t = i / 12;
      const h = top - 1.6 + 24 * t;
      const x = Math.sqrt(87.32 ** 2 - h ** 2);
      const blend = t * t * (3 - 2 * t);
      return at(front - 0.44 + (x - front + 0.44) * blend, h, bank + u * (6.62 + 4.58 * blend));
    };
    for (let i = 0; i < 12; i++) {
      const inside = (k: number) => Math.sqrt(Math.max(0, k / 12 - 0.23)) * 0.85;
      for (const dir of [-1, 1]) {
        const a = dir * inside(i),
          b = dir * inside(i + 1);
        m.face(ivory, curve(i, a), curve(i, dir), curve(i + 1, dir), curve(i + 1, b));
        if (b) m.face(panel, curve(i, 0), curve(i, a), curve(i + 1, b), curve(i + 1, 0));
        const edge = (k: number): Point => {
          const [, y, z] = curve(k, dir);
          return at(Math.sqrt(91 ** 2 - y ** 2), y, z);
        };
        m.face('#d1b699', curve(i, dir), edge(i), edge(i + 1), curve(i + 1, dir));
      }
    }
    const crown = curve(12, 1);
    m.face(
      panel,
      curve(12, -1),
      crown,
      at(87, crown[1], bank + 11.2),
      at(87, crown[1], bank - 11.2),
    );
  }
  for (const lift of mantaLifts) {
    if (lift.side !== s) continue;
    mantaShaft(m, l, g, lift);
  }
  // Carry the window head out to the exact angle where the vault and
  // each inset ceiling rib stop. Close both ends down to the flight deck.
  component('mantaArcade/Barrel shoulders', m);
  const head = (x: number, z: number) =>
    at(x, Math.max(top + 1.05 / 2, x / Math.tan(vaultAngle)), z);
  const outer = radius * Math.sin(vaultAngle);
  const inner = galleryX - 0.5;
  m.face(ivory, head(inner, rear), head(outer, rear), head(outer, throat), head(inner, throat));
  for (const z of [rear, throat]) {
    // Turn the last ivory rib into the tapered collar. The small bevel
    // clears the ends of the window frames and the narrow deck skirting.
    const end = z + Math.sign(z) * 0.24;
    const rim = (y: number) => at(Math.sqrt(radius ** 2 - y ** 2), y, end);
    const rib = (y: number) => at(xAt(y) - 0.12, y, z);
    const fold = (y: number) => at(xAt(y) + 0.12, y, end);
    for (let i = 0; i < liningSteps; i++) {
      const a = liningHeight(i),
        b = liningHeight(i + 1);
      m.face(ivory, rib(a), fold(a), fold(b), rib(b));
      m.face(ivory, fold(a), rim(a), rim(b), fold(b));
    }
    m.face(ivory, at(inner, sill, z), at(inner + 0.24, sill, end), fold(sill), rib(sill));
    m.face(
      ivory,
      at(inner, sill, z),
      at(inner + 0.24, sill, end),
      head(inner + 0.24, end),
      head(inner, z),
    );
    m.face(
      ivory,
      at(inner + 0.24, sill, end),
      rim(sill),
      head(outer, end),
      head(inner + 0.24, end),
    );
    m.face(ivory, head(inner, z), head(inner + 0.24, end), head(outer, end), head(outer, z));
  }
}

export function mantaShaft(
  m: PortBatch,
  l: PortBatch,
  g: PortBatch,
  lift: (typeof mantaLifts)[number],
  includeDeck = true,
) {
  const { side: s, z } = lift;
  const at = (x: number, y: number, z: number): Point => [s * x, y, z];
  component(`mantaArcade/Lift shaft#${lift.id}`, m, l, g);
  m.box(dark, s * (wingGate + 0.15), (deck + sill) / 2, z, 0.3, sill - deck, 5.3);
  // Shadowed joints on the moving passenger's far wall provide a sense of speed.
  for (let i = 0; i < 12; i++) {
    const y = deck + ((i + 0.5) * (sill - deck)) / 12;
    m.box(i % 2 ? '#625249' : '#584942', s * 79.46, y, z, 0.06, 3.78, 3.5);
    for (const d of [-1, 1]) {
      m.box(bronze, s * 79.38, y, z + d * 1.35, 0.1, 3.79, 0.16);
      l.box(amber, s * 79.32, y, z + d * 1.35, 0.04, i % 3 === 0 ? 2.8 : 0.65, 0.075);
    }
    for (let j = 0; j < 3; j++) m.box('#292229', s * 79.41, y + 0.12 * j, z, 0.05, 0.058, 0.98);
  }
  for (const dir of [-1, 1]) {
    const Z = z + dir * cabinHalf;
    m.box(iron, s * 76.5, -21, Z, 6, 54, 0.18);
    m.box(bronze, s * 74, -21, Z - dir * 0.04, 0.28, 54, 0.12);
    m.box('#937f70', s * 79.42, -25, z + dir * 1.95, 0.22, 46, 0.14);
    l.box(amber, s * 79.35, -25, z + dir * 1.95, 0.09, 45, 0.04);
    m.box('#875941', s * 81.75, 2, Z, 4.5, 8, 0.24);
    m.box(bronze, s * 81.75, sill + 0.16, Z - dir * 0.16, 4.5, 0.32, 0.11);
    l.box(light, s * 81.75, 2.91, Z - dir * 0.16, 4.5, 0.1, 0.11);
    for (let j = 0; j < 8; j++)
      m.box('#554239', s * (79.8 + j * 0.56), 0.52, Z - dir * 0.12, 0.12, 4.72, 0.1);
    m.box(dark, s * 73.26, -19, Z - dir * 0.13, 0.26, 46, 0.18);
    for (let i = 0; i < 13; i++)
      l.box(amber, s * 73.08, -39 + i * 3.2, Z - dir * 0.12, 0.05, 0.36, 0.13);
  }
  if (includeDeck) m.box('#986748', s * 81.75, sill - 0.18, z, 4.5, 0.36, 5.3);
  for (const v of [-1, 1]) {
    m.box(bronze, s * 84.22, 2, z + v * 2.52, 0.47, 8, 0.35);
    l.box(amber, s * 84.48, 1.22, z + v * 2.52, 0.06, 5.9, 0.09);
  }
  m.box(ivory, s * 84.2, 4.27, z, 0.45, 3.48, 4.85);
  m.box(dark, s * 84.46, 3.64, z, 0.16, 1.98, 4.9);
  m.box(bronze, s * 84.36, 5.55, z, 0.2, 0.1, 5.15);
  fillets(m, s, 84.57, z - 2.45, z + 2.45, 2.65, 4.63, 0.47);
  l.box(light, s * 84.26, 2.51, z, 0.45, 0.07, 4.85);
  fillets(m, s, 84.5, z - 2.47, z + 2.47, sill, 2.48, 0.9, false);
  m.box(ivory, s * 81.75, top, z, 4.5, 0.44, 5.3);
  fillets(m, s, front - 0.46, z - cabinHalf, z + cabinHalf, deck, top - 1.6, 2.45, false);
  g.face(
    '#91aebb',
    at(front, deck + 4, z - cabinHalf),
    at(front, deck + 4, z + cabinHalf),
    at(front, top - 1.6, z + cabinHalf),
    at(front, top - 1.6, z - cabinHalf),
  );
  for (const upper of [false, true]) {
    const x = upper ? wingGate : front,
      y = upper ? sill : deck,
      dir = upper ? 1 : -1;
    m.box(ivory, s * (x + dir * 0.1), y + 4.97, z, 0.48, 2, 5.28);
    m.box(dark, s * (x + dir * 0.38), y + 4.97, z, 0.16, 1.84, 4.94);
    for (let j = 0; j < 6; j++)
      m.box(
        '#875e39',
        s * (x + dir * 0.466),
        y + 4.43 + j * 0.216,
        z + dir * s * 1.8,
        0.01,
        0.1,
        0.18,
      );
    fillets(m, s, x + dir * 0.47, z - 2.47, z + 2.47, y + 4.05, y + 5.88, 0.5);
    if (upper) m.box(ivory, s * (x + dir * 0.1), y + 6.94, z, 0.3, 2.2, 5.3);
    for (const d of [-1, 1]) {
      m.box(
        ivory,
        s * (x + dir * 0.06),
        y + 2,
        z + (d * (doorHalf + cabinHalf)) / 2,
        0.42,
        4,
        cabinHalf - doorHalf,
      );
      m.box(bronze, s * (x + dir * 0.31), y + 2, z + d * (doorHalf + 0.13), 0.24, 4, 0.26);
      l.box(light, s * (x + dir * 0.46), y + 2, z + d * (doorHalf + 0.16), 0.09, 3.8, 0.072);
    }
    l.box(light, s * (x + dir * 0.24), y + 3.99, z, 0.14, 0.12, 3.48);
    m.box(bronze, s * (x + dir * 0.2), y - 0.022, z, 0.8, 0.05, 3.45);
  }
}
