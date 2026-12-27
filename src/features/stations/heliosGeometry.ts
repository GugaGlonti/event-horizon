import { canopyHeight, helios } from '@/engine/stations/helios';
import { controlTower, shipyard, tractors } from './heliosYard';
import { gates, type Point, PortBatch } from './terminalGeometry';

const ivory = '#e6e5d9',
  slate = '#354557',
  steel = '#7f99a9',
  dark = '#1c2736';
const brass = '#bd713b',
  warm = '#ffbe64',
  blue = '#538599';
function terminal(m: PortBatch, light: PortBatch, glass: PortBatch) {
  const { front, back, halfWidth: w } = helios;
  const mid = (front + back) / 2;
  m.box(slate, 0, 3.2, mid, 2 * w, 6.4, front - back);
  m.box(dark, 0, 11.5, back + 0.19, 60, 5.6, 0.47);
  m.box('#4c5761', 0, 0.49, -67, 318, 0.2, 34);
  m.box('#8994a1', 0, 6.5, mid, 2 * w, 0.2, front - back);
  m.box(steel, 0, 15, mid, 2 * w + 2, 1.3, front - back + 2);
  m.box(dark, 0, 20, mid, 2 * w, 10, front - back - 7);
  for (const z of [back, front]) {
    const side = z === front ? 1 : -1;
    m.box(slate, 0, 5.7, z, 2 * w + 1, 1.1, 1);
    m.box(ivory, 0, 14.9, z, 2 * w + 2, 1.35, 2);
    light.box(warm, 0, 14.12, z + side * 0.6, 2 * w, 0.2, 0.3);
    for (let x = -w; x < w; x += 5) {
      const gate =
        z === front && helios.padX.some((px) => Math.abs(x + 2.5 - px - helios.gate) < 4);
      if (!gate) {
        glass.pane(blue, x + 2.5, 10.5, z, 5, 7.8, side);
        m.pane(brass, x + 2.5, 7.22, z + 0.16 * side, 5, 0.15, side);
        light.pane(warm, x + 2.5, 7.12, z + 0.17 * side, 5, 0.055, side);
      }
      if (!gate || x % 10 !== 0) m.box(slate, x, 10.5, z, 0.28, 7.9, 0.45);
      m.box(slate, x, 20, z, 0.36, 9.3, 0.52);
      const window = (x / 5 + 32) % 7;
      m.pane(window % 3 === 0 ? '#344858' : '#285271', x + 2.5, 20, z - side * 0.7, 4.9, 8, side);
      light.pane(
        window === 1 ? '#e5833b' : '#ffce87',
        x + 2.5,
        18.3,
        z - side * 0.45,
        4.45,
        4.6,
        side,
      );
      m.pane(dark, x + 1.6, 18.3, z - side * 0.3, 0.13, 4.8, side);
      m.pane(slate, x + 2.5, 17.45, z - side * 0.25, 5, 0.15, side);
      m.box(steel, x, 3, z, 0.5, 6.1, 1);
      m.pane('#36556a', x + 2.5, 3.8, z + side * 0.1, 4.6, 3, side);
      light.pane(warm, x + 2.5, 5.1, z + side * 0.14, 4.55, 0.18, side);
      light.pane(warm, x + 2.5, 23.1, z - side * 0.42, 4.7, 0.3, side);
      m.pane(dark, x + 2.5, 20.2, z, 5, 0.3, side);
      m.box(brass, x + 2.5, 12.4, z, 5, 0.24, 0.31);
    }
  }
  for (const s of [-1, 1]) {
    glass.box(blue, s * w, 10.5, mid, 0.2, 8, front - back);
    m.box(steel, s * w, 20, mid, 0.5, 10, front - back);
    for (let z = back; z <= front; z += 4) m.box(dark, s * w, 10.5, z, 0.4, 8, 0.36);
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
    m.beam('#acb9bb', [x, l + 0.08, a], [x, l - 2.92, back - 6], 0.2);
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
  // Ceiling coffers, floor inlays and a long observation gallery.
  for (let x = -135; x <= 135; x += 9) {
    m.box(dark, x, 14.1, mid, 0.55, 0.72, 43);
    light.box('#ffe2aa', x, 13.7, mid, 0.36, 0.15, 41);
    m.box(slate, x, 6.61, mid, 0.035, 0.01, 43);
  }
  for (const z of [front - 6, back + 6]) {
    m.box(dark, 0, 6.616, z, 279, 0.024, 0.65);
    light.box(warm, 0, 6.633, z, 279, 0.015, 0.1);
  }
}

export function portGeometry() {
  const m = new PortBatch(),
    light = new PortBatch(),
    glass = new PortBatch();
  terminal(m, light, glass);
  shipyard(m, light);
  tractors(m, light);
  controlTower(m, light);
  gates(m, light, glass, helios);
  return { structure: m.build(true), lighting: light.build(), windows: glass.build() };
}
