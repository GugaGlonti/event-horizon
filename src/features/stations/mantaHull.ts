import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mantaBay, mantaDepth, mantaProfile } from '@/engine/stations/mantaHangar';
import { galleryRoof, promenadeY } from '@/engine/stations/mantaPromenade';
import { mantaSpan } from '@/engine/stations/solara';
import { component, type Point, PortBatch } from './terminalGeometry';

const cut = 92;
const quarter = 64;
const ivory = '#fff2db';
const brass = '#bd854c';
const dark = '#342a28';

// Sample the opening by equal angles so every vertex meets the lip. The
// superellipse runs from this edge over the spine to the opposite edge.
export function mantaHull() {
  const pos: number[] = [],
    indices: number[] = [];
  const sources = [];
  const steps = 80;
  for (const up of [-1, 1]) {
    for (const sign of [-1, 1]) {
      if (import.meta.env.DEV)
        sources.push({ id: `mantaHull/Ivory shell#${sign}-${up}`, start: indices.length });
      for (let i = 0; i <= quarter + 120; i++) {
        const x =
          sign *
          (i <= quarter
            ? cut * Math.sin((Math.PI * i) / (2 * quarter))
            : cut + (mantaSpan - cut) * Math.sin(((i - quarter) * Math.PI) / 240));
        const { height, depth } = mantaProfile(x);
        // Terminate both skins at the real gallery sill and lintel.
        const span = Math.abs(x);
        const t = Math.max(0, Math.min(1, (span - 94) / 7, (412 - span) / 10));
        const opening = (up > 0 ? galleryRoof : -promenadeY) * Math.sqrt(1 - (1 - t) ** 2);
        const y0 = Math.max(opening, Math.sqrt(Math.max(0, cut * cut - x * x)));
        const start = height ? Math.asin((y0 / height) ** 1.3) : 0;
        const coord = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 2.6);
        for (let j = 0; j <= steps; j++) {
          const a = start + ((Math.PI - 2 * start) * j) / steps;
          const k = pos.length / 3;
          pos.push(x, up * height * coord(Math.sin(a)), depth * coord(Math.cos(a)));
          if (i && j) {
            const left = k - steps - 1;
            if (sign * up > 0) indices.push(left - 1, k - 1, k, left - 1, k, left);
            else indices.push(left - 1, k, k - 1, left - 1, left, k);
          }
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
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
  // The deck terminates in a shallow stepped sill, closing the volume
  // under the runway without losing the continuous round bezel.
  component('mantaHull/Threshold', m);
  const end = Math.acos(-mantaBay.sill / aperture);
  for (let i = 0; i < 96; i++) {
    const a = -end + (2 * end * i) / 96,
      b = -end + (2 * end * (i + 1)) / 96;
    const at = (t: number, f: number): Point => [
      aperture * Math.sin(t),
      mantaBay.sill + f * (-aperture * Math.cos(t) - mantaBay.sill),
      122,
    ];
    m.face(ivory, at(a, 0), at(a, 1), at(b, 1), at(b, 0));
  }
  m.box(dark, 0, mantaBay.sill - 1.6, 122.25, 81, 3.2, 0.65);
  m.box(brass, 0, mantaBay.sill - 3.6, 122.25, 75, 0.65, 0.65);
  for (let j = -6; j <= 6; j++)
    m.box('#ffe2a6', j * 5.9, mantaBay.sill - 1.55, 122.65, 3, 0.78, 0.22);
  return m.build(true);
}
