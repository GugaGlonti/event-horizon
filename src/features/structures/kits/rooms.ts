import { CylinderGeometry, PlaneGeometry, RingGeometry, TorusGeometry } from 'three';
import { concourse, plan, roomLayouts } from '@/engine/stations/kits/rooms';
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

const { width, length, crossing, suiteWidth, suiteDepth, opening } = concourse;

function promenade(b: Fabricator) {
  const light = b.shop.style === 'Pelagos Haven';
  const base = light ? 0xd4bea1 : 0x575766;
  const border = light ? 0xab926c : 0x343542;
  b.block('deck', rubber, 0, -0.116, 0, width, 0.19, length);
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const z = 2 * i - 8;
      b.block('deck', base, s * 0.851, -0.012, z, 1.694, 0.024, 1.99);
      for (let j = 0; j < 3; j++)
        b.block(
          'deck',
          j === 0 || Math.abs(z) < 2 ? base : border,
          s * (2.85 + j * 2.06),
          -0.012,
          z,
          2.049,
          0.024,
          1.99,
        );
    }
    // Leave the brass compass clear where the paths meet.
    for (const t of sides) {
      for (const [x, w, finish, color] of [
        [1.72, 0.18, 'steel', rubber],
        [1.72, 0.064, 'guide', 0],
        [1.72, 0.024, 'white', 0],
        [1.83, 0.012, 'steel', brass],
      ] as const) {
        const y = finish === 'white' ? 0.007 : finish === 'guide' ? 0.005 : 0.003;
        b.block(finish, color, s * x, y, t * 5.36, w, 0.002, 7.26);
        b.block(finish, color, s * 4.93, y, t * x, 6.12, 0.002, w);
      }
    }
    b.block('steel', brass, s * 7.63, 0.002, 0, 0.033, 0.004, 18);
  }
  for (const [radius, band, finish, color] of [
    [1.56, 0.075, 'steel', brass],
    [1.44, 0.021, 'amber', 0],
    [0.75, 0.024, 'steel', brass],
  ] as const) {
    b.add(
      new RingGeometry(radius - band, radius, 80).rotateX(-halfTurn),
      finish,
      color,
      0,
      0.007,
      0,
    );
  }
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32;
    const major = i % 8 === 0;
    b.block(
      major ? 'amber' : 'steel',
      brass,
      0,
      0.006,
      1.25,
      major ? 0.064 : 0.024,
      0.004,
      major ? 0.26 : 0.1,
    ).rotateY(a);
  }
  return b.finish();
}

function junction(b: Fabricator) {
  for (const s of sides) {
    const z = s * crossing;
    b.arch('enamel', ivory, 7.32, 5.32, 1.43, 0.34, z, 0.42, 0.015);
    b.arch('steel', brass, 6.65, 4.987, 1.095, 0.055, z, 0.43, 0);
    b.arch('enamel', b.shop.trim, 6.554, 4.937, 1.045, 0.159, z, 0.404, 0);
    b.arch('steel', rubber, 6.24, 4.78, 0.89, 0.074, z, 0.39, 0);
    for (const t of sides) {
      b.arch('amber', 0, 6.458, 4.89, 1, 0.048, z + t * 0.208, 0.017, 0, 0.46);
      b.arch('core', 0, 6.436, 4.879, 0.989, 0.017, z + t * 0.22, 0.009, 0, 0.46);
      b.block('steel', graphite, t * crossing, 0.238, z, 0.59, 0.476, 0.58, 0.04);
      b.block('steel', brass, t * crossing, 0.442, z, 0.6, 0.046, 0.591, 0.015);
      b.block('lamp', 0, t * crossing, 0.166, z, 0.606, 0.069, 0.596, 0.012);
      // A brass elbow bears each crossbeam where the arch turns into the clerestory.
      b.block('steel', brass, t * 3.19, 4.77, z, 0.92, 0.4, 0.394, 0.075);
      b.block('enamel', ivory, t * 5.62, 4.9, z, 4.5, 0.74, 0.4, 0.06);
      b.block('steel', b.shop.trim, t * 5.62, 4.675, z, 4.27, 0.096, 0.406);
      b.block('amber', 0, t * 5.62, 4.672, z, 4.16, 0.024, 0.414);
      b.block('steel', brass, t * crossing, 0.515, z, 0.54, 0.037, 0.459);
      b.block('steel', graphite, t * crossing, 0.195, z, 0.54, 0.209, 0.602, 0.025);
      b.block('amber', 0, t * crossing, 0.194, z, 0.42, 0.079, 0.614);
      b.block('lamp', 0, t * 5.7, 4.535, z, 3.8, 0.019, 0.15);
    }
  }
  return b.finish();
}

