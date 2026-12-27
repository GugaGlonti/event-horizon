import { CylinderGeometry, Vector3 } from 'three';
import { bridgeWidth, plan } from '@/engine/stations/kits/exterior';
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

function finish(shop: Shop) {
  switch (shop.style) {
    case 'Pelagos Haven':
      return { shell: 0xfff0d7, band: 0x228d88, rail: 0xbf733b, plate: 0xb9ac98 };
    case 'Solara Orbital':
      return { shell: 0xc3b7a9, band: 0x232b41, rail: 0xf0b462, plate: 0x464658 };
    case 'Port Helios':
      return { shell: 0xe9c9ad, band: shop.trim, rail: silver, plate: 0x6a5850 };
    default:
      return { shell: ivory, band: shop.trim, rail: brass, plate: 0x575766 };
  }
}

function bridge(b: Fabricator, length: number) {
  const { plate, band, shell } = finish(b.shop);
  b.block('steel', rubber, 0, -0.19, 0, bridgeWidth, 0.3, length);
  for (const s of sides) {
    b.block('deck', silver, 1.72 * s, -0.025, 0, 0.195, 0.049, length);
    b.block('deck', rubber, 1.72 * s, 0, 0, 0.14, 0.005, length);
    b.block('guide', 0, 1.72 * s, 0.004, 0, 0.068, 0.004, length);
    b.block('white', 0, 1.72 * s, 0.007, 0, 0.021, 0.003, length);
    b.block('enamel', band, s * 2.35, -0.44, 0, 0.48, 0.26, length, 0.04);
    b.block('steel', graphite, s * 3.1, -0.24, 0, 0.32, 0.39, length);
    for (let i = 0; i < length; i++) {
      const z = i + 0.5 - length / 2;
      for (const [x, w] of [
        [0.815, 1.62],
        [2.5, 1.35],
      ] as const) {
        b.block('deck', plate, s * x, -0.025, z, w, 0.049, 0.991);
        for (const dz of sides)
          b.rod('deck', silver, s * (x + w / 2 - 0.053), 0.001, z + dz * 0.433, 0.016, 0.003);
      }
      b.block('deck', rubber, s * 2.74, 0.0006, z, 0.155, 0.003, 0.86);
      for (let j = 0; j < 7; j++)
        b.block('deck', graphite, s * 2.74, 0.002, z + j * 0.12 - 0.36, 0.151, 0.002, 0.055);
      if (i % 2 === 0) {
        b.block('enamel', shell, s * 3.18, -0.158, z + 0.5, 0.25, 0.284, 1.988, 0.047);
        b.block('steel', rubber, s * 3.302, -0.161, z + 0.5, 0.017, 0.106, 0.64);
        b.block('amber', 0, s * 3.314, -0.16, z + 0.5, 0.012, 0.045, 0.53);
      }
    }
  }
  return b.finish();
}

function parapet(b: Fabricator, length: number) {
  const { band, rail, shell } = finish(b.shop);
  b.block('enamel', shell, 0, 0.101, 0, 0.238, 0.202, length, 0.028);
  b.block('steel', graphite, 0, 0.223, 0, 0.159, 0.05, length);
  b.block('glass', 0, 0, 0.68, 0, 0.027, 0.93, length);
  b.rod('steel', rail, 0, 1.183, 0, 0.052, length, halfTurn);
  b.block('steel', rubber, 0, 1.123, 0, 0.077, 0.05, length);
  b.block('amber', 0, 0, 1.089, 0, 0.047, 0.021, length);
  for (let i = 0; i <= length; i++) {
    const z = ((i - length / 2) * (length - 0.4)) / length;
    b.block('steel', graphite, 0, 0.68, z, 0.071, 0.92, 0.043);
    if (i % 2 !== 0) continue;
    b.block('enamel', band, 0, 0.7, z, 0.14, 0.95, 0.092, 0.017);
    b.block('steel', rail, 0, 0.27, z, 0.175, 0.094, 0.133);
    for (const s of sides) {
      b.block('steel', rubber, s * 0.117, 0.105, z, 0.025, 0.113, 0.39);
      b.block('lamp', 0, s * 0.13, 0.105, z, 0.008, 0.062, 0.302);
    }
  }
  return b.finish();
}

