import { ExtrudeGeometry, LatheGeometry, Quaternion, Shape, Vector2, Vector3 } from 'three';
import { rime } from '@/engine/stations/rime';
import type { RimeBuilder, RimeMaterial } from './rimeBuilder';
import { signCanvas } from './signCanvas';

type Point = [number, number, number];
const dark = 0x263344;
const graphite = 0x48576c;
const alloy = 0x909db2;
const copper = 0xa24b24;
const westRib = rime.padX[0] + rime.gate - 1;

// A bent pressure shell with a constant gauge. The two jambs end at the slab,
// leaving the opening clear all the way down to its walking surface.
function shell(
  b: RimeBuilder,
  paint: RimeMaterial,
  x: number,
  z: number,
  width: number,
  height: number,
  radius: number,
  gauge: number,
  depth: number,
  bottom = -4.5,
  crosswise = false,
  bevel = 0,
) {
  const shape = new Shape();
  const half = width / 2;
  const cx = half - radius,
    shoulder = height - radius;
  const inner = radius - gauge,
    turn = Math.PI / 2;
  const cut = Math.asin(Math.max(0, bottom - shoulder) / inner);
  if (!cut) {
    shape.moveTo(-half, bottom);
    shape.lineTo(-half, shoulder);
  }
  shape.absarc(-cx, shoulder, radius, Math.PI - cut, turn, true);
  shape.absarc(cx, shoulder, radius, turn, cut, true);
  if (!cut) {
    shape.lineTo(half, bottom);
    shape.lineTo(half - gauge, bottom);
  }
  shape.absarc(cx, shoulder, inner, cut, turn, false);
  shape.absarc(-cx, shoulder, inner, turn, Math.PI - cut, false);
  if (!cut) shape.lineTo(-half + gauge, bottom);
  shape.closePath();
  const skin = new ExtrudeGeometry(shape, {
    depth,
    curveSegments: b.far ? 2 : 6,
    bevelEnabled: bevel > 0 && !b.far,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  }).translate(0, 0, -depth / 2);
  if (crosswise) {
    skin.rotateY(turn);
    // Inclined feet carry the load outboard of the glazed face. Shearing the
    // complete section keeps the gaskets, aluminium and snow caps registered.
    const lean = x === westRib ? 0.038 : -Math.sign(x) * Math.min(0.39, Math.abs(x) * 0.008);
    const positions = skin.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const y = Math.max(positions.getY(i), 0);
      positions.setX(i, positions.getX(i) + lean * y);
    }
    skin.computeVertexNormals();
  }
  b.add(paint, skin.translate(x, 0, z));
}