function panorama(b: Fabricator) {
  b.block('glass', 0, 0, 2.7, 0, length, 5.2, 0.032);
  b.block('steel', graphite, 0, 0.16, 0, length, 0.32, 0.23);
  b.block('steel', brass, 0, 0.328, 0, length, 0.037, 0.24);
  b.block('amber', 0, 0, 0.123, 0.119, length, 0.023, 0.012);
  b.block('enamel', ivory, 0, 5.23, 0, length, 0.74, 0.29);
  b.block('steel', b.shop.trim, 0, 4.87, 0.019, length, 0.2, 0.24);
  b.block('lamp', 0, 0, 4.788, 0.132, length, 0.034, 0.02);
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 1.5;
    b.block('steel', graphite, x, 2.56, 0, 0.084, 4.64, 0.176);
    b.block('steel', silver, x, 2.56, 0.092, 0.032, 4.64, 0.013);
    for (const y of [0.48, 4.66]) b.block('steel', brass, x, y, 0.088, 0.14, 0.088, 0.034);
  }
  b.rod('steel', brass, 0, 0.89, 0.11, 0.027, 17.92, 0, halfTurn);
  return b.finish();
}

// Each suite owns an inward screen and a rounded cross-passage to the rotunda.
function suite(b: Fabricator, hand: number) {
  const x = (hand * suiteWidth) / 2;
  const z = suiteDepth / 2;
  b.block('glass', 0, x, 2.67, 0, 0.023, 4.6, suiteDepth);
  b.block('steel', graphite, x, 0.157, 0, 0.189, 0.314, suiteDepth);
  b.block('amber', 0, x, 0.114, 0, 0.194, 0.028, suiteDepth);
  for (const y of [0.26, 4.77]) b.block('enamel', ivory, x, y, 0, 0.18, 0.52, suiteDepth);
  b.block('enamel', b.shop.trim, x, 5.16, 0, 0.17, 0.42, suiteDepth);
  for (const y of [0.54, 1.56, 4.47]) b.block('steel', brass, x, y, 0, 0.08, 0.037, suiteDepth);
  for (let i = 0; i < 8; i++) {
    const pos = (i - 3.5) * 0.696;
    b.block('steel', graphite, x, 2.5, pos, 0.102, 4.58, 0.04);
    b.block('glass', 0, x, 1.26, pos, 0.064, 0.44, 0.662);
  }
  const span = (suiteWidth - opening) / 2;
  for (const s of sides) {
    const dx = (s * (opening + span)) / 2;
    b.block('enamel', ivory, dx, 2.23, z, span, 4.46, 0.21);
    b.block('steel', graphite, dx, 0.15, z, span, 0.3, 0.25);
    for (let j = 0; j < 4; j++)
      b.block('steel', brass, dx + s * (0.008 + j * 0.092), 1.713, z, 0.027, 2.46, 0.218);
    b.block('amber', 0, dx, 0.163, z, 0.53, 0.051, 0.269);
  }
  b.block('enamel', ivory, 0, 3.625, z, opening, 1.65, 0.21);
  b.block('glass', 0, 0, 4.94, z, suiteWidth, 0.98, 0.05);
  b.block('steel', brass, 0, 4.44, z, suiteWidth, 0.037, 0.236);
  b.arch('steel', brass, 2.9, 3.23, 0.7, 0.084, z, 0.253, 0);
  b.arch('enamel', b.shop.trim, 2.734, 3.146, 0.616, 0.18, z, 0.264, 0.006);
  b.arch('amber', 0, 2.56, 3.06, 0.53, 0.03, z, 0.277, 0);
  return b.finish();
}

