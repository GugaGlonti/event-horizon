import type { FixtureBank } from '@/engine/rendering/fixtureLighting';
import { haven } from '@/engine/stations/haven';
import { serviceAisle } from '@/engine/stations/portServices';
import { serviceArcades } from './havenArcade';
import { havenFrontage, havenMargin } from './havenTideglass';

export { havenSpan } from './havenTideglass';

import { conservatory, terrace } from './havenGarden';
import { serviceYard } from './havenYard';
import { component, gates, PortBatch } from './terminalGeometry';

const ivory = '#f3ecda',
  teal = '#104849',
  slate = '#243d47',
  copper = '#af6e39',
  gold = '#ffbe68',
  jade = '#67ffdf',
  ink = '#15282f',
  grey = '#9ea7a4';

function atrium(m: PortBatch, light: PortBatch, glass: PortBatch) {
  const { front, back, halfWidth: w } = haven;
  const mid = (front + back) / 2;
  m.box(slate, 0, 3.2, mid, 2 * w, 6.4, front - back);
  m.box('#a6b0ad', 0, 6.5, mid, 2 * w, 0.2, front - back - 2 * havenMargin);
  m.box(teal, 0, 11.5, back + 0.19, 60, 5.6, 0.47);
  for (const s of [-1, 1]) {
    m.box(teal, s * w, 18, mid, 0.5, 14, front - back);
    for (const edge of [front, back]) {
      const inner = serviceAisle + (edge === front ? 4 : -4);
      m.box(teal, s * w, 8, (edge + inner) * 0.5, 0.5, 6, Math.abs(edge - inner));
    }
    m.box(ivory, s * (w - 1), 14, mid, 2, 1.1, front - back);
    light.box(gold, s * (w - 2), 13.5, mid, 0.14, 0.18, front - back);
  }
  for (const z of [front, back]) {
    const side = z === front ? 1 : -1;
    m.box(ivory, 0, 6.06, z, 2 * w, 1.06, 2.4);
    havenFrontage(m, light, glass, z);
    if (import.meta.env.DEV) component('havenGeometry/Atrium', m, light, glass);
    // Keep the centre of the roof open above the public garden.
    m.box('#d0c1a8', 0, 14.67, z - side * 3, 2 * w, 0.62, 6.5);
    m.box(ivory, 0, 24, z - side * 2, 2 * w, 3.95, 10);
    if (side === 1)
      for (let i = 0; i < 42; i++) {
        const x = -82 + i * 4;
        light.pane(i % 5 === 3 ? '#be6a2c' : '#ffae55', x, 3.52, z + 0.05, 3.7, 4.32);
        m.box(teal, x, 4.4, z + 0.18, 3.96, 0.14, 0.21);
        m.box(teal, x - 2, 3, z + 0.27, 0.31, 5, 0.65);
      }
    for (let x = -80; x <= 80; x += 8) {
      m.box(copper, x, 13.89, z - side * 3.3, 0.32, 0.53, 5.9);
      light.box('#ffe2a1', x, 13.59, z - side * 3.3, 0.18, 0.12, 5.9);
      if (side === 1) m.box(teal, x, 6.607, mid, 0.04, 0.01, front - back);
    }
    m.box(teal, 0, 6.61, z - side * 6, 2 * w, 0.02, 0.5);
    light.box(gold, 0, 6.63, z - side * 6, 2 * w, 0.016, 0.075);
  }
  // The deep fascia shades the glass and keeps the sign clear from above.
  m.box(teal, 0, 23.28, front + 4, 169, 5.68, 8.2);
  m.box(ivory, 0, 26.24, front + 4, 169, 0.43, 8.5);
  light.box(gold, 0, 20.44, front + 8.13, 169, 0.18, 0.23);
  for (const side of [-1, 1]) {
    m.drum(ivory, side * 68, -78, 25.55, 26.4, 12);
    m.drum(teal, side * 68, -78, 21, 25.55, 11.86);
    m.drum(copper, side * 68, -78, 20.7, 21, 11.65);
    light.drum(gold, side * 68, -78, 21, 21.22, 11.98);
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * i) / 12;
      m.beam(
        '#c88b55',
        [side * 68, 20.55, -78],
        [side * 68 + 11.7 * Math.cos(angle), 20.55, -78 + 11.7 * Math.sin(angle)],
        0.39,
      );
    }
  }
  for (let i = 0; i < 15; i++) {
    const x = -70 + i * 10;
    m.box('#7e6955', x, 6.611, mid, 0.055, 0.013, front - back);
    light.box('#ffeeae', x, 14.27, mid - 15, 0.4, 0.14, 13);
  }
}

