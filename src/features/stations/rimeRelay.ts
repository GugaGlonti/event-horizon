import {
  CatmullRomCurve3,
  ExtrudeGeometry,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { RimeBuilder, RimeMaterial } from './rimeBuilder';
import { june } from './rimeOwl';
import { signCanvas } from './signCanvas';

type Pt = [number, number, number];
const tau = 2 * Math.PI,
  half = Math.PI / 2;
const bronze = 0x9e6335,
  copper = 0xc67036,
  dark = 0x1e1e25,
  teak = 0x663b29,
  ink = 0x19232d,
  gold = 0xebad5b;
const both = [-1, 1];
const perch = -5.9;

function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => void,
) {
  const canvas = signCanvas();
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Missing relay panel context');
  draw(c);
  return canvas;
}

function envelope(b: RimeBuilder) {
  const far = b.far;
  const n = far ? 40 : 88;
  b.rod('steel', 0, -0.116, 0, 10.99, 0.198, n);
  b.rod(far ? 'steel' : 0x5a5360, 0, -0.021, 0, 10.94, 0.042, n);
  b.rod('ivory', 0, 4.87, 0, 10.987, 0.63, n, 10.68);
  b.rod('steel', 0, 5.23, 0, 10.72, 0.126, n);
  b.rod('ivory', 0, 5.39, 0, 10.67, 0.208, n, 10.04);
  b.ring('brass', 0, 5.473, 0, 9.2, 0.047, n);
  b.ring('amber', 0, 4.94, 0, 10.9, 0.043, n);
  b.ring('steel', 0, 4.544, 0, 10.92, 0.057, n);
  b.ring('brass', 0, 0.015, 0, 10.982, 0.04, n);
  // The bridge enters through the 30° opening centred on local −45°.
  const angles = [-30, -21, 12, 40, 66, 92, 118, 144, 170, 196, 222, 248, 274, 300];
  for (const [i, degrees] of angles.entries()) {
    const t = (degrees * tau) / 360,
      s = Math.sin(t),
      c = Math.cos(t);
    const pole = (m: RimeMaterial, y: number, r: number, w: number, h: number, d: number) =>
      b.box(m, r * s, y, -r * c, w, h, d, 0, -t);
    pole('ivory', 2.315, 10.64, 0.302, 4.628, 0.636);
    if (!far) {
      pole('steel', 2.38, 10.318, 0.116, 3.719, 0.037);
      pole('brass', 0.416, 10.31, 0.284, 0.786, 0.069);
      pole('steel', 0.093, 10.27, 0.316, 0.172, 0.122);
      b.line('ivory', [10.62 * s, 3.93, -10.62 * c], [9.85 * s, 4.626, -9.85 * c], 0.164);
      b.line('steel', [10.425 * s, 3.923, -10.425 * c], [9.741 * s, 4.569, -9.741 * c], 0.082);
      b.line('ivory', [9.91 * s, 4.579, -9.91 * c], [5.83 * s, 4.579, -5.83 * c], 0.152);
    }
    const next = angles[i + 1];
    if (next === undefined) continue;
    const arc = ((next - degrees) * tau) / 360,
      angle = t + arc / 2;
    const mid = 10.72 * Math.cos(arc / 2),
      span = 2 * 10.72 * Math.sin(arc / 2);
    function band(m: RimeMaterial, y: number, h: number, d: number, dr = 0, margin = 0.06) {
      return b.box(
        m,
        (mid + dr) * Math.sin(angle),
        y,
        -(mid + dr) * Math.cos(angle),
        span - margin,
        h,
        d,
        0,
        -angle,
      );
    }
    band(far ? 'window' : 'glass', 2.116, 3.902, 0.041);
    band('orange', 0.109, 0.218, 0.366, 0.046);
    band('steel', 0.241, 0.07, 0.472, 0.034);
    band('steel', 4.26, 0.604, 0.537, 0.046);
    band('ivory', 4.402, 0.286, 0.62, 0.033);
    if (!far) {
      band('quilt', 0.126, 0.16, 0.093, -0.159, 0.277);
      band('steel', 0.103, 0.196, 0.48);
      band('amber', 0.129, 0.041, 0.018, -0.245, 0.581);
      band('brass', 0.219, 0.027, 0.039, -0.202, 0.277);
      band('amber', 4.123, 0.042, 0.024, -0.231, 0.372);
      band('black', 3.981, 0.101, 0.551, 0, 0.219);
      band('brass', 4.258, 0.032, 0.03, -0.236, 0.274);
      band('ivory', 0.132, 0.062, 0.047, 0.246, 0.253);
    }
  }
  b.box('steel', -7.255, 4.184, -7.255, 5.32, 0.741, 0.479, 0, Math.PI / 4);
  b.box('amber', -7.072, 3.988, -7.072, 4.77, 0.046, 0.017, 0, Math.PI / 4);
  if (far) return;
  b.rod('quilt', 0, 4.561, 0, 10.33, 0.034, 72);
  b.rod('steel', 0, 4.473, 0, 5.949, 0.141, 48);
  b.ring('amber', 0, 4.386, 0, 5.815, 0.039);
  b.rod('petrol', 0, 4.43, 0, 4.738, 0.19, 48);
  b.ring('brass', 0, 4.312, 0, 4.622, 0.043);
  // Central overhead and a pendant above the watch. Amber edge lamps remain
  // geometrical emitters to avoid a point light per rim or window.
  for (const d of [0, -7.717, 7.61]) {
    const y = d === 0 ? 3.96 : 3.112;
    const r = d === 0 ? 1.926 : 1.074;
    for (const s of both) b.rod('brass', s * r * 0.682, (y + 4.51) / 2, d, 0.046, 4.51 - y, 10);
    b.rod('steel', 0, y + 0.151, d, 1.082 * r, 0.215, 48);
    b.ring('amber', 0, y + 0.086, d, 1.079 * r, 0.037);
    b.rod('brass', 0, y + 0.026, d, r, 0.153, 48);
    b.rod('steel', 0, y - 0.06, d, 0.947 * r, 0.131, 48);
    b.rod('window', 0, y - 0.139, d, 0.832 * r, 0.058, 48);
    b.ring('amber', 0, y - 0.148, d, r * 0.84, 0.034);
    b.ring('brass', 0, y - 0.156, d, r * 0.761, 0.025);
    b.rod('white', 0, y - 0.174, d, r * 0.731, 0.043, 48);
  }
  // Recessed central runner and radial floor plates.
  for (const r of [2.4, 5.3, 7.62, 9.753]) b.ring('black', 0, 0.001, 0, r, 0.009, 64);
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24;
    b.line(
      'black',
      [2.4 * Math.sin(a), 0.001, 2.4 * Math.cos(a)],
      [10.23 * Math.sin(a), 0.001, 10.23 * Math.cos(a)],
      0.006,
      5,
    );
  }
  const runner = paint(192, 256, (c) => {
    c.fillStyle = '#242127';
    c.fillRect(0, 0, 192, 256);
    for (let i = 0; i <= 12; i++)
      for (let j = 0; j <= 16; j++) {
        const x = 16 * i + (j % 2) * 8,
          y = j * 16;
        c.fillStyle = '#17151b';
        c.beginPath();
        c.arc(x, y, 6.7, 0, tau);
        c.fill();
        c.fillStyle = '#30282a';
        c.beginPath();
        c.arc(x, y - 0.8, 6.1, 0, tau);
        c.fill();
      }
  });
  for (let i = 0; i < 6; i++)
    b.panel(runner, 0, 0, 0, 1.768, 3.238)
      .rotateX(-half)
      .translate(-0.732, 0.023, -8.096 + 3.238 * i);
  for (const s of both) {
    const x = -0.732 + s * 0.948;
    b.box('steel', x, 0.01, 0, 0.184, 0.023, 19.812);
    b.box('black', x, 0.024, 0, 0.116, 0.008, 19.792);
    b.box('cyan', x, 0.03, 0, 0.044, 0.008, 19.74);
  }
}

