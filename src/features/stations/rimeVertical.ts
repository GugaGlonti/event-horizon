import {
  bridgeDecks,
  bridgeWindows,
  rimeLiftX as cx,
  rimeLiftZ as cz,
  rimeFlights,
} from '@/engine/characters/rimeLift';
import type { RimeBuilder, RimeMaterial } from './rimeBuilder';

const bronze = 0x9a6239;
const slate = 0x303743;
const tread = 0x654130;
const deck = 0x51525b;
const turn = Math.PI / 2;

// The glass infill is a parallelogram so its vertical ends meet the posts.
function balustrade(b: RimeBuilder, x: number, y: number, z: number, length: number, rise: number) {
  const n = Math.ceil(length / 1.5);
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const px = x - length * u,
      py = y + rise * u;
    b.rod('steel', px, py + 0.53, z, 0.041, 1.14, 8);
    b.rod('brass', px, py + 0.23, z, 0.067, 0.21, 8);
    if (i === n) continue;
    const w = length / n - 0.04;
    const pane = b.box('glass', 0, 0, 0, w, 0.74, 0.028);
    const pos = pane.getAttribute('position');
    for (let j = 0; j < pos.count; j++) pos.setY(j, pos.getY(j) - (pos.getX(j) * rise) / length);
    pane.translate(px - length / (2 * n), py + 0.63 + rise / (2 * n), z);
  }
  for (const [h, r, m] of [
    [0.16, 0.11, 'ivory'],
    [0.24, 0.037, 'brass'],
    [1.04, 0.036, 'rubber'],
    [1.11, 0.055, 'brass'],
  ] as const)
    b.line(m, [x, y + h, z], [x - length, y + rise + h, z], r, 10);
}

