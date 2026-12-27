import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Vector2 } from 'three';
import type { RimeBuilder } from './rimeBuilder';
import { signCanvas } from './signCanvas';

type Paint = Parameters<RimeBuilder['box']>[0];
const turn = Math.PI / 2;
const copper = 0xb06e3a,
  leather = 0xc75c28,
  teak = 0x613a28,
  walnut = 0x382820,
  sage = 0x819531;
const windows = Array.from({ length: 18 }, (_, i) => -85 + i * 10);
const seats = [-80, -70, -60, -50, -40, -20, -10, 0, 10, 20, 30, 40, 50, 60, 80];

// A smaller vault follows the stairwell without crossing overhead. Measuring
// arc distance along the curve keeps the quilt stitching at uniform pitch.
function span(x: number) {
  return x < -78 ? 4.445 : x < -48 ? 5 : 10;
}

function vault(
  b: RimeBuilder,
  paint: Paint,
  x: number,
  w: number,
  start: number,
  end: number,
  drop: number,
  depth: number,
  steps: number,
) {
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const profile =
    depth > 0
      ? ([
          [0, 0],
          [w, 0],
          [w, depth],
          [0, depth],
        ] as const)
      : ([
          [0, 0],
          [w, 0],
        ] as const);
  const n = profile.length;
  const radiusZ = span(x);
  let arc = 0;
  let lastY = 0,
    lastZ = 0;
  for (let i = 0; i <= steps; i++) {
    const t = start + ((end - start) * i) / steps;
    const c = Math.cos(t),
      s = Math.sin(t);
    const y = 8 + 4 * s,
      z = -68 - radiusZ + radiusZ * c;
    if (i > 0) arc += Math.hypot(y - lastY, z - lastZ);
    lastY = y;
    lastZ = z;
    const radius = Math.hypot(radiusZ * s, 4 * c);
    for (const [u, h] of profile) {
      vertices.push(
        x + u - w / 2,
        y - ((drop + h) * radiusZ * s) / radius,
        z - ((drop + h) * 4 * c) / radius,
      );
      uv.push((x + u - w / 2) / 6, arc / 4.5);
    }
    if (i === steps) continue;
    for (let k = 0; k < (n === 2 ? 1 : n); k++) {
      const a = i * n + k,
        d = i * n + ((k + 1) % n);
      if (n === 2) indices.push(a, a + n, d, d, a + n, d + n);
      else indices.push(a, d, a + n, d, d + n, a + n);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  b.add(paint, geo);
}

function ribs(b: RimeBuilder) {
  for (const [a, d] of [
    [-90, -78],
    [-78, -48],
    [-48, 90],
  ] as const) {
    for (let x = a; x < d; x += 10) {
      const w = Math.min(d - x, 10);
      vault(b, 'quilt', x + w / 2, w, 0, Math.PI, 0.045, 0, 44);
    }
    const center = (a + d) / 2;
    const axis = -68 - span(center);
    for (const z of [-68.28, axis - span(center) + 0.28]) {
      b.box('steel', center, 7.88, z, d - a, 0.41, 0.38);
      b.box('brass', center, 7.746, z, d - a, 0.052, 0.44);
    }
    for (const s of [-1, 1]) {
      const z = axis + s * 0.488;
      b.box('rubber', center, 11.772, z, d - a, 0.242, 0.883);
      for (const q of [-1, 1]) b.box('steel', center, 11.636, z + q * 0.402, d - a, 0.094, 0.084);
      for (let i = a + 0.17; i < d - 0.044; i += 0.406)
        b.box('steel', i, 11.631, z, 0.084, 0.076, 0.688);
    }
    b.box('brass', center, 11.647, axis, d - a, 0.146, 0.224);
    b.box('amber', center, 11.561, axis, d - a, 0.053, 0.131);
  }
  // Carry the trim around the stepped ceiling edge at each change of depth.
  for (const x of [-89.42, -78.18, -48.18]) {
    const z = -68 - span(x);
    vault(b, 'ivory', x, 0.328, 0, Math.PI, 0.041, 0.32, 24);
    vault(b, 'brass', x, 0.208, 0, Math.PI, 0.341, 0.076, 24);
    vault(b, 'amber', x, 0.098, 0.297, Math.PI - 0.297, 0.399, 0.048, 24);
    if (x > -89) {
      // A slotted trim above the spring line caps the open plenum.
      for (let j = 0; j < 15; j++) {
        const d = (j + 0.5) / 15;
        const h = 4 * (1 - Math.sqrt(1 - d * d)) + 0.083;
        const u = z - d * span(x);
        b.box('steel', x + 0.173, 12 - h / 2, u, 0.112, h, span(x) / 15);
        b.box('brass', x + 0.237, 12 - h / 2, u, 0.028, h, 0.039);
      }
    }
  }
  for (const x of windows) {
    const limit = Math.PI;
    const steps = 33;
    if (x < -48) {
      const z = -68 - 2 * span(x) + 0.4;
      b.box('ivory', x, 7.86, z, 0.788, 0.39, 0.724, 0.054);
      b.box('brass', x, 7.687, z, 0.73, 0.11, 0.633);
      b.box('amber', x, 7.62, z, 0.55, 0.051, 0.445);
    }
    vault(b, 'ivory', x, 0.806, 0, limit, 0.041, 0.687, steps);
    vault(b, 0x4a372d, x - 0.013, 0.595, 0, limit, 0.712, 0.086, steps);
    vault(b, 'brass', x, 0.397, 0, limit, 0.791, 0.031, steps);
    for (const [start, end] of [
      [0.27, 0.915],
      [1.123, 1.353],
      [Math.PI - 1.353, Math.PI - 1.123],
      [Math.PI - 0.915, Math.PI - 0.27],
    ] as const) {
      vault(b, 0x7d4a20, x, 0.34, start, end, 0.817, 0.065, 9);
      vault(b, 'amber', x, 0.221, start + 0.007, end - 0.007, 0.879, 0.029, 9);
      vault(b, 'white', x, 0.081, start + 0.017, end - 0.017, 0.906, 0.019, 9);
    }
    for (const s of x > -48 ? [-1, 1] : [1]) {
      const z = -78 + s * 9.618;
      b.box('ivory', x, 4, z, 0.806, 8, 0.691);
      b.box('steel', x, 2.553, z - s * 0.295, 0.85, 5.106, 0.201);
      b.box('brass', x, 2.521, z - s * 0.394, 0.124, 5.042, 0.039);
      b.box('brass', x, 5.126, z - s * 0.318, 0.88, 0.102, 0.286);
      b.box('amber', x, 5.214, z - s * 0.328, 0.588, 0.088, 0.186);
      b.box('brass', x, 3.54, z - s * 0.431, 0.358, 1.12, 0.124, 0.06);
      b.box('amber', x, 3.54, z - s * 0.51, 0.234, 0.933, 0.084, 0.04);
      b.box('white', x, 3.54, z - s * 0.559, 0.134, 0.783, 0.034);
    }
  }
}

function label(type: 'hall' | 'coffee' | 'arrivals') {
  const canvas = signCanvas();
  canvas.width = type === 'arrivals' ? 384 : 1536;
  canvas.height = type === 'arrivals' ? 512 : type === 'hall' ? 160 : 274;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Rime signage canvas unavailable');
  const w = canvas.width,
    h = canvas.height;
  c.fillStyle = '#102a2e';
  c.fillRect(0, 0, w, h);
  c.fillStyle = c.strokeStyle = '#ffdda1';
  c.shadowColor = '#ea8e2c';
  c.shadowBlur = 8;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (type === 'hall') {
    c.beginPath();
    c.moveTo(45, 115);
    c.lineTo(99, 60);
    c.lineTo(129, 89);
    c.lineTo(164, 38);
    c.lineTo(205, 80);
    c.lineTo(225, 66);
    c.lineTo(272, 115);
    c.lineTo(221, 92);
    c.lineTo(199, 99);
    c.lineTo(165, 76);
    c.lineTo(138, 110);
    c.lineTo(102, 88);
    c.lineTo(73, 117);
    c.closePath();
    c.fill();
    c.font = 'bold 80px sans-serif';
    c.fillText('R I M E   S U R V E Y', 729, 87, 827);
    c.fillRect(1192, 0, 4, h);
    c.font = 'bold 53px sans-serif';
    c.fillText('RELAY  ↗', 1356, 86, 269);
  } else if (type === 'coffee') {
    c.font = 'bold 127px sans-serif';
    c.fillText('NIGHT SHIFT', 909, 152, 1122);
    c.beginPath();
    c.moveTo(79, 122);
    c.lineTo(260, 122);
    c.quadraticCurveTo(233, 219, 179, 219);
    c.lineTo(159, 219);
    c.quadraticCurveTo(104, 217, 79, 122);
    c.fill();
    c.lineWidth = 13;
    c.beginPath();
    c.arc(251, 156, 32, -turn, turn);
    c.stroke();
    c.fillRect(72, 226, 194, 10);
    c.lineWidth = 9;
    for (const x of [126, 166, 206]) {
      c.beginPath();
      c.moveTo(x, 96);
      c.bezierCurveTo(x - 25, 66, x + 19, 61, x, 38);
      c.stroke();
    }
  } else {
    c.lineWidth = 12;
    c.beginPath();
    c.roundRect(98, 73, 188, 144, 14);
    c.stroke();
    c.strokeRect(167, 45, 50, 26);
    for (const x of [138, 234]) c.fillRect(x, 73, 13, 144);
    c.font = 'bold 72px sans-serif';
    c.fillText('ARRIVALS', 192, 299, 341);
    c.font = 'bold 152px sans-serif';
    c.fillText('➜', 192, 413);
  }
  return canvas;
}

function wayfinding(b: RimeBuilder) {
  const x = -40.71,
    z = -74.594,
    y = 4.506;
  b.box('steel', x, y, z, 0.29, 0.917, 8.118, 0.135);
  b.box('brass', x, y, z, 0.314, 0.862, 8.055, 0.129);
  b.box('petrol', x, y, z, 0.337, 0.797, 7.994, 0.111);
  const sign = label('hall');
  for (const s of [-1, 1]) {
    b.panel(sign, x + s * 0.171, y, z, 7.86, 0.755, s * turn);
    b.rod('steel', x, 8.103, z + s * 3.114, 0.062, 7.212, 10);
    b.rod('brass', x, 5.093, z + s * 3.114, 0.141, 0.327, 12, 0.106);
    b.rod('rubber', x, 5.292, z + s * 3.114, 0.107, 0.116, 10);
  }
  for (const ex of [-37.951, 62.049]) {
    b.box('steel', ex + 0.236, 4.173, -68.594, 0.368, 8.345, 0.446);
    b.box('brass', ex + 0.241, 3.686, -68.594, 0.435, 1.008, 0.567, 0.112);
    b.box('amber', ex + 0.289, 3.686, -68.614, 0.424, 0.837, 0.433, 0.096);
    b.box('white', ex + 0.311, 3.686, -68.614, 0.435, 0.76, 0.326, 0.096);
    b.box('petrol', ex + 0.241, 2.27, -68.815, 0.405, 1.257, 0.813, 0.037);
    b.panel(label('arrivals'), ex + 0.45, 2.27, -68.815, 0.776, 1.181, turn);
  }
}

// A folded, drooping blade has a light-catching ridge on both faces.
function foliage(b: RimeBuilder, x: number, y: number, z: number, r: number, n = 26) {
  const shades = [0x3d5d24, 0x6d8b27, sage, 0x95ab30, 0x548135, 0xadbf4b];
  const positions: number[] = [],
    triangles: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + x;
    const h = r * (0.25 + 0.81 * (i / n));
    const span = r * (1.12 - (0.736 * i) / n);
    const sin = Math.sin(a),
      cos = Math.cos(a);
    const start = positions.length / 3;
    const at = (d: number, q: number, w: number) =>
      positions.push(x + d * sin + w * cos, y + q, z + d * cos - w * sin);
    at(0.071, 0, 0);
    at(0.52 * span, h * 0.961, -0.206 * r);
    at(0.664 * span, h * 1.024, 0);
    at(0.52 * span, h * 0.961, 0.206 * r);
    at(span, h * 0.777 - r * (i % 3 === 0 ? 0.73 : 0.36), 0);
    for (const [a, v, c] of [
      [0, 1, 2],
      [0, 2, 3],
      [2, 1, 4],
      [2, 4, 3],
    ] as const)
      triangles.push(start + a, start + v, start + c);
    if (i % 5 === 4 || i === n - 1) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(positions, 3));
      g.setIndex(triangles);
      g.computeVertexNormals();
      b.add(shades[Math.floor(i / 5) % shades.length] ?? sage, g);
      positions.length = 0;
      triangles.length = 0;
    }
  }
}

