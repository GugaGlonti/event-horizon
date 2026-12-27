import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry } from 'three';
import { medicalName, plan, ward } from '@/engine/stations/kits/medical';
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

const colors = {
  Signature: { shell: ivory, linen: 0x5cafa3, deck: 0x706b65, trim: 0x167275 },
  'Port Helios': { shell: 0xf5dfc6, linen: 0xd08b53, deck: 0x78615a, trim: 0xc9511e },
  'Pelagos Haven': { shell: 0xe6efe2, linen: 0x73c5ad, deck: 0x7d8072, trim: 0x2b8a7a },
  'Solara Orbital': { shell: 0xd8dbe5, linen: 0x6481a2, deck: 0x474763, trim: brass },
};

function deck(b: Fabricator) {
  const c = colors[b.shop.style];
  b.block('deck', c.deck, 0, -0.09, 0, ward.width, 0.18, ward.length);
  for (const s of sides) {
    b.block('steel', graphite, s * 1.72, 0.003, 0, 0.099, 0.006, 12);
    b.block('guide', 0, s * 1.72, 0.007, 0, 0.041, 0.005, 12);
    b.block('steel', brass, s * 1.818, 0.003, 0, 0.023, 0.006, 12);
    for (const z of [-4, 0, 4]) {
      b.block('steel', graphite, s * 5.36, 0.002, z, 0.133, 0.004, 3.98);
      for (const d of sides) {
        b.block('lamp', 0, s * 5.36, 0.006, z + d * 1.25, 0.04, 0.004, 0.89);
        b.block('steel', silver, s * 3.57, 0.004, z + d * 1.93, 3.19, 0.004, 0.02);
      }
    }
  }
  return b.finish();
}

function lining(b: Fabricator) {
  const { shell, trim } = colors[b.shop.style];
  b.block('steel', graphite, 0, 0.64, -0.058, 12, 1.28, 0.093);
  b.block('glass', 0, 0, 2.77, -0.027, 12, 3, 0.046);
  b.block('enamel', shell, 0, 4.522, 0, 12, 0.556, 0.248, 0.076);
  for (const y of [1.32, 4.24]) {
    b.block('steel', brass, 0, y, 0, 12, 0.129, 0.229, 0.029);
    b.block('lamp', 0, 0, y + 0.021, 0.114, 12, 0.034, 0.021);
  }
  for (const x of [-4, 0, 4]) {
    b.block('enamel', shell, x, 0.762, 0.043, 3.948, 0.95, 0.162, 0.074);
    b.block('enamel', trim, x, 0.962, 0.126, 3.806, 0.213, 0.042, 0.016);
    b.block('enamel', shell, x, 0.667, -0.106, 3.951, 0.997, 0.042, 0.019);
    b.block('steel', b.shop.trim, x, 0.738, -0.122, 3.821, 0.381, 0.016);
    b.block('amber', 0, x, 0.187, 0.055, 2.773, 0.059, 0.022);
    for (const d of [-1.97, -1, 0, 1, 1.97]) {
      b.block('steel', d === 0 ? brass : graphite, x + d, 2.77, 0, 0.048, 2.94, 0.165);
      if (Math.abs(d) < 1.9) b.block('steel', silver, x + d, 0.62, 0.128, 0.86, 0.036, 0.035);
    }
  }
  return b.finish();
}

function canopy(b: Fabricator) {
  const { shell } = colors[b.shop.style];
  b.block('steel', graphite, 0, 4.654, 0, 12, 0.105, 12);
  for (const z of [-4, 0, 4]) {
    b.block('enamel', b.shop.trim, 0, 4.747, z, 2.57, 0.091, 3.9, 0.042);
    b.block('vent', 0, 0, 4.778, z, 1.633, 0.04, 3.334);
    b.block('enamel', shell, 0, 4.482, z, 3.27, 0.254, 3.95, 0.104);
    b.block('steel', brass, 0, 4.349, z, 1.48, 0.074, 2.844, 0.036);
    b.block('lamp', 0, 0, 4.295, z, 1.327, 0.065, 2.677, 0.03);
    for (const s of sides) {
      const x = s * 3.537;
      b.block('enamel', shell, x, 4.73, z, 4.18, 0.137, 3.94, 0.06);
      b.block('steel', b.shop.trim, x, 4.788, z, 2.17, 0.022, 2.11);
      for (let j = 0; j < 7; j++)
        b.block('steel', graphite, x, 4.795, z - 0.87 + j * 0.29, 2.078, 0.01, 0.183);
      b.block('enamel', shell, x, 4.53, z, 3.74, 0.178, 3.94, 0.08);
      b.block('steel', b.shop.trim, x, 4.419, z, 2.26, 0.066, 2.82, 0.029);
      for (const d of sides) {
        b.block('lamp', 0, x + d * 0.78, 4.38, z, 0.208, 0.05, 2.586, 0.021);
        b.block('vent', 0, x + d * 0.39, 4.392, z, 0.457, 0.056, 2.12);
      }
      b.rod('steel', brass, s * 5.513, 4.51, z, 0.122, 4, halfTurn);
    }
  }
  return b.finish();
}