function facade(b: Fabricator) {
  const { shell, band, rail } = finish(b.shop);
  b.arch('enamel', shell, 6.39, 3.69, 0.99, 0.36, -1.79, 0.335, 0.021);
  b.arch('steel', rubber, 5.72, 3.36, 0.66, 0.17, -1.79, 0.29, 0);
  b.arch('enamel', band, 5.655, 3.33, 0.63, 0.162, -1.79, 0.337, 0);
  b.arch('steel', rail, 5.414, 3.21, 0.51, 0.044, -1.79, 0.359, 0);
  for (const t of sides) {
    b.arch('amber', 0, 5.622, 3.31, 0.61, 0.054, -1.79 + t * 0.173, 0.016, 0);
    b.arch('core', 0, 5.587, 3.293, 0.593, 0.018, -1.79 + t * 0.182, 0.005, 0);
  }
  for (const s of sides) {
    const x = s * 3.055;
    b.block('glass', 0, x, 2.1, 0.16, 0.026, 2.92, 3.56);
    b.block('steel', graphite, x, 0.34, 0.16, 0.278, 0.68, 3.56);
    b.block('enamel', band, x, 0.41, 0.16, 0.328, 0.408, 3.53, 0.042);
    b.block('steel', rail, x, 0.682, 0.16, 0.286, 0.044, 3.58);
    b.block('enamel', shell, x, 3.394, 0.16, 0.258, 0.5, 3.57, 0.055);
    b.block('amber', 0, x, 3.12, 0.16, 0.186, 0.033, 3.55);
    for (let i = 0; i < 5; i++) {
      const z = -1.52 + i * 0.844;
      b.block('steel', graphite, x, 1.91, z, 0.145, 2.54, 0.089);
      b.block('steel', rail, x - s * 0.081, 1.91, z, 0.028, 2.54, 0.034);
      // The deep fins give the outer face a different rhythm from the interior mullions.
      b.block('enamel', shell, x + s * 0.255, 1.89, z, 0.43, 3.32, 0.154, 0.052);
      b.block('enamel', band, x + s * 0.466, 2.09, z, 0.039, 2.5, 0.112);
      b.block('lamp', 0, x + s * 0.487, 2.91, z, 0.014, 0.39, 0.066);
      b.block('steel', rubber, x - s * 0.167, 0.395, z, 0.034, 0.176, 0.278);
      b.block('amber', 0, x - s * 0.186, 0.394, z, 0.008, 0.054, 0.21);
    }
    b.block('steel', graphite, s * 2.916, 0.22, -1.79, 0.562, 0.44, 0.402, 0.036);
    b.block('steel', rail, s * 2.916, 0.448, -1.79, 0.569, 0.046, 0.404);
    for (const t of sides) {
      b.block('enamel', band, s * 3.066, 1.511, -1.79 + t * 0.185, 0.156, 1.987, 0.017);
      for (const y of [0.57, 2.447])
        b.rod('steel', rail, s * 3.066, y, -1.79 + t * 0.196, 0.036, 0.014, halfTurn);
    }
    for (const t of sides)
      b.block('lamp', 0, s * 2.916, 0.16, -1.79 + t * 0.204, 0.336, 0.052, 0.009);
  }
  return b.finish();
}