function planter(b: RimeBuilder, x: number, z: number) {
  b.box('steel', x, 0.214, z, 1.31, 0.428, 1.306, 0.076);
  b.box('brass', x, 0.415, z, 1.311, 0.088, 1.311);
  b.box('ivory', x, 0.652, z, 1.263, 0.469, 1.271, 0.082);
  b.box(walnut, x, 0.877, z, 1.117, 0.067, 1.122);
  b.box('amber', x, 0.183, z - 0.651, 0.815, 0.087, 0.024);
  foliage(b, x, 0.853, z, 0.758);
}

// A traveller reading a slate. The knees and tail rest on the same seat slab.
function reader(b: RimeBuilder) {
  const x = -41.115,
    z = -69.613;
  const russet = 0xd56321,
    cream = 0xffe6c6,
    vest = 0x1b636b;
  b.ball('rubber', x, 0.736, z, 0.311, 0.175, 0.273, 12);
  b.ball(vest, x, 1.023, z, 0.307, 0.33, 0.239, 14);
  b.rod(0x233d48, x, 0.87, z, 0.307, 0.08, 12);
  b.ball(russet, x + 0.295, 0.708, z - 0.191, 0.268, 0.108, 0.146, 12);
  b.ball(cream, x + 0.529, 0.698, z - 0.228, 0.172, 0.094, 0.116, 10);
  b.rod(cream, x, 1.241, z, 0.233, 0.087, 14, 0.251);
  b.ball(russet, x, 1.479, z - 0.068, 0.288, 0.253, 0.265, 16);
  for (const s of [-1, 1]) {
    const u = x + s * 0.121;
    b.ball('steel', u, 0.746, z - 0.264, 0.106, 0.133, 0.244, 10);
    b.line('steel', [u, 0.743, z - 0.463], [u, 0.385, z - 0.608], 0.102, 9);
    b.ball('rubber', u, 0.39, z - 0.651, 0.109, 0.123, 0.179, 10);
    b.ball('steel', x + s * 0.273, 1.035, z - 0.117, 0.101, 0.148, 0.106, 10);
    b.line('steel', [x + s * 0.28, 0.974, z - 0.135], [x + s * 0.247, 0.962, z - 0.459], 0.09, 10);
    b.ball(teak, x + s * 0.232, 0.973, z - 0.471, 0.073, 0.072, 0.097, 9);
    const ear = x + s * 0.167;
    b.rod(russet, ear, 1.757, z - 0.046, 0.125, 0.313, 10, 0.017);
    b.rod(teak, ear, 1.761, z - 0.102, 0.073, 0.215, 9, 0.012);
    b.ball(cream, u, 1.391, z - 0.231, 0.145, 0.102, 0.107, 12);
    b.ball('black', u, 1.492, z - 0.303, 0.031, 0.044, 0.032, 10);
    b.ball('ivory', u + 0.009, 1.503, z - 0.327, 0.012, 0.013, 0.012, 6);
  }
  b.ball(cream, x, 1.378, z - 0.322, 0.124, 0.091, 0.132, 12);
  b.ball('black', x, 1.411, z - 0.431, 0.059, 0.044, 0.042, 10);
  b.box('steel', 0, 0, 0, 0.444, 0.33, 0.043, 0.02)
    .rotateX(-0.619)
    .translate(x, 1.044, z - 0.502);
  b.box('window', 0, 0, 0.023, 0.397, 0.287, 0.004)
    .rotateX(-0.619)
    .translate(x, 1.044, z - 0.502);
}