// Bake soft reflections into the existing sign atlas. A light horizontal
// streak follows the inner luminaires while preserving views through the panes.
function reflection(count: number) {
  const panel = signCanvas();
  panel.width = count * 48;
  panel.height = 112;
  const c = panel.getContext('2d');
  if (!c) throw new Error('Unable to paint terminal glazing');
  const wash = c.createLinearGradient(0, 0, 0, 112);
  wash.addColorStop(0, '#ffb460cf');
  wash.addColorStop(0.13, '#ff9137a4');
  wash.addColorStop(0.27, '#ffaf574b');
  wash.addColorStop(0.44, '#ffa63375');
  wash.addColorStop(0.59, '#ffb7479d');
  wash.addColorStop(0.84, '#ffb34466');
  wash.addColorStop(1, '#ffdd9789');
  c.fillStyle = wash;
  c.fillRect(0, 0, panel.width, 112);
  for (let i = 0; i < count; i++) {
    const x = i * 48;
    const glow = c.createRadialGradient(x + 19, 48, 1, x + 19, 48, 56);
    glow.addColorStop(0, '#ffb03dc4');
    glow.addColorStop(1, '#ff7b1300');
    c.fillStyle = glow;
    c.fillRect(x - 35, 0, 112, 112);
    c.fillStyle = '#fff0bb';
    c.shadowBlur = 10;
    c.shadowColor = '#ffae1b';
    if (i % 3 !== 0) c.fillRect(x + 6, 18, 35, 3.8);
    c.fillRect(x + 5, 84, 38, 2.4);
    c.fillRect(x + 2, 0, 1.6, 112);
    c.fillStyle = '#57240072';
    c.shadowBlur = 0;
    for (let k = 0; k < 4; k++) {
      const height = 10 + 8 * Math.sin(i + k * 3.59);
      c.fillRect(x + 12 * k, 82 - height, 10, height);
    }
    c.fillRect(x, 57, 48, 2.6);
  }
  return panel;
}
function terminal(b: RimeBuilder) {
  const { front, back, halfWidth: w, gate, padX } = rime;
  const mid = (front + back) / 2;
  const depth = front - back;
  const west = padX[0] + gate,
    east = padX[1] + gate;
  // Only the two gallery mouths interrupt the panoramic curtain wall.
  for (const [left, right] of [
    [-80, west - 3],
    [west + 3, east - 3],
    [east + 3, 80],
  ] as const) {
    const len = right - left;
    const x = (left + right) / 2;
    b.box(dark, x, -1.96, front, len, 5.08, 0.56);
    b.box('steel', x, 0.49, front + 0.15, len, 0.22, 0.68);
    b.box(b.far ? 'window' : 'glass', x, 4.65, front, len, 8.1, 0.065);
    if (b.far) continue;
    b.box('brass', x, 0.7, front, len, 0.14, 0.35);
    b.box(dark, x, 6.65, front, len, 0.13, 0.26);
    b.box('amber', x, 8.45, front, len, 0.13, 0.42);
    const count = Math.ceil(len / 3.8);
    b.panel(reflection(count), x, 4.65, front + 0.086, len, 8.1);
    for (let i = 0; i <= count; i++) {
      const post = left + (i * len) / count;
      // Preserve the long oblique view of the relay from arrivals. The inner
      // vault carries this pair of wide panes on its own mullions.
      if (post > -52 && post < -34) continue;
      b.box(dark, post, 4.63, front, i % 4 === 0 ? 0.27 : 0.14, 8.26, 0.35);
      b.box(graphite, post, -1.9, front + 0.29, 0.08, 4.72, 0.05);
      if (i % 4 === 0) {
        b.box('steel', post, 4.63, front + 0.18, 0.12, 8.26, 0.08);
        b.box('rubber', post, -2.74, front + 0.35, 2.4, 1.08, 0.44);
        b.box('amber', post, -2.7, front + 0.61, 1.9, 0.45, 0.16);
      }
    }
  }
  const fascia = front + 1.91;
  b.box(dark, 0, 11.6, front + 0.63, 163, 5.8, 2.66);
  b.box('brass', 0, 8.84, fascia + 0.05, 162, 0.25, 0.54);
  b.box('steel', 0, 14.4, fascia + 0.14, 162, 0.4, 0.55);
  b.box(dark, 0, -2.46, mid, 2 * w, 4.06, depth);
  b.box(graphite, -44.5, 5.86, back, 91, 20.76, 0.66);
  b.box(graphite, 57.5, 5.86, back, 65, 20.76, 0.66);
  b.box(graphite, 13, 11.31, back, 24, 13.62, 0.66);
  for (const side of [-1, 1]) {
    b.box(graphite, side * 85, 5.3, front, 10, 19.5, 0.58);
    if (side < 0) {
      b.box(graphite, -w, 3.7, mid, 0.42, 16.58, depth);
      b.box(graphite, -w, 15, back + 1.9, 0.42, 6.06, 3.8);
      b.box(graphite, -w, 15, front - 4.9, 0.42, 6.06, 9.8);
    } else {
      b.box(graphite, w, 5.24, back + 5, 0.42, 19.48, 10);
      b.box(graphite, w, 5.24, front - 1, 0.42, 19.48, 2);
      b.box(graphite, w, 11.5, -74, 0.42, 10, 8);
    }
  }
  // Upper walls sit behind the dark fascia, leaving room for the watch deck landing.
  b.box('steel', -0.5, 17.92, mid, 2 * w - 1, 0.86, depth);
  for (const z of [back - 0.64, front + 0.64]) {
    shell(b, 'orange', -2.72, z, 2 * w + 7.44, 18.67, 10.67, 9.91, 2.18, -4.5, false, 0.18);
    b.box('ivory', 0, 16.52, z, 156, 3.96, 2.73, 0.27);
    b.box('orange', -83.99, 2.43, z, 8.44, 13.77, 2.13, 0.22);
    shell(b, 'steel', -2.72, z, 2 * w + 8.29, 18.79, 11.27, 0.94, 1.7, -4.5, false, 0.07);
  }
  b.box('orange', -90.4, 3.59, mid, 0.62, 16.08, depth);
  b.box('orange', 90.08, 14.82, mid, 2.67, 6.38, depth, 0.44);
  b.box('snow', 85.32, 18.43, mid, 12.27, 1.05, depth, 0.51);
  b.box('snow', -84.29, 18.57, mid, 12.57, 1.12, depth, 0.54);
  b.box('snow', 0, 18.93, mid, 157, 0.78, depth + 0.4, 0.36);
  b.box('orange', -93.29, 3.37, mid, 6.26, 16.54, depth, 1.82);
  b.box('steel', -93.29, 1.48, mid, 6.72, 12.58, 2.69, 0.35);
  b.box('steel', 13, -2.14, back, 24, 4.27, 0.64);
  // Cast aluminium saddles return to grade except above the west gallery
  // and the sign. Leave the long view west through the glazing uninterrupted.
  for (const x of [-72, westRib, -16, 35, 57, 79]) {
    const bottom = x === -16 ? 14.96 : x === westRib ? 5.34 : -4.6;
    shell(b, 'steel', x, mid, 31.72, 21.6, 15.2, 3.9, 5.28, bottom, true);
    shell(b, 'ivory', x, mid, 32.7, 22.28, 15.6, 3.31, 4.94, bottom, true, 0.18);
    if (b.far) continue;
    shell(b, 'snow', x, mid, 33, 22.55, 15.8, 0.32, 4.84, 18, true, 0.09);
    if (x === westRib) {
      // Return the foot into the gallery head, preserving the relay sightline.
      b.box('steel', west, 5.22, front + 4.49, 7.44, 0.51, 4.49, 0.19);
      b.box('amber', west, 5.21, front + 6.78, 5.82, 0.19, 0.13);
      b.box(graphite, west, 5.22, back - 3.46, 7.44, 0.51, 6.9, 0.19);
      for (const s of [-1, 1])
        b.line('steel', [west + s * 2.7, 1.6, back], [west + s * 2.7, 5.2, back - 5], 0.26);
    }
    if (bottom > 0) continue;
    for (const s of [-1, 1]) {
      const z = mid + s * 16.38;
      b.box(graphite, x, -3.67, z - 1.42 * s, 5.65, 1.78, 4.71, 0.18);
      b.box(copper, x, -2.17, z, 1.62, 3.08, 0.47, 0.12);
      b.box('amber', x, -2.03, z + s * 0.3, 1.16, 2.28, 0.31, 0.1);
      for (const y of [0.2, 5.6, 10.2, 14.4]) {
        const shift = Math.sign(x) * Math.min(0.39, Math.abs(x) * 0.008) * y;
        const dz = 0.55 + Math.sqrt(15.6 ** 2 - Math.max(0, y - 6.68) ** 2);
        b.box(alloy, x - shift, y, mid + s * (dz + 0.19), 4.97, 0.066, 0.35);
      }
    }
  }
  if (b.far) return;
  for (let i = 0; i < 43; i++) {
    const x = -84 + 4 * i;
    const ripple = Math.cos(i * 1.12) + Math.sin(i * 3.76);
    for (const side of [-1, 1]) {
      const z = mid + side * (10.3 + 0.54 * ripple);
      b.ball('snow', x, 18.64, z, 4.07, 0.65 + 0.16 * ripple, 1.33 + 0.22 * ripple, 10);
      if (i % 2 === 1 && Math.abs(x) < 78)
        b.box(0xad9a85, x, 16.41, mid + side * 12.01, 0.062, 3.78, 0.109);
    }
  }
  for (const z of [-85, -73]) {
    b.box(graphite, 0, 19.36, z, 153, 0.53, 1.51, 0.23);
    b.box('snow', 0, 19.69, z, 153, 0.37, 1.51, 0.18);
  }
  for (const x of [-88, -81.4]) {
    b.box(copper, x, 5.85, -66.22, 0.12, 20.33, 0.21);
    for (const y of [1.32, 7.42, 12.92]) b.box(copper, x, y, -66.21, 6.66, 0.083, 0.2);
  }
  b.box(dark, -92.77, 2.1, -66.13, 1.93, 13.16, 0.39, 0.21);
  b.box(graphite, -92.77, 2.08, -65.91, 1.41, 12.93, 0.11);
  for (let i = 0; i < 7; i++) b.box(dark, -92.77, 4.12 + i * 0.49, -65.78, 1.14, 0.26, 0.13);
  b.text('R  I  M  E    S  U  R  V  E  Y', 0, 11.57, fascia + 0.11, 57, 5.36);
  for (let x = -78; x < 80; x += 6) {
    b.box(graphite, x, 11.6, fascia + 0.06, 0.05, 5.2, 0.04);
    if (x < 1 || x > 25) b.box('steel', x, 5.36, back - 0.44, 0.52, 18.38, 0.65);
    b.box('window', x + 3, 6.87, back - 0.36, 5.4, 3.75, 0.12);
    b.box(dark, x + 3, 7.76, back - 0.49, 5.4, 0.15, 0.26);
  }
  for (const z of [front + 2.04, back - 2.04]) {
    b.box('brass', 0, 14.52, z, 155, 0.22, 0.38);
    b.box(alloy, 0, 16.22, z, 155, 0.075, 0.48);
  }
}

