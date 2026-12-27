import { armEdge, armPoint, armYaw, eclipsePorts, keel } from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  dark,
  type EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
  shell,
  turn,
} from './eclipseParts';
import type { Point } from './terminalGeometry';

const { mastX, mastZ, y, deck, thickness } = keel;
const nickel = '#b7ac99';

function pedestal(k: EclipseBatch) {
  const { m } = k;
  const shaft = (h: number): Point => [mastX, h, mastZ];
  k.source('Lower keel', 'column');
  // Seat the shaft directly in the underside of the structural tube.
  shell(m, iron, shaft(-37), shaft(y + 9), 6, 6, 20);
  for (const [top, bottom, r, s, c] of [
    [-43, -58, 7.3, 7.3, dark],
    [-58, -61, 7.3, 6, brass],
    [-61, -80, 6, 6, nickel],
    [-81, -85, 7, 7, bronze],
    [-86, -105, 6, 6, nickel],
    [-105, -109, 6, 10, bronze],
    [-109, y + 9, 10, 11, dark],
  ] as const)
    shell(m, c, shaft(top), shaft(bottom), r + 0.1, s + 0.1, 24);
  for (let i = 0; i < 10; i++) {
    const a = (turn * i) / 10;
    const tube = (h: number): Point => [mastX + 6.14 * Math.sin(a), h, mastZ + 6.14 * Math.cos(a)];
    m.beam(i % 2 ? brass : bronze, tube(-59), tube(-107), 0.78);
  }
  for (const h of [-56, -63, -81, -85, -103, -111]) {
    const r = h === -111 ? 11 : h === -56 ? 7.63 : 7.25;
    shell(m, gold, shaft(h + 0.37), shaft(h - 0.37), r, r, 24);
  }
}

function arm(k: EclipseBatch, id: string) {
  const { m, light } = k;
  const yaw = armYaw(id);
  const at = (x: number, z: number, h = 0): Point => [...armPoint(yaw, x, z, deck + h)];
  const graphite = '#39383b';
  k.source('Radial landing arm', id);
  for (let i = 1; i < armEdge.length; i++) {
    const a = armEdge[i - 1],
      b = armEdge[i];
    if (!a || !b) continue;
    const [z, w] = a,
      [end, r] = b;
    m.face(graphite, at(-w, z), at(-r, end), at(r, end), at(w, z));
    m.face(
      dark,
      at(-w, z, -thickness),
      at(w, z, -thickness),
      at(r, end, -thickness),
      at(-r, end, -thickness),
    );
    for (const d of [-1, 1]) {
      const strip = (paint: string, u: number, v: number, h: number, j: number) => {
        const pos = (width: number, t: number, offset: number, level: number) =>
          at(d * (width - offset), t, level);
        m.face(paint, pos(w, z, u, h), pos(r, end, u, h), pos(r, end, v, j), pos(w, z, v, j));
      };
      strip(brass, 1.35, 1.16, 0.012, 0.055);
      strip(ivory, 1.16, 0.14, 0.055, 0.055);
      strip(gold, 0.14, 0, 0.055, -0.18);
      strip(bronze, 0, 0, -0.18, -0.48);
      strip(dark, 0, 0, -0.48, -thickness);
      strip(brass, 0, 0, -thickness, -thickness - 0.18);
      if (z === 27) {
        const chord = (t: number, h: number) => at(d * (w + (r - w) * t), z + (end - z) * t, h);
        for (let j = 0; j < 20; j++) {
          const a = j / 20,
            b = (j + 1) / 20;
          m.beam(
            j % 5 ? iron : brass,
            chord(a, j % 2 ? -1.64 : -0.47),
            chord(b, j % 2 ? -0.47 : -1.64),
            0.17,
          );
        }
      }
    }
  }
  k.source('Deck panels', id);
  for (const x of [-5, 0, 5])
    m.face(
      '#26252a',
      at(x - 0.028, 18, 0.008),
      at(x + 0.028, 18, 0.008),
      at(x + 0.028, 98, 0.008),
      at(x - 0.028, 98, 0.008),
    );
  for (let z = 22; z <= 98; z += 7.6) {
    const w = 12.35 - (2.15 * (z - 27)) / 71 - 1.08;
    m.face(
      '#212126',
      at(-w, z, 0.009),
      at(w, z, 0.009),
      at(w, z + 0.06, 0.009),
      at(-w, z + 0.06, 0.009),
    );
  }
  k.source('Arm lights', id);
  for (const z of [29, 52, 75, 96]) {
    const w = 12.35 - (2.15 * (z - 27)) / 71;
    for (const d of [-1, 1]) {
      const x = d * (w - 0.54);
      m.box(bronze, ...at(x, z, 0.1), 0.84, 0.24, 1.05);
      light.box(amber, ...at(x, z, 0.28), 0.66, 0.25, 0.72);
    }
  }
  shell(m, brass, at(0, keel.tip, -1), at(0, keel.tip, 0.33), 0.51, 0.49, 8);
  light.box('#ff3910', ...at(0, keel.tip, 0.53), 0.72, 0.62, 0.72);
  light.box(hot, ...at(0, keel.tip, 0.86), 0.41, 0.1, 0.41);
}