function lounge(b: RimeBuilder) {
  if (import.meta.env.DEV) b.source('');
  reader(b);
  for (const x of windows) {
    if (import.meta.env.DEV) b.source(`rimeHall/Planter#${x}`);
    planter(b, x, -69.48);
  }
  for (const x of seats) {
    if (import.meta.env.DEV) b.source(`rimeHall/Lounge row#${x}`);
    const z = -69.55;
    b.box('steel', x, 0.137, z, 5.866, 0.274, 1.166);
    b.box('ivory', x, 0.316, z - 0.012, 5.931, 0.242, 1.199, 0.068);
    b.box('brass', x, 0.161, z - 0.582, 5.91, 0.068, 0.066);
    for (let j = -2; j <= 2; j++) {
      const u = x + j * 1.171;
      b.box(j % 2 === 0 ? 'orange' : leather, u, 0.49, z - 0.174, 1.163, 0.251, 0.932, 0.102);
      b.box(j % 2 === 0 ? 'orange' : leather, u, 0.88, z + 0.361, 1.163, 0.891, 0.311, 0.126)
        .translate(0, -0.88, -z - 0.361)
        .rotateX(0.142)
        .translate(0, 0.88, z + 0.361);
      b.box(0xd38c53, u, 0.306, z - 0.611, 0.029, 0.167, 0.015);
    }
    for (const d of [-1, 1]) {
      b.box('ivory', x + d * 3.012, 0.527, z, 0.224, 0.709, 1.289, 0.083);
      b.box('brass', x + d * 3.008, 0.882, z, 0.22, 0.031, 1.121);
      const u = x + d * 3.456;
      b.box(walnut, u, 0.367, z, 0.678, 0.734, 1.189, 0.048);
      b.box('brass', u, 0.738, z, 0.677, 0.046, 1.177);
      b.box('amber', u, 0.137, z - 0.594, 0.431, 0.071, 0.02);
      b.rod('brass', u, 0.799, z, 0.217, 0.092, 10);
      b.rod('amber', u, 1.069, z, 0.157, 0.457, 10);
      b.rod('white', u, 1.063, z - 0.097, 0.072, 0.399, 8);
      b.rod('brass', u, 1.316, z, 0.164, 0.065, 10, 0.119);
    }
  }
}

