import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { CurveStrip } from '@/engine/rendering/curveDetail';
import { mantaBay, mantaDepth, mantaProfile } from '@/engine/stations/mantaHangar';
import {
  galleryRoof,
  galleryTaper,
  galleryTurn,
  galleryX,
  promenadeY,
} from '@/engine/stations/mantaPromenade';
import { mantaSpan } from '@/engine/stations/solara';
import { component, type Point, PortBatch } from './terminalGeometry';

const cut = 92;
const quarter = 64;
// End the vault on a portal vertex, just above the gallery window heads.
export const vaultAngle = ((quarter - 3) * Math.PI) / (2 * quarter);
const ivory = '#fff2db';
const brass = '#bd854c';
const dark = '#342a28';

// The first two bays turn in behind the collar. Start the window beyond
// their last mullion and foreshorten its round end along the swept hull.
export const firstPane = galleryX + 16;
export const windowEnd = {
  x: firstPane + 3.6,
  y: (galleryRoof + promenadeY) / 2,
  radius: (galleryRoof - promenadeY) / 2 + 0.06,
  run: 3.35,
};

function hullSections() {
  const spans = [];
  for (let i = 0; i <= quarter; i++) spans.push(cut * Math.sin((Math.PI * i) / (2 * quarter)));
  const { x, run } = windowEnd;
  for (let i = 1; i < 4; i++) spans.push(cut + ((x - run - cut) * i) / 4);
  for (let i = 0; i <= 16; i++) spans.push(x - run * Math.cos((Math.PI * i) / 32));
  for (let i = 1; i <= 120; i++) {
    const span = cut + (mantaSpan - cut) * Math.sin((i * Math.PI) / 240);
    if (span > x) spans.push(span);
  }
  return spans;
}