function skylight(b: Fabricator) {
  // Four cassettes frame a square rooflight. The suspended rings follow the compass below.
  const orbit = b.shop.style === 'Solara Orbital';
  for (const s of sides) {
    b.block('enamel', ivory, s * 5.5, 5.412, 0, 5, 0.184, length, 0.045);
    // The top panels remain visible from a gantry, in the catalogue and during free flight.
    b.block('steel', b.shop.trim, s * 7.72, 5.514, 0, 0.42, 0.146, length, 0.033);
    b.block('steel', brass, s * 7.43, 5.528, 0, 0.052, 0.082, length);
    b.block('steel', graphite, s * 3, 5.52, 0, 0.121, 0.135, length);
    b.block('steel', graphite, 0, 5.52, s * 3, 5.94, 0.135, 0.121);
    for (const z of [-8.84, -3, 3, 8.84]) {
      b.block('steel', silver, s * 5.28, 5.51, z, 4.32, 0.048, 0.045);
      for (const x of [3.3, 7.21]) b.block('steel', graphite, s * x, 5.535, z, 0.21, 0.057, 0.142);
    }
    for (const x of [-1.72, -1.4, 1.4, 1.72])
      b.block('steel', silver, x, 5.506, s * 6, 0.052, 0.043, 5.79);
    b.block('enamel', ivory, 0, 5.412, s * 6, 6, 0.184, 6, 0.045);
    for (let i = -1; i <= 1; i++) {
      const z = i * 6;
      b.block('steel', graphite, s * 5.49, 5.285, z, 1.93, 0.105, 4.86, 0.048);
      b.block('vent', 0, s * 5.49, 5.23, z, 1.87, 0.014, 4.75);
      b.block('steel', graphite, s * 5.49, 5.504, z, 1.79, 0.084, 4.64, 0.04);
      for (let j = 0; j < 20; j++) {
        b.block(
          'steel',
          silver,
          s * 5.49,
          5.542,
          z + (j - 9.5) * 0.212,
          1.655,
          0.054,
          0.106,
          0,
          0.285,
        );
      }
      for (const t of sides)
        b.block('steel', brass, s * 5.49 + t * 0.866, 5.548, z, 0.036, 0.048, 4.44);
      for (const t of sides) b.block('lamp', 0, s * 5.49 + t * 0.866, 5.217, z, 0.107, 0.026, 4.43);
      for (const x of [3.88, 7.14]) b.block('steel', brass, x * s, 5.306, z, 0.046, 0.042, 6);
      if (i !== 0) {
        const x = s * 1.03;
        b.block('steel', b.shop.trim, x, 5.263, z, 1.823, 0.174, 4.833, 0.066);
        b.block('lamp', 0, x, 5.166, z, 1.46, 0.05, 4.46, 0.023);
      }
    }
    for (const t of sides) b.rod('steel', brass, s * 1.92, 5.12, t * 1.92, 0.025, 0.75);
  }
  b.block('glass', 0, 0, 5.52, 0, 6, 0.078, 6);
  for (let i = -3; i <= 3; i++) {
    b.block('steel', graphite, i, 5.42, 0, 0.064, 0.16, 6);
    b.block('steel', graphite, 0, 5.42, i, 6, 0.16, 0.064);
  }
  for (let i = 0; i < 3; i++) {
    const r = 2.7 - i * 0.78,
      y = 4.8 - i * 0.33;
    b.ring('steel', orbit ? brass : graphite, 0, y, 0, r, 0.119);
    b.ring('amber', 0, 0, y - 0.061, 0, r, 0.098);
    b.ring('core', 0, 0, y - 0.129, 0, r, 0.047);
    if (i > 0)
      for (const d of sides)
        b.rod('steel', brass, d * (r + 0.396), y + 0.21, 0, 0.027, 0.88, 0, -d * 1.18);
  }
  return b.finish();
}

