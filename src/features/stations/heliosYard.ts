import { helios } from '@/engine/stations/helios';
import type { PortBatch } from './terminalGeometry';

const slate = '#495863';
const orange = '#ea7621',
  steel = '#677788',
  ivory = '#deded2',
  ink = '#1a2836';
const amber = '#ffbe56',
  navy = '#344963';

export function controlTower(m: PortBatch, light: PortBatch) {
  const x = helios.tower,
    z = -49;
  m.drum(slate, x, z, 0.1, 3, 14, 11);
  m.drum(ivory, x, z, 3, 33, 11, 5);
  m.drum(steel, x, z, 33, 43, 5, 12);
  for (let i = 0; i < 8; i++) {
    const a = (2 * Math.PI * i) / 8,
      dx = Math.cos(a),
      dz = Math.sin(a);
    m.beam(ivory, [x + dx * 5, 32, z + dz * 5], [x + dx * 14, 44, z + dz * 14], 1.7);
    m.beam(ink, [x + dx * 14, 44, z + dz * 14], [x + dx * 17, 54, z + dz * 17], 0.9);
  }
  m.drum(ink, x, z, 43, 45, 15);
  light.fixtures?.add({
    id: 'tower',
    at: [x, 45.25, z],
    strip: -15.3,
    paint: amber,
    output: 2,
    range: 21,
  });
  light.drum(amber, x, z, 45, 45.55, 14.4);
  m.drum('#26516a', x, z, 45.55, 54, 14, 17);
  m.drum(ivory, x, z, 54, 56, 19, 17);
  light.drum('#ffba61', x, z, 47, 48.2, 15);
  for (let i = 0; i < 16; i++) {
    const a = (2 * Math.PI * i) / 16,
      dx = Math.cos(a),
      dz = Math.sin(a);
    m.beam(steel, [x + dx * 14.35, 45, z + dz * 14.35], [x + dx * 17.4, 54, z + dz * 17.4], 0.48);
  }
  m.drum(ink, x, z, 56, 57, 9);
  for (const d of [-6, 0, 6]) {
    m.drum(steel, x + d, z, 57, 65 - Math.abs(d) * 0.8, 0.4);
    light.drum('#ff5034', x + d, z, 65 - Math.abs(d) * 0.8, 66 - Math.abs(d) * 0.8, 0.56);
  }
  // Landside promenade with terraced planter beds and blossom crowns.
  for (let i = 0; i < 12; i++) {
    const px = x - 13 - (i % 2) * 18,
      pz = -116 + i * 13;
    m.drum(steel, px, pz, 0.1, 1.3, 5);
    m.drum('#51643f', px, pz, 1.3, 1.9, 4.7);
    m.drum('#67443b', px, pz, 1.8, 6, 0.45);
    const paint = i % 3 ? '#da7392' : '#659e70';
    m.drum(paint, px, pz, 5, 8, 2.1, 5, 7);
    m.drum(paint, px, pz, 8, 11, 5, 2, 7);
  }
}
export function shipyard(m: PortBatch, light: PortBatch) {
  const x = helios.yard;
  m.box(slate, x, 0.46, -50, 106, 0.55, 167);
  m.box(ink, x, 0.81, -81, 93, 0.13, 90);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) m.box(orange, x + side * 35, 0.91, 18 - 10 * i, 0.65, 0.08, 6.6);
    m.box(steel, x + side * 29, 0.89, -57, 0.65, 0.1, 106);
    for (let i = 0; i < 7; i++) {
      const z = -46 - i * 12;
      m.box(ink, x + side * 51.5, 26, z, 1.1, 44, 2.4);
      m.box(orange, x + side * 52, 11, z, 0.55, 13, 1.2);
      light.box('#ffc577', x + side * 52, 32, z, 0.55, 8, 0.95);
    }
    m.box(ink, x + side * 51.3, 50, -85, 1.45, 3.8, 84);
    m.box(orange, x + side * 51.3, 48, -85, 1.2, 1.45, 84);
  }
  m.box(ink, x, 25, -125, 102, 50, 4);
  m.box(steel, x, 52, -85, 102, 6, 84);
  for (let i = -4; i <= 4; i++) {
    m.box(slate, x + i * 11, 55, -85, 1.2, 1.6, 84);
    light.fixtures?.add({
      id: `yard/${i}`,
      at: [x + i * 11, 48.3, -84],
      strip: 37,
      aim: [0, -1, 0],
      paint: '#ffce89',
      range: 59,
      output: 1.65,
      bounds: [
        [x - 46, 0, -124],
        [x + 46, 49, -29],
      ],
    });
    light.box('#ffce89', x + i * 11, 48.8, -84, 1, 0.6, 75);
  }
  for (const s of [-1, 1]) {
    m.box(slate, x + s * 48, 25, -85, 6, 50, 84);
    for (let i = 0; i < 7; i++) {
      const z = -44 - i * 12;
      m.box(steel, x + s * 44, 23, z, 3, 46, 3);
      m.beam(steel, [x + s * 44, 38, z], [x + s * 34, 49, z], 3);
      light.box(amber, x + s * 42.4, 22, z, 0.4, 20, 0.6);
    }
    m.box(ivory, x + s * 48, 23, -42, 2, 46, 2);
    m.beam(ivory, [x + s * 48, 45, -42], [x + s * 39, 54, -42], 2);
  }
  m.box(ivory, x, 54, -42, 79, 2, 2);
  // Freighter on orange maintenance trestles in the open bay.
  for (const s of [-1, 1]) {
    m.box(orange, x + s * 15, 6, -74, 3, 12, 25);
    m.box(steel, x + s * 15, 9, -74, 13, 2, 29);
    m.box('#aabaac', x + s * 17, 16, -75, 16, 12, 20);
    m.box(navy, x + s * 17, 15, -64, 12, 8, 3);
    light.box(amber, x + s * 17, 15, -62.4, 10, 0.64, 0.2);
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const dx = x + side * (12 + j * 3);
      m.box(steel, dx, 7, -59, 0.38, 12, 0.38);
      m.box(orange, dx, 13, -59, 0.16, 2, 0.16);
      m.box(steel, dx, 21, -74, 0.86, 4, 23);
    }
    m.box(orange, x + side * 18, 14, -59, 13, 0.4, 0.4);
    m.box(slate, x + side * 18, 11, -59, 14, 1.4, 4);
    m.box(orange, x + side * 11, 16, -75, 2, 17, 32);
    m.beam(steel, [x + side * 10, 24, -58], [x + side * 3, 26, -76], 2);
  }
  m.box(ivory, x, 17, -74, 23, 15, 32);
  m.box(ink, x, 19, -57.7, 19, 6, 1);
  m.box(orange, x, 13, -57.7, 22, 2, 1);
  for (const d of [-8, -4, 0, 4, 8]) m.box(navy, x + d, 19, -57, 0.42, 6, 0.5);
  // Rail-mounted gantry with a suspended drive unit.
  for (const s of [-1, 1]) {
    for (const z of [-27, -21]) {
      m.box(orange, x + s * 43, 30, z, 3, 60, 2.4);
      m.beam(orange, [x + s * 43, 44, z], [x + s * 29, 58, z], 2.2);
      m.box(ink, x + s * 43, 3, z, 5, 6, 4);
      light.box(amber, x + s * 43, 6, z, 4, 0.65, 3);
    }
    const z = -24 + s * 3;
    for (const y of [58, 64]) m.box(orange, x, y, z, 102, 1.6, 1.5);
    for (let i = 0; i < 17; i++)
      m.beam(
        orange,
        [x - 51 + i * 6, i % 2 ? 58 : 64, z],
        [x - 45 + i * 6, i % 2 ? 64 : 58, z],
        0.86,
      );
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const y = 8 + j * 7;
      m.beam(orange, [x + s * 43, y, -27], [x + s * 43, y + 7, -21], 1);
      m.beam(orange, [x + s * 43, y, -21], [x + s * 43, y + 7, -27], 1);
    }
    m.box(ink, x + s * 43, 60, -24, 5, 4, 9);
    light.box(amber, x + s * 43, 65, -24, 4, 0.65, 6);
  }
  m.box(slate, x + 23, 58, -24, 14, 6, 11);
  for (const s of [-1, 1]) m.box(ink, x + 23 + s * 3, 48, -24, 0.3, 18, 0.3);
  m.drum(steel, x + 23, -24, 31, 42, 6);
  for (const y of [31, 36, 41]) m.drum(ink, x + 23, -24, y, y + 0.7, 6.45);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    m.box(steel, x + 23 + Math.sin(a) * 6, 36, -24 + Math.cos(a) * 6, 0.62, 9, 0.62);
  }
  for (let i = 0; i < 5; i++) {
    const cx = x - 37 + i * 8.15;
    for (let k = 0; k < 2; k++) {
      const y = 2.5 + k * 3.65;
      m.box([navy, '#a24e35', ivory, steel][(i + k) % 4] ?? steel, cx, y, 12, 7.9, 3.55, 13);
      for (let j = -3; j <= 3; j++) m.box(slate, cx + j, y, 18.55, 0.14, 3.55, 0.22);
      m.box(ink, cx, y + 1.68, 12, 8, 0.27, 13.2);
    }
  }
  for (let i = 0; i < 3; i++) {
    const cx = x + 12 + i * 10;
    m.drum(ivory, cx, 16, 0.5, 10, 4.65);
    m.drum(orange, cx, 16, 7, 8, 4.75);
    m.drum(steel, cx, 16, 10, 11, 4.65, 2.6);
  }
}

// Parked tow tractors in the service strips between landing lanes.
export function tractors(m: PortBatch, light: PortBatch) {
  for (const [x, z] of helios.tugs) {
    if (import.meta.env.DEV) {
      m.source(`heliosYard/Service tractor#${x},${z}`);
      light.source(`heliosYard/Service tractor#${x},${z}`);
    }
    m.box(ink, x, 2.13, z, 5, 0.06, 8.4);
    m.box(orange, x, 3.28, z, 4.1, 1.32, 7.8);
    m.box(navy, x, 4.54, z + 1.6, 3.74, 1.36, 3.4);
    m.box(ivory, x, 5.27, z + 1.6, 3.94, 0.26, 3.6);
    m.box(ink, x, 4, z - 1.6, 3, 0.32, 2.7);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) m.box(ink, x + side * 1.94, 2.91, z + end * 2.35, 0.8, 1.61, 1.9);
      light.box('#fff2c8', x + side * 1.4, 3.47, z + 3.94, 0.71, 0.36, 0.15);
      m.box(steel, x + side * 1.73, 4.52, z + 3.28, 0.19, 1.58, 0.22);
      light.box(amber, x + side * 1.61, 5.62, z + 1.9, 0.26, 0.45, 0.26);
    }
  }
}