// Sample the opening by equal angles so every vertex meets the lip. The
// superellipse runs from this edge over the spine to the opposite edge.
export function mantaHull(proxy = false) {
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const sources = [];
  const curves: CurveStrip[] = [];
  const steps = proxy ? 20 : 80;
  const full = hullSections();
  const spans = proxy
    ? full.filter((x, i) => i % 4 === 0 || x === cut || i === full.length - 1)
    : full;
  for (const up of [-1, 1]) {
    for (const sign of [-1, 1]) {
      const returns: number[] = [];
      const front: number[] = [],
        rear: number[] = [];
      if (import.meta.env.DEV)
        sources.push({ id: `mantaHull/Ivory shell#${sign}-${up}`, start: indices.length });
      const skinStart = indices.length;
      for (const [i, span] of spans.entries()) {
        // Pair adjacent strips without crossing the cut, the window
        // returns, the mirrored centreline or the join at the wingtip.
        if (
          !proxy &&
          i % 2 === 0 &&
          i + 2 < spans.length &&
          (i + 2 <= quarter || span > windowEnd.x)
        ) {
          curves.push({
            kind: 'shell',
            start: skinStart + i * steps * 6,
            vertex: pos.length / 3,
            steps,
          });
        }
        const x = sign * span;
        // Around the corner, taper each skin back to its own window
        // edge. Closing both skins on the centreline hides the glass.
        const section = Math.min(span, galleryTurn);
        const { height, depth } = mantaProfile(section);
        const taper = galleryTaper(span);
        const root = windowEnd.x - windowEnd.run;
        const t = span <= root ? 1 : Math.max(0, (windowEnd.x - span) / windowEnd.run);
        const middle = windowEnd.y * Math.min(1, (span - cut) / (root - cut));
        const y0 =
          span <= cut
            ? Math.sqrt(Math.max(0, cut * cut - x * x))
            : up * middle + windowEnd.radius * Math.sqrt(1 - t * t);
        const start = Math.sign(y0) * Math.asin((Math.abs(y0) / height) ** 1.3);
        const coord = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 2.6);
        // Bring the wider lower sill in to follow the same curve as the
        // lintel at the tip, leaving a narrow lip outside the glass.
        const blend = Math.max(0, 1 - (galleryTurn - section) / 32);
        const rim = coord(Math.cos(start));
        const inset =
          up < 0 && blend > 0
            ? (depth - mantaDepth(section, galleryRoof) / rim) * blend * blend * (3 - 2 * blend)
            : 0;
        const width = taper * (depth - inset);
        const z = width * rim;
        // Wrap the recess only as far as the glass on the curved end.
        // A full-width return here would slice through the gallery.
        if (span >= root && span <= windowEnd.x) {
          front.push(x, up * y0, z, x, up * y0, z - 0.73);
          rear.push(x, up * y0, -z + 0.73, x, up * y0, -z);
        }
        if (span >= windowEnd.x) {
          returns.push(x, up * y0, z, x, up * y0, -z);
        }
        for (let j = 0; j <= steps; j++) {
          const a = start + ((Math.PI - 2 * start) * j) / steps;
          const k = pos.length / 3;
          const h = height * coord(Math.sin(a));
          const rise = taper * (h - y0);
          pos.push(x, up * (y0 + rise), width * coord(Math.cos(a)));
          // Metres of section depth and rise from the window rim. The
          // finish follows the same taper on both faces of each wing.
          uv.push(width, rise);
          if (i && j) {
            const left = k - steps - 1;
            if (sign * up > 0) indices.push(left - 1, k - 1, k, left - 1, k, left);
            else indices.push(left - 1, k, k - 1, left - 1, left, k);
          }
        }
      }
      // The glass is recessed. Close both overhangs behind the gallery
      // floor and ceiling, with independent normals along the sharp rim.
      for (const strip of [front, rear, returns]) {
        const first = pos.length / 3;
        pos.push(...strip);
        for (let k = 0; k < strip.length; k += 3) uv.push(0, 0);
        for (let k = first + 2; k < pos.length / 3; k += 2) {
          if (sign * up > 0) indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
          else indices.push(k - 2, k, k - 1, k - 1, k, k + 1);
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  if (proxy) {
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  }
  g.userData.curves = curves;
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  // Smooth the centreline and the join between upper and lower halves.
  const normals = g.getAttribute('normal');
  for (let i = 0; i < normals.count; i++) {
    const p = g.getAttribute('position');
    if (Math.abs(p.getX(i)) < 0.001) normals.setX(i, 0);
    if (Math.abs(p.getY(i)) < 0.001) normals.setY(i, 0);
  }
  g.normalizeNormals();
  g.computeBoundingSphere();
  if (import.meta.env.DEV) g.userData.sources = sources;
  return g;
}

export function radial(r: number, a: number, z: number): Point {
  return [r * Math.sin(a), r * Math.cos(a), z];
}

export function mantaLip() {
  const m = new PortBatch();
  component('mantaHull/Rolled portal', m);
  const { lip, aperture } = mantaBay;
  const edge = (a: number): Point => {
    const [x, y] = radial(cut, a, 0);
    return [x, y, mantaDepth(x, y)];
  };
  const course: [number, number, string][] = [
    [91.4, 119, ivory],
    [90.8, 121, '#e1c49f'],
    [90.3, 121.5, dark],
    [89.9, 122, brass],
    [88, 123, ivory],
    [85, lip, ivory],
    [84.4, lip, brass],
    [84, lip, dark],
    [82.5, lip - 0.5, ivory],
    [aperture, lip - 2, ivory],
    [aperture, 118, brass],
    [aperture, 116, dark],
    [aperture, 114, '#967456'],
    [aperture, 111, dark],
  ];
  for (let i = 0; i < 4 * quarter; i++) {
    const a = (i * Math.PI) / (2 * quarter),
      b = ((i + 1) * Math.PI) / (2 * quarter);
    let p = edge(a),
      q = edge(b);
    for (const [r, z, c] of course) {
      const u = radial(r, a, z),
        v = radial(r, b, z);
      m.face(c, p, u, v, q);
      p = u;
      q = v;
    }
  }
  return m.build(true);
}