function lobby(k: EclipseBatch) {
  const { m, light, glass } = k;
  const h = y + deck;
  const center = (v: number): Point => [mastX, h + v, mastZ];
  const point = (a: number, r: number, v: number): Point => [
    mastX + r * Math.sin(a),
    h + v,
    mastZ + r * Math.cos(a),
  ];
  const radius = keel.lobby;
  k.source('Elevator lobby', 'roof');
  shell(m, iron, center(10.24), center(10.84), radius + 0.35, radius + 0.35, 36);
  shell(m, brass, center(10.66), center(10.95), radius + 0.49, radius + 0.49, 36);
  shell(m, bronze, center(10.96), center(11.39), radius + 0.48, 11, 36);
  shell(m, gold, center(11.39), center(11.4), 11, 10.72, 36);
  shell(m, iron, center(11.4), center(11.42), 10.72, 5.85, 36);
  shell(m, brass, center(-thickness), center(-2.1), radius + 1, radius + 1, 36);
  shell(m, iron, center(-2.1), center(-3.2), radius + 1, 10, 36, true);
  k.source('Lobby glazing', 'amber');
  for (let i = -18; i < 18; i++) {
    const a = (i * turn) / 36,
      b = ((i + 1) * turn) / 36;
    const panel = (batch: typeof m, c: string, r: number, l: number, t: number, u = a, v = b) =>
      batch.face(c, point(u, r, l), point(u, r, t), point(v, r, t), point(v, r, l));
    const door = i === -1 || i === 0;
    panel(m, iron, radius, door ? 4.8 : 0, 10.24);
    panel(m, brass, radius + 0.08, door ? 4.8 : 0, door ? 5.15 : 1.04);
    panel(m, gold, radius + 0.1, door ? 5.2 : 1, door ? 5.32 : 1.12);
    panel(m, bronze, radius + 0.05, 8.52, 10.25);
    panel(light, amber, radius + 0.06, 9.42, 9.54);
    if (!door) {
      panel(m, dark, radius + 0.04, 1.05, 8.5);
      panel(m, bronze, radius - 0.04, 0, 0.67);
      panel(light, amber, radius - 0.06, 0.52, 0.59, a + 0.01, b - 0.01);
      panel(light, amber, radius - 0.06, 4.8, 4.94, a + 0.01, b - 0.01);
      panel(light, i % 3 ? '#eb913f' : '#ffc168', radius + 0.07, 2.1, 7.85, a + 0.013, b - 0.013);
      panel(light, hot, radius + 0.08, 7.5, 7.79, a + 0.013, b - 0.013);
      panel(m, bronze, radius + 0.09, 2.1, 7.85, a + 0.082, a + 0.093);
      panel(m, bronze, radius + 0.09, 3.54, 3.7);
      panel(m, bronze, radius + 0.09, 6.88, 7.04);
      panel(m, brass, radius + 0.09, 2.12, 2.93, a + 0.03, b - 0.056);
      if (i % 2) panel(m, bronze, radius + 0.09, 2.12, 3.93, a + 0.1, b - 0.029);
      panel(m, brass, radius + 0.12, 1.06, 8.51, a, a + 0.012);
    } else {
      panel(glass, '#ffe9b2', radius, 0, 4.8);
      panel(light, hot, radius + 0.09, 4.6, 4.8);
    }
  }
  for (const i of [-1, 1]) {
    const a = (i * turn) / 36;
    m.beam(brass, point(a, radius, 0), point(a, radius, 5.25), 0.51);
    light.beam(amber, point(a, radius + 0.27, 0), point(a, radius + 0.27, 4.75), 0.1);
  }
  k.source('Lobby threshold', '01');
  for (const d of [-1, 1]) {
    const x = mastX + d * 2.85;
    m.box(iron, x, h + 2.55, mastZ + 14.2, 0.23, 5.1, 2.3);
    light.box(amber, x - d * 0.13, h + 2.1, mastZ + 14.2, 0.08, 3.94, 2.28);
    m.box(brass, x, h + 0.035, mastZ + 13.8, 0.1, 0.07, 3.1);
  }
}

export function lowerKeel(k: EclipseBatch) {
  pedestal(k);
  k.source('Keel junction', 'floor');
  const corner = (a: number, v: number): Point => [
    ...armPoint(a, armEdge[0][1], armEdge[0][0], deck + v),
  ];
  for (const h of [0, -thickness])
    k.m.face(h ? dark : '#39383b', corner(0, h), corner(turn / 3, h), corner(-turn / 3, h));
  for (const port of eclipsePorts) arm(k, port.id);
  lobby(k);
}
