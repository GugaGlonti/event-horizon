import { rime } from '@/engine/stations/rime';
import type { RimeBuilder, RimeMaterial } from './rimeBuilder';

export const apronLevel = 2.24 - rime.deck;
export const apronEnd = 155;
// Match the street ramp's grade at the toe of the apron. Beyond its end,
// stay just above the paving. Leave the existing city street signs exposed.
export function pavingLevel(z: number) {
  return apronLevel - Math.min(1, Math.max(0, (z - 50) / 14)) * 2.24;
}

// Cantilever the shelter just outside the original slab. The service route
// slopes to the apron, the street route remains level as far as its sign.
function canopy(b: RimeBuilder, x: number, street: boolean) {
  const length = street ? 22 : 20;
  const z = street ? 39 : 10;
  const rise = street ? 0 : -apronLevel;
  const midY = apronLevel + rise / 2;
  const pitch = Math.atan(rise / length);
  const d = Math.hypot(length, rise);
  const height = street ? 3.7 : 3.01;
  function runner(kind: RimeMaterial, u: number, y: number, width: number, h: number) {
    b.box(kind, 0, 0, 0, width, h, d)
      .rotateX(pitch)
      .translate(x + u, midY + y, z);
  }
  runner('steel', 0, height, 4.52, 0.28);
  runner('snow', 0, height + 0.215, 4.394, 0.221);
  for (const s of [-1, 1]) {
    runner('ivory', s * 2.139, height - 0.136, 0.293, 0.471);
    runner('amber', s * 2.277, height - 0.154, 0.064, 0.123);
    // The heated ramp owns its own upstand at ±1.9. Seat our sill
    // outboard of the handrail and support posts on that approach.
    const sill = street ? 2.036 : 2.079;
    runner('petrol', s * sill, 0.322, 0.179, 0.618);
    runner('orange', s * (sill + 0.09), 0.427, 0.06, 0.237);
    if (b.far) continue;
    runner('amber', s * 1.798, height - 0.198, 0.106, 0.08);
    runner('brass', s * 2.038, 1, 0.083, 0.086);
    runner('glass', s * 2.069, height * 0.5, 0.053, height - 0.75);
    runner('amber', s * (sill - 0.096), street ? 0.263 : 0.542, 0.056, 0.069);
  }
  if (!b.far) {
    runner('quilt', 0, height - 0.15, 2.99, 0.062);
    runner('petrol', 0, height - 0.189, 0.523, 0.104);
  }
  const spans = street ? 6 : 5;
  for (let i = 0; i <= spans; i++) {
    const t = i / spans;
    const at = z + (length - 0.326) * (t - 0.5);
    const y = midY - ((at - z) * rise) / length;
    b.box('steel', x, y + height - 0.054, at, 4.718, 0.592, 0.233);
    for (const s of [-1, 1]) {
      b.box('steel', x + s * 2.076, y + height / 2, at, 0.224, height, 0.219);
      if (!b.far) {
        b.box('ivory', x + s * 2.11, y + height / 2, at, 0.187, height - 0.288, 0.264);
        b.box('amber', x + s * 2.211, y + 1.895, at, 0.091, 0.487, 0.107);
        b.box('rubber', x + s * (street ? 2.076 : 2.126), y + 0.428, at, 0.285, 0.836, 0.42);
      }
    }
    if (i === spans || b.far) continue;
    b.box('amber', 0, 0, 0, 0.147, 0.079, d / spans - 0.57)
      .rotateX(pitch)
      .translate(x, y + height - 0.278 - rise / (2 * spans), at + length / (2 * spans));
  }
}

export function approachShelters(b: RimeBuilder, x: number) {
  canopy(b, x + 18, false);
  canopy(b, x + 30, true);
  b.box('ivory', x + 16, 3.019, -4.6, 12.25, 0.19, 9.41, 0.077);
  b.box('snow', x + 16, 3.161, -4.6, 12.14, 0.203, 9.32, 0.081);
  for (const z of [-7.42, -1.8]) {
    b.box('glass', x + 10, 1.42, z, 0.18, 2.88, 3.62);
    b.box('orange', x + 10, 0.35, z, 0.25, 0.7, 3.62);
    b.box('steel', x + 10, 2.73, z, 0.24, 0.4, 3.62);
  }
  if (!b.far) {
    b.box('glass', x + 22, 1.68, -4.6, 0.063, 2.32, 8.85);
    for (const u of [14.389, 21.184]) {
      b.box('orange', x + u, 1.422, 0.038, 1.687, 2.786, 0.091);
      b.box('steel', x + u, 1.499, 0.112, 1.324, 2.157, 0.102, 0.049);
      b.box('amber', x + u, 2.222, 0.181, 0.915, 0.137, 0.063);
    }
  }
}