function cross(b: Fabricator, x: number, y: number, z: number, size: number) {
  b.block('guide', 0, x, y, z, size * 0.3, size, 0.018);
  b.block('guide', 0, x, y, z, size, size * 0.3, 0.02);
}

function portal(b: Fabricator) {
  const { shell } = colors[b.shop.style];
  b.arch('enamel', shell, 11.541, 4.501, 0.823, 0.396, 0, 0.284, 0.01, 0.02);
  b.arch('steel', b.shop.trim, 11.092, 4.276, 0.61, 0.151, 0, 0.318, 0);
  b.arch('amber', 0, 10.951, 4.206, 0.539, 0.035, 0, 0.328, 0);
  b.block('enamel', shell, 0, 3.755, 0, 3.88, 0.914, 0.324, 0.14);
  b.block('steel', brass, 0, 3.689, 0, 2.726, 0.583, 0.346, 0.061);
  for (const s of sides) {
    b.block('steel', b.shop.trim, s * 1.601, 3.69, 0.154, 0.401, 0.413, 0.042, 0.02);
    cross(b, s * 1.601, 3.69, 0.177, 0.31);
    b.block('steel', graphite, s * 5.512, 0.368, 0, 0.466, 0.736, 0.389, 0.036);
    b.block('amber', 0, s * 5.282, 0.119, 0, 0.035, 0.067, 0.219);
  }
  return b.finish();
}

function plaque(b: Fabricator) {
  b.block('steel', brass, 0, 3.71, 0, 2, 0.48, 0.21, 0.076);
  for (const s of sides) b.rod('steel', silver, s * 0.77, 4.154, 0, 0.033, 0.507);
  return b.finish();
}

export function bed(b: Fabricator, scanner: boolean) {
  const { shell, linen, trim } = colors[b.shop.style];
  b.block('steel', graphite, 0, 0.076, 0, 1.204, 0.152, 2.448, 0.073);
  b.block('amber', 0, 0, 0.143, 0, 1.13, 0.052, 2.371, 0.024);
  b.block('enamel', b.shop.trim, 0, 0.312, 0, 1.093, 0.326, 2.323, 0.12);
  b.block('steel', brass, 0, 0.435, 0, 1.287, 0.073, 2.57, 0.034);
  b.block('enamel', shell, 0, 0.513, 0, 1.428, 0.155, 2.734, 0.076);
  b.block('matte', linen, 0, 0.655, 0, 1.253, 0.15, 2.59, 0.074);
  b.block('matte', shell, 0, 0.768, -0.935, 0.962, 0.137, 0.453, 0.067, -0.168);
  b.block('steel', b.shop.trim, 0, 0.517, 1.364, 0.868, 0.11, 0.026, 0.013);
  b.block('guide', 0, 0, 0.519, 1.38, 0.632, 0.046, 0.023);
  for (const s of sides) {
    b.rod('steel', brass, s * 0.705, 0.79, -0.261, 0.026, 1.937, halfTurn);
    for (const z of [-1.16, 0.63]) {
      b.rod('steel', silver, s * 0.705, 0.67, z, 0.033, 0.261);
      b.block('enamel', trim, s * 0.701, 0.631, z, 0.081, 0.184, 0.146, 0.034);
    }
    if (scanner) {
      for (const z of [-1.4, 1.4])
        b.block('steel', graphite, s * 0.792, 0.066, z, 0.55, 0.126, 0.184, 0.04);
      b.block('steel', graphite, s * 1.062, 0.116, 0, 0.257, 0.231, 3.35, 0.067);
      b.block('steel', silver, s * 1.062, 0.258, 0, 0.092, 0.093, 3.13, 0.039);
      b.block('amber', 0, s * 1.062, 0.111, 1.669, 0.123, 0.052, 0.034);
      for (let j = 0; j < 25; j++)
        b.block(
          j % 4 === 0 ? 'guide' : 'steel',
          silver,
          s * 1.15,
          0.231,
          1.307 - 0.108 * j,
          0.042,
          0.005,
          0.021,
        );
    }
  }
  return b.finish();
}

