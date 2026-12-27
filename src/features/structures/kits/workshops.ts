import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { plan, workshop, workshopName } from '@/engine/stations/kits/workshops';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  ivory,
  petrol,
  rubber,
  type Shop,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

const copper = 0xb36943;
const paint = {
  Signature: { shell: ivory, band: 0xe7953c, floor: 0x675f5d },
  'Port Helios': { shell: 0xe9ceb5, band: 0xca401b, floor: 0x71605c },
  'Pelagos Haven': { shell: 0xe2efe5, band: 0x379f91, floor: 0x7d817a },
  'Solara Orbital': { shell: 0xb8c0ce, band: brass, floor: 0x3c465c },
};

function apron(b: Fabricator, twin: boolean) {
  const { width, length, bayX, bayZ } = workshop;
  const { floor, band } = paint[b.shop.style];
  b.block('deck', floor, 0, -0.09, 0, width, 0.18, length);
  for (const s of sides) {
    b.block('steel', rubber, s * 1.72, 0.002, 0, 0.13, 0.004, length);
    b.block('guide', 0, s * 1.72, 0.006, 0, 0.042, 0.005, length);
    for (let i = 0; i < 24; i++)
      b.block(
        'steel',
        silver,
        s * 1.61,
        0.004,
        i * 0.5 - 5.75,
        0.056,
        0.006,
        i % 4 === 0 ? 0.12 : 0.037,
      );
    for (const z of [-4, 0, 4]) {
      b.block('steel', graphite, s * 5.26, 0.004, z, 0.38, 0.008, 3.8);
      for (let i = -9; i <= 9; i++)
        b.block('steel', rubber, s * 5.26, 0.011, z + i * 0.193, 0.32, 0.01, 0.095);
    }
    if (!twin && s > 0) continue;
    const x = s * bayX,
      z = bayZ + 4;
    b.block('steel', rubber, x, 0.004, z, 3.2, 0.008, 4.27, 0.004);
    b.block('steel', graphite, x, 0.009, z, 3.1, 0.008, 4.17);
    for (const d of sides) {
      b.block('enamel', band, x + d * 1.49, 0.018, z, 0.044, 0.01, 4.04);
      for (let i = -7; i <= 7; i++) {
        b.add(
          new BoxGeometry(0.1, 0.012, 0.22).rotateY(-0.46),
          'enamel',
          band,
          x + i * 0.185,
          0.018,
          z + d * 1.96,
        );
      }
    }
  }
  return b.finish();
}

function wall(b: Fabricator) {
  const { shell, band } = paint[b.shop.style];
  b.block('steel', graphite, 0, 1.08, -0.024, 12, 2.16, 0.071);
  for (const x of [-4, 0, 4]) {
    b.block('enamel', shell, x, 1.158, -0.074, 3.933, 1.773, 0.073, 0.035);
    b.block('steel', b.shop.trim, x, 1.596, -0.108, 3.814, 0.456, 0.036, 0.014);
    b.block('steel', brass, x, 1.34, -0.112, 3.827, 0.045, 0.02);
    b.block('steel', rubber, x, 0.814, -0.109, 2.38, 0.627, 0.034, 0.016);
    for (let i = 0; i < 5; i++)
      b.block('steel', graphite, x, 0.572 + i * 0.119, -0.128, 2.274, 0.077, 0.023);
    for (const side of sides) {
      b.block('amber', 0, x + side * 1.553, 1.592, -0.129, 0.49, 0.079, 0.014);
      b.block('enamel', band, x + side * 1.679, 0.811, -0.115, 0.114, 0.658, 0.014);
    }
  }
  b.block('glass', 0, 0, 3.61, -0.04, 12, 2.99, 0.048);
  b.block('enamel', shell, 0, 5.23, 0, 12, 0.34, 0.23, 0.05);
  b.block('steel', brass, 0, 2.15, 0, 12, 0.1, 0.24, 0.02);
  b.block('amber', 0, 0, 2.21, 0.091, 12, 0.027, 0.035);
  for (let i = 0; i < 12; i++) {
    const x = i - 5.5;
    b.block('steel', graphite, x + 0.47, 3.59, 0, 0.056, 2.97, 0.115);
    b.block('enamel', shell, x, 1.26, 0.034, 0.981, 1.64, 0.127, 0.044);
    b.block('enamel', b.shop.trim, x, 1.69, 0.105, 0.935, 0.28, 0.036, 0.014);
    b.block('steel', brass, x, 1.76, 0.126, 0.31, 0.036, 0.021);
    b.block('steel', rubber, x, 0.25, 0.07, 0.97, 0.34, 0.14);
    if (i % 2 === 0) b.block('lamp', 0, x, 0.2, 0.145, 0.55, 0.058, 0.018);
    for (const y of [0.72, 0.8, 0.88]) b.block('steel', graphite, x, y, 0.101, 0.48, 0.034, 0.013);
    b.block('enamel', band, x - 0.39, 1.68, 0.125, 0.075, 0.22, 0.022);
  }
  return b.finish();
}

