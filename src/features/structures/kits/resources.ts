import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DodecahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { plan, resourceBlock, resourceName } from '@/engine/stations/kits/resources';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  ivory,
  rubber,
  type Shop,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

const copper = 0xac6243;
const paint = {
  Signature: { shell: ivory, accent: 0xe38937, deck: 0x736658 },
  'Port Helios': { shell: 0xf8d9bf, accent: 0xc84923, deck: 0x735a55 },
  'Pelagos Haven': { shell: 0xdaeee1, accent: 0x318d7e, deck: 0x75796a },
  'Solara Orbital': { shell: 0xbfc6db, accent: brass, deck: 0x41475e },
};

function apron(b: Fabricator) {
  const { width, length } = resourceBlock;
  const { accent, deck } = paint[b.shop.style];
  b.block('deck', deck, 0, -0.099, 0, width, 0.198, length);
  b.block('steel', graphite, 0, -0.308, 0, width - 0.28, 0.252, length);
  for (const s of sides) {
    b.block('steel', rubber, s * 1.72, 0.002, 0, 0.137, 0.004, length);
    b.block('guide', 0, s * 1.72, 0.006, 0, 0.047, 0.005, length);
    b.block('steel', brass, s * 1.83, 0.004, 0, 0.031, 0.007, length);
    b.block('amber', 0, s * 7.864, -0.283, 0, 0.027, 0.049, length);
    for (const z of [-7, 0, 7]) {
      b.block('steel', graphite, s * 4.74, 0.005, z, 4.76, 0.01, 6.51);
      for (const d of sides) {
        b.block('steel', silver, s * 4.74, 0.012, z + d * 3.18, 4.66, 0.009, 0.038);
        for (let j = 0; j < 20; j++)
          b.add(
            new BoxGeometry(0.055, 0.007, 0.123).rotateY(-0.565),
            'enamel',
            accent,
            s * 2.479,
            0.013,
            z + (j - 9.5) * 0.303,
          );
      }
    }
  }
  return b.finish();
}

function pipelines(b: Fabricator) {
  for (const [x, y, r, c] of [
    [-0.19, 0.43, 0.175, silver],
    [0.18, 0.43, 0.147, brass],
    [0, 1.118, 0.228, copper],
  ] as const) {
    b.rod('steel', c, x, y, 0, r, 23.88, halfTurn);
    for (const z of [-11.78, -7, -3.5, 0, 3.5, 7, 11.78]) {
      b.rod('steel', graphite, x, y, z, r + 0.045, 0.146, halfTurn);
      b.rod('steel', silver, x, y, z, r + 0.061, 0.059, halfTurn);
    }
  }
  // Three flanged take-offs point inboard on both sides of the quay.
  for (const z of [-7, 0, 7]) {
    b.rod('steel', copper, 0.713, 0.43, z, 0.114, 1.139, 0, halfTurn);
    b.rod('steel', graphite, 0.537, 0.43, z, 0.184, 0.146, 0, halfTurn);
    b.rod('steel', brass, 0.665, 0.43, z, 0.194, 0.055, 0, halfTurn);
    b.rod('steel', silver, 0.533, 0.59, z, 0.046, 0.314);
    b.add(
      new TorusGeometry(0.158, 0.024, 5, 16).rotateX(halfTurn),
      'steel',
      brass,
      0.533,
      0.749,
      z,
    );
    b.rod('steel', brass, 0.533, 0.749, z, 0.023, 0.321, 0, halfTurn);
  }
  for (const z of [-11.7, -8.84, -5.88, -1.91, 1.91, 5.88, 8.84, 11.7]) {
    b.block('steel', graphite, 0, 0.137, z, 0.84, 0.274, 0.43);
    for (const d of sides) {
      b.block('steel', graphite, d * 0.375, 0.828, z, 0.094, 1.183, 0.201);
      b.block('amber', 0, d * 0.423, 1.112, z, 0.019, 0.283, 0.071);
    }
    b.block('steel', brass, 0, 1.433, z, 0.84, 0.101, 0.21);
  }
  return b.finish();
}