export function imager(b: Fabricator) {
  const { shell, trim } = colors[b.shop.style];
  b.arch('enamel', shell, 2.477, 2.655, 1.229, 0.317, 0, 0.394, 0.021, 0.205);
  b.arch('steel', brass, 2.373, 2.604, 1.176, 0.181, 0, 0.439, 0, 0.32);
  b.arch('enamel', trim, 2.323, 2.579, 1.151, 0.13, 0, 0.449, 0, 0.32);
  b.arch('guide', 0, 2.131, 2.483, 1.055, 0.028, 0, 0.46, 0, 0.325);
  for (const d of sides) {
    b.block('steel', b.shop.trim, d * 1.064, 0.318, 0, 0.346, 0.313, 0.455, 0.061);
    for (let j = 0; j < 7; j++) {
      b.block('steel', graphite, d * 1.126, 0.559 + j * 0.079, 0.226, 0.083, 0.021, 0.015);
    }
    for (let i = 0; i < 5; i++) {
      const a = d * (0.26 + i * 0.189);
      b.block(
        'lamp',
        0,
        1.126 * Math.sin(a),
        1.427 + 1.126 * Math.cos(a),
        0.226,
        0.114,
        0.021,
        0.015,
        0,
        0,
        -a,
      );
    }
  }
  b.block('steel', rubber, 0, 2.511, 0.212, 0.382, 0.246, 0.052, 0.025);
  cross(b, 0, 2.511, 0.246, 0.191);
  return b.finish();
}

function control(b: Fabricator) {
  const { shell } = colors[b.shop.style];
  b.block('steel', graphite, 0, 0.054, 0, 0.46, 0.108, 0.397, 0.047);
  b.block('enamel', shell, 0, 0.481, 0, 0.337, 0.821, 0.287, 0.091);
  b.block('enamel', b.shop.trim, 0, 0.487, 0.135, 0.201, 0.645, 0.043, 0.021);
  b.block('guide', 0, 0, 0.471, 0.156, 0.036, 0.451, 0.023);
  b.block('steel', brass, 0, 0.914, 0, 0.517, 0.268, 0.411, 0.069);
  b.block('steel', rubber, 0, 0.92, 0.187, 0.41, 0.186, 0.059, 0.027);
  cross(b, -0.128, 0.924, 0.219, 0.129);
  for (let i = 0; i < 4; i++)
    b.block('access', 0, 0.013 + i * 0.046, 0.91, 0.221, 0.024, 0.044 + i * 0.018, 0.015);
  b.rod('guide', 0, 0, 1.052, 0, 0.106, 0.031);
  return b.finish();
}