// A fluted capsule counter, twin terminals and a two-sided illuminated information sign.
function reception(b: Fabricator) {
  b.add(new PlaneGeometry(4.5, 2.1).rotateX(-halfTurn), 'shadow', 0, 0, 0.012, 0);
  const helios = b.shop.style === 'Port Helios';
  const tropical = b.shop.style === 'Pelagos Haven';
  const accent = tropical ? 0xab683c : helios ? 0xd85b15 : b.shop.trim;
  function capsule(
    y: number,
    h: number,
    r: number,
    c: number,
    finish: 'enamel' | 'steel' | 'amber',
  ) {
    b.block(finish, c, 0, y, 0, 1.9, h, r * 2);
    for (const s of sides)
      b.add(
        new CylinderGeometry(r, r, h, 18, 1, false, s < 0 ? Math.PI : 0, Math.PI),
        finish,
        c,
        s * 0.95,
        y,
        0,
      );
  }
  capsule(0.088, 0.176, 0.32, graphite, 'steel');
  capsule(0.187, 0.05, 0.334, 0, 'amber');
  capsule(0.553, 0.7, 0.41, accent, 'enamel');
  capsule(0.92, 0.066, 0.43, brass, 'steel');
  capsule(0.999, 0.11, 0.47, ivory, 'enamel');
  for (const s of sides) {
    for (let i = 0; i < 10; i++)
      b.block('steel', brass, s * (0.42 + 0.055 * i), 0.552, 0, 0.019, 0.61, 0.831);
    const x = s * 0.86;
    b.rod('steel', brass, x, 1.167, 0, 0.036, 0.25);
    b.block('steel', graphite, x, 1.27, 0, 0.562, 0.34, 0.1, 0.049, -0.27);
    b.block('enamel', rubber, x, 1.28, 0.05, 0.49, 0.263, 0.016, 0.006, -0.27);
    for (let j = 0; j < 3; j++) {
      const dz = 0.061 - j * 0.016;
      b.block(
        j === 0 ? 'guide' : 'amber',
        0,
        x,
        1.243 + j * 0.053,
        dz + 0.015,
        0.32 - j * 0.064,
        0.019,
        0.009,
      );
    }
    b.rod('steel', brass, s * 0.119, 1.367, -0.25, 0.025, 0.66);
  }
  b.add(
    new CylinderGeometry(0.425, 0.425, 0.115, 48).rotateX(halfTurn),
    'enamel',
    petrol,
    0,
    2.079,
    -0.25,
  );
  b.add(new TorusGeometry(0.425, 0.029, 6, 40), 'steel', brass, 0, 2.079, -0.25);
  for (const s of sides) {
    const z = -0.25 + s * 0.06;
    b.add(new TorusGeometry(0.35, 0.012, 6, 40), 'amber', 0, 0, 2.079, z);
    b.block('lamp', 0, 0, 2.017, z, 0.077, 0.263, 0.01);
    b.rod('lamp', 0, 0, 2.259, z, 0.056, 0.012, halfTurn);
    b.block('lamp', 0, 0, 1.893, z, 0.159, 0.033, 0.01);
  }
  return b.finish();
}