function trestle(b: Fabricator) {
  const { shell } = paint[b.shop.style];
  b.arch('enamel', shell, 14.95, 4.853, 0.988, 0.376, 0, 0.398, 0.024, 0.038);
  b.arch('steel', b.shop.trim, 14.49, 4.627, 0.781, 0.142, 0, 0.436, 0, 0.057);
  b.arch('amber', 0, 14.406, 4.584, 0.738, 0.036, 0, 0.449, 0, 0.077);
  b.block('enamel', b.shop.trim, 0, 4.02, 0, 4.398, 0.944, 0.478, 0.189);
  b.block('steel', brass, 0, 3.985, 0, 3.732, 0.771, 0.503, 0.048);
  for (const s of sides) {
    b.block('lamp', 0, s * 2, 4.012, 0.227, 0.098, 0.496, 0.019);
    for (let i = 0; i < 9; i++)
      b.block('steel', brass, s * (2.474 + i * 0.491), 4.664, 0, 0.127, 0.363, 0.452);
  }
  return b.finish();
}

function control(b: Fabricator) {
  b.block('steel', graphite, 0, 0.056, 0, 0.425, 0.112, 0.438, 0.046);
  b.block('enamel', b.shop.trim, 0, 0.47, 0, 0.249, 0.857, 0.28, 0.05);
  b.block('amber', 0, 0, 0.417, 0.14, 0.05, 0.402, 0.018);
  b.block('enamel', paint[b.shop.style].shell, 0, 0.924, 0, 0.438, 0.285, 0.412, 0.066);
  b.block('steel', rubber, 0, 0.901, 0.198, 0.381, 0.169, 0.034, 0.013);
  for (let i = 0; i < 6; i++)
    b.block(
      i === 5 ? 'access' : 'guide',
      0,
      -0.126 + i * 0.05,
      0.891,
      0.217,
      0.024,
      0.031 + i * 0.014,
      0.015,
    );
  b.rod('guide', 0, 0, 1.069, 0, 0.113, 0.038);
  return b.finish();
}

