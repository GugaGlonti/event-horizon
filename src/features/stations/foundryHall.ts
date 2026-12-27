import { foundryRoom } from '@/engine/stations/foundry';
import { component, type Point, type PortBatch } from './terminalGeometry';

const rust = '#96442c',
  oxide = '#713423',
  iron = '#463c38',
  slate = '#343335',
  brass = '#a87143',
  chrome = '#c6b7a3',
  steel = '#8e7a69',
  black = '#1c1c1f',
  yellow = '#eeab39',
  cream = '#ecd19a',
  amber = '#ffac42',
  white = '#ffefbc',
  cyan = '#baffff';
const sides = [-1, 1];
function handrail(m: PortBatch, a: Point, b: Point) {
  const interval = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 2));
  for (let j = 0; j <= interval; j++) {
    const t = j / interval,
      x = a[0] + (b[0] - a[0]) * t,
      y = a[1] + (b[1] - a[1]) * t,
      z = a[2] + (b[2] - a[2]) * t;
    m.drum(iron, x, z, y, y + 0.12, 0.091, 0.091, 6);
    m.drum(yellow, x, z, y + 0.11, y + 1.15, 0.041, 0.041, 6);
  }
  for (const v of [0.55, 1.15])
    m.beam(yellow, [a[0], a[1] + v, a[2]], [b[0], b[1] + v, b[2]], 0.071);
}
function pendant(
  m: PortBatch,
  l: PortBatch,
  x: number,
  y: number,
  z: number,
  r: number,
  drop: number,
) {
  m.drum(iron, x, z, y + r * 0.48, y + drop, r * 0.08, r * 0.08, 6);
  m.drum(iron, x, z, y + r * 0.26, y + r * 0.91, r * 1.14, r * 0.32, 12);
  m.drum(brass, x, z, y + r * 0.185, y + r * 0.295, r * 1.16, r * 1.16, 12);
  l.drum(white, x, z, y - r * 0.61, y + 0.24 * r, r * 0.62, r * 0.98, 12);
  m.drum(brass, x, z, y - r * 0.72, y - r * 0.61, r * 0.66, r * 0.66, 10);
  for (let i = 0; i < 6; i++) {
    const c = Math.cos((i * Math.PI) / 3) * r,
      s = Math.sin((i * Math.PI) / 3) * r;
    m.beam(
      iron,
      [x + c, y + r * 0.19, z + s],
      [x + c * 0.68, y - r * 0.68, z + s * 0.68],
      r * 0.055,
    );
  }
}