function pedestal(b: RimeBuilder) {
  const { towerX: x, towerZ: z, upper } = rime;
  b.rod(dark, x, 0.69, z, 10.8, 11, 24, 7.44);
  b.rod(graphite, x, 7.97, z, 7.46, 4.18, 24, 6.52);
  b.rod(dark, x, 10.65, z, 6.45, 2.25, 24, 10.62);
  b.rod('steel', x, upper - 0.44, z, 10.94, 0.42, 32);
  b.rod(dark, x, 18.43, z, 8.35, 1.96, 32, 7.25);
  b.rod('brass', x, 19.64, z, 7.24, 0.54, 32);
  b.rod('rubber', x, 20.23, z, 6.4, 0.98, 32);
  b.rod(dark, x, 24.21, z, 6.32, 7.27, 32, 5.08);
  b.rod('brass', x, 27.7, z, 5.3, 0.51, 32);
  b.rod('steel', x, 26.86, z, 5.54, 0.59, 32);
  for (const side of [-1, 1]) {
    b.line('steel', [x + side * 5.2, 20, z + 2.7], [x + side * 4.8, 27, z + 2.7], 0.57);
    b.line('amber', [x + side * 4.2, 21, z + 4.4], [x + side * 4, 25.9, z + 3.9], 0.12);
  }
  b.line(dark, [x, 33.24, z], [x + 5.68, 40.1, z + 2.7], 3.29, 16);
  for (const s of [-1, 1]) {
    b.box(dark, x + 4.8 * s, 30.82, z, 2.27, 5.76, 6.06, 0.43);
    b.line('steel', [x + 3.1 * s, 33.24, z], [x + 5.88 * s, 33.24, z], 3.02, 16);
    b.line(graphite, [x + 5.9 * s, 33.24, z], [x + 6.6 * s, 33.24, z], 1.68, 16);
    b.line(dark, [x + 3.28 * s, 33.2, z], [x + 3.28 * s + 4, 38.23, z + 1.6], 1.73);
  }
  if (b.far) return;
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const at = (d: number, y: number): Point => [x + Math.sin(a) * d, y, z + Math.cos(a) * d];
    b.line(graphite, at(11.25, -4.55), at(7.43, 8.96), 1.27, 6);
    b.line('steel', at(12.83, -4.51), at(10.03, 1.77), 1.56, 6);
    b.line('rubber', at(10.49, 1.9), at(8.97, 7.68), 0.61, 6);
    for (let j = 0; j < 4; j++)
      b.line(
        'window',
        at(10.98 - j * 0.36, 2.38 + j * 1.35),
        at(10.72 - j * 0.36, 3.37 + j * 1.35),
        0.32,
      );
  }
  b.ring('snow', x, 1.53, z, 9.52, 0.44);
  b.ring('brass', x, 9.32, z, 6.91, 0.17);
  for (let i = 0; i < 3; i++) {
    const px = x - 6.55 + i * 1.75;
    b.rod('steel', px, 20.2, z - 3, 0.42, 5.6);
    b.rod(graphite, px, 23, z - 3, 0.14, 6 + i * 2);
    b.ball('red', px, 26 + i, z - 3, 0.2, 0.2, 0.2);
  }
}