function farm(b: Fabricator) {
  const { shell, accent } = paint[b.shop.style];
  b.block('steel', graphite, 0, 0.133, 0, 4.24, 0.249, 6.084, 0.109);
  b.block('enamel', b.shop.trim, 0, 0.451, 0, 4.091, 0.477, 5.96, 0.102);
  b.block('steel', brass, 0, 0.71, 0, 4.175, 0.072, 6.01, 0.035);
  b.block('glass', 0, 0, 1.477, 2.964, 3.81, 1.472, 0.064);
  for (const z of [-2.939, 0, 2.939]) {
    b.arch('enamel', shell, 4.246, 3.79, 1.396, 0.192, z, 0.217, 0.016, 0.144);
    b.arch('steel', b.shop.trim, 4.037, 3.689, 1.29, 0.072, z, 0.237, 0, 0.176);
    b.arch('lamp', 0, 3.972, 3.654, 1.257, 0.025, z, 0.247, 0, 0.188);
  }
  // Rolled glazing follows the shoulder arcs and the straight crown between them.
  for (const d of sides) {
    b.block('glass', 0, d * 2.015, 1.568, 0, 0.038, 1.688, 5.875);
    b.add(
      new CylinderGeometry(
        1.256,
        1.256,
        5.875,
        12,
        1,
        true,
        d === 1 ? 0 : -halfTurn,
        halfTurn,
      ).rotateX(-halfTurn),
      'glass',
      0,
      d * 0.724,
      2.397,
      0,
    );
    b.rod('steel', silver, d * 1.757, 2.235, 0, 0.043, 5.77, halfTurn);
    b.rod('steel', brass, d * 0.724, 3.668, 0, 0.055, 6.054, halfTurn);
    b.block('guide', 0, d * 1.146, 0.421, 2.985, 1.172, 0.057, 0.024);
  }
  b.block('glass', 0, 0, 3.649, 0, 1.463, 0.044, 5.87);
  b.block('enamel', shell, 0, 0.44, 2.973, 0.752, 0.398, 0.049, 0.024);
  for (let i = 0; i < 5; i++)
    b.block('access', 0, -0.181 + i * 0.092, 0.423, 3.005, 0.051, 0.056 + i * 0.041, 0.019);
  for (let row = 0; row < 4; row++) {
    const x = (row - 1.5) * 0.816;
    b.block('enamel', shell, x, 0.813, 0, 0.751, 0.223, 5.55, 0.069);
    b.block('steel', rubber, x, 0.918, 0, 0.677, 0.04, 5.449);
    for (let i = 0; i < 9; i++) {
      const z = (i - 4) * 0.592;
      const h = 0.456 + 0.157 * Math.sin(row * 49 + i * 1.44);
      b.rod('matte', 0x719038, x, 0.93 + h * 0.5, z, 0.023, h);
      for (let j = 0; j < 9; j++) {
        const a = 2.4 * j + i + row;
        const spread = 0.196 - j * 0.009;
        b.leaf(
          x + Math.sin(a) * spread,
          1.043 + (h * j) / 12,
          z + Math.cos(a) * spread,
          [0x447832, 0x699e44, 0xa3bc4e][(i + j) % 3] ?? 0x82a43d,
          a,
          0.996 - 0.086 * j,
          0.266,
        );
      }
      for (const s of sides)
        b.add(
          new SphereGeometry(0.094, 8, 5),
          'enamel',
          s === 1 ? 0xc44026 : accent,
          x + 0.131 * s,
          1.024 + h * 0.76,
          z + 0.148,
        );
    }
  }
  return b.finish();
}

function sprayer(b: Fabricator) {
  b.block('enamel', b.shop.trim, 0, 2.227, 0, 3.689, 0.164, 0.25, 0.068);
  b.rod('steel', brass, 0, 2.206, 0.125, 0.043, 3.49, 0, halfTurn);
  for (const s of sides) b.block('enamel', ivory, s * 1.757, 2.214, 0, 0.305, 0.352, 0.411, 0.08);
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 0.268;
    b.rod('steel', silver, x, 2.098, 0, 0.067, 0.152);
    b.rod('guide', 0, x, 2.014, 0, 0.049, 0.039);
  }
  return b.finish();
}

function silos(b: Fabricator) {
  const { shell, accent } = paint[b.shop.style];
  b.block('steel', graphite, 0, 0.166, 0, 4.22, 0.31, 4.38, 0.148);
  for (const d of sides)
    for (const e of sides) {
      const x = d * 1.03,
        z = e * 1.058;
      b.add(new CylinderGeometry(0.885, 0.451, 0.995, 28), 'steel', silver, x, 0.94, z);
      b.add(new CylinderGeometry(0.934, 0.934, 4.887, 28), 'enamel', shell, x, 3.887, z);
      b.add(new CylinderGeometry(0.233, 0.953, 0.834, 28), 'enamel', b.shop.trim, x, 6.724, z);
      b.rod('steel', graphite, x, 0.455, z, 0.53, 0.237);
      b.rod('steel', brass, x, 0.572, z, 0.571, 0.096);
      b.rod('amber', 0, x, 0.623, z, 0.527, 0.032);
      b.rod('steel', brass, x, 7.194, z, 0.251, 0.161);
      b.rod('amber', 0, x, 7.33, z, 0.151, 0.117);
      for (const y of [1.474, 3.092, 5.719, 6.235]) {
        b.add(new CylinderGeometry(0.956, 0.956, 0.117, 28), 'steel', brass, x, y, z);
      }
      b.add(new CylinderGeometry(0.941, 0.941, 0.382, 28), 'enamel', accent, x, 5.003, z);
      for (const s of sides) {
        b.rod('steel', graphite, x + s * 0.712, 0.982, z, 0.079, 1.601);
        b.block('steel', b.shop.trim, x, 3.419, z + s * 0.932, 0.314, 2.65, 0.093, 0.041);
        for (let i = 0; i < 13; i++)
          b.block(
            i < 9 ? 'guide' : 'lamp',
            0,
            x,
            2.246 + i * 0.194,
            z + s * 0.984,
            0.143,
            0.097,
            0.023,
          );
      }
    }
  return b.finish();
}