// Hollow the signed pavilions at the terminal datum. The service arcade
// occupies the 42 m nearest the garden, with its own continuous floor.
function pavilion(m: PortBatch, paint: string, s: number) {
  const x = s < 0 ? haven.clinic : haven.supply;
  m.box(paint, x, 3.1, -99, 62, 6.2, 54);
  m.box(paint, x, 11.55, -99, 62, 0.9, 54);
  m.box(paint, x, 8.65, -81, 62, 4.9, 18);
  m.box(paint, x, 8.65, -119, 62, 4.9, 14);
  m.box(paint, s * 136, 8.65, -101, 20, 4.9, 22);
  m.box(slate, s * 105, 6.4, -101, 42, 0.4, 22);
}
function clinic(m: PortBatch, light: PortBatch, glass: PortBatch) {
  const x = haven.clinic;

  // Continuous rounded outer corner with a ribbon of teal glazing.
  for (const [paint, low, top, r] of [
    [ivory, 0.4, 12, 10],
    [teal, 12, 22, 9.95],
    [ivory, 22, 26, 10.4],
  ] as const) {
    m.drum(paint, x - 21, -72, low, top, r, r, 32);
    m.box(paint, x + 5, (low + top) / 2, -72, 52, top - low, 2 * r);
    if (low === 0.4) pavilion(m, paint, -1);
    else m.box(paint, x, (low + top) / 2, -99, 62, top - low, 54);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 0.5;
    m.box('#89a29e', x - 21 - Math.cos(a) * 10, 17, -72 + Math.sin(a) * 10, 0.28, 10, 0.26);
  }
  m.box(ink, x, 5.4, -61.84, 42, 10, 0.5);
  for (let i = -4; i <= 4; i++) {
    m.box(teal, x + i * 4.5, 5.7, -61.41, 0.4, 10.5, 0.37);
    light.pane('#ffc67e', x + i * 4.5 + 2, 5.5, -61.55, 3.9, 9.95);
    glass.pane('#578583', x + i * 4.5 + 2, 5.5, -61.16, 4, 9.95);
  }
  m.box(ivory, x, 11.3, -57, 46, 2.8, 10);
  light.box(gold, x, 10, -51.9, 45, 0.18, 0.25);
  for (const side of [-1, 1]) {
    m.beam(ivory, [x + side * 24, 0, -58], [x + side * 20, 11, -58], 1.6, 3);
    light.box(gold, x + side * 12, 9.79, -56, 12, 0.23, 0.5);
  }
  light.box(jade, x - 14, 17.7, -61.5, 7.5, 2.45, 0.6);
  light.box(jade, x - 14, 17.7, -61.52, 2.45, 7.5, 0.55);
  light.box(gold, x, 21.96, -61.92, 42, 0.14, 0.4);
}