function stairs(b: RimeBuilder) {
  for (const { start, rise } of rimeFlights) {
    for (let i = 0; i < 50; i++) {
      const x = start - (i + 0.5) * 0.26,
        y = rise + (i + 1) * 0.12;
      b.box(tread, x, y - 0.07, -81, 0.26, 0.14, 4.92);
      b.box(0x392730, x + 0.094, y - 0.034, -81, 0.086, 0.068, 4.81);
      // Graduated reflector, lens, hot filament. Leave a dark reveal below each glow.
      b.box(0xb6490e, x + 0.139, y - 0.045, -81, 0.01, 0.085, 4.68);
      b.box('window', x + 0.145, y - 0.041, -81, 0.008, 0.057, 4.64);
      b.box('amber', x + 0.151, y - 0.039, -81, 0.006, 0.027, 4.58);
      b.box('brass', x + 0.114, y - 0.004, -81, 0.053, 0.015, 4.81);
      b.box(slate, x - 0.047, y - 0.006, -81, 0.145, 0.014, 4.64);
      if (i % 5 === 0) {
        const h = y + 0.22;
        b.box('ivory', x - 0.52, y * 0.5 - 0.07, -81, 1.3, Math.max(0.02, y - 0.14), 5.04);
        b.box(0xb89875, x - 0.52, h * 0.5, -78.469, 1.26, h - 0.094, 0.04);
        b.box(i % 15 === 0 ? 'steel' : 0xd2b694, x - 0.52, h * 0.5, -78.44, 1.2, h - 0.17, 0.04);
        if (h > 1) {
          b.box(slate, x - 0.52, 0.39, -78.405, 1.21, 0.56, 0.052);
          for (let j = 0; j < 4; j++)
            b.box('steel', x - 0.52, 0.229 + j * 0.1, -78.37, 0.96, 0.045, 0.035);
        }
        if (h > 2.5 && i % 15 === 0) {
          b.box('brass', x - 0.52, 1.85, -78.379, 0.54, 1.29, 0.103, 0.05);
          b.box('petrol', x - 0.52, 1.85, -78.312, 0.44, 1.2, 0.047, 0.022);
          b.box('window', x - 0.52, 1.85, -78.274, 0.25, 1.02, 0.04, 0.019);
          b.box('white', x - 0.52, 1.85, -78.245, 0.124, 0.898, 0.027);
        }
        for (let j = 3; j < h - 1; j += 2) {
          b.box('brass', x - 0.52, j, -78.411, 1.2, 0.048, 0.036);
          for (const d of [-1, 1])
            b.box(slate, x - 0.52 + d * 0.45, j - 0.105, -78.409, 0.119, 0.034, 0.028);
        }
        b.box('brass', x - 0.52, h - 0.15, -78.409, 1.08, 0.04, 0.034);
      }
    }
    for (const z of [-83.45, -78.55]) {
      balustrade(b, start, rise + 0.048, z, 13, 6);
      b.box('brass', 0, 0, 0, Math.hypot(13, 6), 0.21, 0.28)
        .rotateZ(-Math.atan2(6, 13))
        .translate(start - 6.5, rise + 2.84, z);
      b.box('amber', 0, 0, 0, Math.hypot(13, 6), 0.045, 0.291)
        .rotateZ(-Math.atan2(6, 13))
        .translate(start - 6.5, rise + 2.84, z);
      b.box('ivory', 0, 0, 0, Math.hypot(13, 6), 0.42, 0.24)
        .rotateZ(-Math.atan2(6, 13))
        .translate(start - 6.5, rise + 3.06, z);
    }
  }
  for (const z of [-83.45, -78.55]) balustrade(b, -61, 6.048, z, 4, 0);
  b.box('petrol', -63, 2.95, -81, 4, 5.9, 5);
  b.box(deck, -63, 5.95, -81, 4, 0.1, 5);
  b.box('brass', -63, 5.74, -78.475, 4, 0.067, 0.07);
  b.box('brass', -63, 2.8, -78.42, 3.8, 0.89, 0.16, 0.07);
  b.box('petrol', -63, 2.8, -78.32, 3.73, 0.79, 0.09, 0.04);
  b.text('LIFT   02   →', -63, 2.8, -78.263, 3.07, 0.4);
  // A projecting double-sided blade on the first newel reads from the long aisle.
  b.box('steel', -48.18, 2.1, -78.56, 0.158, 4.2, 0.17);
  b.box('brass', -48.18, 3.54, -78.97, 0.176, 1.33, 1.26, 0.084);
  for (const s of [-1, 1]) {
    b.box('petrol', -48.18 + s * 0.097, 3.54, -78.97, 0.039, 1.24, 1.17, 0.019);
    b.text(s > 0 ? '↗' : '↖', -48.18 + s * 0.127, 3.782, -78.97, 0.734, 0.567, s * turn);
    b.text('LIFT', -48.18 + s * 0.127, 3.258, -78.97, 0.819, 0.329, s * turn);
  }
  // A continuous guide on the clear side of the stairs leads to the lift.
  for (const z of [-86.98, -84.02]) {
    b.box(slate, -60, 0.013, z, 27.7, 0.023, 0.174);
    b.box('cyan', -60, 0.03, z, 27.63, 0.02, 0.046);
  }
  for (const z of [-83.44, -78.56]) {
    b.box('steel', -48, 0.62, z, 0.33, 1.24, 0.32, 0.067);
    b.box('brass', -48, 1.17, z, 0.36, 0.15, 0.349, 0.04);
    b.box('amber', -47.82, 0.645, z, 0.043, 0.674, 0.148, 0.019);
  }
}

function landing(b: RimeBuilder) {
  b.box('petrol', -84, 5.85, -81.75, 12, 11.7, 11.5);
  // Cast pilaster masks the deep corner where the landing meets the stair stringer.
  for (let i = 0; i < 6; i++)
    b.box('ivory', -77.984, 0.979 + i * 1.953, -77.27, 0.151, 1.924, 2.37, 0.064);
  for (const s of [-1, 1]) {
    b.box('brass', -77.887, 5.81, -77.27 + s * 1.106, 0.084, 11.56, 0.104);
    b.box('amber', -77.827, 4.98, -77.27 + s * 1.106, 0.034, 8.15, 0.048);
  }
  b.box('brass', -77.878, 6.2, -77.27, 0.143, 5.93, 1.84, 0.069);
  b.box('petrol', -77.791, 6.2, -77.27, 0.066, 5.8, 1.69, 0.03);
  b.text('02', -77.746, 7.99, -77.27, 1.39, 0.811, turn);
  b.text('RELAY', -77.746, 7.196, -77.27, 1.35, 0.336, turn);
  for (let i = 0; i < 3; i++)
    for (const d of [-1, 1])
      b.line(
        'amber',
        [-77.74, 4.55 + i * 0.72, -77.27 + d * 0.499],
        [-77.74, 5 + i * 0.72, -77.27],
        0.058,
      );
  b.box(slate, -77.875, 1.34, -77.27, 0.158, 2.45, 1.83, 0.07);
  for (let i = 0; i < 11; i++) b.box('steel', -77.77, 0.371 + 0.18 * i, -77.27, 0.106, 0.086, 1.61);
  for (const s of [-1, 1]) b.box('brass', -77.706, 1.32, -77.27 + s * 0.796, 0.049, 2.1, 0.059);
  b.box('ivory', -84, 11.56, -81.75, 12, 0.84, 11.53, 0.1);
  b.box('rubber', -84, 11.988, -81.75, 12, 0.024, 11.5);
  for (let i = 0; i < 8; i++) {
    b.box(deck, -78.75 - 1.5 * i, 11.993, -81.75, 1.484, 0.022, 11.44);
    b.box('ivory', -78.75 - 1.5 * i, 5.56, -75.99, 1.49, 11.09, 0.065);
    b.box('brass', -78.75 - 1.5 * i, 10.93, -75.94, 1.32, 0.08, 0.048);
  }
  b.box('amber', -84, 11.19, -75.956, 11.85, 0.087, 0.11);
  for (const z of [-76.07, -87.43]) balustrade(b, -78, 12, z, 12, 0);
  b.box('glass', -78, 12.58, -77.25, 0.04, 1.02, 2.45);
  b.line('brass', [-78, 13.11, -78.55], [-78, 13.11, -76.07], 0.055);
  b.line('brass', [-78, 13.11, -83.5], [-78.8, 13.11, -83.5], 0.055);
  b.rod('steel', -78.8, 12.55, -83.5, 0.06, 1.11);
  for (const z of [-79.47, -82.53]) b.box('cyan', -84, 12.012, z, 12, 0.012, 0.05);
}

