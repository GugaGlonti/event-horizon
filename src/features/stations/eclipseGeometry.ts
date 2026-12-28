import type { BufferGeometry } from 'three';
import { eclipseRoom, eclipseShield } from '@/engine/stations/eclipse';
import { landingDeck } from './eclipseLanding';
import {
  amber,
  brass,
  bronze,
  dark,
  EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
  shell,
  shieldPattern,
  turn,
} from './eclipseParts';
import { observationPod } from './eclipsePod';
import { orreryRoom } from './eclipseRoom';
import { instrumentTruss } from './eclipseTruss';
import { eclipseTubes } from './eclipseTubes';
import { type Point, PortBatch } from './terminalGeometry';

const sides = [-1, 1];
const { x: X, y: Y, z: Z, radius: R } = eclipseShield;
const { sectors, stays, lipOffset, beaconOffset } = shieldPattern;
const pointOnShield = (a: number, r: number, d = 0): Point => [
  X + d,
  Y + r * Math.cos(a),
  Z + r * Math.sin(a),
];

function shield(k: EclipseBatch) {
  const { m, light } = k;
  const p = pointOnShield;
  const inner = R - 8,
    outer = R + lipOffset;
  k.source('Occulting segments', 'disc');
  for (let i = 0; i < sectors; i++) {
    const a = (turn * i) / sectors,
      b = (turn * (i + 1)) / sectors;
    m.face(dark, p(a, R, -2.4), p(b, R, -2.4), p(b, R, 2.4), p(a, R, 2.4));
    for (const d of sides) {
      // Black marks the carbon film for the shield finish. Its fine seams are
      // filtered in the shader so they stay continuous as the ship recedes.
      m.face('#000', p(a, 18, 3 * d), p(b, 18, 3 * d), p(b, R, 2.4 * d), p(a, R, 2.4 * d));
      if (i % (sectors / stays) === 0) {
        m.beam('#917861', p(a, 40, d * 3.8), p(a, inner, d * 3.8), 0.63);
        for (const r of [44, 91, 137, 176]) {
          m.beam(brass, p(a, r - 1, d * 3.8), p(a, r + 1, d * 3.8), 1.04);
        }
      }
    }
  }

  k.source('Occulter lattice', 'perimeter');
  for (let i = 0; i < sectors; i++) {
    const a = (turn * i) / sectors,
      b = (turn * (i + 1)) / sectors;
    // The recessed return keeps the backlit lip outside the truss openings.
    m.face('#3e2921', p(a, outer, -3), p(b, outer, -3), p(b, outer, 3), p(a, outer, 3));
    for (const d of sides) {
      const depth = d * 4.9;
      const r0 = i % 2 ? inner : outer;
      const r1 = i % 2 ? outer : inner;
      // Adjacent rails meet at their ends. Only the two reveals and
      // outward face are visible against the backing.
      const rail = (paint: string, r: number, s: number, w: number) => {
        const front = depth + d * w,
          back = depth - d * w;
        m.face(
          paint,
          p(a, r - w, front),
          p(a, r + w, front),
          p(b, s + w, front),
          p(b, s - w, front),
        );
        for (const t of [-w, w])
          m.face(
            paint,
            p(a, r + t, front),
            p(b, s + t, front),
            p(b, s + t, back),
            p(a, r + t, back),
          );
      };
      m.face('#291c18', p(a, R, d * 2.4), p(b, R, d * 2.4), p(b, outer, d * 3), p(a, outer, d * 3));
      rail('#965c32', inner, inner, 0.735);
      rail(brass, outer, outer, 0.575);
      rail(i % 2 ? '#a46533' : '#c58342', r0, r1, 0.61);
      // A polished bevel on the outward side of each diagonal catches the rim light.
      const ridge = depth + d * 0.63;
      m.face(
        '#ffda94',
        p(a, r0 + 0.21, ridge),
        p(b, r1 + 0.21, ridge),
        p(b, r1 + 0.77, ridge),
        p(a, r0 + 0.77, ridge),
      );
      // A lighter tie splits each second triangle into a smaller suspended V.
      const mid = (a + b) / 2,
        tip = i % 2 ? b : a,
        r = (inner + outer) / 2;
      const tie = depth + d * 0.31;
      m.face(
        '#cf8649',
        p(mid, r - 0.37, tie),
        p(mid, r + 0.37, tie),
        p(tip, inner + 2.07, tie),
        p(tip, inner + 1.33, tie),
      );
      const cap = d * 5.7;
      m.face(
        bronze,
        p(a - 0.006, r0 - 1.23, cap),
        p(a + 0.006, r0 - 1.23, cap),
        p(a + 0.006, r0 + 1.23, cap),
        p(a - 0.006, r0 + 1.23, cap),
      );
      m.face(
        gold,
        p(a - 0.003, r0, d * 5.8),
        p(a, r0 + 0.72, d * 5.8),
        p(a + 0.003, r0, d * 5.8),
        p(a, r0 - 0.72, d * 5.8),
      );
      m.face(
        gold,
        p(a, inner - 0.73, depth + d * 0.76),
        p(b, inner - 0.73, depth + d * 0.76),
        p(b, inner - 0.41, depth + d * 0.76),
        p(a, inner - 0.41, depth + d * 0.76),
      );
    }
    m.beam(iron, p(a, outer, 5), p(a, outer, -5), 0.96);
    if (i % (sectors / stays) === 0) {
      m.beam(bronze, p(a, R, -6), p(a, R, 6), 4.3);
      m.beam(iron, p(a, R), p(a, R + beaconOffset), 1.44);
      for (const d of sides) {
        m.beam(iron, p(a, inner - 5, d * 3.8), p(a, R, d * 5), 2.6);
        light.box('#ff3518', ...p(a, inner + 1, d * 6), 1.1, 1.7, 1.7);
      }
      light.box('#ff4326', ...p(a, R + beaconOffset), 2.12, 2.12, 2.12);
    }
  }

  k.source('Shadow motor', 'iris');
  // Seat the eight stays on a stepped collar flush with the carbon film.
  for (let i = 0; i < 48; i++) {
    const a = (turn * i) / 48,
      b = (turn * (i + 1)) / 48;
    for (const d of sides) {
      for (const [r, s, h, j, c] of [
        [24, 31, 9, 6, '#44342a'],
        [31, 32, 6, 6, gold],
        [32, 33, 6, 5, bronze],
        [33, 40, 5, 3.8, dark],
        [40, 41, 3.8, 3, brass],
      ] as const) {
        m.face(c, p(a, r, d * h), p(b, r, d * h), p(b, s, d * j), p(a, s, d * j));
      }
      if (i % (48 / stays) === 0) m.beam(bronze, p(a, 25, d * 12), p(a, 44, d * 3.8), 2.6);
      if (i % 2 === 0) m.beam(gold, p(a, 36, d * 4.3), p(a, 36, d * 5.25), 1.24);
    }
  }
  for (const [a, b, r, c] of [
    [-60, 27, 19, iron],
    [-46, -28, 22, bronze],
    [-34, -16, 23, ivory],
    [-18, 19, 25, dark],
    [-22, -19, 26, brass],
    [20, 27, 22, ivory],
    [-58, -55, 19.5, gold],
    [-43, -39, 23.2, dark],
  ] as const) {
    shell(m, c, p(0, 0, a), p(0, 0, b), r, r, 32, true);
  }
  for (let i = 0; i < 5; i++) {
    const r = 11.2 + i * 1.55,
      x = X - 65 + i;
    shell(m, i % 2 ? brass : dark, [x, Y, Z], [x + 1.15, Y, Z], r, r + 1.6, 32);
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * turn) / 32;
    m.beam(i % 4 ? bronze : gold, p(a, 15.9, -61.7), p(a, 15.9, -63.3), 1.15);
    light.box(i % 4 ? amber : hot, ...p(a, 17.92, -60.12), 0.34, 0.66, 0.66);
    m.beam(i % 4 ? dark : brass, p(a, 24, -15), p(a, 31, -6), 1.35);
    light.box(i % 2 ? amber : '#976049', ...p(a, 23, -22.3), 1.1, 1.3, 1.3);
  }
}

