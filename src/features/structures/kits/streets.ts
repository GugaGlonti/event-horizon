import {
  BoxGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  TorusGeometry,
} from 'three';
import { blockSize, layouts, plan } from '@/engine/stations/kits/streets';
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

// The same recessed channel and steel grate are set into surveyed road shoulders.
export function streetDrain(b: Fabricator, x: number, z: number) {
  b.block('steel', graphite, x, 0.003, z, 0.34, 0.009, 1.32);
  for (let i = -5; i <= 5; i++)
    b.block('steel', silver, x, 0.009, z + i * 0.103, 0.327, 0.007, 0.026);
}

function boulevard(b: Fabricator, market: boolean) {
  const { width, length, road } = blockSize;
  const marble = b.shop.style === 'Pelagos Haven';
  const paver = marble ? 0xddc69e : 0x958579;
  const edge = road / 2;
  b.block('deck', graphite, 0, -0.116, 0, width, 0.19, length);
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const z = i - 11.5;
      b.block('deck', market ? 0x936743 : 0x41404a, s * 1.398, -0.014, z, 2.788, 0.028, 0.993);
      for (let j = 0; j < 5; j++) {
        const x = edge + 0.6 + j * 1.2;
        b.block(
          'deck',
          j === 0 || Math.abs(z) < 2 ? paver : marble ? 0x968463 : 0x756e6b,
          s * x,
          -0.014,
          z,
          1.19,
          0.028,
          0.985,
        );
      }
      for (const t of sides)
        b.block('steel', brass, s * (edge + t * 0.069), 0.003, z, 0.018, 0.006, 0.98);
      if (Math.abs(z) > 1.65) {
        b.block('steel', rubber, s * edge, 0.003, z, 0.112, 0.006, 1);
        b.block('guide', 0, s * edge, 0.007, z, 0.032, 0.006, 0.925);
        b.block('deck', ivory, s * (edge - 0.248), 0.005, z, 0.083, 0.01, 0.989);
      }
      if (!market && i % 2 === 0 && Math.abs(z) > 2)
        b.block('deck', 0xffb344, s * 0.076, 0.005, z, 0.068, 0.009, 0.981);
    }
    for (const d of sides) {
      b.block('steel', brass, s * 4.18, 0.007, d * 1.629, 2.81, 0.014, 0.052);
      b.block('amber', 0, s * 4.18, 0.009, d * 1.546, 2.78, 0.008, 0.024);
      for (let i = 0; i < 8; i++) {
        const x = s * (edge + 0.24);
        b.block('steel', 0xf3b24d, x, 0.004, d * (0.15 + i * 0.18), 0.328, 0.009, 0.146);
        for (const t of sides)
          b.rod('steel', brass, x + t * 0.093, 0.012, d * (0.15 + i * 0.18), 0.032, 0.008);
      }
      streetDrain(b, s * 3.1, d * 7.42);
    }
  }
  if (market) {
    for (const radius of [1.32, 1.406, 2.11, 2.19])
      b.add(
        new RingGeometry(radius - 0.041, radius, 64).rotateX(-halfTurn),
        'steel',
        brass,
        0,
        0.009,
        0,
      );
    for (let i = 0; i < 16; i++)
      b.add(
        new BoxGeometry(0.09, 0.007, 0.532).translate(0, 0, 1.745).rotateY((i * Math.PI) / 8),
        'amber',
        0,
        0,
        0.012,
        0,
      );
  } else {
    for (let i = -4; i <= 4; i++)
      b.block('deck', 0xe8e3cc, i * 0.584, 0.006, 0, 0.326, 0.012, 2.75);
    for (const d of sides) {
      b.block('deck', ivory, 0, 0.007, d * 1.76, 5.2, 0.012, 0.141);
      b.block('deck', ivory, d * 1.33, 0.007, d * 5.03, 0.184, 0.01, 1.22);
      for (const t of sides)
        b.add(
          new BoxGeometry(0.164, 0.01, 0.796).rotateY(d * t * 0.794),
          'deck',
          ivory,
          d * 1.33 + t * 0.223,
          0.007,
          d * 4.68,
        );
    }
  }
  return b.finish();
}

