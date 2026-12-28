import { eclipseCupola, eclipseFlangeX, listeningDome } from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  coupling,
  dark,
  type EclipseBatch,
  iron,
  ivory,
  shell,
  turn,
} from './eclipseParts';
import type { Point } from './terminalGeometry';

export const windows = listeningDome.panes;
const [X, Y, Z] = eclipseCupola;
const nickel = '#b7ac99';
const at = (a: number, h: number, r: number): Point => [
  X + r * Math.cos(a),
  Y + h,
  Z + r * Math.sin(a),
];

function receiverCollar(k: EclipseBatch) {
  const { m } = k;
  k.source('Receiver collar', 'coupling');
  // The pressure sleeve surrounds the walkable bore and ends outside the glazing.
  const flange = eclipseFlangeX;
  const centre = (x: number): Point => [x, Y, Z];
  coupling(m, centre, 20, [
    [X + 25, 5.75, iron],
    [X + 26.48, 6.96, bronze],
    [X + 26.48, 8.82, nickel],
    [X + 26.74, 9.35, iron],
    [X + 27.1, 9.35, brass],
    [X + 27.65, 8.86, nickel],
    [X + 28.6, 8.86, iron],
    [X + 29.7, 7.12, bronze],
    [flange - 14.7, 7.12, dark],
    [flange - 14.7, 7.64, brass],
    [flange - 13.65, 7.64, bronze],
    [flange - 13.65, 7.12, iron],
    [flange - 10.1, 7.12, nickel],
    [flange - 9.15, 8.2, brass],
    [flange - 8.2, 8.2, dark],
    [flange - 7.9, 7.94, dark],
    [flange - 6.35, 7.94, nickel],
    [flange - 4.35, 10.02, bronze],
    [flange - 3.8, 10.02, iron],
    [flange - 3.8, 12.83, nickel],
    [flange - 3.38, 13.35, brass],
    [flange - 2.38, 13.35, dark],
    [flange - 2.38, 14.2, iron],
    [flange - 1.72, 14.67, iron],
    [flange - 0.34, 14.67, brass],
    [flange + 0.17, 13.96, dark],
    [flange + 0.17, 6, dark],
  ]);
  for (let i = 0; i < 18; i++) {
    const angle = (i * turn) / 18;
    const polar = (x: number, r: number): Point => {
      const [, y, z] = centre(x);
      return [x, y + r * Math.cos(angle), z + r * Math.sin(angle)];
    };
    m.box(brass, ...polar(flange - 4.04, 11.58), 0.8, 0.83, 0.83);
    if (i % 3 !== 0) continue;
    m.beam(nickel, polar(flange - 6.96, 7.82), polar(flange - 3.98, 10.97), 0.85, 0.64);
    m.beam(bronze, polar(X + 28.3, 8.5), polar(flange - 9.1, 7.74), 0.72);
    m.box(brass, ...polar(X + 28.75, 8.44), 0.72, 0.96, 0.96);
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
    [-3.9, listeningDome.radius, '#8fbdc8'],
    [3.9, listeningDome.radius, brass],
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
      // One full bay is the neck. The other nineteen are two-sided glass.
      const pane = h === -3.9;
      if (pane && (i === 0 || i === 2 * windows - 1)) continue;
      const batch = pane ? k.glass : m;
      batch.face(c, at(a, h, r), at(a, y, s), at(b, y, s), at(b, h, r));
    }
    if (i % 2 === 1) m.beam(bronze, at(a, -4, 25.42), at(a, 4, 25.42), 0.56);
  }
  instruments(k);
  receiverCollar(k);
}