function runners(b: RimeBuilder) {
  for (const x of [-30.2, 69.8]) {
    const u = x - 3.63;
    b.box('brass', u, 0.009, -74, 2.06, 0.018, 3.737, 0.007);
    b.box('rubber', u, 0.021, -74, 1.959, 0.01, 3.639);
    for (let i = 0; i < 34; i++)
      b.box(0x413732, u - 0.916 + i * 0.055, 0.034, -74, 0.033, 0.019, 3.572);
  }
}

// A warm shutter sits in the end wall. The city route stays at the two galleries.
function endWall(b: RimeBuilder) {
  const x = -89.67;
  const z = -73.354;
  b.box('ivory', x, 3.69, z, 0.249, 7.38, 7.191);
  b.box('steel', x + 0.134, 1.944, z, 0.291, 3.889, 5.706, 0.128);
  b.box('brass', x + 0.282, 1.753, z, 0.132, 3.507, 5.15, 0.064);
  b.box('petrol', x + 0.346, 1.636, z, 0.194, 3.272, 4.875, 0.073);
  for (const s of [-1, 1]) {
    b.box('orange', x + 0.455, 1.491, z + s * 1.118, 0.139, 2.982, 2.211, 0.064);
    b.box('steel', x + 0.536, 1.768, z + s * 0.739, 0.077, 1.22, 0.537, 0.038);
    b.box('petrol', x + 0.578, 1.768, z + s * 0.739, 0.021, 1.113, 0.42);
    b.box('amber', x + 0.463, 3.276, z + s * 1.33, 0.106, 0.085, 0.957);
  }
  b.text('CITY', x + 0.483, 3.606, z, 1.248, 0.242, turn);
  // A lit clerestory wraps over the west doors beneath the last arch.
  b.box('steel', x, 5.756, -72.499, 0.277, 3.55, 8.885);
  b.box('brass', x + 0.134, 4.117, -72.499, 0.137, 0.136, 8.885);
  for (let i = 0; i < 8; i++) {
    const v = -76.352 + i * 1.099;
    b.box('petrol', x + 0.155, 5.822, v, 0.102, 2.973, 1.023, 0.047);
    b.box('window', x + 0.222, 5.952, v, 0.044, 0.809, 0.86);
    b.box('brass', x + 0.258, 5.969, v, 0.057, 0.055, 0.871);
    b.box('amber', x + 0.221, 6.897, v, 0.031, 0.111, 0.85);
    for (const dy of [4.67, 4.824, 4.978]) b.box('steel', x + 0.224, dy, v, 0.054, 0.084, 0.815);
  }
  for (const d of [-1, 1]) {
    b.box('steel', x + 0.167, 1.973, z + d * 3.104, 0.263, 3.938, 0.412);
    b.box('brass', x + 0.327, 2.15, z + d * 3.104, 0.096, 0.987, 0.271, 0.047);
    b.box('amber', x + 0.388, 2.15, z + d * 3.104, 0.067, 0.841, 0.177, 0.032);
    b.box('amber', x + 0.378, 0.171, z + d * 1.214, 0.097, 0.083, 1.371);
  }
}