function derrick(b: Fabricator) {
  const { shell, accent } = paint[b.shop.style];
  b.block('steel', graphite, 0, 0.172, 0, 4.259, 0.319, 5.64, 0.133);
  b.block('enamel', b.shop.trim, 0, 0.563, 0, 4.124, 0.564, 5.523, 0.084);
  b.block('steel', brass, 0, 0.877, 0, 4.17, 0.105, 5.57, 0.038);
  b.rod('steel', rubber, 0, 0.934, 0, 1.343, 0.052);
  b.add(new TorusGeometry(1.422, 0.038, 6, 36).rotateX(halfTurn), 'amber', 0, 0, 0.942, 0);
  for (const d of sides) {
    for (const s of sides) {
      b.block('enamel', accent, s * 1.76, 4.596, d * 1.83, 0.342, 8.935, 0.343, 0.061);
      b.rod('steel', silver, s * 1.76, 4.57, d * 2.013, 0.051, 8.132);
      b.block('steel', graphite, s * 1.76, 1.186, d * 1.83, 0.448, 0.613, 0.454, 0.077);
      b.block('amber', 0, s * 1.798, 0.555, d * 2.762, 0.35, 0.086, 0.041);
    }
    for (const y of [2.223, 4.437, 6.651]) {
      const a = y === 4.437 ? -1 : 1;
      b.block('steel', brass, 0, y, d * 1.833, 4.063, 0.133, 0.15, 0, 0, a * 0.561);
      b.add(
        new BoxGeometry(4.21, 0.144, 0.158).rotateZ(-a * 0.549).rotateY(halfTurn),
        'steel',
        silver,
        d * 1.76,
        y,
        0,
      );
      b.block('steel', b.shop.trim, 0, y + 1.079, d * 1.838, 3.588, 0.13, 0.232);
      b.block('steel', b.shop.trim, d * 1.76, y + 1.079, 0, 0.232, 0.13, 3.67);
    }
  }
  b.rod('steel', silver, 0, 6.144, 0, 0.354, 4.972);
  b.block('steel', b.shop.trim, 0, 8.396, 0, 4.128, 0.576, 4.231, 0.123);
  b.block('amber', 0, 0, 8.381, 0, 4.136, 0.064, 4.246);
  b.block('enamel', shell, 0, 9.061, 0, 3.424, 0.965, 3.551, 0.172);
  b.block('steel', graphite, 0, 9.048, 0, 3.431, 0.406, 3.562, 0.157);
  b.rod('steel', brass, 0, 9.854, 0, 0.472, 0.665);
  b.rod('amber', 0, 0, 10.254, 0, 0.314, 0.273);
  return b.finish();
}