function arcade(b: Fabricator, market: boolean) {
  const accent = b.shop.trim;
  const night = b.shop.light === 'Night';
  const colour = b.shop.style === 'Solara Orbital' ? 0x3c4656 : ivory;
  // Behind the sliding doors the back wall is set deep enough for an actual vestibule.
  b.block('enamel', colour, 0, 1.59, -2.323, 8.52, 3.18, 0.223);
  b.block('steel', graphite, 0, 0.23, -2.191, 8.45, 0.46, 0.066);
  for (const s of sides) {
    b.block('enamel', colour, s * 4.173, 1.59, -1.15, 0.166, 3.18, 2.3);
    b.block('steel', graphite, s * 2.694, 0.347, 0, 3.159, 0.697, 0.23);
    b.block('glass', 0, s * 2.694, 1.867, 0, 3.08, 2.31, 0.042);
    b.block('steel', brass, s * 2.694, 0.703, 0, 3.09, 0.043, 0.236);
    b.block('enamel', accent, s * 2.694, 2.999, 0, 3.11, 0.437, 0.207);
    b.block('lamp', 0, s * 2.694, 2.793, 0.073, 3.061, 0.037, 0.081);
    for (let i = 0; i < 4; i++)
      b.block('steel', graphite, s * (1.32 + i * 0.92), 1.69, 0, 0.093, 2.91, 0.161);
    const x = s * 3.94;
    b.block('enamel', colour, x, 1.595, 1.82, 0.36, 3.19, 0.359, 0.072);
    b.block('steel', brass, x, 0.343, 1.82, 0.38, 0.686, 0.378, 0.037);
    b.block('amber', 0, x, 0.582, 1.82, 0.389, 0.072, 0.386, 0.034);
    b.block('steel', accent, x, 2.964, 1.82, 0.391, 0.331, 0.436, 0.059);
    // Slatted gallery backing visible through each storefront.
    for (let i = -3; i <= 3; i++)
      b.block('steel', brass, s * 2.54 + i * 0.294, 1.716, -2.195, 0.078, 2.43, 0.088);
    for (const y of [0.86, 1.73, 2.56]) b.block('amber', 0, s * 2.54, y, -2.144, 2.19, 0.037, 0.02);
  }
  b.block('enamel', ivory, 0, 2.944, 0, 2.239, 0.487, 0.224);
  b.arch('enamel', accent, 2.848, 3.043, 0.514, 0.237, 0.077, 0.166, 0.012);
  b.arch('steel', brass, 2.398, 2.818, 0.289, 0.084, 0.085, 0.17, 0);
  b.arch('amber', 0, 2.295, 2.766, 0.237, 0.022, 0.18, 0.012, 0);
  b.block('enamel', colour, 0, 3.356, 0.126, 8.638, 0.398, 4.489, 0.098);
  b.block('steel', accent, 0, 3.521, 2.045, 8.52, 0.438, 0.307, 0.054);
  b.block('steel', brass, 0, 3.338, 2.201, 8.48, 0.044, 0.023);
  b.block('steel', brass, 0, 3.48, 2.305, 2.71, 0.587, 0.279, 0.049);
  b.block('lamp', 0, 0, 3.145, 1.18, 7.61, 0.046, 0.258);
  // Two recessed storeys and a deep stepped cornice above the arcade.
  b.block('enamel', colour, 0, 6.059, -1.226, 8.484, 5.021, 2.421, 0.106);
  for (const y of [4.966, 7.072]) {
    b.block('steel', accent, 0, y, 0.031, 8.334, 1.584, 0.176, 0.074);
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 1.354;
      b.block('steel', brass, x, y, 0.113, 1.224, 1.379, 0.086, 0.041);
      b.block('enamel', 0x1d333e, x, y, 0.157, 1.164, 1.307, 0.06, 0.029);
      if (night && (i % 2 === 0 || y < 5)) b.block('lamp', 0, x, y, 0.19, 1.106, 1.254, 0.016);
      b.block('glass', 0, x, y, 0.203, 1.124, 1.275, 0.017);
      b.block('steel', brass, x, y - 0.213, 0.217, 1.147, 0.038, 0.033);
      b.block('steel', graphite, x - 0.248, y, 0.221, 0.038, 1.32, 0.031);
    }
    b.block('enamel', colour, 0, y - 0.873, 0.187, 8.522, 0.194, 0.533, 0.044);
    b.block('amber', 0, 0, y - 0.805, 0.453, 8.268, 0.038, 0.023);
  }
  for (let i = 0; i < 18; i++) {
    const x = (i - 8.5) * 0.454;
    b.block(
      'enamel',
      market ? (i % 2 === 0 ? 0xcb4f16 : ivory) : accent,
      x,
      3.781,
      0.634,
      0.45,
      0.132,
      1.338,
      0.049,
      0.186,
    );
  }
  b.block('enamel', colour, 0, 8.572, -1.051, 8.627, 0.394, 2.881, 0.102);
  b.block('steel', brass, 0, 8.443, -1.051, 8.65, 0.066, 2.892, 0.027);
  b.block('steel', accent, 0, 8.197, 0.038, 8.419, 0.202, 0.176, 0.068);
  return b.finish();
}