function cup(b: RimeBuilder, x: number, y: number, z: number, paint: Paint) {
  b.rod(paint, x, y + 0.069, z, 0.059, 0.138, 10, 0.072);
  b.rod(walnut, x, y + 0.14, z, 0.059, 0.006, 10);
  b.box(paint, x + 0.084, y + 0.087, z, 0.055, 0.06, 0.034);
}

function coffeeMachine(b: RimeBuilder) {
  const x = -42.503,
    z = -79.495;
  b.box('steel', x, 1.164, z, 0.934, 0.18, 0.661, 0.069);
  b.box('brass', x, 1.23, z + 0.206, 0.931, 0.049, 0.294);
  b.box('rubber', x, 1.421, z - 0.161, 0.932, 0.561, 0.324, 0.078);
  b.box('ivory', x, 1.625, z, 0.973, 0.242, 0.747, 0.119);
  b.box('brass', x, 1.615, z + 0.37, 0.848, 0.138, 0.049, 0.022);
  for (const d of [-1, 1]) {
    const u = x + d * 0.232;
    b.rod('steel', u, 1.523, z + 0.117, 0.117, 0.095, 10);
    b.rod('brass', u, 1.465, z + 0.117, 0.028, 0.093, 8);
    b.line('rubber', [u, 1.496, z + 0.191], [u - 0.12, 1.48, z + 0.399], 0.036);
    b.box('amber', u, 1.615, z + 0.403, 0.072, 0.036, 0.023);
    cup(b, u, 1.255, z + 0.125, 'ivory');
  }
  for (let i = 0; i < 4; i++) cup(b, x - 0.323 + 0.214 * i, 1.746, z, 'ivory');
  b.box('brass', -45.538, 1.302, -79.2, 0.317, 0.435, 0.31, 0.033);
  b.box('rubber', -45.538, 1.563, -79.2, 0.34, 0.147, 0.311, 0.03);
  for (const x of [-45.19, -44.92]) cup(b, x, 1.073, -79.245, 'ivory');
}