function auger(b: Fabricator) {
  const { accent, shell } = paint[b.shop.style];
  b.add(new CylinderGeometry(0.587, 0.117, 1.26, 20), 'steel', silver, 0, 0.64, 0);
  b.rod('steel', graphite, 0, 1.572, 0, 0.57, 0.956);
  const spiral = [];
  for (let i = 0; i < 80; i++) {
    const a = i * 0.38,
      r = Math.min(0.616, 0.145 + i * 0.009);
    spiral.push(new Vector3(r * Math.cos(a), 0.068 + i * 0.0225, r * Math.sin(a)));
  }
  b.add(
    new TubeGeometry(new CatmullRomCurve3(spiral), 94, 0.074, 6, false),
    'steel',
    brass,
    0,
    0,
    0,
  );
  b.add(new CylinderGeometry(0.981, 0.612, 0.441, 28), 'enamel', accent, 0, 1.983, 0);
  b.add(new CylinderGeometry(1.036, 1.036, 0.952, 28), 'enamel', shell, 0, 2.683, 0);
  for (const y of [2.204, 3.193]) {
    b.rod('steel', graphite, 0, y, 0, 1.158, 0.213);
    b.rod('amber', 0, 0, y, 0, 1.169, 0.059);
  }
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * i) / 8;
    b.add(
      new BoxGeometry(0.217, 0.561, 0.09).rotateY(a),
      'steel',
      b.shop.trim,
      1.036 * Math.sin(a),
      2.697,
      1.036 * Math.cos(a),
    );
  }
  return b.finish();
}

function mine(b: Fabricator) {
  const { accent, shell } = paint[b.shop.style];
  b.block('steel', graphite, 0, 0.157, 0, 4.425, 0.287, 6.11, 0.137);
  // A sealed drift portal in a basalt face. The loader parks outside the shutter.
  b.block('matte', 0x58483d, 0, 2.393, -2.337, 4.374, 4.744, 1.245, 0.205);
  b.block('steel', rubber, 0, 1.746, -1.647, 3, 3.486, 0.196);
  for (let i = 0; i < 17; i++)
    b.block('steel', graphite, 0, 0.389 + 0.18 * i, -1.539, 2.887, 0.062, 0.07);
  b.arch('enamel', accent, 3.57, 3.796, 0.97, 0.337, -1.47, 0.365, 0.016, 0.291);
  b.arch('lamp', 0, 3.192, 3.597, 0.79, 0.043, -1.462, 0.407, 0, 0.29);
  for (const s of sides) {
    for (let j = 0; j < 7; j++) {
      b.add(
        new DodecahedronGeometry(0.389).scale(0.75, 1.36, 1).rotateZ(j * 0.79),
        'matte',
        j % 2 === 0 ? 0x766155 : 0x5b4b42,
        1.738 * s,
        0.537 + j * 0.614,
        -1.674,
      );
    }
    for (let i = 0; i < 6; i++)
      b.rod('steel', silver, s * 1.321, 0.738, -0.635 + i * 0.489, 0.335, 0.455, 0, halfTurn);
    for (let i = 0; i < 14; i++) {
      for (const y of [0.387, 1.08])
        b.block('steel', rubber, s * 1.32, y, -0.92 + i * 0.244, 0.556, 0.149, 0.206);
    }
    b.block('steel', rubber, 1.32 * s, 0.728, 2.328, 0.556, 0.7, 0.176);
    b.block('steel', rubber, 1.32 * s, 0.728, -0.981, 0.556, 0.7, 0.176);
  }
  b.block('enamel', accent, 0, 1.277, 0.623, 2.61, 0.71, 2.982, 0.145);
  b.block('enamel', shell, -0.524, 2.272, 0.183, 1.348, 1.537, 1.778, 0.187);
  b.block('steel', b.shop.trim, -0.524, 2.395, 0.2, 1.376, 0.865, 1.811, 0.146);
  b.block('lamp', 0, -0.524, 2.939, 1.036, 0.99, 0.079, 0.075);
  b.rod('amber', 0, -0.525, 3.112, 0.377, 0.112, 0.171);
  b.block('enamel', accent, 0.769, 2.072, 0.692, 0.415, 2.449, 0.392, 0.091, -0.32);
  b.block('enamel', accent, 0.769, 2.715, 1.649, 0.336, 2.167, 0.384, 0.072, -0.924);
  for (const [y, z] of [
    [1.553, 0.464],
    [3.136, 1.041],
    [2.114, 2.428],
  ] as const) {
    b.rod('steel', graphite, 0.77, y, z, 0.312, 0.589, 0, halfTurn);
    b.rod('steel', brass, 0.77, y, z, 0.208, 0.655, 0, halfTurn);
  }
  b.block('steel', graphite, 0.77, 1.516, 2.471, 1.365, 1.064, 0.469, 0.074, 0.21);
  b.block('enamel', accent, 0.77, 1.033, 2.638, 1.431, 0.143, 0.615, 0.061);
  for (let i = 0; i < 6; i++)
    b.block('steel', silver, 0.209 + i * 0.226, 1.003, 2.896, 0.155, 0.137, 0.289);
  return b.finish();
}