export function rimeShaft(b: RimeBuilder, labels = true) {
  for (const s of [-1, 1]) {
    const x = cx + s * 2,
      dock = s > 0 ? 0 : 12;
    const z = cz + s * 2.05;
    b.box('glass', cx, 8, z, 4, 16, 0.061);
    for (const y of [5.89, 11.93, 15.77]) {
      b.box(slate, cx, y, z, 4.14, 0.278, 0.183);
      b.box('amber', cx, y, z, 3.83, 0.099, 0.201);
      b.box(slate, x + s * 0.06, y, cz, 0.181, 0.278, 4.14);
      b.box('window', x + s * 0.06, y, cz, 0.193, 0.103, 3.88);
    }
    b.box('glass', x, s > 0 ? 9.476 : 6, cz, 0.067, s > 0 ? 13.04 : 12, 4);
    for (const side of [-1, 1]) {
      const post = cz + side * 2.08;
      b.box(slate, x, 8, post, 0.285, 16, 0.28, 0.045);
      b.box('steel', x + s * 0.143, 8, post, 0.037, 15.91, 0.132);
      b.box('brass', x + s * 0.149, dock + 1.51, post, 0.05, 3.02, 0.224);
      b.box('amber', x + s * 0.186, dock + 1.48, post, 0.032, 2.64, 0.071);
      b.box(slate, x, s > 0 ? 9.565 : 6, cz + side * 1.02, 0.084, s > 0 ? 12.87 : 12, 0.078);
      b.box('steel', cx + side * 1.12, 8, z, 0.093, 16, 0.084);
      b.line('brass', [cx + side * 1.39, 0, z], [cx + side * 1.39, 16, z], 0.024);
    }
    for (let i = 0; i <= 8; i++) {
      b.box(slate, cx, i * 2, z, 4, 0.094, 0.1);
      if ((s > 0 && i >= 2) || (s < 0 && i <= 6)) b.box(slate, x, i * 2, cz, 0.096, 0.097, 4);
    }
    b.box('steel', x + s * 0.07, dock + 3.28, cz, 0.245, 0.923, 4.18, 0.057);
    b.box('brass', x + s * 0.211, dock + 3.28, cz, 0.06, 0.794, 3.88, 0.027);
    b.box('petrol', x + s * 0.246, dock + 3.28, cz, 0.045, 0.704, 3.79, 0.019);
    if (labels)
      b.text(
        s > 0 ? '↑   RELAY LIFT   02' : '↓   ARRIVALS   01',
        x + s * 0.275,
        dock + 3.28,
        cz,
        3.31,
        0.41,
        s * turn,
      );
    b.box('amber', x + s * 0.19, dock + 2.803, cz, 0.081, 0.052, 3.5);
    b.box('brass', x + s * 0.135, dock - 0.01, cz, 0.39, 0.036, 3.65);
    b.box('rubber', x + s * 0.22, dock + 0.012, cz, 0.156, 0.016, 3.53);
    for (let i = -6; i <= 6; i++)
      b.box('amber', x + s * 0.22, dock + 0.022, cz + i * 0.269, 0.119, 0.012, 0.167);
  }
  b.box(slate, cx, 16, cz, 4.34, 0.32, 4.31, 0.083);
}