function reflector(b: RimeBuilder) {
  // All rings, panel joints and feed struts share the same paraboloid frame.
  const axis = new Vector3(0.515, 0.871, 0.04).normalize();
  const tilt = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis);
  const pivot = new Vector3(rime.towerX, 33.24, rime.towerZ);
  const vertex = pivot.addScaledVector(axis, 11.35);
  const steps = b.far ? 24 : 72;
  function lathe(paint: RimeMaterial, profile: [number, number][]) {
    const skin = new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r, y)),
      steps,
    );
    b.add(paint, skin.applyQuaternion(tilt).translate(...vertex.toArray()));
  }
  const at = (a: number, r: number, y: number): Point =>
    new Vector3(Math.sin(a) * r, y, Math.cos(a) * r).applyQuaternion(tilt).add(vertex).toArray();
  const rise = (r: number) => 0.0105 * r * r;
  const rings = b.far ? 5 : 12;
  const curve = Array.from({ length: rings + 1 }, (_, i) => {
    const radius = (27 * i) / rings;
    return [radius, rise(radius)] as [number, number];
  });
  lathe(dark, [
    [0, -6.4],
    [5.3, -6.4],
    [8.93, -4.74],
    [13, -3.16],
    [17, -1.47],
  ]);
  lathe(alloy, [
    [13, -3.16],
    [18, -1.77],
    [22, 0.22],
    [25.5, 2.63],
    [27.16, 4.85],
  ]);
  lathe('orange', [
    [27.16, 4.85],
    [27.57, 5.54],
    [27.63, 7.29],
    [27.46, 7.61],
  ]);
  lathe('ivory', [[27.46, 7.61], [27.41, 7.91], ...curve.reverse()]);
  lathe('steel', [
    [0, 0.01],
    [2, 0.01],
    [1.84, 0.51],
    [0, 0.78],
  ]);
  const focus = 1 / (4 * 0.0105);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.49;
    b.line(graphite, at(a, 18.6, rise(18.6)), at(a, 2.65, focus + 0.4), 0.31);
    b.line('steel', at(a, 18.6, rise(18.6)), at(a, 17.41, rise(18.6) + 1.5), 0.58);
  }
  lathe(dark, [
    [0, focus - 2.7],
    [2.43, focus - 2.7],
    [3.1, focus - 1.6],
    [3.1, focus + 1.5],
    [0, focus + 1.5],
  ]);
  lathe('orange', [
    [3.1, focus + 0.36],
    [3.37, focus + 0.86],
    [3.12, focus + 1.73],
    [0, focus + 1.73],
  ]);
  lathe('amber', [
    [3.11, focus - 1.24],
    [3.26, focus - 1.15],
    [3.26, focus - 0.19],
    [3.11, focus],
  ]);
  if (b.far) return;
  lathe('ivory', [
    [2.91, focus + 1.74],
    [2.33, focus + 2.01],
    [0, focus + 2.01],
  ]);
  lathe('steel', [
    [1.32, focus + 2.01],
    [1.05, focus + 2.44],
    [0, focus + 2.44],
  ]);
  lathe('steel', [
    [26.46, 3.58],
    [27.36, 4.52],
    [27.47, 5.19],
  ]);
  lathe(copper, [
    [27.49, 5.13],
    [27.62, 5.55],
    [27.7, 5.75],
  ]);
  lathe('brass', [
    [27.66, 7.08],
    [27.74, 7.22],
    [27.47, 7.65],
  ]);
  lathe('snow', [
    [27.47, 7.65],
    [27.42, 7.96],
    [27.02, 7.92],
  ]);
  lathe('brass', [
    [1.81, 0.56],
    [1.39, 0.75],
    [0, 0.83],
  ]);
  lathe(graphite, [
    [5.32, -6.61],
    [7.6, -5.51],
    [7.74, -4.88],
  ]);
  lathe('brass', [
    [8.2, -5.29],
    [8.65, -4.98],
    [8.71, -4.74],
  ]);
  lathe('brass', [
    [0.44, focus + 2.42],
    [0.2, focus + 3.12],
    [0, focus + 3.15],
  ]);
  lathe(alloy, [
    [2.91, focus - 1.82],
    [3.32, focus - 1.64],
    [3.32, focus - 1.32],
  ]);
  for (const radius of [10, 17, 23, 26.8]) {
    const y = rise(radius) + 0.04;
    lathe(alloy, [
      [radius + 0.065, y + 0.06],
      [radius - 0.065, y],
    ]);
  }
  for (let i = 0; i < 24; i++) {
    const a = (2 * Math.PI * i) / 24;
    for (let k = 2; k < rings; k++) {
      const r = (27 * k) / rings,
        next = (27 * (k + 1)) / rings;
      b.line(alloy, at(a, r, rise(r) + 0.02), at(a, next, rise(next) + 0.02), 0.047, 4);
    }
    b.line(copper, at(a, 27.17, 4.83), at(a, 27.63, 5.55), 0.076, 4);
    b.line(graphite, at(a, 27.59, 5.53), at(a, 27.61, 7.28), 0.087, 6);
    b.line(graphite, at(a, 22, 0.21), at(a, 26.83, 4.47), 0.104, 6);
    if (i % 2 === 0) b.rod('snow', ...at(a, 26.76, 3.17), 0.14, 1.96, 6, 0.25);
    b.line(copper, at(a, 27.63, 5.55), at(a, 27.5, 7.64), 0.076, 4);
    b.line('brass', at(a, 3.25, focus - 1.19), at(a, 3.25, focus), 0.092, 4);
    b.line(graphite, at(a, 11, -4.8), at(a, 25.54, 2.61), 0.29, 6);
    if (i % 6 === 0) {
      b.line(dark, at(a, 27.35, 7.32), at(a, 27.79, 8.62), 0.14);
      b.ball('red', ...at(a, 27.79, 8.59), 0.24, 0.24, 0.24);
    }
  }
}

