import { eclipseCupola, eclipseReflector, reflectorRadius } from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  dark,
  type EclipseBatch,
  iron,
  ivory,
  shell,
  turn,
} from './eclipseParts';
import type { Point } from './terminalGeometry';

export const windows = 20,
  petals = 6;
const [X, Y, Z] = eclipseCupola;
const [rx, ry, rz] = eclipseReflector;
const nickel = '#b7ac99';
const at = (a: number, h: number, r: number): Point => [
  X + r * Math.cos(a),
  Y + h,
  Z + r * Math.sin(a),
];

// Each reflector opens toward the pod. A rolled edge follows the scalloped
// aperture, with narrow gaps between the six individually braced petals.
function dishes(k: EclipseBatch) {
  const { m } = k;
  const point = (angle: number, t: number, u: number): Point => {
    const a = angle + u * (turn / petals) * (0.48 - 0.036 * t);
    const r = 13 + (reflectorRadius - 13) * t - 3.8 * t * u * u;
    const depth = 2 * t + 18 * t * t + 2.6 * t * u * u;
    return [rx - depth, ry + r * Math.cos(a), rz + r * Math.sin(a)];
  };
  for (let i = 0; i < petals; i++) {
    k.source('Copper reflector', i);
    const angle = ((i + 0.28) * turn) / petals;
    for (let j = 0; j < 8; j++) {
      const u = j / 4 - 1,
        v = u + 0.25;
      for (let l = 0; l < 5; l++) {
        const a = l / 5,
          b = (l + 1) / 5;
        // Pure red marks the formed copper for the panel finish.
        m.face(
          '#ff0000',
          point(angle, a, u),
          point(angle, a, v),
          point(angle, b, v),
          point(angle, b, u),
        );
        if (j % 4 === 0) m.beam(bronze, point(angle, a, u), point(angle, b, u), 0.48);
        if (j === 7) m.beam(bronze, point(angle, a, v), point(angle, b, v), 0.52);
      }
      m.beam(brass, point(angle, 1, u), point(angle, 1, v), 0.62);
    }
    m.beam(iron, [rx, ry, rz], point(angle, 0.84, 0), 1.1);
  }
  k.source('Receiver collar', 'coupling');
  const centre = (t: number): Point => [X + (rx - X) * t, Y + (ry - Y) * t, Z + (rz - Z) * t];
  shell(m, iron, centre(0.33), centre(1), 7.5, 8, 24);
  for (const [x, r, color] of [
    [-134, 14.6, dark],
    [-135, 13.4, brass],
    [-136, 12.9, iron],
    [-137, 10.1, bronze],
  ] as const) {
    shell(m, color, [x, ry, rz], [x + 1.1, ry, rz], r, r, 24, true);
  }
  for (let i = 0; i < 20; i++) {
    const a = (turn * i) / 20;
    m.box(brass, -136.18, ry + 11.6 * Math.cos(a), rz + 11.6 * Math.sin(a), 0.6, 0.72, 0.72);
  }
  for (const t of [0.5, 0.63, 0.79, 0.92]) {
    shell(m, t === 0.63 ? brass : dark, centre(t - 0.018), centre(t + 0.018), 8.35, 8.35, 24);
  }
}

function instruments(k: EclipseBatch) {
  const { m, light } = k;
  k.source('Observation pod', 'aerials');
  const pole = (h: number): Point => [X, Y + h, Z];
  shell(m, iron, pole(12), pole(14.5), 5.4, 4.6, 20, true);
  shell(m, brass, pole(14.4), pole(15.1), 3.7, 3.7, 16, true);
  shell(m, dark, pole(15), pole(16.6), 2.6, 2.4, 16, true);
  shell(m, nickel, pole(16), pole(26.9), 0.48, 0.23, 8);
  m.beam(iron, [X - 3, Y + 22, Z], [X + 3, Y + 22, Z], 0.4);
  for (const d of [-1, 1]) {
    shell(m, nickel, [X + 2 * d, Y + 22, Z], [X + 3.1 * d, Y + 22, Z], 0.46, 1.34, 10, true);
    m.beam(iron, [X + d * 3, Y + 14, Z + 1], [X + d * 3, Y + 19 + d, Z + 1], 0.32);
    m.beam(brass, pole(-13), [X + 3 * d, Y - 16, Z], 0.46);
  }
  light.box('#ff3517', ...pole(27), 0.94, 0.94, 0.94);
  k.source('Observation pod', 'underside');
  shell(m, iron, pole(-12), pole(-15), 6.2, 4.4, 20, true);
  shell(m, bronze, pole(-15), pole(-17.4), 3.6, 1.6, 16, true);
  shell(m, brass, pole(-17), pole(-19), 1, 0.62, 10, true);
  for (let i = 0; i < 8; i++) {
    const a = (turn * i) / 8;
    m.beam(brass, at(a, -12.9, 7.8), at(a, -15.6, 4), 0.41);
    m.beam(iron, at(a, -15, 4), at(a, -16.7, 4), 0.64);
    if (i % 2) light.box(amber, ...at(a, -16.7, 4), 0.52, 0.41, 0.52);
    m.beam(nickel, at(a, 12.64, 7.6), at(a, 14.5, 4.4), 0.38);
  }
  light.box('#ffac46', ...pole(-19), 1, 1, 1);
}

export function observationPod(k: EclipseBatch) {
  const { m } = k;
  k.source('Observation pod', 'shell');
  // Height, radius and finish of each band. The panoramic glass sits behind
  // projecting sills with pressure ribs between panes.
  const profile = [
    [-13.3, 4, iron],
    [-12.6, 11, ivory],
    [-11.3, 16.3, ivory],
    [-9.4, 20.4, ivory],
    [-7.2, 23.7, ivory],
    [-5, 25.25, iron],
    [-4.7, 26.35, nickel],
    [-4.15, 26.35, brass],
    [-3.9, 25.45, '#000'],
    [3.9, 25.45, brass],
    [4.15, 26.35, nickel],
    [4.72, 26.35, iron],
    [5.1, 25.3, ivory],
    [7.6, 23.7, ivory],
    [9.75, 20.7, ivory],
    [11.3, 16.8, ivory],
    [12.35, 11.4, ivory],
    [12.9, 4, iron],
  ] as const;
  for (let i = 0; i < windows * 2; i++) {
    const a = (turn * i) / (windows * 2),
      b = (turn * (i + 1)) / (windows * 2);
    for (const [j, [h, r, c]] of profile.entries()) {
      const next = profile[j + 1];
      if (!next) break;
      const [y, s] = next;
      m.face(c, at(a, h, r), at(a, y, s), at(b, y, s), at(b, h, r));
    }
    if (i % 2 === 0) m.beam(bronze, at(a, -4, 25.62), at(a, 4, 25.62), 0.82);
  }
  instruments(k);
  dishes(k);
}