function dispatch(m: PortBatch, light: PortBatch) {
  const x = haven.supply;
  pavilion(m, ink, 1);
  m.box(ink, x, 16, -94, 62, 8, 64);
  m.box(ink, x, 6, -67, 62, 12, 10);
  for (let i = -1; i <= 1; i++) {
    const bx = x + i * 19;
    m.box('#4c5b62', bx, 6.8, -61.5, 17.9, 12, 0.5);
    light.box('#ffc470', bx, 13.1, -51.87, 16.75, 0.41, 0.32);
    for (const s of [-1, 1]) {
      m.box(teal, bx + s * 8.46, 7, -53.8, 0.46, 13, 1.36);
      light.box('#ffb655', bx + s * 8.46, 8.9, -53, 0.22, 6, 0.24);
    }
    for (let j = 0; j < 10; j++) m.box('#303e43', bx, 1.3 + j * 1.14, -61.15, 17.7, 0.12, 0.34);
    m.box(grey, bx - 9.5, 7, -58, 1.7, 13, 9);
    light.box(gold, bx, 12.7, -57, 15, 0.39, 0.45);
    for (const s of [-1, 1]) {
      m.box('#f5a244', bx + s * 8.6, 2.6, -53.8, 0.58, 4.2, 0.65);
      m.box(slate, bx + s * 8.6, 3.36, -53.8, 0.62, 0.86, 0.7);
    }
  }
  m.box(teal, x, 17, -89, 61.8, 8, 74);
  m.box(copper, x, 13.29, -51.96, 61, 0.38, 0.21);
  m.box(ivory, x, 21.45, -89, 63, 1.56, 75);
  for (const side of [-1, 1]) {
    m.box(ivory, x + 30 * side, 10.5, -56, 2.26, 21, 9);
    m.box(copper, x + 28.75 * side, 10, -53, 1.4, 20, 3);
  }
  m.box(ivory, x, 23.8, -83, 18, 4, 16);
  m.drum(teal, x, -83, 25, 27, 10, 12, 10);
  m.drum('#397981', x, -83, 27, 35, 12, 14, 10);
  light.drum('#ffba61', x, -83, 28, 29.3, 12.6, 12.88, 10);
  m.drum(ivory, x, -83, 35, 37, 14.5, 13, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    m.beam(
      slate,
      [x + 12 * Math.cos(a), 27, -83 + 12 * Math.sin(a)],
      [x + 14 * Math.cos(a), 35, -83 + 14 * Math.sin(a)],
      0.61,
    );
  }
  for (const i of [-1, 0, 1]) {
    m.drum(grey, x + i * 6, -83, 37, 44 - Math.abs(i) * 2, 0.36);
    light.drum('#ff694f', x + i * 6, -83, 44 - Math.abs(i) * 2, 44.65 - Math.abs(i) * 2, 0.49);
  }
  m.drum(ivory, x + 6, -79, 37, 39, 2.5);
  m.drum(ivory, x + 6, -79, 39, 40.5, 2.5, 1.3);
}

export function havenGeometry(fixtures?: FixtureBank) {
  const m = new PortBatch(),
    light = new PortBatch(fixtures),
    glass = new PortBatch();
  if (import.meta.env.DEV) component('havenGeometry/Apron', m, light, glass);
  m.box('#636f70', 0, 0.39, -66, 333, 0.31, 32);
  for (const side of [-1, 1]) m.box('#636f70', side * 138.25, 0.39, 0, 56.5, 0.31, 100);
  gates(m, light, glass, haven);
  if (import.meta.env.DEV) component('havenGeometry/Atrium', m, light, glass);
  atrium(m, light, glass);
  if (import.meta.env.DEV) component('havenGarden/Conservatory', m, light, glass);
  conservatory(m, light, glass);
  if (import.meta.env.DEV) component('havenGeometry/Clinic', m, light, glass);
  clinic(m, light, glass);
  if (import.meta.env.DEV) component('havenGeometry/Dispatch', m, light, glass);
  dispatch(m, light);
  serviceArcades(m, light);
  if (import.meta.env.DEV) component('havenGarden/Terrace', m, light, glass);
  terrace(m, light);
  if (import.meta.env.DEV) component('havenYard/Service yard', m, light, glass);
  serviceYard(m, light);
  return { structure: m.build(true), lighting: light.build(), windows: glass.build() };
}