function furniture(b: RimeBuilder) {
  const shape = new Shape();
  shape.moveTo(0.393, 2.882);
  shape.lineTo(0.393, 2.221);
  shape.quadraticCurveTo(0.393, 1.911, 0.731, 1.911);
  shape.quadraticCurveTo(1.233, 1.911, 1.233, 1.389);
  shape.lineTo(1.233, -2.14);
  shape.quadraticCurveTo(1.233, -2.99, 2.029, -2.99);
  shape.lineTo(3.008, -2.99);
  shape.quadraticCurveTo(3.331, -2.99, 3.331, -2.648);
  shape.lineTo(3.331, 2.751);
  shape.quadraticCurveTo(3.331, 3.076, 2.962, 3.076);
  shape.lineTo(0.721, 3.076);
  shape.quadraticCurveTo(0.393, 3.076, 0.393, 2.882);
  shape.closePath();
  for (const [kind, y, depth, bevel] of [
    [dark, 0.038, 0.859, 0.009],
    ['brass', 0.818, 0.083, 0.012],
    ['steel', 0.87, 0.084, 0.028],
  ] as const)
    b.add(
      kind,
      new ExtrudeGeometry(shape, {
        depth,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        curveSegments: 8,
      })
        .scale(1, 0.91, 1)
        .rotateX(-half)
        .translate(0, y, -5.624),
    );
  for (let j = 0; j < 4; j++) {
    const z = -6.386 + j * 0.781;
    b.box('petrol', 1.22, 0.444, z, 0.069, 0.732, 0.777, 0.027);
    for (const y of [0.249, 0.597]) {
      b.box('steel', 1.177, y, z, 0.023, 0.303, 0.739, 0.009);
      b.box(bronze, 1.145, y + 0.083, z, 0.043, 0.058, 0.17, 0.013);
    }
    b.box('amber', 1.171, 0.094, z - 0.366, 0.018, 0.033, 0.091);
  }
  for (const z of [-8.294, -7.924, -7.554]) {
    b.box(ink, 0.389, 0.435, z, 0.065, 0.719, 0.331, 0.031);
    b.box('brass', 0.351, 0.709, z, 0.027, 0.039, 0.096);
    b.box('amber', 0.351, 0.112, z, 0.012, 0.034, 0.088);
  }
  b.box('petrol', 1.474, 1.079, -7.686, 1.191, 0.204, 0.415, 0.041, -0.133);
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * 0.201;
    b.box(ink, u, 1.151, 0.048, 0.193, 0.173, 0.341, 0.029)
      .rotateX(0.421)
      .rotateY(-0.133)
      .translate(1.474, 0, -7.686);
    for (const j of both)
      b.box(i === 2 ? 'white' : 'amber', u, 0.104, j * 0.067, 0.131, 0.034, 0.088, 0.009)
        .rotateX(0.421)
        .translate(0, 1.151, 0.048)
        .rotateY(-0.133)
        .translate(1.474, 0, -7.686);
  }
  // The curved return supports the brass rail.
  b.rod('steel', 0.322, 0.403, perch, 0.044, 0.799, 18);
  b.rod(bronze, 0.322, 0.062, perch, 0.081, 0.117);
  b.rod('brass', 0.322, 0.008, perch, 0.123, 0.016);
  b.rod(bronze, 0.322, 0.794, perch, 0.058, 0.108);
  b.line(bronze, [0.322, 0.83, perch], [1.281, 0.83, perch], 0.046, 18);
  b.ball('brass', 0.322, 0.83, perch, 0.058, 0.058, 0.058);
  b.line('brass', [0.602, 0.83, perch], [0.965, 0.83, perch], 0.052, 18);
  if (import.meta.env.DEV) b.source('');
  june(b, 0.78, perch);
}