export interface EclipseMesh {
  name: string;
  material: 'shield' | 'pod' | 'truss' | 'metal' | 'light' | 'glass' | 'corona' | 'interior';
  geometry: BufferGeometry;
}
export function eclipseGeometry(): EclipseMesh[] {
  const pieces: EclipseMesh[] = [];
  function group(
    name: string,
    build: (k: EclipseBatch) => void,
    finish: 'metal' | 'interior' | 'shield' | 'pod' | 'truss' = 'metal',
  ) {
    const kit = new EclipseBatch();
    kit.source('Structure', name);
    build(kit);
    for (const [batch, material] of [
      [kit.m, finish],
      [kit.light, 'light'],
      [kit.glass, 'glass'],
    ] as const) {
      const geometry = batch.build(true);
      if (!geometry.index?.count) {
        geometry.dispose();
        continue;
      }
      if (finish === 'interior') geometry.translate(...eclipseRoom);
      pieces.push({ name: `lab:${name}`, material, geometry });
    }
  }
  group('shield', shield, 'shield');
  group('spine', instrumentTruss, 'truss');
  group('spine', observationPod, 'pod');
  group('observatory', eclipseTubes);
  group('berths', landingDeck);
  group('observatory', orreryRoom, 'interior');
  const corona = new PortBatch();
  // Only shade the annulus. Its inner boundary tucks just under the metal rim.
  for (let i = 0; i < sectors; i++) {
    const a = (turn * i) / sectors,
      b = (turn * (i + 1)) / sectors;
    corona.face(
      '#fff',
      pointOnShield(a, R),
      pointOnShield(b, R),
      pointOnShield(b, R * 1.45),
      pointOnShield(a, R * 1.45),
    );
  }
  pieces.push({ name: 'lab:shield', geometry: corona.build(true), material: 'corona' });
  return pieces;
}