function crawler(b: RimeBuilder, x: number, z: number) {
  b.box('rubber', x, 1.52, z, 5.84, 1.89, 8.7, 0.36);
  b.box('orange', x, 2.52, z, 6, 0.97, 9.33, 0.27);
  b.box('orange', x, 3.8, z - 0.2, 5.38, 3.81, 6.42, 0.33);
  b.box(dark, x, 4.23, z + 0.59, 5.65, 2.15, 5.16, 0.22);
  b.box(0x335365, x, 4.23, z + 3.03, 5.14, 1.75, 0.49, 0.16);
  b.box('orange', x, 5.53, z + 0.32, 5.83, 0.61, 6.07, 0.23);
  b.box('orange', x, 3.03, z + 3.79, 5.61, 0.72, 2.2, 0.29);
  b.box(graphite, x, 1.88, z + 4.62, 6.27, 0.72, 0.77, 0.12);
  for (const s of [-1, 1]) {
    const track = x + s * 2.83;
    b.box('rubber', track, 1.1, z, 1.81, 2.2, 10.06, 0.78);
    b.box(graphite, track, 1.1, z, 1.96, 1.69, 9.01, 0.72);
    b.box('orange', track, 2.36, z, 1.99, 0.31, 9.34, 0.13);
    b.box('white', x + s * 2.17, 2.62, z + 4.78, 1.02, 0.34, 0.18);
    b.box('steel', x + s * 1.14, 4.19, z + 3.33, 0.12, 2.03, 0.16);
    b.box('steel', x + s * 2.82, 4.14, z + 1.26, 0.22, 2.31, 0.22);
    b.box('rubber', x + s * 2.86, 3.81, z - 2.37, 0.44, 3.09, 1.53);
    for (let i = -2; i <= 2; i++) {
      const p = z + i * 1.69;
      b.line('rubber', [track + s * 0.91, 1, p], [track + s * 1.07, 1, p], 0.72, 12);
      b.line(alloy, [track + s * 1.07, 1, p], [track + s * 1.16, 1, p], 0.42, 10);
    }
    for (let i = 0; i < 5; i++) b.box(graphite, track, 0.46 + i * 0.32, z + 5.01, 1.3, 0.1, 0.13);
  }
  for (let i = -3; i <= 3; i++) b.box('rubber', x + i * 0.34, 2.57, z + 4.75, 0.19, 0.61, 0.18);
  b.rod('amber', x, 6.07, z - 1.34, 0.32, 0.53, 8);
  b.rod('steel', x + 2.25, 6.72, z - 2.8, 0.06, 3.28, 6);
}