function mill(b: Fabricator) {
  const { shell, accent } = paint[b.shop.style];
  b.block('steel', graphite, 0, 0.162, 0, 4.379, 0.302, 5.872, 0.12);
  b.block('enamel', shell, 0, 0.851, -0.391, 4.166, 1.24, 4.71, 0.183);
  b.block('steel', b.shop.trim, 0, 0.964, -0.391, 4.201, 0.413, 4.759, 0.147);
  for (const s of sides) {
    b.block('enamel', accent, 1.817 * s, 1.971, -0.624, 0.371, 1.413, 4.217, 0.083);
    b.rod('steel', silver, 1.138 * s, 1.761, 0.51, 0.522, 3.775, halfTurn);
    b.rod('steel', graphite, 1.138 * s, 1.761, 2.394, 0.545, 0.171, halfTurn);
    b.rod('guide', 0, 1.138 * s, 1.761, 2.485, 0.329, 0.038, halfTurn);
    b.rod('steel', brass, 1.138 * s, 1.761, 2.509, 0.213, 0.043, halfTurn);
    b.block('amber', 0, s * 2.105, 0.952, -0.458, 0.038, 0.058, 3.647);
  }
  b.add(
    new CylinderGeometry(2.676, 1.445, 1.485, 4, 1, true).rotateY(Math.PI / 4),
    'enamel',
    accent,
    0,
    3.341,
    -0.633,
  );
  b.block('steel', graphite, 0, 2.569, -0.636, 2.12, 0.236, 2.114, 0.062);
  b.block('steel', b.shop.trim, 0, 4.075, -0.634, 3.895, 0.198, 3.91, 0.094);
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4,
      r = Math.sqrt(i) * 0.314;
    b.add(
      new DodecahedronGeometry(0.265),
      'matte',
      i % 2 === 0 ? copper : graphite,
      r * Math.sin(a),
      4.169,
      r * Math.cos(a) - 0.635,
    );
  }
  b.block('steel', rubber, 0, 0.678, 2.369, 2.624, 0.208, 1.124, 0.051);
  for (let i = 0; i < 6; i++)
    b.rod('steel', silver, 0, 0.8, 1.985 + i * 0.171, 0.073, 2.581, 0, halfTurn);
  return b.finish();
}

