import {
  benches,
  cafe,
  pots,
  salon,
  salonArc,
  stoolAngles,
  tables,
} from '@/engine/stations/mantaLounge';
import {
  brass,
  bronze,
  bulb,
  chrome,
  ebony,
  glass,
  type LoungeBuilder,
  oak,
  plaster,
  red,
  stone,
  strip,
  velvet,
  walnut,
} from './mantaShapes';

function lamp(m: LoungeBuilder, x: number, z: number, y: number, h: number, r: number) {
  m.rod(brass, x, y + 0.026, z, r * 0.8, 0.052);
  m.rod(brass, x, y + h * 0.5, z, h > 0.5 ? 0.037 : 0.043, h, 10);
  m.rod(bronze, x, y + h, z, r * 0.56, 0.045, 12);
  m.ball(bulb, x, y + h + 0.056, z, r, r * 0.96, r, 14);
}

function conversationPit(m: LoungeBuilder) {
  const { x, z, radius: r } = salon;
  const { start: a, end: b, segments: n } = salonArc;
  m.part('Conversation pit');
  m.rod(velvet, x, 0.008, z, r - 0.15, 0.012, 64);
  m.revolve(
    stone,
    x,
    z,
    [
      [3.89, 0.01],
      [3.89, 0.234],
      [4.12, 0.234],
    ],
    72,
    a,
    b,
  );
  m.revolve(
    brass,
    x,
    z,
    [
      [r, 0.002],
      [r, 0.117],
      [r - 0.37, 0.117],
      [r - 0.37, 0.224],
      [r - 0.73, 0.224],
      [r - 0.73, 0.01],
    ],
    72,
    a,
    b,
  );
  for (const [k, h] of [
    [r, 0.116],
    [r - 0.37, 0.223],
  ] as const)
    m.revolve(
      stone,
      x,
      z,
      [
        [k, h - 0.024],
        [k + 0.01, h],
        [k, h + 0.028],
        [k - 0.39, h + 0.028],
        [k - 0.39, h],
      ],
      72,
      a,
      b,
    );
  const back = 3.08;
  m.revolve(
    walnut,
    x,
    z,
    [
      [3.96, 0.01],
      [3.96, 0.38],
      [3.17, 0.38],
      [3.17, 0.03],
    ],
    72,
    back,
    b,
  );
  m.revolve(
    velvet,
    x,
    z,
    [
      [3.95, 0.25],
      [3.95, 1],
      [3.57, 1],
      [3.57, 0.54],
      [3.16, 0.54],
      [3.16, 0.32],
    ],
    72,
    back,
    b,
  );
  for (let i = 0; i < n; i++) {
    const angle = back + (i * (b - back)) / n;
    for (const [j, profile] of [
      [
        [3.98, 0.25],
        [3.98, 0.93],
        [3.94, 1.05],
        [3.85, 1.095],
        [3.71, 1.09],
        [3.6, 1.04],
        [3.54, 0.93],
        [3.44, 0.52],
      ],
      [
        [3.56, 0.54],
        [3.28, 0.573],
        [3.17, 0.54],
        [3.11, 0.48],
        [3.11, 0.36],
        [3.15, 0.312],
        [3.3, 0.307],
      ],
    ].entries()) {
      m.sheet(i % 4 === 0 ? 0x4b53521 : red, 6, profile.length - 1, (k, l) => {
        const t = angle + (((b - back) / n) * k) / 6;
        const [radius = 0, height = 0] = profile[l] ?? [];
        const seam = k === 0 || k === 6 ? 0.049 : 0;
        const rho = radius + (radius > 3.74 ? -seam : seam);
        return [
          x + rho * Math.cos(t),
          height - seam * (j === 0 || l < 4 ? 1 : -1),
          z + rho * Math.sin(t),
        ];
      });
    }
  }
  for (const t of [back, b]) {
    m.box(
      red,
      x + 3.546 * Math.cos(t),
      0.67,
      z + 3.546 * Math.sin(t),
      0.865,
      0.754,
      0.245,
      0.097,
      -t,
    );
  }
  for (const t of [a, b]) {
    m.box(stone, x + 4.23 * Math.cos(t), 0.135, z + 4.23 * Math.sin(t), 0.7, 0.26, 0.079, 0.03, -t);
  }
  for (let i = 0; i <= 22; i++) {
    const angle = 2.73 + i * 0.167;
    const px = x + 4.09 * Math.cos(angle),
      pz = z + 4.09 * Math.sin(angle);
    if (i % 2 === 0) {
      m.rod(brass, px, 0.8, pz, 0.023, 1.093, 8);
      m.rod(brass, px, 0.268, pz, 0.069, 0.04, 10);
    }
    m.line(
      brass,
      [px, 1.34, pz],
      [x + 4.09 * Math.cos(angle + 0.168), 1.34, z + 4.09 * Math.sin(angle + 0.168)],
      0.03,
    );
  }
  for (const [i, [tx, tz]] of tables.entries()) {
    m.part('Tulip table', i);
    m.revolve(
      stone,
      tx,
      tz,
      [
        [0.28, 0.02],
        [0.26, 0.05],
        [0.13, 0.14],
        [0.07, 0.31],
        [0.068, 0.43],
        [0.128, 0.533],
        [0.28, 0.6],
        [0.594, 0.612],
        [0.61, 0.64],
        [0, 0.64],
      ],
      26,
    );
    m.ring(brass, tx, 0.626, tz, 0.602, 0.011, 24);
    lamp(m, tx - 0.268, tz, 0.64, 0.25, 0.124);
    for (let j = 0; j < 3; j++)
      m.box(
        [walnut, plaster, bronze][j] ?? plaster,
        tx + 0.16,
        0.651 + 0.018 * j,
        tz + 0.046,
        0.248,
        0.017,
        0.19,
        0,
        0.24 - j * 0.19,
      );
  }
}