function motorPool(b: RimeBuilder) {
  // Break the west jamb into two sections for access from the hall.
  b.box('steel', 115, -2.36, -76, 50, 4.68, 36);
  b.box(dark, 115, 4.39, -94, 49, 8.82, 0.6);
  b.box(dark, 115, 11.46, -94, 40, 6.06, 0.6);
  shell(b, 'orange', 115, -94.49, 50, 15.77, 8.7, 5.12, 1.48, -4.5, false, 0.16);
  b.box(dark, 101.64, 5.89, -58.42, 16.72, 11.88, 0.57);
  b.box('orange', 95.84, 3.98, -57.81, 3.46, 16.91, 1.65, 0.66);
  b.box('steel', 110, 0.64, -76, 0.24, 1.28, 36);
  b.box(b.far ? 'window' : 'glass', 110, 4.52, -76, 0.08, 6.47, 36);
  b.box('brass', 110, 1.34, -76, 0.31, 0.14, 36);
  b.box('steel', 110, 10.46, -76, 0.29, 5.49, 36);
  for (let z = -94; z <= -58; z += 4) b.box('steel', 110, 4.64, z, 0.26, 6.66, 0.26);
  for (const y of [1.41, 6.42]) b.box('amber', 110, y, -76, 0.31, 0.073, 36);
  b.box('steel', 105, 4.34, -57.98, 9.94, 8.66, 0.38);
  b.box('rubber', 105.72, 4.14, -57.73, 7.77, 8.64, 0.24);
  b.box(graphite, 105.72, 4.15, -57.55, 7.39, 8.21, 0.22);
  for (const x of [104, 107]) b.box('window', x, 5.28, -57.39, 2.4, 1.42, 0.31);
  b.box('orange', 105.69, 2.72, -57.32, 7.31, 0.53, 0.18);
  b.box(graphite, 139, 3.66, -76, 1.24, 7.36, 36);
  b.box('orange', 91.21, 3.66, -64, 2.58, 7.36, 9.96);
  b.box('orange', 91.21, 3.66, -86, 2.58, 7.36, 16);
  b.box('orange', 139, 3.66, -76, 2.25, 7.36, 36);
  shell(b, 'orange', 115, -76, 50, 15.72, 8.6, 2.6, 36, 7, false, 0.18);
  shell(b, 'rubber', 115, -76, 50.48, 15.96, 8.7, 2.7, 4.48, 7, false, 0.12);
  shell(b, 'ivory', 115, -76, 50.68, 16.05, 8.7, 2.7, 3.72, 7, false, 0.2);
  shell(b, 'orange', 115, -58.63, 50, 15.81, 8.6, 5.02, 2.27, -4.5, false, 0.16);
  shell(b, 'orange', 118, -57.42, 44.1, 13.88, 7.2, 3.75, 3.11, -4.5, false, 0.21);
  shell(b, graphite, 118, -57.28, 36.58, 10.27, 3.68, 1.02, 2.3, -4.5, false, 0.1);
  shell(b, 'steel', 118, -57.58, 34.49, 9.31, 2.74, 0.48, 2.3, -4.5);
  b.box('snow', 115, 15.92, -76, 37.52, 0.83, 36.06, 0.4);
  for (const s of [-1, 1]) {
    const x = 118 + s * 19.42;
    b.box(copper, x, 5.47, -55.72, 1.51, 3.08, 0.69, 0.21);
    b.box('amber', x, 5.42, -55.28, 0.78, 2.29, 0.34, 0.16);
    b.box('amber', 118 + s * 6.28, 9.64, -56.06, 6.94, 0.4, 0.35);
  }
  if (b.far) return;
  for (let i = 0; i < 4; i++) {
    const x = 103 + i * 7.42,
      z = -78 + (i % 2) * 6;
    b.box(graphite, x, 17.33, z, 6.86, 2.9, 6.65, 0.44);
    b.box('snow', x, 18.86, z, 6.98, 0.46, 6.8, 0.21);
    for (let j = 0; j < 7; j++) b.box(dark, x - 2.23 + j * 0.74, 17.42, z + 3.34, 0.48, 1.82, 0.24);
    b.rod('steel', x, 19.63, z, 0.42, 3.47);
    b.rod(graphite, x, 21.69 + i / 2, z, 0.11, 4.05 + i);
    b.ball('red', x, 23.72 + i, z, 0.15, 0.15, 0.15);
  }
  for (const z of [-63, -80, -91]) {
    shell(b, graphite, 115, z, 46.6, 13.13, 5.7, 0.81, 0.9, 0);
    b.box('amber', 124, 12.22, z, 20, 0.18, 0.77);
  }
  for (let i = 0; i < 5; i++) {
    const z = -90 + i * 6.4;
    b.box(dark, 137.67, 4.24, z, 0.35, 6.45, 5.97, 0.17);
    b.box(graphite, 137.44, 4.24, z, 0.23, 5.94, 5.36, 0.09);
    b.box('amber', 137.32, 6.55, z, 0.24, 0.29, 4.35);
    b.box('brass', 137.29, 1.76, z, 0.27, 0.17, 5.29);
    for (const x of [115, 127]) {
      b.box('steel', x, 9.52, z, 9.26, 0.51, 0.87, 0.22);
      b.box('amber', x, 9.23, z, 8.52, 0.25, 0.56, 0.1);
      for (const s of [-1, 1]) b.rod('steel', x + s * 3.86, 11.48, z, 0.093, 3.56, 7);
    }
  }
  for (const x of [116, 122, 128, 134]) {
    b.box(graphite, x, 4.85, -93.39, 5.64, 9.81, 0.87, 0.28);
    b.box('steel', x, 4.32, -92.91, 4.64, 7.99, 0.39, 0.16);
    for (let i = 0; i < 6; i++) b.box(dark, x, 3.68 + i * 0.49, -92.66, 3.82, 0.31, 0.18);
    b.box('window', x, 7.56, -92.56, 3.73, 0.55, 0.21);
  }
  for (const x of [116, 130]) {
    crawler(b, x, -65);
    b.box(dark, x, 0.013, -65, 8.68, 0.02, 11.02, 0.008);
    for (const s of [-1, 1]) b.box('brass', x + s * 4.77, 0.018, -74, 0.22, 0.03, 31.76);
  }
  for (let i = 0; i <= 10; i++) {
    const x = 97.6 + i * 3.51;
    b.ball('snow', x, 15.95, -93.41, 3.4, 0.71, 2.14, 9);
    b.ball('snow', x, 16.04, -59.61, 3.58, 0.56 + 0.19 * Math.sin(i), 1.69, 9);
    if (x > 102 && x < 133) b.box(copper, x, 11.86, -55.65, 0.08, 2.92, 0.12);
  }
}

