import { BufferGeometry, Float32BufferAttribute } from 'three';
import { rime } from '@/engine/stations/rime';
import type { RimeBuilder } from './rimeBuilder';
import { approachShelters, apronEnd, apronLevel as ground, pavingLevel } from './rimeShelter';
import { rimeSpan, rimeSpanLength } from './rimeSpan';

const slate = 0x303c51;

const { mouth } = rime;

function gallery(b: RimeBuilder, x: number, pad: number) {
  const number = `0${pad}`;
  for (let i = 0; i < 4; i++) {
    rimeSpan(b, x, rime.front + (i + 0.5) * rimeSpanLength, `${pad}-${i + 1}`);
  }
  // Piers follow the Rime apron datum. End closures and signage are
  // site-specific too, so keep their ownership separate from the kit.
  if (import.meta.env.DEV) b.source(`rimeApron/Insulated gallery#${pad}`);
  for (let i = 0; i <= 4; i++) {
    const at = rime.front + i * rimeSpanLength;
    b.rod('steel', x, -2.62, at, 1.3, 3.46, 8, 0.95);
    b.rod('petrol', x, -3.95, at, 1.69, 0.75, 8);
    b.rod('orange', x, -3.48, at, 1.43, 0.22, 8);
    b.box(slate, x, -1.23, at, 6.28, 0.6, 1.42);
    for (const s of [-1, 1])
      b.line('steel', [x + s * 0.85, -2.94, at], [x + s * 2.68, -1.25, at], 0.23, 6);
  }
  for (const s of [-1, 1]) {
    b.box(slate, x + s * 2.31, 1.92, mouth - 0.14, 1.63, 3.84, 0.23);
    b.box('orange', x + s * 1.68, 1.66, mouth, 0.34, 3.31, 0.14);
    b.box('amber', x + s * 1.572, 1.79, mouth + 0.08, 0.066, 2.53, 0.042);
  }
  b.box('steel', x, 3.96, mouth - 0.195, 4.6, 1.15, 0.34);
  if (b.far) return;
  b.text(`R I M E   /   ${number}`, x, 3.922, mouth + 0.01, 3.05, 0.48, 0, '#ffdea0', '#162539');
  b.box('petrol', x, 3.721, mouth - 0.6, 3.74, 0.718, 0.15);
  b.text(`PAD   ${number}`, x, 3.72, mouth - 0.69, 2.71, 0.42, Math.PI);
  b.box('petrol', x, 3.853, rime.front + 2.03, 4.05, 0.686, 0.15);
  for (const s of [-1, 1]) b.rod('steel', x + s * 1.5, 4.45, rime.front + 2.03, 0.049, 0.65, 6);
  b.text('ARRIVALS', x, 3.85, rime.front + 2.12, 2.79, 0.44);
  b.text(`PAD   ${number}`, x, 3.85, rime.front + 1.94, 2.66, 0.44, Math.PI);
}

// Joined drift surface with a windward edge and a longer blown-out toe.
// The same samples are used for both detail levels along the apron perimeter.
function bank(b: RimeBuilder, x: number, z: number, length: number, width: number, side: number) {
  const n = Math.ceil(length / (b.far ? 5 : 1.9));
  const m = b.far ? 4 : 8;
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = length * (u - 0.5);
    const ripple = Math.sin(a * 1.347 + x) + Math.cos(a * 0.347 - z) + Math.cos(a * 0.131);
    const h = (1.34 + 0.32 * ripple) * Math.min(1, Math.min(u, 1 - u) * 15);
    for (let j = 0; j <= m; j++) {
      const v = j / m;
      const d = (v - 0.32) * width * (1 + 0.14 * ripple) + 0.45 * Math.sin(1.17 * a - j * 0.89);
      const t = (v - 0.32) / (v < 0.32 ? 0.34 : 0.67);
      const y =
        pavingLevel(side ? z + a : z + d) -
        0.24 +
        h * (1 - t * t) +
        0.18 * Math.cos(1.56 * a + j * 2.35);
      vertices.push(side ? x - side * d : x + a, y, side ? z + a : z + d);
      uv.push(u, v);
      const p = i * (m + 1) + j;
      if (i < n && j < m) {
        if (side === -1) indices.push(p, p + m + 1, p + 1, p + 1, p + m + 1, p + m + 2);
        else indices.push(p, p + 1, p + m + 1, p + 1, p + m + 2, p + m + 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  b.add('snow', geo);
}

function landing(b: RimeBuilder, x: number) {
  for (let i = 0; i < 8; i++) {
    // The northeast inset falls directly across the public street link.
    // Keep that lamp flush so the continuous walking surface stays clear.
    if (i === 1) continue;
    const a = (i * Math.PI) / 4;
    const px = x + 34.48 * Math.sin(a),
      pz = 34.48 * Math.cos(a);
    b.box('rubber', px, ground + 0.12, pz, 3.98, 0.23, 1.06, 0, a);
    b.box('amber', px, ground + 0.26, pz, 3.35, 0.17, 0.72, 0, a);
    if (!b.far) b.box('white', px, ground + 0.354, pz, 2.88, 0.037, 0.42, 0, a);
  }
}

export function rimeApron(b: RimeBuilder) {
  for (const [index, x] of rime.padX.entries()) {
    if (import.meta.env.DEV) b.source(`rimeApron/Landing pad#${index + 1}`);
    landing(b, x);
    if (import.meta.env.DEV) b.source(`rimeShelter/Approach shelter#${index + 1}`);
    approachShelters(b, x);
    gallery(b, x + rime.gate, index + 1);
  }
  if (import.meta.env.DEV) b.source('');
  for (const s of [-1, 1])
    bank(b, s * 109, (apronEnd + rime.front) / 2, apronEnd - rime.front, 9, s);
  bank(b, 0, -66, 211, 8, 0);
  for (const x of [-101, 0, 101]) {
    if (import.meta.env.DEV) b.source(`rimeApron/Runway lamps#${x}`);
    for (let z = -49; z <= apronEnd; z += 14) {
      const level = Math.max(pavingLevel(z), pavingLevel(64) + (x === 0 ? 0.316 : 0.097));
      b.box('rubber', x, level + 0.08, z, 1.42, 0.19, 0.95);
      b.box('amber', x, level + 0.229, z, 1.17, 0.23, 0.63);
      if (!b.far) b.box('white', x, level + 0.36, z, 0.83, 0.078, 0.37);
    }
  }
}