function wave(i: number) {
  return paint(288, 128, (c) => {
    const g = c.createRadialGradient(144, 64, 8, 144, 64, 154);
    g.addColorStop(0, '#2b5443');
    g.addColorStop(1, '#0b171b');
    c.fillStyle = g;
    c.fillRect(0, 0, 288, 128);
    c.strokeStyle = '#416759';
    c.lineWidth = 0.72;
    c.beginPath();
    for (let j = 0; j <= 288; j += 16) {
      c.moveTo(j, 0);
      c.lineTo(j, 128);
      c.moveTo(0, j);
      c.lineTo(288, j);
    }
    c.stroke();
    c.shadowColor = '#69ffbd';
    c.shadowBlur = 9;
    c.lineWidth = 2;
    c.strokeStyle = '#b9ffcf';
    c.beginPath();
    for (let j = 0; j < 288; j++) {
      const a = j + i * 33;
      const amp = 1.5 + 37 * Math.sin(a / 53) ** 18 + 19 * Math.cos(a / 18) ** 32;
      c.lineTo(j, 65 + amp * Math.sin(a * 1.72) + amp * 0.31 * Math.cos(a * 4.179));
    }
    c.stroke();
    c.stroke();
    c.fillStyle = '#b9ffcf';
    c.font = '11px monospace';
    c.fillText(['NIGHT RELAY', 'RX 01', 'RX 02', 'RX 03'][i] ?? 'RX', 12, 16);
    c.fillText('RIME', 244, 116);
  });
}
function dial(timer = false) {
  return paint(192, 168, (c) => {
    c.fillStyle = timer ? '#bfa37e' : '#ffb84f';
    c.fillRect(0, 0, 192, 168);
    const cx = 96,
      cy = timer ? 84 : 153,
      r = timer ? 75 : 124;
    c.font = 'bold 14px monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 60; i++) {
      c.save();
      c.translate(cx, cy);
      c.rotate(timer ? (i * tau) / 60 : i * 0.023 - 0.68);
      c.fillStyle = !timer && i > 45 ? '#9b2516' : '#231817';
      c.fillRect(-1, -r, 2, i % 5 === 0 ? 10 : 4);
      if (i % 5 === 0) c.fillText(String(i), 0, 20 - r);
      c.restore();
    }
    c.save();
    c.translate(cx, cy);
    c.rotate(timer ? 0.26 : -0.31);
    c.fillStyle = '#951f16';
    c.fillRect(-2, -r + 6, 4, r);
    c.beginPath();
    c.arc(0, 0, 10, 0, tau);
    c.fill();
    c.restore();
  });
}
function deskRadio(b: RimeBuilder) {
  const x = 2.536,
    z = -5.376,
    turn = -1.173;
  function fixture(
    m: RimeMaterial,
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    l: number,
    bevel = 0,
  ) {
    b.box(m, u, y, d, w, h, l, bevel).rotateY(turn).translate(x, 0, z);
  }
  function disc(m: RimeMaterial, u: number, y: number, d: number, r: number, h: number) {
    b.rod(m, 0, 0, 0, r, h, 28).rotateX(half).translate(u, y, d).rotateY(turn).translate(x, 0, z);
  }
  function screen(
    c: HTMLCanvasElement | OffscreenCanvas,
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
  ) {
    b.panel(c, u, y, d, w, h).rotateY(turn).translate(x, 0, z);
  }
  fixture('brass', 0, 1.31, 0, 1.886, 0.656, 0.577, 0.067);
  fixture(ink, 0, 1.31, 0.044, 1.858, 0.634, 0.563, 0.052);
  fixture('steel', 0, 1.305, 0.314, 1.751, 0.534, 0.043, 0.018);
  fixture('black', -0.448, 1.407, 0.334, 0.758, 0.235, 0.034, 0.014);
  screen(wave(0), -0.448, 1.407, 0.353, 0.714, 0.201);
  const meter = dial();
  for (const a of [0.072, 0.339]) {
    fixture('brass', a, 1.439, 0.347, 0.243, 0.189, 0.023);
    screen(meter, a, 1.439, 0.361, 0.217, 0.16);
  }
  for (let i = 0; i < 5; i++) {
    fixture('black', -0.741 + i * 0.112, 1.207, 0.342, 0.1, 0.076, 0.044);
    fixture(i === 2 ? 'white' : 'amber', -0.741 + i * 0.112, 1.21, 0.37, 0.067, 0.041, 0.016);
  }
  for (const [u, r] of [
    [-0.121, 0.057],
    [0.192, 0.134],
    [0.432, 0.043],
  ] as const) {
    disc('brass', u, 1.204, 0.374, r, 0.079);
    disc(dark, u, 1.204, 0.418, 0.85 * r, 0.066);
    disc('brass', u, 1.204, 0.456, 0.751 * r, 0.022);
    disc(bronze, u, 1.204, 0.466, 0.692 * r, 0.009);
    for (let i = 0; i < 18; i++) {
      const a = (i * tau) / 18;
      disc(
        dark,
        u + 0.82 * r * Math.sin(a),
        1.204 + 0.82 * r * Math.cos(a),
        0.451,
        0.031 * r,
        0.011,
      );
    }
    fixture(gold, u, 1.204 + r * 0.472, 0.473, 0.012, r * 0.32, 0.005);
  }
  fixture(dark, 0.669, 1.307, 0.347, 0.344, 0.413, 0.023);
  for (let i = 0; i < 17; i++)
    fixture('steel', 0.518 + i * 0.019, 1.307, 0.361, 0.007, 0.395, 0.009);
  for (let i = 0; i < 13; i++)
    fixture('steel', 0.669, 1.133 + i * 0.029, 0.366, 0.323, 0.006, 0.008);
  // Receiver rack. Each deck has an open reel pair over illuminated tape controls.
  fixture(dark, 0.346, 1.976, 0.037, 0.826, 0.708, 0.455, 0.033);
  for (const u of [0.159, 0.526]) {
    disc('brass', u, 2.088, 0.288, 0.174, 0.059);
    disc('steel', u, 2.088, 0.316, 0.158, 0.021);
    disc('black', u, 2.088, 0.349, 0.052, 0.054);
    disc('brass', u, 2.088, 0.38, 0.021, 0.022);
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3;
      disc(dark, u + 0.099 * Math.sin(a), 2.088 + 0.099 * Math.cos(a), 0.33, 0.047, 0.009);
    }
  }
  for (let j = 0; j < 6; j++)
    fixture(j % 2 ? 'amber' : 'brass', 0.063 + j * 0.113, 1.763, 0.282, 0.076, 0.052, 0.074);
  fixture('steel', -0.536, 2.008, -0.172, 0.904, 0.752, 0.169);
  fixture(0x93542b, -0.536, 2.008, -0.071, 0.85, 0.66, 0.082);
  for (let i = 0; i < 3; i++) {
    const u = -0.817 + i * 0.262,
      y = i === 1 ? 2.063 : 1.923;
    fixture('ivory', u, y, 0.009, 0.235, 0.28, 0.021);
    screen(
      paint(138, 138, (c) => {
        c.fillStyle = ['#7b8498', '#d98b60', '#658bac'][i] ?? '#a34';
        c.fillRect(0, 0, 138, 138);
        c.fillStyle = '#fdde9b';
        c.beginPath();
        c.arc(98, 36, 13, 0, tau);
        c.fill();
        for (let k = 0; k < 4; k++) {
          c.fillStyle = ['#dde3e4', '#8993a3', '#595970', '#2d354c'][k] ?? '#769';
          c.beginPath();
          c.moveTo(0, 138);
          for (let j = 0; j <= 12; j++)
            c.lineTo(j * 12, 43 + 17 * k + 21 * Math.sin(i + k + j * 0.58) + 5 * Math.cos(j * 11));
          c.lineTo(138, 138);
          c.fill();
        }
      }),
      u,
      y,
      0.024,
      0.214,
      0.215,
    );
    disc('brass', u, y + 0.118, 0.038, 0.019, 0.012);
  }
}