function canopy(b: Fabricator) {
  const { shell, band, rail } = finish(b.shop);
  b.block('enamel', shell, 0, 0.14, 0, 7.28, 0.4, 3.992, 0.145);
  b.block('steel', graphite, 0, 0.315, 0, 6.88, 0.085, 3.69, 0.041);
  b.block('steel', rubber, 0, -0.055, 0, 4.62, 0.038, 3.89);
  b.block('vent', 0, 0, -0.078, 0, 4.31, 0.015, 3.74);
  for (const s of sides) {
    b.block('enamel', band, s * 3.606, 0.157, 0, 0.1, 0.152, 3.78, 0.036);
    b.block('amber', 0, s * 3.658, 0.152, 0, 0.009, 0.038, 3.52);
    b.block('steel', rail, s * 2.254, -0.077, 0, 0.061, 0.03, 3.83);
    b.block('steel', graphite, s * 1.86, -0.091, 0, 0.23, 0.036, 3.66);
    b.block('lamp', 0, s * 1.86, -0.11, 0, 0.108, 0.014, 3.51);
    // Laminated solar slats, with a ceramic rim and a narrow brass bus.
    for (let i = 0; i < 8; i++) {
      const z = (i - 3.5) * 0.436;
      b.block('enamel', band, s * 1.683, 0.367, z, 3.11, 0.053, 0.404);
      b.block('steel', rail, s * 1.683, 0.394, z, 2.98, 0.006, 0.014);
    }
  }
  b.rod('steel', rail, 0, -0.098, 0, 0.867, 0.036);
  b.rod('enamel', band, 0, -0.121, 0, 0.813, 0.032);
  b.rod('lamp', 0, 0, -0.139, 0, 0.633, 0.015);
  b.rod('steel', graphite, 0, -0.15, 0, 0.514, 0.017);
  return b.finish();
}

function pier(b: Fabricator) {
  const { shell, band, rail } = finish(b.shop);
  b.block('steel', graphite, 0, -0.655, 0, 6.39, 0.42, 1.36, 0.084);
  b.block('steel', rubber, 0, -0.48, 0, 4.19, 0.33, 1.09);
  b.block('enamel', shell, 0, -2.61, 0, 1.64, 3.72, 1.27, 0.166);
  b.block('steel', graphite, 0, -4.43, 0, 2.18, 0.4, 1.77, 0.091);
  b.block('steel', rail, 0, -4.17, 0, 1.93, 0.16, 1.51, 0.036);
  for (const s of sides) {
    b.block('enamel', band, 0, -2.64, s * 0.626, 0.619, 3.33, 0.084, 0.032);
    for (const x of sides) b.block('steel', rail, x * 0.427, -2.64, s * 0.637, 0.048, 3.27, 0.026);
    b.block('enamel', shell, s * 1.64, -1.87, 0, 0.496, 3.08, 0.883, 0.089, 0, -s * 0.81);
    b.block('steel', graphite, s * 2.85, -0.68, 0, 0.67, 0.506, 1.429, 0.088);
    b.block('amber', 0, s * 3.186, -0.694, 0, 0.022, 0.054, 1.21);
  }
  return b.finish();
}