function canteen(m: PortBatch, l: PortBatch) {
  component('foundryHall/Shift Canteen', m, l);
  m.box(rust, -5.56, 1.76, 1, 0.48, 3.54, 7);
  m.box(oxide, -4.18, 3.55, 1, 3.22, 0.84, 7.36);
  m.box(rust, -2.681, 3.54, 1, 0.37, 0.91, 7.46);
  m.box(iron, -2.597, 3.04, 1, 0.43, 0.115, 7.56);
  m.box(brass, -2.417, 3.938, 1, 0.12, 0.166, 7.51);
  for (const side of sides) {
    m.box(rust, -4.16, 1.57, 1 + side * 3.43, 3.12, 3.15, 0.29);
    m.box(brass, -2.55, 1.53, 1 + side * 3.43, 0.14, 3.01, 0.31);
    l.box(amber, -2.458, 2.38, 1 + side * 3.43, 0.152, 0.51, 0.19);
    for (const off of [-0.32, 0.32])
      m.box(iron, -2.42, 2.38 + off, 1 + side * 3.43, 0.24, 0.13, 0.31);
  }
  // The return facing arrivals carries a ridged pressure panel and utility cabinet.
  m.box(iron, -4.13, 1.71, 4.582, 2.52, 2.965, 0.051);
  m.box(oxide, -4.13, 1.71, 4.617, 2.401, 2.855, 0.035);
  m.box(steel, -4.5, 1.32, 4.657, 0.981, 1.713, 0.059);
  m.box(slate, -4.5, 1.02, 4.695, 0.86, 0.906, 0.026);
  for (let i = 0; i < 8; i++) m.box(steel, -4.5, 0.648 + i * 0.099, 4.716, 0.76, 0.039, 0.037);
  m.box(iron, -4.5, 1.829, 4.698, 0.85, 0.461, 0.036);
  l.pane(amber, -4.5, 1.898, 4.724, 0.747, 0.119);
  for (let i = 0; i < 4; i++)
    l.pane(i === 3 ? cyan : amber, -4.802 + i * 0.193, 1.69, 4.723, 0.069, 0.069);
  for (const s of sides) {
    m.box(brass, -4.13 + 1.123 * s, 1.71, 4.654, 0.092, 2.851, 0.087);
    for (let i = 0; i < 10; i++)
      m.box(slate, -4.13 + 1.123 * s, 0.377 + i * 0.288, 4.707, 0.059, 0.059, 0.033);
    for (let i = 0; i < 5; i++) {
      const y = 1.27 + i * 0.314;
      m.box(iron, -4.406, y, 1 + s * 3.272, 1.642, 0.028, 0.043);
      l.box(amber, -4.406, y - 0.042, 1 + s * 3.251, 1.563, 0.017, 0.025);
    }
    if (s > 0)
      for (let i = 0; i < 4; i++) m.box(iron, -3.614 + i * 0.124, 1.99, 4.649, 0.051, 1.273, 0.063);
  }
  m.box(steel, -3.04, 0.49, 1, 0.96, 0.98, 6.6);
  m.box(iron, -2.51, 0.49, 1, 0.1, 0.79, 6.63);
  for (let j = 0; j < 20; j++) m.box(rust, -2.45, 0.49, -2.1 + j * 0.325, 0.06, 0.74, 0.306);
  m.box(chrome, -3.04, 1.009, 1, 1.47, 0.118, 6.73);
  m.box(brass, -2.309, 1.023, 1, 0.05, 0.083, 6.74);
  l.box(amber, -2.397, 0.924, 1, 0.075, 0.05, 6.57);
  for (const y of [1, 1.68, 2.39]) {
    m.box(iron, -5.04, y, 1, 0.75, 0.084, 6.8);
    l.box(amber, -4.847, y - 0.059, 1, 0.204, 0.048, 6.46);
    for (let i = 0; i < 18; i++) {
      const h = 0.163 + 0.037 * ((i * 7) % 6);
      m.drum(
        [brass, cream, oxide, '#597b67'][i % 4] ?? brass,
        -4.94,
        -2 + i * 0.346,
        y + 0.041,
        y + h,
        0.111,
        0.094,
        8,
      );
      m.drum(chrome, -4.94, -2 + i * 0.346, y + h, y + h + 0.063, 0.047, 0.061, 6);
    }
  }
  for (const z of [-1.12, 1, 3.12]) {
    pendant(m, l, -3.25, 2.506, z, 0.295, 1.15);
    for (const [a, b, r, t] of [
      [0, 0.1, 0.31, iron],
      [0.095, 0.148, 0.248, chrome],
      [0.13, 0.683, 0.072, chrome],
      [0.64, 0.718, 0.194, iron],
      [0.702, 0.754, 0.298, chrome],
      [0.75, 0.878, 0.304, '#ad4525'],
      [0.876, 0.902, 0.273, rust],
    ] as const)
      m.drum(t, -2.034, z, a, b, r, r, 14);
    m.drum(cream, -2.974, z, 1.068, 1.229, 0.077, 0.089, 9);
    m.drum(brass, -2.974, z, 1.225, 1.234, 0.077, 0.077, 9);
  }
  m.drum(steel, -3.16, 2.21, 1.055, 1.686, 0.249, 0.232, 12);
  m.drum(brass, -3.16, 2.21, 1.68, 1.76, 0.238, 0.174, 12);
  m.box(black, -2.882, 1.418, 2.2, 0.19, 0.09, 0.067);
  m.box(chrome, -2.8, 1.336, 2.2, 0.065, 0.132, 0.065);
  for (let i = 0; i < 6; i++) {
    const z = -2 + i * 0.43;
    m.drum(oxide, -3.11, z, 3.978, 4.264, 0.178, 0.239, 9);
    for (let j = 0; j < 6; j++) {
      const a = 2.4 * j,
        x = -3.11 + Math.cos(a) * 0.447;
      m.beam(
        j % 2 ? '#497233' : '#738536',
        [-3.11, 4.261, z],
        [x, 4.44 + 0.17 * Math.sin(a), z + 0.34 * Math.sin(a)],
        0.155,
        0.079,
      );
    }
  }
  component('foundryHall/Vending cabinet', m, l);
  const z = -4.2;
  m.box('#416467', -4.46, 1.258, z, 2.21, 2.515, 1.88);
  m.box(cream, -3.318, 1.234, z, 0.09, 2.218, 1.65);
  m.box(iron, -3.264, 1.55, z + 0.12, 0.065, 1.368, 1.156);
  for (let i = 0; i < 4; i++) {
    const y = 1.026 + i * 0.325;
    for (let j = 0; j < 5; j++)
      m.drum(
        (i + j) % 3 ? rust : cream,
        -3.19,
        z - 0.303 + j * 0.211,
        y,
        y + 0.242,
        0.068,
        0.064,
        6,
      );
    l.box(white, -3.104, y - 0.02, z + 0.12, 0.06, 0.027, 1.155);
  }
  m.box(black, -3.2, 0.484, z, 0.136, 0.382, 1.23);
  l.box(cyan, -3.205, 1.694, z - 0.656, 0.113, 0.22, 0.19);
  component('foundryHall/Waiting bench', m, l);
  m.box(iron, -4.91, 0.261, -7.95, 1.13, 0.42, 3.94);
  for (let j = 0; j < 8; j++) {
    const u = -9.66 + j * 0.488;
    m.box(rust, -4.881, 0.517, u, 1.09, 0.168, 0.473);
    m.box(oxide, -5.322, 0.885, u, 0.22, 0.92, 0.475);
  }
  for (const s of sides) m.box(steel, -4.9, 0.63, -7.95 + s * 1.908, 1.15, 0.208, 0.092);
}

