import { Vector3 } from 'three';
import type { Position3 } from '@/engine/world/worldTypes';
import { component, type Point, PortBatch } from './terminalGeometry';

export const ivory = '#d9c8a9',
  dark = '#28242a',
  brass = '#bb8147',
  gold = '#efb973',
  bronze = '#734631',
  iron = '#575250',
  amber = '#ffc36c',
  hot = '#ffefd5',
  rust = '#a44829';
export const turn = 2 * Math.PI;
// Shared by the physical rim, the graphite seams and the backlight.
export const shieldPattern = { sectors: 96, stays: 8, lipOffset: 4, beaconOffset: 9 } as const;
export class EclipseBatch {
  m = new PortBatch();
  light = new PortBatch();
  glass = new PortBatch();
  source(family: string, key: string | number) {
    component(`eclipseGeometry/${family}#${key}`, this.m, this.light, this.glass);
  }
}

// A lathed shell, with radius measured normal to the axis. End faces are optional
// so the exposed flanges on the spine and the inlaid lens rings can stay hollow.
export function shell(
  m: PortBatch,
  c: string,
  a: Position3,
  b: Position3,
  r: number,
  s = r,
  n = 16,
  closed = false,
) {
  const axis = new Vector3().fromArray(b).sub(new Vector3().fromArray(a)).normalize();
  const u = new Vector3(0, 0, 1);
  if (Math.abs(axis.z) > 0.94) u.set(0, 1, 0);
  u.cross(axis).normalize();
  const v = new Vector3().crossVectors(axis, u);
  const at = (p: Position3, t: number, w: number): Point => [
    p[0] + w * (u.x * Math.cos(t) + v.x * Math.sin(t)),
    p[1] + w * (u.y * Math.cos(t) + v.y * Math.sin(t)),
    p[2] + w * (u.z * Math.cos(t) + v.z * Math.sin(t)),
  ];
  for (let i = 0; i < n; i++) {
    const t = (i * turn) / n,
      k = ((i + 1) * turn) / n;
    const A = at(a, t, r),
      B = at(a, k, r),
      C = at(b, k, s),
      D = at(b, t, s);
    if (!r) m.face(c, A, C, D);
    else if (!s) m.face(c, A, B, C);
    else m.face(c, A, B, C, D);
    if (closed && r) m.face(c, [...a], B, A);
    if (closed && s) m.face(c, [...b], D, C);
  }
}

// Turn a stepped profile around the station axis. Keeping each ring in a YZ
// plane lets an offset neck meet both bulkheads squarely. The paint at each
// station covers the span to the next ring, including any radial shoulders.
export function coupling(
  m: PortBatch,
  centre: (x: number) => Point,
  slices: number,
  profile: readonly (readonly [x: number, radius: number, paint: string])[],
) {
  let previous: Point[] | undefined;
  let colour = dark;
  for (const [x, r, paint] of profile) {
    const [u, y, z] = centre(x);
    const ring: Point[] = [];
    for (let i = 0; i < slices; i++) {
      const a = (turn * i) / slices;
      ring.push([u, y + r * Math.cos(a), z + r * Math.sin(a)]);
    }
    if (previous) {
      for (const [i, a] of previous.entries()) {
        const j = (i + 1) % slices;
        const b = previous[j],
          c = ring[j],
          d = ring[i];
        if (b && c && d) m.face(colour, a, b, c, d);
      }
    }
    previous = ring;
    colour = paint;
  }
}