function tower(b: Fabricator, sheltered: boolean) {
  const { band, shell, rail } = finish(b.shop);
  function lathe(
    f: 'steel' | 'enamel' | 'amber' | 'lamp',
    c: number,
    y: number,
    h: number,
    top: number,
    base = top,
  ) {
    b.add(new CylinderGeometry(top, base, h, 24), f, c, 0, y, 0);
  }
  // The anchor arm runs inboard to the underside of the deck.
  b.block('steel', graphite, -1.51, -0.687, 0, 3.48, 0.623, 1.62, 0.099);
  b.block('enamel', band, -1.7, -0.768, 0, 3.43, 0.234, 1.73, 0.062);
  b.block('steel', silver, -1.265, -1.747, 0, 0.426, 3.84, 0.61, 0.066, 0, 0.894);
  lathe('steel', graphite, -3.72, 1.46, 1.17, 1.39);
  lathe('enamel', shell, 1.78, 9.78, 0.776, 1.16);
  lathe('steel', rail, 0.285, 0.119, 1.111);
  lathe('enamel', band, 0.024, 0.422, 1.141);
  lathe('steel', graphite, 6.301, 0.452, 0.919);
  lathe('amber', 0, 6.163, 0.042, 0.93);
  lathe('steel', rail, 5.975, 0.062, 0.971);
  lathe('enamel', band, 0.48, 0.16, 1.105);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x = Math.cos(a),
      z = Math.sin(a);
    const spline = new CylinderGeometry(0.079, 0.079, 5.49, 8).rotateZ(0.039).rotateY(-a);
    const stripe = new CylinderGeometry(0.017, 0.017, 1.54, 8).rotateZ(0.039).rotateY(-a);
    b.add(spline, 'steel', graphite, 0.938 * x, 3.26, 0.938 * z);
    b.add(stripe, 'amber', 0, 0.942 * x, 5.09, 0.942 * z);
  }
  // Raked panoramic windows over the cantilevered watch deck.
  lathe('enamel', band, 6.77, 0.82, 1.806, 0.894);
  lathe('steel', rail, 7.182, 0.135, 1.869);
  lathe('amber', 0, 7.28, 0.087, 1.79);
  lathe('enamel', shell, 7.53, 0.436, 1.713, 1.89);
  lathe('enamel', 0x163543, 8.314, 1.141, 1.965, 1.673);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const x = Math.cos(a),
      z = Math.sin(a);
    const rib = new CylinderGeometry(0.04, 0.04, 1.226, 6).rotateZ(-0.25).rotateY(-a);
    b.add(rib, 'steel', rail, 1.831 * x, 8.31, 1.831 * z);
    if (i % 4 !== 1) {
      const strip = new CylinderGeometry(0.018, 0.018, 0.339, 6)
        .rotateZ(halfTurn)
        .rotateY(-a - Math.PI / 24 + halfTurn);
      b.add(
        strip,
        'lamp',
        0,
        1.72 * Math.cos(a + Math.PI / 24),
        7.907,
        1.72 * Math.sin(a + Math.PI / 24),
      );
    }
  }
  lathe('steel', rubber, 8.918, 0.121, 2.019);
  lathe('amber', 0, 8.884, 0.037, 2.024);
  lathe('enamel', shell, 9.13, 0.321, 1.802, 2.088);
  lathe('steel', rail, 9.312, 0.078, 1.77);
  lathe('enamel', band, 9.418, 0.139, 1.17, 1.65);
  lathe('steel', graphite, 9.64, 0.321, 0.519, 0.714);
  lathe('steel', silver, 10.837, 2.138, 0.039, 0.096);
  lathe('amber', 0, 11.906, 0.153, 0.094);
  for (const s of sides) {
    b.rod('steel', rail, s * 0.926, 9.923, 0, 0.035, 0.98);
    b.rod('guide', 0, s * 0.926, 10.443, 0, 0.045, 0.149);
  }
  // The sheltered variant transfers the canopy load to the central pair of masts.
  if (sheltered) b.block('steel', rail, -1.207, 3.786, 0, 1.11, 0.19, 0.656, 0.077);
  for (const s of sides) {
    const top = new Vector3(-0.69, 6.34, s * 0.528);
    const end = sheltered
      ? new Vector3(-1.835, 3.952, s * 3.757)
      : new Vector3(-1.927, -0.14, s * 3.757);
    const direction = end.clone().sub(top);
    const cable = new CylinderGeometry(0.042, 0.042, direction.length(), 8);
    cable.rotateX(halfTurn).lookAt(direction);
    const mid = top.lerp(end, 0.5);
    b.add(cable, 'steel', rail, mid.x, mid.y, mid.z);
    b.block('steel', graphite, end.x, end.y, end.z, 0.18, 0.346, 0.262, 0.04);
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: '09',
  name: 'Exterior Architecture',
  parts: ['Bridge', 'Parapet', 'Facade', 'Canopy', 'Tower', 'Pier'],
  variants: ['Signal bridge', 'Covered viaduct'],
  plan,
  views: {
    Bridge: [5, 6, 6],
    Parapet: [7, 3, 3],
    Facade: [3, 2, -8],
    Canopy: [4, 4, 8],
    Tower: [5, 4, 9],
    Pier: [3, -2, 8],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    return {
      Bridge: bridge(b, p.length),
      Parapet: parapet(b, p.length - 8),
      Facade: facade(b),
      Canopy: canopy(b),
      Tower: tower(b, p.length === 16),
      Pier: pier(b),
    };
  },
};