function gantry(m: PortBatch, l: PortBatch) {
  component('foundryHall/Gantry', m, l);
  for (let i = 0; i < 24; i++) {
    const z = -12 - (i + 0.5) * 0.375,
      y = (i + 1) * 0.1875;
    m.box(iron, -4.2, y - 0.106, z, 2.44, 0.212, 0.375);
    m.box(yellow, -4.2, y - 0.032, z + 0.18, 2.44, 0.065, 0.034);
  }
  handrail(m, [-3, 0.05, -12], [-3, 4.5, -21]);
  for (const x of [-5.28, -3.12]) m.beam(steel, [x, -0.22, -12], [x, 4.28, -21], 0.274, 0.186);
  m.box(slate, -0.4, 4.302, -22.5, 10, 0.396, 3);
  m.box(steel, -0.4, 4.265, -21, 10, 0.339, 0.09);
  m.box(iron, -4.2, 4.302, -35.5, 2.4, 0.396, 23);
  handrail(m, [-5.4, 4.5, -21], [4.6, 4.5, -21]);
  handrail(m, [-3, 4.5, -24], [4.6, 4.5, -24]);
  handrail(m, [-3, 4.5, -24], [-3, 4.5, -47]);
  handrail(m, [-5.4, 4.5, -47], [-3, 4.5, -47]);
  for (let i = 0; i < 4; i++) {
    const x = -4 + i * 2.39;
    l.box(white, x, 4.071, -21.24, 1.52, 0.087, 0.243);
  }
  for (let i = 0; i < 6; i++) {
    const z = -25 - i * 4;
    m.box(rust, -3.19, 2.056, z, 0.31, 4.111, 0.31);
    m.beam(steel, [-3.19, 3, z], [-4.22, 4.128, z], 0.17);
    m.box(steel, -5.49, 1.863, z, 1.034, 3.723, 3.124);
    m.box(iron, -4.952, 1.562, z, 0.1, 3.08, 2.21);
    l.box(amber, -4.892, 2.789, z, 0.04, 0.214, 1.721);
  }
}