function pastryCase(b: RimeBuilder) {
  const x = -40.858,
    z = -79.302;
  b.box(teak, x, 0.528, z, 2.284, 1.035, 0.982, 0.057);
  for (let i = 0; i < 18; i++)
    b.box(i % 2 ? copper : 0x975337, x - 1.072 + i * 0.126, 0.578, z + 0.482, 0.121, 0.855, 0.057);
  b.box('amber', x, 0.133, z + 0.516, 2.223, 0.071, 0.036);
  b.box('brass', x, 0.194, z + 0.511, 2.257, 0.038, 0.033);
  b.box('ivory', x, 1.012, z, 2.298, 0.122, 1.105, 0.056);
  b.box('rubber', x, 1.593, z - 0.453, 2.261, 1.087, 0.079);
  b.box('steel', x, 2.135, z - 0.247, 2.322, 0.085, 0.552, 0.039);
  for (let j = 0; j < 3; j++) {
    const h = 1.094 + j * 0.346;
    const sz = 0.829 - j * 0.141;
    b.box('steel', x, h, z - 0.41 + sz / 2, 2.18, 0.042, sz);
    b.box('amber', x, h + 0.019, z - 0.409 + sz, 2.176, 0.037, 0.026);
    for (let i = 0; i < 6; i++) {
      const u = x - 0.887 + i * 0.353,
        v = z - 0.406 + sz * 0.726;
      b.rod('ivory', u, h + 0.047, v, 0.159, 0.033, 9);
      b.ball(j === 1 ? 0xde8627 : 0xf0af42, u, h + 0.135, v, 0.153, 0.089, 0.119, 8);
      for (const d of [-1, 1]) {
        b.ball(
          j === 1 ? 0x9e4923 : 0xffcb70,
          u + 0.056 * d,
          h + 0.165,
          v + 0.002,
          0.043,
          0.071,
          0.108,
          6,
        );
      }
    }
  }
  // The curved glass and the side trims use the same quarter ellipse.
  const path = (a: number) =>
    [1.177 + 0.941 * Math.sin(a), z + 0.033 + 0.462 * Math.cos(a)] as const;
  for (let i = 0; i < 9; i++) {
    const [y0, z0] = path((i * turn) / 9),
      [y1, z1] = path(((i + 1) * turn) / 9);
    const v = (z0 + z1) / 2,
      y = (y0 + y1) / 2;
    b.box('glass', x, 0, 0, 2.247, Math.hypot(y1 - y0, z1 - z0), 0.013)
      .rotateX(Math.atan2(z1 - z0, y1 - y0))
      .translate(0, y, v);
    for (const s of [-1, 1]) {
      const u = x + s * 1.122;
      b.line('brass', [u, y0, z0], [u, y1, z1], 0.039, 6);
    }
  }
  for (const s of [-1, 1]) {
    b.box('steel', x + s * 1.125, 1.602, z - 0.431, 0.077, 1.081, 0.073);
    b.box('brass', x + s * 1.125, 1.117, z + 0.493, 0.075, 0.123, 0.066);
  }
}

function counter(b: RimeBuilder) {
  const x = -44,
    z = -79.34;
  b.box(walnut, x, 0.496, z, 4, 0.993, 0.891);
  b.box('steel', x, 0.121, z, 4, 0.239, 0.944, 0.036);
  for (let i = 0; i < 16; i++) {
    const u = x - 1.875 + i * 0.25;
    b.box(i % 2 ? 0x643a28 : 0x593421, u, 0.587, z + 0.446, 0.241, 0.814, 0.04);
  }
  b.box('brass', x, 0.979, z, 4, 0.102, 1.012);
  b.box('ivory', x, 1.049, z, 4, 0.079, 1.069, 0.037);
  for (const u of [-44.85, -43.67, -42.49]) {
    const v = -78.14;
    for (const dx of [-1, 1])
      for (const dz of [-1, 1])
        b.line(
          'steel',
          [u + dx * 0.194, 0.038, v + dz * 0.194],
          [u + dx * 0.137, 0.651, v + dz * 0.137],
          0.027,
          7,
        );
    b.ring('brass', u, 0.241, v, 0.246, 0.024, 16);
    b.rod('brass', u, 0.687, v, 0.279, 0.077, 18);
    b.rod('orange', u, 0.77, v, 0.28, 0.126, 18, 0.266);
    b.ball(leather, u, 0.825, v, 0.266, 0.05, 0.266, 16);
  }
  pastryCase(b);
  coffeeMachine(b);
}

// The barista leans over a cup, with a knitted collar and brass apron fasteners.
function barista(b: RimeBuilder) {
  const x = -45.161,
    z = -80.1;
  const fur = 0xc98d55,
    muzzle = 0xf2d1a2,
    jacket = 0x12636c;
  b.ball('rubber', x, 0.815, z, 0.347, 0.325, 0.302, 14);
  b.ball(jacket, x, 1.17, z, 0.385, 0.488, 0.332, 18);
  b.rod(0x1e363e, x, 1.055, z, 0.381, 0.195, 16, 0.374);
  b.rod(0x27444b, x, 1.532, z, 0.308, 0.135, 16, 0.335);
  b.rod(copper, x, 1.475, z, 0.32, 0.03, 16);
  const head = z + 0.146;
  b.ball(fur, x, 1.855, head + 0.07, 0.35, 0.303, 0.325, 18);
  for (const s of [-1, 1]) {
    const u = x + s * 0.17;
    b.line('steel', [u, 0.075, z], [u, 0.77, z], 0.146, 9);
    b.ball('rubber', u, 0.087, z + 0.075, 0.158, 0.097, 0.23, 9);
    b.line(copper, [u, 1.475, z + 0.18], [u, 1.145, z + 0.333], 0.028);
    b.rod('brass', u, 1.205, z + 0.322, 0.044, 0.045, 9);
    const arm = x + s * 0.34;
    b.ball(jacket, arm, 1.265, z + 0.096, 0.149, 0.233, 0.186, 11);
    b.line('steel', [arm, 1.23, z + 0.171], [arm + s * 0.045, 1.21, z + 0.514], 0.128, 10);
    b.line(
      'brass',
      [arm + s * 0.04, 1.21, z + 0.461],
      [arm + s * 0.045, 1.21, z + 0.505],
      0.131,
      10,
    );
    b.ball(fur, arm + s * 0.036, 1.194, z + 0.59, 0.12, 0.116, 0.162, 10);
    b.ball(fur, x + s * 0.244, 2.025, head, 0.123, 0.126, 0.088, 12);
    b.ball(teak, x + s * 0.259, 2.034, head + 0.055, 0.073, 0.077, 0.053, 10);
    const eye = x + 0.072 + s * 0.152;
    const front = head + 0.353 - s * 0.036;
    b.ball('black', eye, 1.884, front, 0.039, 0.052, 0.038, 10);
    b.ball('ivory', eye + 0.015, 1.902, front + 0.028, 0.012, 0.012, 0.012, 7);
    b.line(teak, [eye - 0.048, 1.955, front - 0.03], [eye + 0.035, 1.96, front - 0.044], 0.015);
  }
  b.ball(muzzle, x + 0.084, 1.748, head + 0.335, 0.201, 0.135, 0.148, 14);
  b.ball(0x291e1a, x + 0.119, 1.809, head + 0.466, 0.081, 0.046, 0.048, 12);
  b.line(teak, [x + 0.117, 1.737, head + 0.479], [x + 0.119, 1.794, head + 0.48], 0.009);
  cup(b, x + 0.312, 1.093, z + 0.84, 0xebbf8d);
}

