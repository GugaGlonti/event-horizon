import type { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { canopyHeight, helios } from '@/engine/stations/helios';
import { terminalSpans } from './heliosSpan';
import { controlTower, shipyard, tractors } from './heliosYard';
import { component, gates, type Point, PortBatch } from './terminalGeometry';

const ivory = '#e6e5d9',
  slate = '#354557',
  steel = '#7f99a9',
  dark = '#1c2736';
const brass = '#bd713b',
  warm = '#ffbe64';
function terminal(m: PortBatch, light: PortBatch, glass: PortBatch) {
  const { front, back, halfWidth: w } = helios;
  const mid = (front + back) / 2;
  m.box(slate, 0, 3.2, mid, 2 * w, 6.4, front - back);
  m.box(dark, 0, 11.5, back + 0.19, 60, 5.6, 0.47);
  m.box('#4c5761', 0, 0.49, -67, 318, 0.2, 34);
  for (const z of [back, front]) {
    const side = z === front ? 1 : -1;
    m.box(slate, 0, 5.7, z, 2 * w + 1, 1.1, 1);
    for (let x = -w; x < w; x += 5) {
      // The plinth hides the backs and ends of these channel uprights.
      m.pane(steel, x, 3, z + side * 0.5, 0.5, 6.1, side);
      for (const face of [-1, 1]) {
        const u = x + face * 0.25;
        const a = z + side * 0.5,
          b = z - side * 0.01;
        const near = face === side ? a : b,
          far = face === side ? b : a;
        m.face(steel, [u, 0, near], [u, 0, far], [u, 6.05, far], [u, 6.05, near]);
      }
      m.pane('#36556a', x + 2.5, 3.8, z + side * 0.1, 4.6, 3, side);
      light.pane(warm, x + 2.5, 5.1, z + side * 0.14, 4.55, 0.18, side);
    }
  }
  // Two swept wings with a folded edge and copper-lined underside.
  for (let x = -160; x < 160; x += 4) {
    const l = canopyHeight(x),
      r = canopyHeight(x + 4);
    const a = front + 9 + 4 * Math.cos((x * Math.PI) / 160),
      b = front + 9 + 4 * Math.cos(((x + 4) * Math.PI) / 160);
    m.face(ivory, [x, l, a], [x + 4, r, b], [x + 4, r - 3, back - 6], [x, l - 3, back - 6]);
    m.face(
      '#a56030',
      [x, l - 1.6, a],
      [x, l - 4.6, back - 6],
      [x + 4, r - 4.6, back - 6],
      [x + 4, r - 1.6, b],
    );
    m.beam(ivory, [x, l - 0.8, a], [x + 4, r - 0.8, b], 1.85, 1.85);
    m.beam(steel, [x, l - 3.8, back - 6], [x + 4, r - 3.8, back - 6], 1.85);
    m.face(
      '#acb9bb',
      [x - 0.1, l + 0.08, a],
      [x + 0.1, l + 0.08, a],
      [x + 0.1, l - 2.92, back - 6],
      [x - 0.1, l - 2.92, back - 6],
    );
    light.beam(warm, [x, l - 1.73, a], [x + 4, r - 1.73, b], 0.31);
    if (Math.abs(x) > 54) {
      m.beam(brass, [x, l - 1.72, a], [x, l - 4.72, back - 6], 0.78);
      light.beam(warm, [x, l - 2.17, a], [x, l - 2.75, front - 3], 0.3);
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [front + 4, back - 2]) {
      m.beam(ivory, [s * 87, 0, z], [s * 95, 16, z], 4.6);
      m.beam(ivory, [s * 94, 14, z], [s * 123, canopyHeight(123) - 3, z], 3.7);
      m.beam(ivory, [s * 94, 14, z], [s * 80, canopyHeight(80) - 2, z], 3.2);
      m.beam(ivory, [s * 95, 14, z], [s * 104, canopyHeight(104) - 3, z], 3.2);
    }
    m.box(steel, s * 160, canopyHeight(160) - 2.4, mid, 1, 2.4, 55);
  }
  m.box(dark, 0, 25.9, front + 5.25, 100, 8, 9);
  m.box(brass, 0, 21.8, front + 9.75, 100, 0.44, 0.6);
  // The cutaway fascia faces the apron. Close the gap under the curved crown.
  for (let x = -140; x < 140; x += 4) {
    for (const z of [front - 3, back + 3]) {
      const drop = z === back + 3 ? 5 : 2;
      const l = canopyHeight(x) - drop,
        r = canopyHeight(x + 4) - drop;
      const a: Point = [x, 24, z],
        b: Point = [x + 4, 24, z],
        c: Point = [x + 4, r, z],
        d: Point = [x, l, z];
      if (z === front - 3) m.face(slate, a, b, c, d);
      else m.face(slate, b, a, d, c);
    }
  }
  terminalSpans(m, light, glass);
}

export function portGeometry(fixtures?: FixtureBank) {
  const m = new PortBatch(),
    light = new PortBatch(fixtures),
    glass = new PortBatch();
  if (import.meta.env.DEV) component('heliosGeometry/Passenger terminal', m, light, glass);
  terminal(m, light, glass);
  if (import.meta.env.DEV) component('heliosYard/Shipyard', m, light, glass);
  shipyard(m, light);
  tractors(m, light);
  if (import.meta.env.DEV) component('heliosYard/Control tower', m, light, glass);
  controlTower(m, light);
  gates(m, light, glass, helios);
  return { structure: m.build(true), lighting: light.build(), windows: glass.build() };
}