function gantry(b: Fabricator) {
  const { shell } = paint[b.shop.style];
  b.block('steel', graphite, 0, 5.236, 0, 12, 0.103, 12);
  // Three service cassettes line up with the ribs. The return air grilles
  // and paired copper feeds are exposed for overhead inspections.
  for (const z of [-4, 0, 4]) {
    b.block('steel', b.shop.trim, 0, 5.313, z, 1.84, 0.086, 3.95, 0.039);
    b.block('vent', 0, 0, 5.36, z, 1.18, 0.047, 3.64);
    for (const s of sides) {
      b.rod('steel', brass, s * 0.755, 5.355, z, 0.045, 3.864, halfTurn);
      b.block('enamel', shell, s * 2.99, 5.317, z, 3.997, 0.113, 3.933, 0.055);
      b.block('steel', rubber, s * 3.072, 5.37, z, 2.2, 0.032, 2.64, 0.015);
      for (let j = -5; j <= 5; j++)
        b.block('steel', graphite, s * 3.072, 5.388, z + j * 0.234, 2.092, 0.023, 0.163);
      b.block('enamel', b.shop.trim, s * 1.38, 5.374, z, 0.243, 0.027, 3.78);
      for (const d of sides)
        b.block('amber', 0, s * 1.38, 5.391, z + d * 1.341, 0.091, 0.012, 0.658);
      for (const x of [5.159, 5.38, 5.601])
        b.rod('steel', x === 5.38 ? silver : copper, s * x, 5.32, z, 0.08, 3.97, halfTurn);
      for (const d of sides)
        b.block('enamel', shell, s * 5.387, 5.343, z + d * 1.42, 0.714, 0.114, 0.133, 0.046);
    }
  }
  for (const s of sides) {
    b.block('enamel', shell, s * 2.85, 5.16, 0, 3.8, 0.15, 12, 0.065);
    for (const x of [1.32, 4.28]) {
      b.block('steel', rubber, s * x, 4.98, 0, 0.3, 0.28, 12);
      for (const z of [-4, 0, 4]) {
        b.block('steel', brass, s * x, 4.85, z, 0.4, 0.065, 3.65);
        b.block('amber', 0, s * x, 4.81, z, 0.111, 0.023, 3.646);
      }
    }
    for (const x of [4.94, 5.18, 5.42]) {
      b.rod('steel', x === 5.18 ? copper : graphite, s * x, 4.89, 0, 0.094, 12, halfTurn);
    }
  }
  for (const z of [-4, 0, 4]) {
    b.block('vent', 0, 0, 5.15, z, 1.5, 0.12, 3.6);
    b.block('steel', brass, 0, 5.046, z, 0.93, 0.1, 2.62, 0.043);
    b.block('lamp', 0, 0, 4.975, z, 0.8, 0.054, 2.49, 0.027);
    for (const s of sides) {
      b.block('steel', b.shop.trim, s * 2.8, 5.04, z, 1.64, 0.12, 3.32, 0.05);
      for (const dx of [-0.38, 0.38]) b.block('lamp', 0, s * 2.8 + dx, 4.964, z, 0.36, 0.038, 3.1);
    }
  }
  return b.finish();
}

function frame(b: Fabricator) {
  b.arch('enamel', paint[b.shop.style].shell, 11.58, 5.09, 0.86, 0.37, 0, 0.31, 0.014, 0.016);
  b.arch('steel', b.shop.trim, 11.2, 4.9, 0.67, 0.144, 0, 0.341, 0);
  b.arch('amber', 0, 11.13, 4.865, 0.635, 0.033, 0, 0.355, 0);
  for (const s of sides) {
    b.block('steel', graphite, s * 5.6, 0.41, 0, 0.39, 0.82, 0.39, 0.042);
    b.block('steel', brass, s * 5.6, 0.82, 0, 0.388, 0.058, 0.394);
    b.block('amber', 0, s * 5.4, 0.15, 0, 0.022, 0.09, 0.28);
  }
  return b.finish();
}