function cafe(b: RimeBuilder) {
  if (import.meta.env.DEV) b.source('');
  barista(b);
  if (import.meta.env.DEV) b.source('rimeHall/Night Shift Café');
  b.box(walnut, -41.01, 2.172, -82.061, 9.98, 4.344, 0.272);
  b.box(teak, -45.843, 2.07, -80.532, 0.304, 4.14, 3.151);
  for (let i = 0; i < 15; i++)
    b.box(i % 2 ? 0x39271f : walnut, -45.463 + i * 0.399, 2.084, -81.904, 0.388, 4.168, 0.064);
  b.box('ivory', -41, 4.256, -80.408, 10, 0.56, 3.576, 0.085);
  b.box(teak, -42.84, 3.711, -79.23, 6.314, 0.771, 0.739, 0.151);
  b.box('brass', -42.849, 3.326, -79.23, 6.272, 0.062, 0.741);
  b.box('brass', -42.926, 3.535, -78.8, 5.856, 1.051, 0.191, 0.092);
  b.box('petrol', -42.926, 3.535, -78.692, 5.779, 0.987, 0.052, 0.025);
  b.panel(label('coffee'), -42.926, 3.535, -78.655, 5.649, 0.91);
  // Shelf lighting and crockery behind the espresso machine.
  for (const h of [1.223, 1.864, 2.505]) {
    b.box(teak, -42.57, h, -81.611, 5.834, 0.112, 0.549, 0.034);
    b.box('amber', -42.57, h - 0.048, -81.362, 5.74, 0.026, 0.057);
    for (let i = 0; i < 16; i++) {
      const u = -45.16 + i * 0.336;
      if (i % 4) {
        cup(b, u, h + 0.062, -81.526, i % 3 === 0 ? copper : 'ivory');
        if (i % 2 === 1) cup(b, u, h + 0.201, -81.526, 'ivory');
      } else {
        b.rod('rubber', u, h + 0.199, -81.527, 0.11, 0.286, 8);
        b.rod('brass', u, h + 0.351, -81.527, 0.123, 0.047, 8);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const u = -45.17 + i * 1.34;
    const profile = [
      [0.052, 0.343],
      [0.094, 0.315],
      [0.161, 0.271],
      [0.238, 0.191],
      [0.289, 0.102],
      [0.303, 0.042],
      [0.298, 0.01],
    ] as const;
    b.line('steel', [u, 3.322, -79.197], [u, 2.786, -79.197], 0.024);
    b.rod('brass', u, 2.797, -79.197, 0.079, 0.153, 12);
    b.add(
      'brass',
      new LatheGeometry(
        profile.map(([r, y]) => new Vector2(r, y)),
        24,
      ).translate(u, 2.421, -79.197),
    );
    b.ball('amber', u, 2.428, -79.197, 0.3, 0.046, 0.3, 14);
    b.ball('white', u, 2.414, -79.197, 0.222, 0.063, 0.221, 12);
  }
  counter(b);
  b.box('steel', -40.193, 4.628, -79.346, 1.501, 0.311, 0.798, 0.082);
  for (let i = 0; i < 3; i++) foliage(b, -40.542 + i * 0.436, 4.676, -79.325, 0.559, 24);
  for (let i = 0; i < 7; i++)
    foliage(b, -39.686 - 0.103 * Math.sin(i), 4.487 - i * 0.239, -78.848, 0.302, 8);
}

function serviceDoor(b: RimeBuilder) {
  b.box('ivory', -37.84, 2.175, -78.94, 3.68, 4.35, 0.28, 0.082);
  b.box('ivory', -36.14, 2.17, -80.47, 0.28, 4.34, 3.281, 0.074);
  b.box('steel', -37.84, 0.184, -78.795, 3.66, 0.362, 0.089);
  const x = -37.422;
  b.box('steel', x, 1.585, -78.749, 1.702, 3.17, 0.238, 0.115);
  b.box('brass', x, 1.522, -78.624, 1.488, 3.044, 0.106, 0.051);
  b.box('orange', x, 1.504, -78.547, 1.381, 2.978, 0.115, 0.056);
  b.box('steel', x, 1.994, -78.476, 0.5, 1.159, 0.111, 0.055);
  b.box('brass', x, 1.994, -78.414, 0.422, 1.081, 0.048, 0.024);
  b.box('petrol', x, 1.994, -78.382, 0.362, 1.01, 0.047, 0.023);
  b.box('brass', x, 0.155, -78.476, 1.326, 0.296, 0.029);
  b.box('brass', x, 3.427, -78.726, 0.913, 0.248, 0.18, 0.086);
  b.box('amber', x, 3.427, -78.631, 0.778, 0.131, 0.039, 0.018);
  for (const h of [0.484, 1.433, 2.415]) {
    b.box('steel', x - 0.706, h, -78.488, 0.151, 0.239, 0.115, 0.033);
    b.rod('brass', x - 0.62, h, -78.451, 0.032, 0.24, 7);
  }
  b.box('steel', x + 0.486, 1.072, -78.406, 0.156, 0.323, 0.119, 0.047);
  b.line('brass', [x + 0.502, 1.071, -78.313], [x + 0.22, 1.071, -78.313], 0.028);
  b.box('rubber', x, 0.013, -77.922, 1.269, 0.026, 0.86);
  for (let i = 0; i < 14; i++) b.box(0x44332f, x, 0.029, -78.296 + 0.058 * i, 1.21, 0.019, 0.027);
  for (const s of [-1, 1]) {
    const u = x - 0.405 + s * 0.122;
    b.box('orange', u, 0.068, -77.886, 0.188, 0.083, 0.392, 0.035);
    b.box('steel', u, 0.152, -77.886, 0.189, 0.155, 0.39, 0.069);
    b.rod('steel', u, 0.256, -77.958, 0.113, 0.324, 10, 0.103);
    b.rod('orange', u, 0.431, -77.958, 0.116, 0.052, 10);
    b.rod('rubber', u, 0.46, -77.958, 0.089, 0.012, 10);
    for (const h of [0.219, 0.268, 0.317]) b.box(copper, u, h, -77.849, 0.106, 0.017, 0.024);
  }
}

function trolley(b: RimeBuilder, x: number, z: number) {
  b.box('steel', x, 0.26, z, 1.314, 0.122, 0.814, 0.06);
  b.box('brass', x, 0.31, z, 1.352, 0.084, 0.832, 0.04);
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const u = x + d * 0.477,
        v = z + s * 0.346;
      b.line('rubber', [u, 0.149, v - 0.066], [u, 0.149, v + 0.066], 0.148, 12);
      b.line('brass', [u, 0.149, v - 0.076], [u, 0.149, v + 0.076], 0.076, 9);
    }
    b.rod('steel', x + 0.556, 0.794, z + s * 0.248, 0.026, 0.964, 8);
  }
  b.line('rubber', [x + 0.556, 1.266, z - 0.264], [x + 0.556, 1.266, z + 0.264], 0.038);
  for (let i = 0; i < 2; i++) {
    const u = x - 0.038,
      y = 0.548 + i * 0.4,
      w = 1.162 - 0.192 * i,
      d = 0.727 - 0.076 * i;
    b.box(i ? 0x515c6b : 0x425263, u, y, z, w, 0.393, d, 0.083);
    b.box('steel', u, y + 0.055, z, w + 0.015, 0.047, d + 0.013, 0.018);
    for (const s of [-1, 1]) {
      b.box('orange', u + s * 0.32, y, z, 0.046, 0.404, d + 0.024, 0.022);
      for (const q of [-1, 1])
        b.box('brass', u + s * 0.191, y + 0.041, z + (q * d) / 2, 0.055, 0.139, 0.032, 0.016);
    }
  }
}

export function rimeHall(b: RimeBuilder) {
  if (b.far) {
    for (const x of seats) {
      if (import.meta.env.DEV) b.source(`rimeHall/Lounge row#${x}`);
      b.box('orange', x, 0.518, -69.55, 5.894, 1.036, 1.322);
    }
    if (import.meta.env.DEV) b.source('rimeHall/Night Shift Café');
    b.box('ivory', -41, 2.14, -80.737, 10, 4.28, 3.765);
    return;
  }
  if (import.meta.env.DEV) b.source('rimeHall/Insulated ribs');
  ribs(b);
  if (import.meta.env.DEV) b.source('rimeHall/Runners');
  runners(b);
  lounge(b);
  if (import.meta.env.DEV) b.source('rimeHall/Wayfinding');
  wayfinding(b);
  if (import.meta.env.DEV) b.source('rimeHall/End wall');
  endWall(b);
  cafe(b);
  if (import.meta.env.DEV) b.source('rimeHall/Service door');
  serviceDoor(b);
  if (import.meta.env.DEV) b.source('rimeHall/Freight trolley');
  trolley(b, -39.45, -77.93);
}