function archives(b: RimeBuilder) {
  const x = 3.177;
  b.box(teak, x, 1.946, -5.781, 0.216, 2.066, 5.201, 0.039);
  for (const y of [1.046, 1.667, 2.381, 2.939]) {
    b.box(dark, x - 0.176, y, -5.781, 0.59, 0.071, 5.184, 0.031);
    b.box('brass', x - 0.471, y, -5.781, 0.016, 0.026, 5.132);
  }
  for (const z of [-8.306, -6.719, -4.357, -3.23])
    b.box(dark, x - 0.21, 1.986, z, 0.535, 1.945, 0.042);
  for (let i = 0; i < 3; i++) {
    const z = -7.956 + i * 0.546;
    b.box('steel', 2.862, 2.019, z, 0.478, 0.518, 0.532, 0.055);
    b.box('black', 2.607, 2.019, z, 0.045, 0.457, 0.497, 0.021);
    b.panel(wave(i + 1), 2.579, 2.019, z, 0.432, 0.361, -half);
  }
  for (let i = 0; i < 18; i++) {
    const z = -6.563 + i * 0.156,
      y = 2.622 + 0.019 * Math.cos(i * 23);
    b.box(
      [ink, teak, 0x243b3d, 0x642e24][i % 4] ?? ink,
      2.896,
      y,
      z,
      0.328,
      (y - 2.418) * 2,
      0.143,
      0.017,
    );
    for (const dy of [-0.115, 0.114]) b.box(bronze, 2.729, y + dy, z, 0.008, 0.018, 0.138);
    b.box('brass', 2.723, y + 0.03, z, 0.009, 0.078, 0.115);
    b.text(String(i + 1).padStart(2, '0'), 2.716, y + 0.033, z, 0.074, 0.04, -half, '#312119');
  }
  for (const y of [1.365, 2.006, 2.636]) {
    b.box(ink, 2.907, y, -3.597, 0.401, 0.369, 0.646, 0.028);
    b.box(bronze, 2.702, y, -3.597, 0.017, 0.031, 0.632);
    for (const z of [-3.769, -3.421]) b.box('brass', 2.678, y, z, 0.032, 0.124, 0.063);
  }
  b.rod(copper, 2.89, 2.868, -6.788, 0.224, 0.358, 18, 0.27);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39,
      r = 0.128 + 0.055 * (i % 6);
    const y = 3.12 + 0.089 * Math.cos(i);
    const xx = 2.83 + r * Math.cos(a),
      z = -6.814 + r * Math.sin(a);
    b.line(0x7d792d, [2.89, 3.015, -6.788], [xx, y, z], 0.007, 5);
    b.ball(i % 3 ? 0x668223 : 0x9ca632, 0, 0, 0, 0.057, 0.161, 0.026, 7)
      .rotateX(0.907)
      .rotateY(a)
      .translate(xx, y, z);
  }
  for (let i = 0; i < 9; i++)
    b.ball(i % 2 ? 0x527113 : 0x9ca632, 0, 0, 0, 0.062, 0.121, 0.023, 7)
      .rotateZ(i % 2 ? 0.588 : -0.588)
      .translate(2.48, 2.996 - i * 0.091, -6.656 + i * 0.028);
}
function desktop(b: RimeBuilder) {
  const x = 1.647,
    z = -5.605,
    a = -0.84;
  b.box(0x5f261d, x, 0.996, z, 0.619, 0.027, 0.441, 0.012, a);
  for (const i of both) {
    const u = i * 0.143;
    b.box(0xf6d499, u, 1.022, 0, 0.284, 0.031, 0.419, 0.01).rotateY(a).translate(x, 0, z);
    const page = paint(320, 480, (c) => {
      c.fillStyle = '#ffedcd';
      c.fillRect(0, 0, 320, 480);
      c.fillStyle = '#492926';
      c.font = 'italic 24px cursive';
      c.fillText(i < 0 ? 'Rime Survey' : 'Eighteenth year', 24, 39);
      c.font = 'italic 17px cursive';
      for (let k = 0; k < 15; k++) {
        const y = 76 + 26 * k;
        c.fillStyle = '#c59772';
        c.fillRect(20, y, 280, 1);
        const notes =
          i < 0
            ? [
                'Night watch. Another storm',
                'has moved in from the west.',
                'Snow on the lower windows.',
                '',
                'Checked the board at dawn.',
                'No answer, only a little',
                'whistle under the static.',
                '',
                'Tightened the feed belt.',
                'Fresh tape on both spools.',
                'Still plenty of coffee.',
                '',
                'The lights came on across',
                'the ridge just before dusk.',
                'Green again.',
              ]
            : [
                'A quiet watch, the snow',
                'always coming in sideways.',
                'The lights at the end of',
                'the runway are visible again.',
                '',
                'Receiver tuned and ready.',
                'Both channels clear.',
                '',
                'A pilot here for coffee.',
                'Two ships in the distance.',
                'Still keeping watch.',
                '',
                'A little more light each day.',
                '',
                '     Juniper',
              ];
        c.fillStyle = '#423338';
        c.fillText(notes[k] ?? '', 25, y - 3);
      }
    });
    b.panel(page, 0, 0, 0, 0.282, 0.416)
      .rotateX(-half)
      .rotateZ(i * 0.037)
      .translate(u, 1.043, 0)
      .rotateY(a)
      .translate(x, 0, z);
  }
  b.box(0x941b14, 0, 1.042, 0.155, 0.014, 0.006, 0.221).rotateY(a).translate(x, 0, z);
  b.line('orange', [1.32, 0.991, -5.234], [1.571, 0.991, -5.144], 0.009, 6);
  b.line('brass', [1.571, 0.991, -5.144], [1.602, 0.991, -5.133], 0.01);
  const mx = 1.539,
    mz = -4.965;
  b.rod('ivory', mx, 1.08, mz, 0.081, 0.192, 32, 0.093);
  b.ring(ink, mx, 1.178, mz, 0.092, 0.008, 26);
  b.rod(0x321f18, mx, 1.177, mz, 0.085, 0.003, 32);
  b.add('ivory', new TorusGeometry(0.059, 0.014, 7, 18))
    .rotateY(-1.12)
    .translate(mx + 0.041, 1.076, mz + 0.083);
  // Wear through the ivory enamel on the coffee cup.
  b.ring(teak, mx, 0.992, mz, 0.081, 0.003, 32);
  for (let i = 0; i < 27; i++) {
    const a = 2.39 * i;
    const r = i % 5 === 0 ? 0.013 : 0.006;
    b.ball(
      i % 3 === 0 ? teak : bronze,
      mx + 0.08 * Math.sin(a),
      0.994 + r * Math.sin(53 * i),
      mz + 0.08 * Math.cos(a),
      r,
      r,
      r,
      6,
    );
  }
  b.box('steel', 1.769, 1.108, -4.665, 0.294, 0.252, 0.148, 0.026, -1.19);
  b.panel(dial(true), 1.694, 1.108, -4.636, 0.238, 0.218, -1.19);
  const base: Pt = [2.141, 1.07, -6.458],
    elbow: Pt = [2.24, 1.825, -6.653],
    top: Pt = [1.756, 2.177, -6.186];
  b.rod('brass', base[0], 1.026, base[2], 0.171, 0.087, 26, 0.093);
  b.line('brass', base, elbow, 0.022);
  b.line('brass', elbow, top, 0.025);
  for (const p of [base, elbow, top]) b.ball('brass', ...p, 0.059, 0.059, 0.059);
  b.rod(bronze, top[0], 2.113, top[2], 0.067, 0.096, 24);
  b.rod(0x935438, top[0], 2.024, top[2], 0.189, 0.109, 32, 0.089);
  b.rod(bronze, top[0], 1.949, top[2], 0.246, 0.065, 32, 0.189);
  b.ring('brass', top[0], 2.079, top[2], 0.09, 0.01, 24);
  b.ring(gold, top[0], 1.916, top[2], 0.246, 0.013, 32);
  b.rod('white', top[0], 1.914, top[2], 0.235, 0.009, 32);
  b.ball('white', top[0], 1.905, top[2], 0.087, 0.067, 0.087);
  b.rod(ink, 1.672, 1.012, -6.14, 0.135, 0.06, 20, 0.089);
  const curve = new CatmullRomCurve3([
    new Vector3(1.672, 1.026, -6.14),
    new Vector3(1.568, 1.283, -6.016),
    new Vector3(1.352, 1.402, -5.875),
  ]);
  b.add('brass', new TubeGeometry(curve, 16, 0.014, 8, false));
  b.rod('brass', 1.672, 1.039, -6.14, 0.073, 0.035, 22);
  b.box('brass', 0, 0, 0, 0.126, 0.213, 0.132, 0.055)
    .rotateZ(0.97)
    .rotateY(-0.22)
    .translate(1.352, 1.481, -5.875);
  for (let i = 0; i < 8; i++)
    b.rod(ink, 0, -0.045 + i * 0.013, 0, 0.068, 0.007, 18)
      .rotateZ(0.97)
      .rotateY(-0.22)
      .translate(1.352, 1.481, -5.875);
}
// Small contact gradients belong to the same static atlas as the instruments.
// They keep the props grounded without adding a light or a shadow map.
function contacts(b: RimeBuilder) {
  function wash(
    w: number,
    d: number,
    x: number,
    h: number,
    z: number,
    turn: number,
    col: string,
    falloff: number,
  ) {
    const map = paint(96, 96, (c) => {
      const g = c.createRadialGradient(48, 48, falloff, 48, 48, 48);
      g.addColorStop(0, col);
      g.addColorStop(1, '#14080b00');
      c.fillStyle = g;
      c.fillRect(0, 0, 96, 96);
    });
    b.panel(map, 0, 0, 0, w, d).rotateX(-half).rotateY(turn).translate(x, h, z);
  }
  wash(1.76, 1.42, 1.816, 0.983, -6.082, 0, '#ffb341bb', 4);
  wash(1.26, 0.77, 1.605, 0.984, -5.583, -0.84, '#130913ee', 21);
  wash(0.621, 0.459, 1.502, 0.984, -4.915, -0.84, '#130913e6', 9);
  wash(0.63, 0.39, 1.718, 0.984, -4.631, -1.19, '#130913dd', 14);
  wash(0.52, 0.38, 1.636, 0.985, -6.126, -0.84, '#130913d6', 13);
  wash(3.83, 6.879, 2.139, 0.014, -5.694, 0, '#130913df', 26);
  wash(0.79, 1.189, 0.319, 0.015, -5.945, 0, '#130913ad', 11);
}
export function rimeRelay(b: RimeBuilder) {
  if (import.meta.env.DEV) b.source('rimeRelay/Watch room');
  envelope(b);
  if (b.far) return;
  if (import.meta.env.DEV) b.source('rimeRelay/Radio desk');
  furniture(b);
  if (import.meta.env.DEV) b.source('rimeRelay/Radio receiver');
  deskRadio(b);
  if (import.meta.env.DEV) b.source('rimeRelay/Log archive');
  archives(b);
  if (import.meta.env.DEV) b.source('rimeRelay/Desk instruments');
  desktop(b);
  if (import.meta.env.DEV) b.source('');
  contacts(b);
}