function cradle(b: Fabricator) {
  const { band, shell } = paint[b.shop.style];
  b.block('steel', rubber, 0, 0.072, 0, 2.64, 0.144, 3.54, 0.068);
  b.block('enamel', b.shop.trim, 0, 0.276, 0, 2.56, 0.35, 3.46, 0.11);
  b.block('steel', brass, 0, 0.47, 0, 2.52, 0.045, 3.39, 0.02);
  b.block('steel', graphite, 0, 0.53, 0, 2.51, 0.079, 3.37, 0.03);
  for (const s of sides) {
    b.block('amber', 0, s * 0.78, 0.268, 1.733, 0.61, 0.077, 0.022);
    for (const d of sides) {
      const x = s * 1.22,
        z = d * 1.08;
      b.block('enamel', shell, x, 1.24, z, 0.19, 1.9, 0.231, 0.06);
      b.block('steel', silver, x, 1.313, z + 0.119, 0.088, 1.59, 0.05);
      b.block('enamel', band, x, 2.08, z, 0.195, 0.122, 0.25, 0.02);
      b.block('lamp', 0, x, 2.174, z, 0.176, 0.052, 0.18);
      b.rod('steel', brass, s * 0.734, 0.547, z, 0.185, 0.092);
    }
  }
  for (let i = -2; i <= 2; i++)
    b.block('steel', silver, i * 0.089, 0.27, 1.731, 0.036, 0.176, 0.017, 0, 0, -0.39);
  return b.finish();
}

// The fan blades are separate from the shroud so the throat has depth at oblique angles.
function turbine(b: Fabricator) {
  const { shell, band } = paint[b.shop.style];
  const y = 1.27;
  b.block('steel', graphite, 0, 0.089, 0, 2.23, 0.178, 2.95, 0.067);
  b.block('amber', 0, 0, 0.098, 1.478, 1.825, 0.034, 0.018);
  for (const s of sides) {
    b.block('enamel', band, s * 0.68, 0.35, 0, 0.32, 0.57, 2.52, 0.065, 0, s * 0.38);
    for (const d of sides) {
      b.rod('steel', silver, s * 0.734, -0.251, d * 1.08, 0.114, 0.547);
      b.block('steel', brass, s * 1.124, 0.126, d * 1.08, 0.092, 0.225, 0.309, 0.022);
    }
  }
  b.add(
    new CylinderGeometry(0.91, 0.735, 2.77, 40).rotateX(halfTurn),
    'steel',
    graphite,
    0,
    y,
    -0.145,
  );
  for (const z of [-1.34, -1.16, -0.98, -0.8, -0.62]) {
    b.add(new TorusGeometry(0.79, 0.07, 6, 40), 'steel', copper, 0, y, z);
  }
  for (const z of [-0.42, 0.59, 1.14]) {
    b.add(new CylinderGeometry(1.014, 1.014, 0.125, 40).rotateX(halfTurn), 'enamel', band, 0, y, z);
    b.add(new TorusGeometry(1.005, 0.035, 6, 40), 'steel', brass, 0, y, z + 0.064);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      dx = Math.sin(a),
      dy = Math.cos(a);
    b.block(
      'enamel',
      i % 4 === 0 ? b.shop.trim : shell,
      0.939 * dx,
      y + 0.939 * dy,
      0.09,
      0.34,
      0.108,
      0.858,
      0.04,
      0,
      -a,
    );
    b.rod('steel', brass, 0.94 * dx, y + 0.94 * dy, 0.862, 0.047, 0.473, halfTurn);
    b.rod('steel', silver, 0.86 * dx, y + 0.86 * dy, 1.516, 0.035, 0.043, halfTurn);
    b.add(
      new BoxGeometry(0.135, 0.477, 0.047).rotateY(0.57).rotateZ(-a + 0.255),
      'steel',
      silver,
      0.448 * dx,
      y + 0.448 * dy,
      1.327,
    );
  }
  b.add(
    new CylinderGeometry(0.96, 0.96, 0.33, 48, 1, true).rotateX(halfTurn),
    'enamel',
    shell,
    0,
    y,
    1.354,
  );
  for (const [r, t, material, tint] of [
    [0.915, 0.067, 'enamel', shell],
    [0.81, 0.056, 'steel', brass],
    [0.76, 0.027, 'guide', 0],
    [0.708, 0.04, 'steel', graphite],
    [0.257, 0.025, 'amber', 0],
  ] as const) {
    b.add(new TorusGeometry(r, t, 8, 48), material, tint, 0, y, r < 0.4 ? 1.416 : 1.482);
  }
  b.add(
    new CylinderGeometry(0.76, 0.76, 0.045, 40).rotateX(halfTurn),
    'steel',
    rubber,
    0,
    y,
    1.251,
  );
  b.add(new CylinderGeometry(0.12, 0.295, 0.25, 32).rotateX(halfTurn), 'steel', brass, 0, y, 1.43);
  b.rod('guide', 0, 0, y, 1.56, 0.094, 0.02, halfTurn);
  return b.finish();
}