function leaf(b: Fabricator) {
  b.block('steel', graphite, 0, 0, 0, 1.098, 2.697, 0.071, 0.032);
  b.block('enamel', b.shop.trim, 0, 0.026, 0, 1.028, 2.592, 0.081, 0.037);
  b.block('steel', brass, 0, 0.224, 0, 0.528, 1.534, 0.098, 0.045);
  b.block('enamel', 0x102e34, 0, 0.224, 0, 0.461, 1.47, 0.112, 0.048);
  b.block('guide', 0, 0, -0.433, 0, 0.357, 0.041, 0.117);
  return b.finish();
}

function stop(b: Fabricator) {
  const color = b.shop.style === 'Pelagos Haven' ? 0x178884 : 0xcc5011;
  b.block('glass', 0, 0, 1.354, -0.917, 4.32, 2.674, 0.041);
  for (const s of sides) {
    b.block('glass', 0, s * 2.16, 1.366, -0.369, 0.044, 2.61, 1.21);
    for (const z of [-0.94, 0.229])
      b.block('steel', brass, s * 2.16, 1.39, z, 0.112, 2.78, 0.139, 0.043);
    b.block('enamel', b.shop.trim, s * 2.16, 0.299, -0.351, 0.078, 0.598, 1.275);
    b.block('amber', 0, s * 2.16, 0.223, -0.351, 0.095, 0.044, 1.29);
  }
  b.block('steel', b.shop.trim, 0, 2.79, 0, 4.73, 0.358, 2.186, 0.097);
  b.block('steel', brass, 0, 2.911, 0, 4.74, 0.061, 2.199, 0.023);
  b.block('lamp', 0, 0, 2.603, 0.29, 4.39, 0.031, 0.247);
  b.block('enamel', ivory, 0, 0.259, -0.393, 2.71, 0.518, 0.815, 0.106);
  b.block('steel', graphite, 0, 0.658, -0.71, 2.707, 0.777, 0.149, 0.061);
  b.block('amber', 0, 0, 0.136, 0.021, 2.42, 0.046, 0.028);
  for (const i of [-1, 0, 1]) {
    b.block('matte', color, i * 0.84, 0.452, -0.284, 0.823, 0.124, 0.678, 0.057);
    b.block('matte', b.shop.trim, i * 0.84, 0.792, -0.536, 0.823, 0.559, 0.207, 0.079, -0.112);
  }
  b.add(new PlaneGeometry(4.024, 2.003).rotateX(-halfTurn), 'shadow', 0, 0, 0.014, -0.343);
  return b.finish();
}

function streetlight(b: Fabricator) {
  for (const s of sides) {
    const z = s * 3.89;
    b.rod('steel', graphite, 0, 0.4, z, 0.17, 0.8);
    b.rod('steel', brass, 0, 2.284, z, 0.072, 3.98);
    b.rod('amber', 0, 0, 0.673, z, 0.174, 0.091);
    b.block('steel', b.shop.trim, 0.352, 4.173, z, 1.008, 0.149, 0.198, 0.061);
    b.block('steel', brass, 0.151, 3.96, z, 0.049, 0.54, 0.046, 0, -0.8);
    b.add(new CylinderGeometry(0.112, 0.446, 0.238, 20), 'enamel', b.shop.trim, 0.779, 4.092, z);
    b.rod('lamp', 0, 0.779, 3.927, z, 0.353, 0.128);
    b.rod('steel', brass, 0.779, 3.852, z, 0.369, 0.046);
    b.rod('core', 0, 0.779, 3.82, z, 0.294, 0.034);
  }
  return b.finish();
}

