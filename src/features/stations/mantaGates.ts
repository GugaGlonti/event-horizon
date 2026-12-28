import { mantaGates, upperDeck } from '@/engine/stations/solara';
import { component, type Point, type PortBatch } from './terminalGeometry';

const ivory = '#ffebcf',
  brass = '#bd8048',
  bronze = '#71452c',
  ink = '#29212a';
const amber = '#ffa839',
  pearl = '#ffeac1';
const { edge, wall, halfLength, height } = upperDeck;

// Work in one local quadrant and rotate the complete shelf for the other wall.
// Concentric returns form the rounded nose, flush lights and rolled lower lip.
export function upperPlatforms(m: PortBatch, l: PortBatch) {
  for (const [i, { side, z }] of mantaGates.entries()) {
    component(`mantaBay/Upper gate#0${i + 1}`, m, l);
    const at = (x: number, y: number, d: number): Point => [side * x, y, z + side * d];
    const radius = 6;
    const ring = (inset: number, drop: number) => {
      const corners: Point[] = [];
      for (let j = 0; j < 4; j++) {
        const x = j === 0 || j === 3 ? wall - radius : edge + radius;
        const d = (j < 2 ? 1 : -1) * (halfLength - radius);
        for (let k = 0; k <= 8; k++) {
          const a = ((j + k / 8) * Math.PI) / 2;
          corners.push(
            at(
              x + (radius - inset) * Math.cos(a),
              height - drop,
              d + (radius - inset) * Math.sin(a),
            ),
          );
        }
      }
      return corners;
    };
    let last = ring(2.15, 0);
    const strip = (batch: PortBatch, color: string, inset: number, drop: number) => {
      const next = ring(inset, drop);
      for (const [j, a] of last.entries()) {
        const k = (j + 1) % last.length;
        const b = last[k],
          c = next[k],
          d = next[j];
        if (b && c && d) batch.face(color, a, b, c, d);
      }
      last = next;
    };
    const cap = (paint: string, drop: number, top: boolean) => {
      for (const [j, a] of last.entries()) {
        const b = last[(j + 1) % last.length];
        if (b) m.face(paint, at((edge + wall) / 2, height - drop, 0), top ? b : a, top ? a : b);
      }
    };
    cap('#ae9281', 0, true);
    strip(m, bronze, 1.97, 0);
    strip(l, amber, 1.71, 0);
    strip(m, brass, 1.56, 0);
    strip(m, ivory, 0.49, 0);
    strip(m, ivory, 0.06, 0.36);
    strip(m, brass, 0, 0.55);
    strip(m, ivory, 0, 1.02);
    strip(m, bronze, 0.09, 1.13);
    strip(m, ink, 0.09, 1.89);
    strip(m, brass, 0, 2.01);
    strip(m, ivory, 0, 2.54);
    strip(m, ivory, 0.46, 2.95);
    strip(m, brass, 0.8, 3);
    cap('#c49667', 3, false);
    for (const dir of [-1, 1]) {
      for (let j = 0; j < 6; j++)
        l.box(
          amber,
          side * (edge + 7 + j * 4.2),
          height - 1.5,
          z + dir * (halfLength - 0.08),
          1.96,
          0.29,
          0.12,
        );
    }
    for (let j = -3; j <= 3; j++)
      l.box(amber, side * (edge + 0.08), height - 1.5, z + 4.4 * j, 0.12, 0.29, 2.32);
    // Concave underside sweeps from the full-width leading edge into a
    // narrower root. The gold reveal follows the casting all the way down.
    const rib = (t: number, u: number, h = 0) =>
      at(
        edge + 2 + 28 * (2 * t - t * t) + h * t,
        height - 2.95 - 23 * t ** 2.6 + h,
        u * (16 - 13 * t),
      );
    for (let j = 0; j < 24; j++) {
      const a = j / 24,
        b = (j + 1) / 24;
      m.face(ivory, rib(a, -1), rib(b, -1), rib(b, 1), rib(a, 1));
      for (const dir of [-1, 1]) {
        const end = (t: number) => at(wall, rib(t, dir)[1], dir * (16 - 13 * t));
        const first = dir === 1 ? a : b,
          second = dir === 1 ? b : a;
        m.face(ivory, rib(first, dir), rib(second, dir), end(second), end(first));
        m.face(
          bronze,
          rib(second, dir * 0.87, -0.04),
          rib(first, dir * 0.87, -0.04),
          rib(first, dir * 0.72, -0.04),
          rib(second, dir * 0.72, -0.04),
        );
        l.face(
          amber,
          rib(second, dir * 0.81, -0.08),
          rib(first, dir * 0.81, -0.08),
          rib(first, dir * 0.78, -0.08),
          rib(second, dir * 0.78, -0.08),
        );
      }
    }
    m.face(ivory, rib(1, -1), at(wall, height - 25.95, -3), at(wall, height - 25.95, 3), rib(1, 1));
    // Flush terminal vestibule on the gallery side of the telescoping span.
    m.box(ivory, side * 83.74, 0.65, z, 1.2, 5.9, 7.72);
    m.box(ink, side * 83.69, 0.55, z, 1.4, 5.58, 6.7);
    for (const d of [-1, 1]) {
      m.box(bronze, side * 83.73, 0.02, z + 1.49 * d, 1.56, 4.14, 2.92);
      l.box(pearl, side * 83.7, 0.1, z + 3.16 * d, 1.57, 4.32, 0.1);
    }
    m.box(brass, side * 83.72, 3.98, z, 1.66, 2.36, 10.36);
    m.box(ink, side * 83.72, 3.98, z, 1.8, 2.09, 10.06);
  }
}