function manipulator(b: Fabricator) {
  const { band, shell } = paint[b.shop.style];
  b.rod('steel', rubber, 0, 0.082, 0, 0.585, 0.164);
  b.rod('enamel', b.shop.trim, 0, 0.451, 0, 0.506, 0.64);
  b.rod('steel', brass, 0, 0.792, 0, 0.54, 0.088);
  b.rod('steel', graphite, 0, 1.08, 0, 0.414, 0.52);
  // Fixed shoulder and angled forearm carry a twin probe above the turbine.
  b.block('enamel', band, 0, 2.4, -0.14, 0.522, 2.54, 0.6, 0.139, -0.132);
  b.block('enamel', shell, 0, 3.892, 0.618, 0.46, 2.26, 0.45, 0.092, 1.274);
  b.block('steel', graphite, 0, 4.173, 1.764, 1.39, 0.246, 0.521, 0.048);
  b.block('lamp', 0, 0, 4.051, 1.765, 1.14, 0.03, 0.317);
  for (const [y, z, r] of [
    [1.29, 0, 0.463],
    [3.58, -0.29, 0.389],
    [4.15, 1.7, 0.215],
  ] as const) {
    b.rod('steel', graphite, 0, y, z, r, 0.734, 0, halfTurn);
    for (const s of sides) {
      b.rod('enamel', shell, s * 0.386, y, z, r * 0.824, 0.075, 0, halfTurn);
      b.rod('steel', brass, s * 0.435, y, z, r * 0.64, 0.049, 0, halfTurn);
      b.rod('steel', rubber, s * 0.465, y, z, r * 0.46, 0.028, 0, halfTurn);
      b.rod('amber', 0, s * 0.482, y, z, r * 0.255, 0.02, 0, halfTurn);
    }
  }
  for (const s of sides) {
    b.rod('steel', silver, s * 0.38, 2.438, -0.1, 0.064, 1.833, -0.124);
    b.rod('steel', copper, s * 0.38, 1.937, -0.04, 0.114, 0.894, -0.124);
    b.rod('steel', brass, s * 0.58, 4.125, 1.77, 0.124, 0.372);
    b.rod('guide', 0, s * 0.58, 3.914, 1.77, 0.08, 0.063);
    const cable = new CatmullRomCurve3([
      new Vector3(s * 0.23, 0.66, -0.16),
      new Vector3(s * 0.56, 1.65, -0.487),
      new Vector3(s * 0.34, 3.38, -0.544),
      new Vector3(s * 0.257, 4.151, 0.06),
      new Vector3(s * 0.169, 4.35, 1.26),
      new Vector3(s * 0.36, 4.227, 1.72),
    ]);
    b.add(
      new TubeGeometry(cable, 24, 0.051, 7, false),
      'steel',
      s === 1 ? copper : rubber,
      0,
      0,
      0,
    );
  }
  return b.finish();
}