function containment(b: Fabricator) {
  const { shell, trim } = colors[b.shop.style];
  const drum = (y: number, r: number, h: number, tint: number) => {
    b.add(new CylinderGeometry(r, r, h, 40), 'enamel', tint, 0, y, 0);
  };
  drum(0.109, 1.076, 0.218, b.shop.trim);
  drum(0.381, 0.957, 0.352, shell);
  drum(0.623, 0.907, 0.142, trim);
  drum(2.726, 0.907, 0.142, trim);
  drum(2.965, 0.957, 0.341, shell);
  drum(3.192, 0.883, 0.121, b.shop.trim);
  b.add(new CylinderGeometry(0.793, 0.793, 1.977, 40, 1, true), 'glass', 0, 0, 1.672, 0);
  for (const d of sides) {
    const y = 1.675 + d * 1.023;
    b.add(new TorusGeometry(0.837, 0.053, 6, 40).rotateX(halfTurn), 'steel', brass, 0, y, 0);
    b.add(new TorusGeometry(0.74, 0.036, 6, 40).rotateX(halfTurn), 'guide', 0, 0, y - d * 0.064, 0);
    b.add(new CylinderGeometry(0.526, 0.526, 0.075, 32), 'steel', graphite, 0, y - d * 0.082, 0);
    b.add(new CylinderGeometry(0.397, 0.397, 0.05, 32), 'lamp', 0, 0, y - d * 0.12, 0);
    b.add(
      new TorusGeometry(0.958, 0.022, 6, 40).rotateX(halfTurn),
      'amber',
      0,
      0,
      1.675 + d * 1.364,
      0,
    );
  }
  // Two vertical rails pass through the collar's side shoes. Etched divisions
  // follow the curved glass and make the travel legible at walking height.
  for (const s of sides) {
    b.rod('steel', silver, s * 0.919, 1.676, 0, 0.042, 2.236);
    for (const y of [0.643, 2.693]) b.rod('steel', graphite, s * 0.919, y, 0, 0.087, 0.169);
    const a = s * 0.812;
    for (let i = 0; i < 21; i++) {
      const l = i % 5 === 0 ? 0.104 : 0.054;
      b.add(
        new BoxGeometry(l, 0.012, 0.009).rotateY(a),
        i % 5 === 0 ? 'guide' : 'steel',
        silver,
        0.799 * Math.sin(a),
        0.898 + i * 0.077,
        0.799 * Math.cos(a),
      );
    }
  }
  for (const x of sides)
    for (const z of sides) b.rod('steel', brass, x * 0.64, 1.681, z * 0.467, 0.028, 2.067);
  for (let i = 0; i < 24; i++) {
    const a = (2 * Math.PI * i) / 24;
    for (const y of [0.387, 2.958])
      b.add(
        new BoxGeometry(0.094, 0.177, 0.026).rotateY(a),
        'steel',
        b.shop.trim,
        0.957 * Math.sin(a),
        y,
        0.957 * Math.cos(a),
      );
  }
  // Faceted mineral specimen with a clear annulus for the travelling survey collar.
  b.add(
    new IcosahedronGeometry(1).scale(0.421, 0.736, 0.412).rotateY(0.53).rotateZ(0.192),
    'enamel',
    0x327e96,
    0,
    1.675,
    0,
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const dx = Math.sin(a),
      dz = Math.cos(a);
    const shard = new IcosahedronGeometry(1)
      .scale(0.148, 0.28 + 0.126 * (i % 3), 0.172)
      .rotateX(0.54)
      .rotateY(a);
    b.add(shard, 'enamel', i % 2 === 0 ? 0x75dfd4 : 0x50accc, 0.374 * dx, 1.481, 0.374 * dz);
    b.add(
      new IcosahedronGeometry(0.034),
      'guide',
      0,
      0.52 * dx,
      2.074 + (i % 3) * 0.131,
      0.52 * dz,
    );
  }
  return b.finish();
}

function collar(b: Fabricator) {
  for (const d of sides) {
    b.add(
      new TorusGeometry(0.935, 0.042, 6, 40).rotateX(halfTurn),
      'steel',
      brass,
      0,
      d * 0.074,
      0,
    );
    b.add(new TorusGeometry(0.935, 0.028, 6, 40).rotateX(halfTurn), 'guide', 0, 0, d * 0.027, 0);
    b.block('steel', b.shop.trim, d * 0.934, 0, 0, 0.209, 0.242, 0.4, 0.056);
    b.block('lamp', 0, d * 0.94, 0, 0.199, 0.114, 0.039, 0.022);
  }
  return b.finish();
}