function coffeeBar(m: LoungeBuilder) {
  m.part('Coffee counter');
  const { x, z, radius: r } = cafe;
  m.rod(bronze, x, 0.13, z, r - 0.16, 0.26, 58);
  m.rod(oak, x, 0.64, z, r - 0.105, 0.96, 64);
  for (const y of [0.23, 1.024]) m.ring(brass, x, y, z, r - 0.087, 0.025, 64);
  m.ring(strip, x, 1.08, z, r - 0.08, 0.018, 64);
  m.rod(stone, x, 1.163, z, r, 0.092, 64);
  m.ring(brass, x, 1.125, z, r, 0.024, 64);
  m.ring(brass, x, 0.301, z, r + 0.127, 0.024, 64);
  for (const a of stoolAngles) {
    const c = Math.cos(a),
      s = Math.sin(a);
    m.line(brass, [x + c * 4.38, 0.29, z + s * 4.38], [x + c * 4.64, 0.29, z + s * 4.64], 0.023);
    const sx = x + c * (r + 0.66),
      sz = z + s * (r + 0.66);
    m.revolve(
      chrome,
      sx,
      sz,
      [
        [0.218, 0.014],
        [0.178, 0.045],
        [0.075, 0.102],
        [0.039, 0.176],
        [0.039, 0.656],
        [0.146, 0.692],
        [0.232, 0.68],
        [0.242, 0.724],
      ],
      16,
    );
    m.revolve(
      red,
      sx,
      sz,
      [
        [0.236, 0.722],
        [0.244, 0.832],
        [0.219, 0.862],
        [0.139, 0.879],
        [0, 0.88],
      ],
      18,
    );
  }
  m.part('Coffee canopy');
  m.rod(walnut, x, 2.38, z, 2.06, 2.36, 48);
  for (const y of [1.73, 2.28, 2.87]) {
    m.rod(brass, x, y, z, 2.323, 0.062, 48);
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.173,
        px = x + Math.cos(a) * 2.19,
        pz = z + Math.sin(a) * 2.19;
      const paint = [0x1435317, chrome, stone, 0x35411][(i + 8) % 4] ?? stone;
      m.rod(paint, px, y + 0.143, pz, 0.092, 0.218, 8);
      m.rod(paint, px, y + 0.296, pz, 0.056, 0.09, 8);
    }
  }
  m.rod(oak, x, 3.719, z, 4.92, 0.349, 72);
  m.rod(chrome, x, 3.827, z, 4.967, 0.189, 72);
  m.rod(bulb, x, 3.545, z, 4.825, 0.03, 72);
  m.rod(oak, x, 3.525, z, 4.46, 0.04, 72);
  m.ring(brass, x, 3.54, z, 4.94, 0.035, 72);
  m.ring(brass, x, 3.52, z, 4.48, 0.031, 72);
  for (let i = 0; i < 14; i++) {
    const a = (2 * Math.PI * i) / 14;
    m.rod(bulb, x + 4 * Math.cos(a), 3.49, z + 4 * Math.sin(a), 0.067, 0.03, 10);
  }
  for (let i = 0; i < 6; i++) {
    const a = 0.07 + i * 0.064,
      c = Math.cos(a),
      s = Math.sin(a);
    const px = x + c * 4.92,
      pz = z + s * 4.92;
    m.rod(brass, px, 4.012, pz, 0.193, 0.23, 10, 0.233);
    const count = 7 + (i % 4) * 2;
    m.line(0x41521f, [px, 4.09, pz], [px + 0.16, 4.09 - 0.091 * count, pz], 0.012, 5);
    for (let k = 0; k < count; k++) {
      const side = k % 2 === 0 ? -1 : 1;
      m.sheet(k % 3 ? 0x4c6927 : 0x73893a, 4, 2, (j, l) => {
        const t = j / 4;
        const w = (l - 1) * Math.sin(t * Math.PI) * 0.084;
        return [
          px + (0.18 * k) / count + 0.1 * Math.sin(t * 2.7) + w,
          4.13 - 0.091 * k - 0.233 * t - 0.38 * Math.abs(w),
          pz + 0.126 * t * side + w,
        ];
      });
    }
  }
  // Espresso machine, drip tray, group heads and stacked cups.
  m.part('Espresso machine');
  const ex = x + 3.657;
  m.box(chrome, ex, 1.534, z, 0.461, 0.65, 1.47, 0.07);
  m.box(ebony, ex + 0.235, 1.519, z, 0.04, 0.48, 1.36);
  m.box(chrome, ex + 0.287, 1.27, z, 0.41, 0.074, 1.46, 0.024);
  m.box(chrome, ex + 0.277, 1.8, z, 0.41, 0.193, 1.52, 0.05);
  for (const dz of [-0.51, 0, 0.51]) {
    m.rod(brass, ex + 0.34, 1.672, z + dz, 0.088, 0.106, 12);
    m.line(ebony, [ex + 0.34, 1.642, z + dz], [ex + 0.58, 1.642, z + dz - 0.1], 0.024);
    m.rod(stone, ex + 0.34, 1.378, z + dz, 0.052, 0.134, 12, 0.079);
    for (let j = 0; j < 3; j++) {
      m.rod(stone, ex + 0.238, 1.94 + j * 0.074, z + dz, 0.067, 0.117, 10, 0.093);
      m.rod(strip, ex + 0.49, 1.8, z + dz - 0.104 + j * 0.104, 0.027, 0.039, 8);
    }
  }
  m.rod(stone, ex - 0.3, 1.234, z - 1.995, 0.3, 0.043, 18);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    m.ball(
      0xc87b32,
      ex - 0.3 + 0.166 * Math.cos(a),
      1.304 + i * 0.033,
      z - 1.995 + 0.165 * Math.sin(a),
      0.131,
      0.064,
      0.091,
      9,
    );
  }
  m.ball(glass, ex - 0.3, 1.249, z - 1.995, 0.295, 0.32, 0.295, 18);
  m.rod(brass, ex - 0.3, 1.6, z - 1.995, 0.048, 0.077, 10);
  for (const dz of [-1.23, 1.23]) {
    m.rod(chrome, ex, 1.452, z + dz, 0.117, 0.49, 12);
    m.rod(bronze, ex, 1.814, z + dz, 0.111, 0.256, 12, 0.21);
    m.rod(ebony, ex, 1.967, z + dz, 0.221, 0.038, 12);
    m.rod(brass, ex + 0.32, 1.325, z + dz, 0.092, 0.231, 10);
  }
}