function pendant(b: Fabricator) {
  b.block('steel', graphite, 0, 0.065, 0, 0.49, 0.13, 0.428, 0.059);
  b.block('enamel', b.shop.trim, 0, 0.489, 0, 0.286, 0.811, 0.225, 0.043);
  b.block('amber', 0, 0, 0.445, 0.118, 0.043, 0.56, 0.018);
  b.block('steel', brass, 0, 0.889, 0, 0.45, 0.095, 0.346, 0.044);
  b.block('enamel', ivory, 0, 0.988, 0, 0.497, 0.189, 0.367, 0.043);
  for (const s of sides) {
    b.block('steel', rubber, 0, 0.99, s * 0.183, 0.41, 0.13, 0.021);
    b.block('access', 0, -0.116, 0.99, s * 0.197, 0.064, 0.071, 0.016);
    for (let i = 0; i < 4; i++)
      b.block('guide', 0, 0.036 + i * 0.035, 0.986, s * 0.197, 0.023, 0.025 + i * 0.015, 0.016);
    b.rod('steel', rubber, s * 0.108, 1.085, 0, 0.071, 0.036);
    b.rod(s === 1 ? 'amber' : 'access', 0, s * 0.108, 1.113, 0, 0.051, 0.035);
  }
  return b.finish();
}

function workbench(b: Fabricator) {
  const { shell, band } = paint[b.shop.style];
  const { benchWidth: w, benchDepth: d } = workshop;
  b.block('steel', rubber, 0, 0.093, 0, w - 0.13, 0.186, d - 0.1, 0.059);
  b.block('enamel', b.shop.trim, 0, 0.513, 0, w - 0.07, 0.77, d - 0.066, 0.058);
  b.block('steel', brass, 0, 0.887, 0, w, 0.06, d, 0.03);
  b.block('steel', graphite, 0, 0.951, 0, w, 0.077, d, 0.038);
  b.block('enamel', shell, 0, 1.57, -0.44, w, 1.176, 0.3, 0.103);
  for (const side of sides) {
    b.block('steel', b.shop.trim, side * 0.742, 1.57, -0.586, 1.412, 0.808, 0.042, 0.02);
    for (let j = 0; j < 4; j++)
      b.block('steel', graphite, side * 0.742, 1.436 + j * 0.086, -0.607, 0.976, 0.034, 0.014);
  }
  b.block('steel', rubber, 0, 1.61, -0.281, w - 0.27, 0.876, 0.068, 0.025);
  b.block('steel', brass, 0, 2.066, -0.226, w - 0.32, 0.071, 0.104);
  b.block('lamp', 0, 0, 2.026, -0.175, w - 0.42, 0.026, 0.043);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const y = 0.302 + i * 0.216;
      b.block('enamel', shell, s * 0.989, y, 0.529, 0.932, 0.198, 0.087, 0.026);
      b.block('steel', graphite, s * 0.989, y + 0.025, 0.58, 0.506, 0.055, 0.043, 0.012);
      b.block('steel', brass, s * 0.989, y + 0.033, 0.606, 0.397, 0.032, 0.013);
    }
    b.block('enamel', band, s * 1.49, 0.508, 0.552, 0.053, 0.644, 0.036);
    b.block('amber', 0, s * 0.986, 0.136, 0.508, 0.515, 0.04, 0.019);
    b.block('steel', graphite, s * 0.832, 1.01, 0.196, 1.1, 0.065, 0.516, 0.032);
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 3; j++)
        b.block(
          i === 8 && j === 0 ? 'guide' : 'enamel',
          i % 3 === 0 ? band : silver,
          s * 0.832 + (i - 4) * 0.105,
          1.059,
          0.194 + (j - 1) * 0.115,
          0.086,
          0.036,
          0.088,
        );
    }
  }
  b.block('vent', 0, 0, 0.514, 0.557, 0.816, 0.555, 0.025);
  // A phosphor cross section and a stacked display of instrument traces.
  b.block('enamel', petrol, -0.542, 1.6, -0.239, 1.658, 0.761, 0.043, 0.021);
  for (const radius of [0.11, 0.213, 0.267]) {
    b.add(new TorusGeometry(radius, 0.009, 4, 36), 'guide', 0, -0.864, 1.596, -0.207);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    b.block(
      'amber',
      0,
      -0.864 + 0.161 * Math.sin(a),
      1.596 + 0.161 * Math.cos(a),
      -0.206,
      0.028,
      0.084,
      0.013,
      0,
      0,
      -a + 0.37,
    );
  }
  for (let i = 0; i < 7; i++) {
    const size = 0.49 + 0.131 * Math.sin(i * 1.27);
    b.block('guide', 0, -0.454 + size / 2, 1.342 + i * 0.08, -0.208, size, 0.017, 0.015);
    b.block('amber', 0, -0.477, 1.342 + i * 0.08, -0.208, 0.023, 0.023, 0.013);
    const h = 0.208 + 0.07 * Math.sin(i * 2);
    b.block('guide', 0, 0.486 + i * 0.086, 1.32 + h / 2, -0.234, 0.034, h, 0.024);
    b.block('lamp', 0, 0.486 + i * 0.086, 1.72, -0.234, 0.044, 0.024, 0.024);
  }
  for (const y of [1.435, 1.771]) {
    b.rod('steel', silver, 1.208, y, -0.211, 0.111, 0.139, halfTurn);
    b.rod('steel', graphite, 1.208, y, -0.133, 0.089, 0.028, halfTurn);
    b.block('amber', 0, 1.218, y + 0.025, -0.11, 0.018, 0.088, 0.023, 0, 0, -0.37);
  }
  return b.finish();
}