function bench(b: Fabricator) {
  const { shell, trim } = colors[b.shop.style];
  b.block('steel', rubber, 0, 0.081, 0, 3.126, 0.162, 1.19, 0.075);
  b.block('enamel', shell, 0, 0.52, 0, 3.26, 0.826, 1.216, 0.127);
  b.block('steel', brass, 0, 0.912, 0, 3.36, 0.091, 1.32, 0.042);
  b.block('enamel', b.shop.trim, 0, 0.981, 0, 3.335, 0.081, 1.311, 0.038);
  b.block('enamel', shell, 0, 1.628, -0.484, 3.239, 1.405, 0.331, 0.122);
  b.block('steel', rubber, 0, 1.742, -0.303, 2.99, 0.836, 0.074, 0.036);
  b.block('steel', brass, 0, 2.196, -0.275, 2.935, 0.12, 0.166, 0.049);
  b.block('lamp', 0, 0, 2.138, -0.204, 2.752, 0.044, 0.058);
  for (const x of [-1, 0, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = 0.302 + i * 0.223;
      b.block('enamel', i === 2 ? trim : b.shop.trim, x, y, 0.607, 0.946, 0.193, 0.054, 0.026);
      b.block('steel', brass, x, y + 0.019, 0.635, 0.454, 0.047, 0.034, 0.016);
    }
    b.block('amber', 0, x, 0.114, 0.593, 0.578, 0.046, 0.023);
  }
  for (const r of [0.107, 0.226, 0.312])
    b.add(new TorusGeometry(r, 0.008, 4, 36), 'guide', 0, 0, 1.74, -0.248);
  for (let i = 0; i < 13; i++) {
    const h = 0.157 + 0.281 * Math.abs(Math.sin(i * 0.47));
    const x = 0.56 + i * 0.062;
    b.block('guide', 0, x, 1.482 + h * 0.5, -0.257, 0.029, h, 0.025);
    b.block('amber', 0, x, 1.525 + h, -0.257, 0.042, 0.022, 0.021);
  }
  for (let i = 0; i < 6; i++)
    b.block('guide', 0, -0.951, 1.51 + i * 0.087, -0.257, 0.688 + 0.19 * Math.cos(i), 0.021, 0.021);
  // Binocular optical station, illuminated stage and paired focus drums.
  b.block('steel', graphite, -0.926, 1.075, 0.209, 0.778, 0.131, 0.74, 0.064);
  b.block('enamel', shell, -1.147, 1.416, 0.026, 0.173, 0.681, 0.216, 0.072, -0.231);
  b.block('steel', silver, -0.887, 1.311, 0.204, 0.518, 0.067, 0.414, 0.03);
  b.rod('lamp', 0, -0.827, 1.351, 0.249, 0.121, 0.036);
  b.rod('steel', brass, -0.898, 1.697, 0.147, 0.162, 0.527, 0.31);
  b.rod('steel', graphite, -0.901, 1.489, 0.098, 0.179, 0.182, 0.31);
  for (const d of sides) {
    b.rod('steel', rubber, -0.892 + d * 0.077, 1.986, 0.293, 0.059, 0.239, 0.73);
    b.rod('enamel', trim, -0.891 + d * 0.175, 1.69, 0.13, 0.076, 0.084, 0, halfTurn);
  }
  b.block('enamel', shell, 0.794, 1.124, 0.244, 1.197, 0.209, 0.535, 0.061);
  for (let i = 0; i < 6; i++) {
    const x = 0.343 + i * 0.18;
    b.rod('glass', 0, x, 1.418, 0.24, 0.068, 0.407);
    b.rod('enamel', i % 2 === 0 ? trim : 0x48a8b2, x, 1.359, 0.24, 0.055, 0.12 + i * 0.027);
    b.rod('steel', brass, x, 1.63, 0.24, 0.074, 0.067);
    b.block('access', 0, x, 1.125, 0.509, 0.071, 0.032, 0.016);
  }
  return b.finish();
}

function models(shop: Shop) {
  const b = new Fabricator(shop);
  return {
    Deck: deck(b),
    Lining: lining(b),
    Canopy: canopy(b),
    Portal: portal(b),
    Plaque: plaque(b),
    'Scanner bed': bed(b, true),
    'Recovery bed': bed(b, false),
    Imager: imager(b),
    Control: control(b),
    Containment: containment(b),
    Collar: collar(b),
    'Lab bench': bench(b),
  };
}
export const kit: KitSpec = {
  id: '14',
  name: medicalName,
  plan,
  models,
  parts: ['Scanner bed', 'Imager', 'Containment', 'Collar', 'Lab bench', 'Recovery bed'],
  views: {
    'Scanner bed': [6, 5, 7],
    Imager: [3, 2, 9],
    Containment: [4, 2, 9],
    Collar: [4, 5, 8],
    'Lab bench': [3, 3, 9],
    'Recovery bed': [5, 6, 8],
  },
  variants: ['Diagnostic ward', 'Specimen laboratory'],
};