function plant(b: Fabricator, storage: boolean) {
  const { shell, accent } = paint[b.shop.style];
  const w = storage ? 4.1 : 4.31,
    d = storage ? 5.49 : 5.92;
  b.block('steel', graphite, 0, 0.183, 0, w, 0.341, d, 0.156);
  b.block('enamel', b.shop.trim, 0, 0.409, 0, w - 0.116, 0.193, d - 0.117, 0.063);
  for (const s of sides) {
    const x = 0.977 * s;
    const top = storage ? 3.578 : s === 1 ? 6.488 : 7.829;
    const z = storage ? -0.727 : -1.109;
    b.add(
      new CylinderGeometry(0.763, 0.763, top - 1.159, 28),
      'enamel',
      shell,
      x,
      (top - 0.159) / 2,
      z,
    );
    b.add(new SphereGeometry(0.763, 24, 8).scale(1, 0.843, 1), 'enamel', shell, x, top - 0.666, z);
    b.add(new CylinderGeometry(0.778, 0.778, 0.639, 28), 'enamel', accent, x, top - 1.488, z);
    for (let j = 0; j < (storage ? 2 : 5); j++) {
      const y = 0.891 + j * 1.14;
      b.add(new CylinderGeometry(0.813, 0.813, 0.086, 28), 'steel', silver, x, y, z);
      if (!storage)
        b.add(
          new TorusGeometry(0.875, 0.044, 6, 32).rotateX(halfTurn),
          'steel',
          brass,
          x,
          y + 0.193,
          z,
        );
    }
    b.rod('steel', brass, x, top - 0.02, z, 0.187, 0.134);
    b.rod('amber', 0, x, top + 0.108, z, 0.102, 0.149);
    for (const e of sides)
      b.rod('steel', copper, x + e * 0.49, (top - 0.622) / 2, z + 0.653, 0.088, top - 1.041);
    b.rod('steel', graphite, x, 0.761, 0.843, 0.113, 2.822, halfTurn);
    b.rod('steel', brass, x, 0.955, 2.255, 0.122, 1.116);
    b.rod('guide', 0, x, 1.576, 2.255, 0.109, 0.131);
    const elbow = new CatmullRomCurve3([
      new Vector3(x, top - 0.477, z - 0.367),
      new Vector3(x, top - 0.42, z - 1.025),
      new Vector3(x, top - 1.216, z - 1.193),
      new Vector3(x, 1.46, z - 1.193),
      new Vector3(x, 0.781, z - 1.083),
      new Vector3(x, 0.661, z - 0.472),
    ]);
    b.add(new TubeGeometry(elbow, 24, 0.112, 8, false), 'steel', copper, 0, 0, 0);
  }
  b.add(
    new CylinderGeometry(0.853, 0.853, 3.722, 28).rotateZ(halfTurn),
    'enamel',
    shell,
    0,
    1.514,
    1.193,
  );
  for (const x of [-1.829, -0.894, 0.894, 1.829]) {
    b.rod('steel', b.shop.trim, x, 1.514, 1.193, 0.905, 0.178, 0, halfTurn);
    b.rod('steel', brass, x, 1.514, 1.193, 0.927, 0.049, 0, halfTurn);
  }
  b.block('steel', graphite, 0, 1.467, 2.018, 1.383, 0.41, 0.162, 0.061);
  for (let i = 0; i < 9; i++)
    b.block(i < 7 ? 'guide' : 'amber', 0, -0.52 + i * 0.13, 1.464, 2.101, 0.073, 0.189, 0.019);
  return b.finish();
}

function models(shop: Shop) {
  const b = new Fabricator(shop);
  return {
    Apron: apron(b),
    Pipelines: pipelines(b),
    Trestle: trestle(b),
    Controls: control(b),
    Hydroponics: farm(b),
    Sprayer: sprayer(b),
    'Grain silos': silos(b),
    Derrick: derrick(b),
    Auger: auger(b),
    Excavator: mine(b),
    'Ore mill': mill(b),
    Refinery: plant(b, false),
    'Fuel storage': plant(b, true),
  };
}
export const kit: KitSpec = {
  id: '23',
  name: resourceName,
  plan,
  models,
  parts: ['Hydroponics', 'Grain silos', 'Derrick', 'Excavator', 'Ore mill', 'Refinery'],
  views: {
    Hydroponics: [5, 5, 8],
    'Grain silos': [4, 3, 9],
    Derrick: [4, 3, 9],
    Excavator: [4, 3, 9],
    'Ore mill': [5, 6, 9],
    Refinery: [6, 5, 8],
  },
  variants: ['Harvest exchange', 'Deepcore refinery'],
};