export function rimeCar(b: RimeBuilder) {
  b.source('rimeVertical/Cabin');
  b.box('brass', cx, -0.096, cz, 3.84, 0.19, 3.81, 0.06);
  b.box('petrol', cx, 0, cz, 3.71, 0.012, 3.58);
  b.box('ivory', cx, 3.11, cz, 3.84, 0.2, 3.83, 0.061);
  b.box('petrol', cx, 3.008, cz, 3.66, 0.08, 3.58);
  for (const side of [-1, 1]) {
    const z = cz + side * 1.86;
    b.box('glass', cx, 1.5, z, 3.84, 3, 0.041);
    for (const x of [cx - 1.86, cx + 1.86]) {
      b.box('brass', x, 1.5, z, 0.072, 3, 0.107);
      b.box('white', x, 1.56, z - side * 0.06, 0.037, 2.46, 0.019);
      b.box('brass', x, 1.003, z - side * 0.06, 0.048, 0.045, 0.123);
    }
    b.line(
      'brass',
      [cx - 1.86, 1.003, z - side * 0.111],
      [cx + 1.86, 1.003, z - side * 0.111],
      0.041,
      12,
    );
    for (const y of [0.12, 2.93]) {
      b.box('steel', cx, y, z, 3.84, 0.241, 0.124);
      b.box('amber', cx, y, z, 3.77, 0.102, 0.136);
    }
    b.box('white', cx, 2.949, cz + side * 1.25, 2.85, 0.057, 0.154);
    b.box('amber', cx, 0.012, cz + side * 1.51, 3.54, 0.02, 0.062);
    b.box('amber', cx + side * 1.77, 0.012, cz, 0.066, 0.02, 3.08);
  }
}

// Gate instances are translated by their world-clock stroke in the scene.
export function rimeGate(b: RimeBuilder) {
  b.source('rimeVertical/Gate');
  b.box('glass', 0, 1.4, 0, 0.042, 2.74, 3.7);
  for (const y of [0.114, 1.12, 2.72]) b.box(slate, 0, y, 0, 0.095, 0.152, 3.73);
  for (const z of [-1.76, 0, 1.76]) b.box('steel', 0, 1.4, z, 0.087, 2.79, 0.084);
  b.box('amber', 0, 0.12, 0, 0.106, 0.064, 3.62);
  for (let i = -6; i <= 6; i++) b.box('brass', 0, 1.119, i * 0.27, 0.115, 0.109, 0.138);
}