function foliage(m: LoungeBuilder, x: number, z: number, y: number, scale: number) {
  for (let i = 0; i < 19; i++) {
    const a = i * 2.398,
      c = Math.cos(a),
      s = Math.sin(a);
    const length = scale * (0.44 + (i % 7) * 0.101);
    m.sheet([0x3e622c, 0x557431, 0x26471d, 0x769442][i % 4] ?? 0x557431, 7, 2, (j, k) => {
      const t = j / 7;
      const h = t * (2.12 + (i % 5) * 0.32) - t * t * 2.18 * length;
      const bend = length * t ** 1.41;
      const w = (k - 1) * 0.177 * Math.sin(t * Math.PI);
      return [x + c * bend - s * w, y + h * scale - 0.34 * Math.abs(w), z + s * bend + c * w];
    });
  }
}

export function furnishLounge(m: LoungeBuilder) {
  conversationPit(m);
  coffeeBar(m);
  for (const [i, [x, z]] of pots.entries()) {
    m.part('Palm planter', i);
    m.rod(brass, x, 0.342, z, 0.424, 0.682, 24, 0.529);
    m.rod(ebony, x, 0.69, z, 0.49, 0.038, 24);
    m.ring(bronze, x, 0.69, z, 0.524, 0.029, 22);
    foliage(m, x, z, 0.64, 1);
  }
  for (const [i, [x, z, a]] of benches.entries()) {
    m.part('Waiting settee', i);
    const c = Math.cos(a),
      s = Math.sin(a);
    for (const t of [-3.1, 3.1]) lamp(m, x + t * c, z - t * s, 0, 1.846, 0.23);
    for (const t of [-2.5, -1.2, 0, 1.2, 2.5])
      m.rod(brass, x + t * c, 0.187, z - t * s, 0.044, 0.374, 8);
    m.box(brass, x, 0.336, z, 5.48, 0.107, 0.899, 0, a);
    m.box(red, x, 0.464, z, 5.48, 0.19, 0.88, 0.084, a);
    for (let j = -4; j <= 4; j++) {
      const dx = j * 0.606;
      m.box(
        red,
        x + dx * c - 0.292 * s,
        0.797,
        z - dx * s - 0.292 * c,
        0.604,
        0.571,
        0.214,
        0.07,
        a,
      );
    }
  }
}