function clock(b: Fabricator) {
  b.arch('steel', brass, 7.63, 4.576, 0.92, 0.112, 0, 0.241, 0.014);
  b.arch('enamel', b.shop.trim, 7.428, 4.475, 0.819, 0.142, 0, 0.291, 0.012);
  b.arch('amber', 0, 7.299, 4.41, 0.754, 0.034, 0, 0.32, 0);
  for (const d of sides) {
    b.block('steel', graphite, d * 3.69, 0.351, 0, 0.345, 0.702, 0.348, 0.061);
    b.block('lamp', 0, d * 3.69, 0.219, 0, 0.35, 0.052, 0.356, 0.025);
    for (let j = 0; j < 3; j++)
      b.block('steel', brass, d * (2.15 + j * 0.473), 4.638, 0, 0.087, 0.344, 0.094);
  }
  b.block('steel', graphite, 0, 3.68, 0, 3.42, 0.746, 0.31, 0.059);
  b.block('enamel', b.shop.trim, 0, 4.203, 0, 6.204, 0.391, 0.283, 0.063);
  b.rod('steel', brass, 0, 5.222, 0, 0.986, 0.33, halfTurn);
  b.rod('enamel', petrol, 0, 5.222, 0, 0.903, 0.351, halfTurn);
  b.rod('amber', 0, 0, 5.222, 0, 0.072, 0.414, halfTurn);
  for (const s of sides) {
    b.add(new TorusGeometry(0.827, 0.026, 6, 48), 'lamp', 0, 0, 5.222, s * 0.184);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      b.add(
        new BoxGeometry(0.051, 0.132, 0.029).translate(0, 0.69, 0).rotateZ(a),
        'steel',
        brass,
        0,
        5.222,
        s * 0.186,
      );
    }
    for (const [a, r] of [
      [1.053, 0.445],
      [-1.035, 0.584],
    ] as const)
      b.add(
        new BoxGeometry(0.052, r, 0.027).translate(0, r / 2, 0).rotateZ(s * a),
        'lamp',
        0,
        0,
        5.222,
        s * 0.202,
      );
  }
  return b.finish();
}

function garden(b: Fabricator) {
  const hot = b.shop.style === 'Port Helios';
  const haven = b.shop.style === 'Pelagos Haven';
  b.add(new PlaneGeometry(3.12, 3.12).rotateX(-halfTurn), 'shadow', 0, 0, 0.012, 0);
  b.add(new CylinderGeometry(0.94, 0.747, 0.712, 28), 'enamel', ivory, 0, 0.375, 0);
  b.ring('amber', 0, 0, 0.209, 0, 0.801, 0.018);
  b.ring('enamel', b.shop.trim, 0, 0.703, 0, 0.931, 0.039);
  b.rod('matte', 0x2a290c, 0, 0.728, 0, 0.85, 0.042);
  b.rod('matte', 0x503b1a, 0, 1.738, 0, 0.088, 2.017);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.39;
    const x = 0.49 * Math.sin(a),
      z = 0.49 * Math.cos(a);
    b.rod(
      'matte',
      0x604019,
      x * 0.5,
      2.34,
      z * 0.5,
      0.037,
      0.951,
      Math.atan2(z, 0.72),
      -Math.atan2(x, 0.72),
    );
    const y = 2.89 + 0.31 * Math.cos(i * 3.82);
    b.add(
      new IcosahedronGeometry(0.449, 1).rotateY(a),
      'matte',
      hot ? 0x997c0e : 0x578028,
      x,
      y,
      z,
    );
    for (let j = 0; j < 31; j++) {
      const v = j * 2.39;
      const c = haven && j % 3 === 0 ? 0xf9a8b8 : hot ? 0xd08813 : j % 2 ? 0x88aa3f : 0x4a703f;
      b.leaf(
        x + 0.371 * Math.sin(v),
        y + 0.357 * Math.cos(1.47 * j),
        z + 0.387 * Math.cos(v),
        c,
        v,
        j * 0.68,
        0.203,
      );
      if (j % 4 === 0) b.leaf(x, 0.864, z, c, v, j * 0.116, 0.244);
    }
  }
  return b.finish();
}