function bridge(b: RimeBuilder) {
  for (const { x, z, width, depth } of bridgeDecks) {
    b.box('steel', x, 11.631, z, width, 0.717, depth);
    b.box('orange', x, 16.168, z, width, 0.61, depth);
    b.box('snow', x, 16.529, z, width, 0.221, depth);
    if (b.far) continue;
    const spine = width === 5;
    const n = Math.ceil((spine ? depth : width) / 1.62);
    const dx = spine ? 0 : width / n;
    const dz = spine ? depth / n : 0;
    for (let i = 0; i < n; i++) {
      const offset = i + 0.5 - n / 2;
      const u = x + offset * dx,
        v = z + offset * dz;
      b.box(deck, u, 11.996, v, (dx || width) - 0.019, 0.014, (dz || depth) - 0.019);
      b.box('quilt', u, 15.829, v, (dx || width) - 0.026, 0.068, (dz || depth) - 0.026);
      if (i % 2 === 0)
        b.box('ivory', u, 15.746, v, spine ? 3.93 : 0.201, 0.137, spine ? 0.201 : 3.93);
    }
    b.box('steel', x, 15.775, z, spine ? 0.66 : width, 0.161, spine ? depth : 0.66);
  }
  for (const { x, z, side: s, length, alongZ } of bridgeWindows) {
    // Along a wall, positive inset always points inside the enclosed walk.
    const point = (u: number, y: number, inset: number): [number, number, number] =>
      alongZ ? [x - s * inset, y, z + u] : [x + u, y, z - s * inset];
    const panel = (
      m: RimeMaterial,
      u: number,
      y: number,
      inset: number,
      w: number,
      h: number,
      d: number,
      bevel = 0,
    ) => b.box(m, ...point(u, y, inset), alongZ ? d : w, h, alongZ ? w : d, bevel);
    panel('orange', 0, 16.142, 0, length + 0.34, 0.62, 0.56, 0.091);
    panel('snow', 0, 16.529, -0.11, length + 0.176, 0.216, 0.224, 0.059);
    panel('ivory', 0, 11.714, 0, length, 0.48, 0.72, 0.08);
    panel('amber', 0, 11.646, -0.37, length, 0.077, 0.032);
    panel('steel', 0, 15.92, 0, length, 0.32, 0.49);
    panel(b.far ? 'window' : 'glass', 0, 13.89, 0, length, 3.8, 0.044);
    panel('steel', 0, 12.266, 0, length, 0.577, 0.33);
    panel('steel', 0, 15.105, 0, length, 0.12, 0.17);
    const n = Math.ceil(length / 3.3),
      w = length / n;
    for (let i = 0; i <= n; i++) {
      const u = -length / 2 + i * w;
      panel('steel', u, 13.9, 0, 0.212, 4.7, 0.45);
      if (b.far) continue;
      panel('ivory', u, 13.86, 0.14, 0.16, 3.89, 0.145);
      b.line('ivory', point(u, 15.21, 0.14), point(u, 15.78, 0.79), 0.112);
      panel('brass', u, 13, 0.23, 0.094, 0.108, 0.223);
      if (i === n) continue;
      const centre = u + w / 2;
      panel(slate, centre, 13.93, 0, 0.052, 3.92, 0.109);
      panel(bronze, centre, 15.71, 0.94, w * 0.79, 0.194, 0.298, 0.05);
      panel('amber', centre, 15.609, 0.94, w * 0.71, 0.028, 0.167);
      panel('brass', centre, 12.351, 0.18, w * 0.86, 0.176, 0.04);
      panel('amber', centre, 12.351, 0.209, w * 0.83, 0.094, 0.03);
    }
    if (!b.far)
      b.line('brass', point(-length / 2, 13.02, 0.327), point(length / 2, 13.02, 0.327), 0.041);
  }
  if (b.far) return;
  // Continue both inlaid guidance strips through each corner.
  for (const s of [-1, 1]) {
    const x = -98 + s * 1.53;
    b.box('cyan', (-90 + x) / 2, 12.012, -81 + s * 1.53, -90 - x, 0.016, 0.047);
    b.box('cyan', x, 12.012, -62 + s * 1.53, 0.047, 0.016, 38);
    b.box('cyan', (-102 + x) / 2, 12.012, -43 + s * 1.53, 102 + x, 0.016, 0.047);
    const target = s > 0 ? -81 : -43;
    b.box('brass', -98, 15.14, target, 4.24, 0.81, 0.26, 0.084);
    b.box('petrol', -98, 15.14, target + s * 0.134, 4.13, 0.713, 0.074, 0.034);
    b.text(
      s > 0 ? 'ARRIVALS   →' : 'NIGHT RELAY   →',
      -98,
      15.14,
      target + s * 0.18,
      3.49,
      0.409,
      s > 0 ? 0 : Math.PI,
    );
    for (const d of [-1, 1]) b.rod(slate, -98 + d * 1.48, 15.64, target, 0.06, 0.32);
  }
  for (const s of [-1, 1]) {
    const u = s > 0 ? -90.53 : -101.53;
    const z = s > 0 ? -81 : -43;
    b.box('brass', u, 15.178, z, 0.26, 0.81, 4.24, 0.084);
    b.box('petrol', u + s * 0.134, 15.178, z, 0.074, 0.713, 4.13, 0.034);
    b.text(
      s > 0 ? 'N I G H T   R E L A Y' : 'A R R I V A L S',
      u + s * 0.18,
      15.178,
      z,
      3.49,
      0.409,
      s * turn,
    );
    for (const d of [-1, 1]) b.rod(slate, u, 15.64, z + d * 1.48, 0.06, 0.32);
  }
}

export function rimeVertical(b: RimeBuilder) {
  if (import.meta.env.DEV) b.source('rimeVertical/Skybridge');
  bridge(b);
  if (b.far) return;
  if (import.meta.env.DEV) b.source('rimeVertical/Stairs');
  stairs(b);
  if (import.meta.env.DEV) b.source('rimeVertical/Landing');
  landing(b);
  if (import.meta.env.DEV) b.source('rimeVertical/Lift shaft');
  rimeShaft(b);
}