function lounge(b: Fabricator) {
  b.add(new PlaneGeometry(4.34, 2.07).rotateX(-halfTurn), 'shadow', 0, 0, 0.012, 0);
  const haven = b.shop.style === 'Pelagos Haven';
  const orbital = b.shop.style === 'Solara Orbital';
  const seat = haven
    ? 0x328578
    : orbital
      ? 0x933a1f
      : b.shop.style === 'Port Helios'
        ? graphite
        : 0xd3681a;
  const back = haven ? 0xebe4c2 : b.shop.trim;
  b.block('steel', graphite, 0, 0.124, 0, 3.246, 0.248, 0.779, 0.067);
  b.block('amber', 0, 0, 0.147, 0.396, 2.933, 0.034, 0.02);
  b.block('enamel', ivory, -0.462, 0.298, 0, 2.451, 0.185, 0.88, 0.056);
  b.block('enamel', ivory, -0.462, 0.709, -0.333, 2.451, 0.765, 0.166, 0.081);
  for (const s of sides) {
    b.block('enamel', ivory, -0.462 + 1.162 * s, 0.527, 0, 0.132, 0.376, 0.865, 0.062);
    b.block('steel', brass, -0.462 + 1.162 * s, 0.714, 0, 0.115, 0.029, 0.743, 0.014);
  }
  for (let i = 0; i < 3; i++) {
    const x = -1.195 + i * 0.73;
    b.block('matte', seat, x, 0.478, 0.083, 0.717, 0.191, 0.694, 0.067);
    b.block('matte', back, x, 0.805, -0.174, 0.717, 0.598, 0.212, 0.088, -0.146);
    for (const dx of [-0.206, 0, 0.206])
      b.block('matte', back, x + dx, 0.821, -0.067, 0.162, 0.371, 0.038, 0.019, -0.146);
    b.block('steel', brass, x, 0.315, 0.444, 0.662, 0.02, 0.012);
  }
  b.block('steel', graphite, 1.223, 0.459, 0, 0.862, 0.546, 0.838, 0.079);
  b.block('steel', brass, 1.223, 0.714, 0, 0.874, 0.061, 0.849, 0.026);
  b.block('matte', rubber, 1.223, 0.747, 0, 0.791, 0.028, 0.755);
  b.rod('matte', 0x604126, 1.223, 1.31, 0, 0.058, 1.16);
  for (let n = 0; n < 6; n++) {
    const a = 2.4 * n;
    const dx = Math.cos(a) * 0.222,
      dz = Math.sin(a) * 0.213;
    const y = 1.987 + Math.sin(4 * n) * 0.167;
    b.rod(
      'matte',
      0x533821,
      1.223 + dx * 0.5,
      y - 0.23,
      dz * 0.5,
      0.019,
      0.582,
      Math.atan2(dz, 0.47),
      -Math.atan2(dx, 0.47),
    );
    for (let j = 0; j < 30; j++) {
      const angle = a + j * 2.39;
      const tint = [0x304610, 0x729025, 0x274720, 0x93aa2e][j % 4] ?? 0x446317;
      b.leaf(
        1.223 + dx + Math.cos(angle) * 0.127,
        y + Math.sin(j * 0.93) * 0.159,
        dz + Math.sin(angle) * 0.134,
        haven && j % 5 === 0 ? 0xf9817d : tint,
        angle,
        j * 0.934,
        0.178,
      );
      if (j % 3 === 0) b.leaf(1.223 + dx, 0.838, dz, tint, angle, j * 0.31, 0.144);
    }
  }
  return b.finish();
}

function models(shop: Shop) {
  const b = new Fabricator(shop);
  return {
    Junction: junction(b),
    Skylight: skylight(b),
    Promenade: promenade(b),
    Suite: suite(b, -1),
    'Mirrored suite': suite(b, 1),
    Lounge: lounge(b),
    Reception: reception(b),
    Panorama: panorama(b),
  };
}

export const kit: KitSpec = {
  id: '02',
  name: 'Rooms & Concourses',
  parts: ['Junction', 'Suite', 'Reception', 'Lounge', 'Promenade', 'Skylight'],
  variants: roomLayouts,
  plan,
  models,
  views: {
    Junction: [4, 3, 9],
    Suite: [5, 3, 9],
    Lounge: [4, 2, 9],
    Reception: [3, 2, 8],
    Skylight: [5, -7, 7],
    Promenade: [3, 9, 5],
  },
};