function alley(b: Fabricator) {
  b.block('steel', graphite, 0, 0.147, 0, 24, 0.294, 0.156);
  b.block('glass', 0, 0.001, 0.78, 0, 23.99, 0.972, 0.031);
  b.rod('steel', brass, 0, 1.33, 0, 0.059, 24, 0, halfTurn);
  for (let i = -5; i <= 5; i++) {
    b.block('steel', graphite, i * 2, 0.743, 0, 0.072, 1.17, 0.109);
    b.block('amber', 0, i * 2, 0.144, 0, 0.761, 0.043, 0.171);
  }
  return b.finish();
}

function fruitStall(b: Fabricator) {
  b.block('enamel', b.shop.trim, 0, 0.49, 0, 2.057, 0.969, 1.096, 0.084);
  b.block('enamel', ivory, 0, 0.956, 0, 2.114, 0.132, 1.21, 0.061);
  for (const s of sides) b.rod('enamel', brass, s * 0.96, 1.6, -0.45, 0.048, 1.641);
  for (let i = 0; i < 9; i++) {
    const c = i % 2 === 0 ? 0xcf5514 : ivory;
    b.block('enamel', c, (i - 4) * 0.249, 2.466, 0, 0.247, 0.199, 1.61, 0.046, 0.09);
  }
  b.block('enamel', b.shop.trim, 0, 2.348, 0.744, 1.947, 0.424, 0.163, 0.048);
  for (let i = -1; i < 2; i++) {
    const c = i === 0 ? 0xabca33 : i > 0 ? 0xf9aa19 : 0xcb381d;
    b.block('matte', 0x945425, i * 0.639, 1.056, 0, 0.624, 0.134, 0.931, 0.035);
    for (let j = 0; j < 20; j++)
      b.add(
        new IcosahedronGeometry(0.081, 1),
        'matte',
        c,
        i * 0.639 + ((j % 4) - 1.5) * 0.136,
        1.154,
        (Math.floor(j / 4) - 2) * 0.154,
      );
  }
  return b.finish();
}

function models(shop: Shop, p: ReturnType<typeof plan>) {
  const b = new Fabricator(shop);
  const market = p.pieces.some((piece) => piece.model === 'Fruit stall');
  b.rod('steel', graphite, 0, 0.7, 0, 0.19, 1.4);
  b.rod('steel', brass, 0, 1.403, 0, 0.19, 0.082);
  b.rod('access', 0, 0, 0.995, 0, 0.196, 0.059);
  const Semaphore = b.finish();
  b.rod('steel', silver, 0, 0.737, 0, 0.069, 1.464);
  b.rod('enamel', shop.trim, 0, 1.497, 0, 0.174, 0.314);
  b.rod('guide', 0, 0, 1.488, 0, 0.181, 0.171);
  const Flag = b.finish();
  return {
    ...(market ? { 'Fruit stall': fruitStall(b) } : {}),
    Boulevard: boulevard(b, market),
    Arcade: arcade(b, market),
    Leaf: leaf(b),
    'Transit stop': stop(b),
    Streetlight: streetlight(b),
    Clock: clock(b),
    'Plaza garden': garden(b),
    Alley: alley(b),
    Semaphore,
    Flag,
  };
}

export const kit: KitSpec = {
  id: '19',
  name: 'Urban Streets & Public Spaces',
  variants: layouts,
  plan,
  models,
  parts: ['Boulevard', 'Arcade', 'Transit stop', 'Streetlight', 'Clock', 'Plaza garden'],
  views: { Streetlight: [9, 3, 6], Clock: [3, 2, 9], Boulevard: [4, 8, 7] },
};