function serviceLane(b: RimeBuilder) {
  const ground = -4.36;
  const length = 23;
  // Form the ramp in section. The bottom edge extends into the snow bank.
  const wedge = new Shape();
  wedge.moveTo(0, 0);
  wedge.lineTo(length, ground);
  wedge.lineTo(length, ground - 0.7);
  wedge.lineTo(0, ground - 0.7);
  wedge.closePath();
  const slope = new ExtrudeGeometry(wedge, { depth: 29, bevelEnabled: false });
  b.add(graphite, slope.rotateY(-Math.PI / 2).translate(139, 0, -58));
  b.box('steel', 124.5, -0.13, -76, 29, 0.26, 36);
  if (b.far) return;
  for (const x of [111, 123, 137]) b.line('brass', [x, 0, -58], [x, ground, -35], 0.112);
  // Mobile baggage train parked parallel to the ramp.
  for (const z of [-30, -20, -10]) {
    const x = 117;
    b.box(dark, x, ground + 1.01, z, 6.52, 0.69, 8.52, 0.19);
    b.box('orange', x, ground + 1.42, z, 6.56, 0.18, 8.63);
    for (const s of [-1, 1]) {
      const p = z + s * 2.08;
      b.box(alloy, x, ground + 3.46, p, 5.97, 3.83, 3.89, 0.25);
      b.box('snow', x, ground + 5.44, p, 5.91, 0.36, 3.89, 0.17);
      b.box(graphite, x, ground + 3.46, p, 6.11, 0.17, 4.01);
      b.box('brass', x, ground + 2.42, p, 6.02, 0.39, 3.98);
      for (const d of [-1, 1]) {
        b.box('steel', x + d * 2.13, ground + 3.45, p, 0.27, 3.96, 4.01);
        b.line(
          'rubber',
          [x + d * 2.32, ground + 0.69, p],
          [x + d * 3.1, ground + 0.69, p],
          0.69,
          10,
        );
      }
    }
    b.box('steel', x, ground + 0.78, z + 4.8, 0.73, 0.48, 2.14);
  }
  const x = 117,
    z = -1;
  b.box('ivory', x, ground + 1.48, z, 4.7, 1.52, 7.22, 0.41);
  b.box('orange', x, ground + 2.03, z, 4.76, 0.42, 7.11, 0.19);
  b.box(dark, x, ground + 3, z, 4.06, 2.44, 3.68, 0.3);
  b.box('ivory', x, ground + 4.27, z, 4.36, 0.41, 3.94, 0.19);
  b.rod('amber', x, ground + 4.68, z, 0.32, 0.43, 10);
  for (const s of [-1, 1]) {
    b.box('white', x + s * 1.53, ground + 1.52, z + 3.58, 0.82, 0.54, 0.12);
    b.box('ivory', x + s * 1.99, ground + 3, z + 1.62, 0.22, 2.32, 0.34);
    for (const d of [-1, 1]) {
      const axle = z + d * 2.2;
      b.line(
        'rubber',
        [x + s * 1.89, ground + 0.95, axle],
        [x + s * 2.66, ground + 0.95, axle],
        0.95,
        12,
      );
      b.line(
        alloy,
        [x + s * 2.63, ground + 0.95, axle],
        [x + s * 2.78, ground + 0.95, axle],
        0.59,
        12,
      );
    }
  }
}

export function rimeExterior(b: RimeBuilder) {
  if (import.meta.env.DEV) b.source('rimeExterior/Vaulted terminal');
  terminal(b);
  if (import.meta.env.DEV) b.source('rimeExterior/Listening tower');
  pedestal(b);
  if (import.meta.env.DEV) b.source('rimeExterior/Dish');
  reflector(b);
  if (import.meta.env.DEV) b.source('rimeExterior/Snow garage');
  motorPool(b);
  if (import.meta.env.DEV) b.source('rimeExterior/Freight lane');
  serviceLane(b);
}
