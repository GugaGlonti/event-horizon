import { surveyDeckY } from '@/engine/characters/deck';
import { mantaBay, type mantaPads } from '@/engine/stations/mantaHangar';
import { banks } from '@/engine/stations/mantaLiftLayout';
import { aisleX, mantaPlatform, padOffset, padX } from '@/engine/stations/mantaPlatform';
import { apronGate } from '@/engine/stations/mantaPromenade';
import { component, type Point, type PortBatch } from './terminalGeometry';

const ivory = '#ffe7c2',
  bronze = '#8a532b',
  gold = '#d89854',
  ink = '#302834',
  teal = '#157e87';
const { deck } = mantaBay;

// An inlaid apron around each pair, set flush with the main flight deck.
function inlay(m: PortBatch, x: number, z: number) {
  const point = (i: number, inset: number): Point => {
    const j = Math.floor(i / 9) % 4;
    const a = ((j + (i % 9) / 8) * Math.PI) / 2;
    const r = 7 - inset;
    return [
      x + (j === 0 || j === 3 ? 1 : -1) * 10 + r * Math.cos(a),
      deck + 0.023,
      z + (j < 2 ? 1 : -1) * (padOffset + 6) + r * Math.sin(a),
    ];
  };
  for (let i = 0; i < 36; i++) {
    const strip = (paint: string, u: number, v: number) =>
      m.face(paint, point(i, v), point(i + 1, v), point(i + 1, u), point(i, u));
    strip(ink, 0, 0.32);
    strip(gold, 0.32, 0.49);
    strip('#a48268', 0.49, 1);
    m.face('#8f796a', [x, deck + 0.023, z], point(i + 1, 1), point(i, 1));
  }
  m.box(bronze, x, deck + 0.032, z, 33, 0.01, 0.095);
}

export function pairedAprons(m: PortBatch, l: PortBatch) {
  for (const s of [-1, 1]) {
    component(`mantaBay/Wall walkway#${s}`, m, l);
    // Flat ivory walk with a continuous teal guide on the wall side.
    const band = (x: number, w: number, paint: string, h: number) =>
      m.box(paint, s * x, deck + h / 2, 0, w, h, 182);
    band(68.7, 9.6, ivory, 0.034);
    band(64, 0.27, bronze, 0.047);
    l.box(teal, s * (aisleX + 1.6), deck + 0.052, 0, 0.39, 0.01, 182);
    band(aisleX + 2.01, 0.07, bronze, 0.053);
    for (const z of banks) {
      component(`mantaBay/Paired apron#${s} ${z}`, m, l);
      inlay(m, s * padX, z);
      // A concave fillet on each approach widens into the common lobby.
      for (const d of [-1, 1]) {
        const curve = (t: number): Point => [
          s * (56 + 8 * (2 * t - t * t)),
          deck + 0.061,
          z + d * (10 + 11 * t * t),
        ];
        const corner: Point = [s * 64, deck + 0.061, z + d * 10];
        const inner = (t: number): Point => [
          s * (62.8 - 6.8 * t * t),
          deck + 0.061,
          z + d * t * 10,
        ];
        const join: Point = [s * 64, deck + 0.061, z];
        for (let i = 0; i < 12; i++) {
          const a = curve(i / 12),
            b = curve((i + 1) / 12);
          m.face(ivory, corner, s * d > 0 ? b : a, s * d > 0 ? a : b);
          m.beam(bronze, a, b, 0.12);
          const u = inner(i / 12),
            v = inner((i + 1) / 12);
          m.face(ivory, join, s * d > 0 ? u : v, s * d > 0 ? v : u);
          m.beam(bronze, u, v, 0.09);
        }
        m.face(ivory, join, s * d > 0 ? inner(1) : corner, s * d > 0 ? corner : inner(1));
        m.box(gold, s * 68.7, deck + 0.071, z + d * 6.92, 9.3, 0.014, 0.1);
      }

      l.box('#ffc577', s * (apronGate - 0.44), deck + 0.09, z, 0.17, 0.025, 13.6);
    }
  }
}

export function boardingSteps(m: PortBatch, l: PortBatch, pad: (typeof mantaPads)[number]) {
  component(`mantaBay/Platform steps#${pad.id}`, m, l);
  const [x, y, z] = pad.position;
  const { stair } = mantaPlatform(pad.id);
  const top = y + surveyDeckY,
    drop = top - deck;
  const side = pad.lift.side;
  const count = 30;
  // Face winding stays the same on the mirrored stair. Each edge shares
  // its cross section with the next riser, including the flared bottom.
  const at = (i: number, d: number, h = top - (drop * i) / count): Point => {
    const p = stair(i / count);
    return [x + p.x, h, z + p.z + d * p.half * side];
  };
  for (let i = 0; i < count; i++) {
    const h = top - (drop * (i + 0.5)) / count;
    const a = at(i, -1, h),
      b = at(i, 1, h),
      c = at(i + 1, 1, h),
      e = at(i + 1, -1, h);
    m.face(ivory, a, b, c, e);
    m.face(bronze, e, c, at(i + 1, 1, h - drop / count), at(i + 1, -1, h - drop / count));
    m.beam(gold, e, c, 0.045);
    for (const d of [-1, 1]) {
      const j = d === 1 ? i : i + 1,
        k = d === 1 ? i + 1 : i;
      m.face('#a97a51', at(j, d, h), at(j, d, deck), at(k, d, deck), at(k, d, h));
      m.beam(ivory, at(i, d), at(i + 1, d), 0.42);
    }
  }
  for (const d of [-1, 1]) {
    const rail = (i: number, dy: number) => at(i, d, top - (drop * i) / count + dy);
    for (let i = 0; i < count; i += 2) {
      m.beam(bronze, rail(i, 0.94), rail(i + 2, 0.94), 0.115);
      l.beam('#ffdc94', rail(i, 0.86), rail(i + 2, 0.86), 0.049);
      if (i % 6 === 0) m.beam(bronze, rail(i, 0.05), rail(i, 0.94), 0.1);
    }
    m.beam(bronze, rail(count, 0.05), rail(count, 0.94), 0.1);
  }
}