function manifold(b: Fabricator) {
  const { shell, band } = paint[b.shop.style];
  b.block('steel', graphite, 0, 0.135, 0, 3.16, 0.27, 1.22, 0.065);
  b.block('enamel', shell, 0, 1.46, -0.478, 3.12, 2.52, 0.251, 0.105);
  b.block('steel', b.shop.trim, 0, 2.677, -0.008, 3.14, 0.206, 1.14, 0.083);
  b.block('lamp', 0, 0, 2.586, 0.36, 2.93, 0.058, 0.11);
  b.block('amber', 0, 0, 0.146, 0.609, 2.94, 0.035, 0.012);
  for (const s of sides) {
    b.rod('steel', brass, s * 1.466, 1.42, 0.471, 0.055, 2.36);
    for (const y of [0.338, 2.468]) b.rod('steel', graphite, s * 1.466, y, 0.471, 0.102, 0.164);
  }
  for (const [x, c] of [
    [-0.978, band],
    [0, shell],
    [0.978, b.shop.trim],
  ] as const) {
    b.rod('enamel', c, x, 1.133, 0.06, 0.394, 1.707);
    for (const y of [0.391, 0.832, 1.648, 1.933]) {
      b.rod('steel', brass, x, y, 0.06, 0.409, 0.065);
      b.rod('steel', graphite, x, y - 0.057, 0.06, 0.401, 0.049);
    }
    b.block('steel', rubber, x, 1.273, 0.453, 0.158, 0.685, 0.058, 0.021);
    for (let i = 0; i < 8; i++)
      b.block(i < 5 ? 'guide' : 'amber', 0, x, 1.008 + i * 0.073, 0.492, 0.102, 0.046, 0.017);
    b.rod('steel', graphite, x, 2.038, 0.06, 0.264, 0.17);
    b.rod('steel', copper, x, 2.31, 0.06, 0.085, 0.48);
    b.rod('steel', brass, x, 2.287, 0.271, 0.196, 0.231, halfTurn);
    b.rod('lamp', 0, x, 2.287, 0.391, 0.151, 0.012, halfTurn);
    b.block('steel', rubber, x + 0.022, 2.322, 0.414, 0.021, 0.131, 0.027, 0, 0, -0.542);
    b.rod('steel', rubber, x, 2.287, 0.417, 0.031, 0.038, halfTurn);
  }
  b.rod('steel', copper, 0, 2.447, 0.06, 0.078, 2.4, 0, halfTurn);
  return b.finish();
}

function pistons(b: Fabricator) {
  for (const s of sides)
    for (const d of sides) b.rod('steel', copper, s * 0.734, 0.28, d * 1.08, 0.146, 0.56);
  return b.finish();
}

function models(shop: Shop, p: ReturnType<typeof plan>) {
  const b = new Fabricator(shop);
  return {
    Apron: apron(b, p.drives.length === 2),
    Clerestory: wall(b),
    Gantry: gantry(b),
    Rib: frame(b),
    Cradle: cradle(b),
    Turbine: turbine(b),
    Manipulator: manipulator(b),
    Pendant: pendant(b),
    Workstation: workbench(b),
    Manifold: manifold(b),
    Pistons: pistons(b),
  };
}
export const kit: KitSpec = {
  id: '07',
  name: workshopName,
  plan,
  models,
  parts: ['Turbine', 'Cradle', 'Manipulator', 'Pendant', 'Workstation', 'Manifold'],
  views: {
    Turbine: [4, 2, 9],
    Cradle: [4, 6, 9],
    Manipulator: [7, 3, 6],
    Pendant: [4, 4, 9],
    Workstation: [3, 3, 9],
    Manifold: [4, 3, 9],
  },
  variants: ['Engine overhaul', 'Twin hoists'],
};