export function foundryHall(m: PortBatch, l: PortBatch, g: PortBatch) {
  component('foundryHall/Steel deck', m, l);
  m.box(black, -0.5, -0.51, -18, 10.68, 1, 60);
  for (let i = 0; i < 30; i++) {
    const z = 11 - 2 * i;
    for (let j = 0; j < 5; j++) {
      const x = -4.74 + j * 2.12;
      m.box((j + i) % 3 ? '#897664' : '#73675f', x, -0.078, z, 2.113, 0.156, 1.989);
    }
    for (const s of sides) m.box(yellow, 2.677 * s + 0.74, 0.005, z, 0.067, 0.009, 1.975);
    for (let j = 0; j < 3; j++)
      m.yawBox(yellow, [3.79, 0.006, z - 0.682 + j * 0.641], 0.488, 0.011, 0.204, 0.613);
    if (i % 3 === 0) {
      m.box(black, 1.786, 0.006, z, 1.255, 0.011, 0.651);
      for (let k = 0; k < 16; k++) m.box(steel, 1.225 + k * 0.075, 0.013, z, 0.023, 0.013, 0.613);
    }
  }
  component('foundryHall/Riveted vaults', m, l, g);
  m.box(iron, -6.066, 3.3, -18, 0.54, 6.6, 60);
  m.box(iron, -0.5, 5, -48.18, 10.65, 10, 0.36);
  component('foundryHall/End airlock', m, l);
  m.box(slate, -0.21, 2.32, -47.895, 4.976, 4.612, 0.17);
  for (const s of sides) {
    m.box(rust, -0.21 + 1.057 * s, 1.88, -47.782, 2.04, 3.8, 0.082);
    m.box(black, -0.21 + 1.057 * s, 2.11, -47.731, 1.643, 0.898, 0.053);
    l.box('#b58452', -0.21 + 1.057 * s, 2.11, -47.692, 1.423, 0.668, 0.047);
    l.box(amber, -0.21 + 2.332 * s, 2.02, -47.757, 0.051, 3.867, 0.164);
  }
  l.box(white, -0.21, 4.239, -47.732, 3.845, 0.132, 0.231);
  component('foundryHall/Vault ribs', m, l, g);
  m.box(iron, -0.5, 7.25, 12.15, 10.65, 5.5, 0.3);
  m.box(rust, -4.325, 2.25, 12.15, 2.95, 4.5, 0.3);
  m.box(rust, 3.825, 2.25, 12.15, 1.95, 4.5, 0.3);
  const arch = (i: number, z: number, r = 5.38): Point => [
    -0.5 - r * Math.cos((i * Math.PI) / 14),
    4.97 + r * Math.sin((i * Math.PI) / 14),
    z,
  ];
  const roof = (i: number, z: number): Point => {
    const a = arch(i, z, 5.62);
    return [(i === 14 ? 4.807 : a[0]) + foundryRoom.x, a[1] + foundryRoom.y, a[2] + foundryRoom.z];
  };
  for (let j = 0; j < 14; j++) {
    if (j >= 10) {
      g.face('#93b5bc', roof(j, 12), roof(j, -48), roof(j + 1, -48), roof(j + 1, 12));
      if (j % 2 === 0) m.beam(iron, arch(j, -48, 5.62), arch(j, 12, 5.62), 0.135, 0.098);
      continue;
    }
    m.face(
      j % 2 ? iron : '#514238',
      arch(j, -48, 5.62),
      arch(j, 12, 5.62),
      arch(j + 1, 12, 5.62),
      arch(j + 1, -48, 5.62),
    );
  }
  for (let i = 0; i <= 10; i++) {
    const z = 12 - i * 6;
    for (let j = 0; j < 14; j++) {
      const a = arch(j, z),
        b = arch(j + 1, z);
      m.beam(oxide, a, b, 0.47, 0.45);
      m.beam(rust, arch(j, z + 0.278, 5.156), arch(j + 1, z + 0.278, 5.156), 0.149, 0.168);
      m.box(iron, a[0], a[1], z + 0.252, 0.109, 0.115, 0.115);
    }
    for (const s of sides) {
      const x = s > 0 ? 4.557 : -5.624;
      m.box(oxide, x, 2.55, z, 0.474, 5.11, 0.542);
      m.box(rust, x, 2.74, z + 0.268, 0.58, 5.513, 0.076);
      for (let j = 0; j < 14; j++) m.box(iron, x, 0.24 + j * 0.366, z + 0.33, 0.083, 0.086, 0.093);
    }
    if (i > 0) {
      const p = foundryRoom;
      g.box('#6998ae', p.x + 4.807, p.y + 2.568, z + 3 + p.z, 0.033, 5.16, 6.03);
      for (const y of [0.29, 1.258, 5.055]) m.box(iron, 4.694, y, z + 3, 0.235, 0.133, 6.04);
      handrail(m, [4.307, 0, z], [4.307, 0, z + 6]);
      pendant(m, l, 0.08, 7.12, z + 3, 0.433, 3.14);
      m.box(iron, -5.503, 5.27, z + 3, 0.972, 2.274, 5.834);
      l.box('#f8aa4f', -5.003, 5.202, z + 3, 0.095, 1.149, 4.946);
      for (let k = 0; k < 7; k++)
        m.box(iron, -4.934, 5.234, z + 0.54 + k * 0.815, 0.128, 1.36, 0.1);
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = -4.501 + i * 0.39,
      y = 7.1 + i * 0.36;
    m.box(i === 2 ? yellow : steel, x, y, -18, 0.32, 0.32, 60);
    for (let j = 0; j < 10; j++) m.box(iron, x, y, 9 - j * 6, 0.414, 0.417, 0.108);
  }
  for (const z of [-3.3, -25]) {
    m.box(slate, 3.948, 1.016, z, 1.019, 2.034, 1.636);
    m.box(steel, 3.421, 1.017, z, 0.056, 1.914, 1.459);
    l.box(amber, 3.383, 1.698, z, 0.039, 0.096, 0.477);
  }
  canteen(m, l);
  gantry(m, l);
}
