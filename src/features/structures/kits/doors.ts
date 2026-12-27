import { ExtrudeGeometry, Path, Shape, TorusGeometry } from 'three';
import { airlock, doorLayouts, plan } from '@/engine/stations/kits/doors';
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

const { width, height, length, head, leafWidth } = airlock;

function accents(shop: Shop) {
  switch (shop.style) {
    case 'Solara Orbital':
      return { paint: 0x151f38, metal: 0xf4b961, panel: 0xddd4cb, bed: 0x45495a };
    case 'Pelagos Haven':
      return { paint: 0x087d78, metal: 0xb97541, panel: 0xf6edd8, bed: 0xc2b295 };
    case 'Port Helios':
      return { paint: 0xc04b0e, metal: silver, panel: 0xd9cab8, bed: 0x57595b };
    default:
      return { paint: shop.trim, metal: brass, panel: ivory, bed: 0x555660 };
  }
}

// The faces enclose real pockets for the leaves. Both sides have a separate rubber seal.
function bulkhead(b: Fabricator) {
  const { panel, paint, metal } = accents(b.shop);
  const cheek = width / 2 - leafWidth;
  b.block('steel', graphite, 0, (height + head) / 2, 0, width, height - head, 0.27);
  for (const s of sides) {
    const x = s * (leafWidth + cheek / 2);
    b.block('steel', rubber, s * 2.52, head / 2, 0, 0.54, head, 0.35);
    for (const f of sides) {
      b.block('steel', graphite, x, 1.3, f * 0.155, cheek, 2.6, 0.074);
      b.block('enamel', panel, x, 1.55, f * 0.207, cheek - 0.014, 2.13, 0.067, 0.025);
      b.block('steel', silver, x, 0.46, f * 0.211, cheek, 0.05, 0.077);
      b.block('enamel', paint, x, 0.22, f * 0.215, cheek, 0.37, 0.09, 0.024);
      b.block('steel', rubber, s * 1.82, 0.19, f * 0.262, 0.55, 0.145, 0.024);
      b.block('amber', 0, s * 1.82, 0.19, f * 0.276, 0.46, 0.082, 0.01);
      b.block('core', 0, s * 1.82, 0.19, f * 0.282, 0.39, 0.034, 0.005);
      // Brass ribs and service louvres on the return panels.
      for (const dx of [2.28, 2.53]) {
        b.block('steel', metal, s * dx, 1.55, f * 0.248, 0.026, 2.09, 0.022);
      }
      for (let i = 0; i < 5; i++) {
        b.block('steel', graphite, s * 2.405, 0.68 + 0.085 * i, f * 0.248, 0.18, 0.029, 0.023);
      }
      for (const y of [0.57, 2.53])
        for (const dx of [1.54, 2.19]) {
          b.rod('steel', graphite, s * dx, y, f * 0.244, 0.021, 0.015, halfTurn);
        }
    }
  }
  for (const f of sides) {
    b.block('enamel', panel, 0, 3.295, f * 0.188, width, 1.32, 0.097, 0.03);
    b.arch('enamel', panel, 3.19, 3.005, 0.695, 0.176, f * 0.251, 0.128, 0.018);
    b.arch('steel', metal, 2.855, 2.837, 0.527, 0.046, f * 0.258, 0.154, 0);
    b.arch('enamel', paint, 2.754, 2.786, 0.476, 0.164, f * 0.236, 0.13, 0);
    b.arch('amber', 0, 2.54, 2.68, 0.37, 0.036, f * 0.307, 0.017, 0);
    b.arch('core', 0, 2.51, 2.665, 0.355, 0.009, f * 0.32, 0.009, 0);
    b.arch('steel', silver, 2.425, 2.622, 0.313, 0.088, f * 0.204, 0.137, 0);
    b.arch('steel', rubber, 2.258, 2.539, 0.23, 0.029, f * 0.195, 0.152, 0);
    // Segmented, backlit bar over the portal with hooded carriage rails.
    b.block('steel', graphite, 0, 3.302, f * 0.239, 2.33, 0.365, 0.127, 0.056);
    b.block('steel', metal, 0, 3.302, f * 0.305, 2.12, 0.215, 0.024, 0.01);
    b.block('lamp', 0, 0, 3.302, f * 0.319, 2, 0.132, 0.011);
    for (const s of sides)
      for (const d of [0.68, 0.815, 0.946]) {
        b.block('steel', graphite, s * d, 3.302, f * 0.326, 0.037, 0.164, 0.009, 0, 0, -0.38);
      }
    for (const s of sides) {
      b.block('enamel', paint, s * 1.94, 3.31, f * 0.242, 1.23, 0.14, 0.026);
      b.block('steel', metal, s * 1.31, 3.31, f * 0.247, 0.022, 0.51, 0.027);
    }
  }
  return b.finish();
}

// Round inspection windows look into the next space even when both gates are shut.
function leaf(b: Fabricator, security: boolean) {
  const { metal, paint } = accents(b.shop);
  const face = new Shape();
  const half = leafWidth / 2 - 0.012;
  face.moveTo(-half, 0.014);
  face.lineTo(half, 0.014);
  face.lineTo(half, head - 0.014);
  face.lineTo(-half, head - 0.014);
  face.closePath();
  const pane = new Path();
  const radius = 0.291,
    y = 1.415;
  pane.absarc(0, y, radius, 0, 2 * Math.PI, true);
  face.holes.push(pane);
  b.add(
    new ExtrudeGeometry(face, {
      depth: 0.116,
      curveSegments: 18,
      bevelSegments: 1,
      bevelSize: 0.01,
      bevelThickness: 0.008,
    }),
    'enamel',
    security ? 0x303a44 : paint,
    0,
    0,
    -0.058,
  );
  b.rod('glass', 0, 0, y, 0, radius, 0.012, halfTurn);
  for (const s of sides) {
    b.block('steel', silver, 0, 0.163, s * 0.071, 1.045, 0.239, 0.025, 0.01);
    b.block('steel', rubber, 0, 0.26, s * 0.085, 1.033, 0.013, 0.005);
    b.block('steel', rubber, 0.493, 1.25, s * 0.073, 0.076, 2.49, 0.018);
    b.block('steel', metal, 0.452, 1.25, s * 0.074, 0.013, 2.48, 0.021);
    b.block('guide', 0, 0.495, 1.25, s * 0.085, 0.011, 1.12, 0.009);
    b.block('steel', metal, 0, 2.207, s * 0.067, 0.81, 0.032, 0.02);
    b.add(new TorusGeometry(0.333, 0.039, 6, 40), 'steel', metal, 0, y, s * 0.07);
    b.add(new TorusGeometry(0.292, 0.012, 5, 40), 'amber', 0, 0, y, s * 0.067);
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * i) / 5;
      b.rod(
        'steel',
        rubber,
        0.332 * Math.cos(angle),
        y + 0.332 * Math.sin(angle),
        s * 0.107,
        0.012,
        0.007,
        halfTurn,
      );
    }
    for (const x of [-0.24, 0, 0.24]) {
      b.block('steel', graphite, x, 0.575, s * 0.068, 0.137, 0.214, 0.016);
      b.block('steel', metal, x, 0.575, s * 0.079, 0.091, 0.165, 0.016, 0, 0, -0.42);
    }
    if (security) {
      for (const x of [-0.16, 0, 0.16]) b.rod('steel', silver, x, y, s * 0.078, 0.019, 0.592);
      for (const x of [-0.35, -0.21, -0.07, 0.07, 0.21, 0.35]) {
        b.block('enamel', 0xf48c0c, x, 1.98, s * 0.079, 0.073, 0.198, 0.019, 0, 0, -0.45);
      }
      for (const h of [0.88, 2.359]) b.block('amber', 0, 0, h, s * 0.078, 0.79, 0.026, 0.008);
    }
  }
  return b.finish();
}

function reader(b: Fabricator, station: 'A' | 'B' | 'sensor') {
  const { metal } = accents(b.shop);
  b.block('steel', metal, 0, 0, -0.037, 0.374, 0.656, 0.137, 0.053);
  b.block('steel', rubber, 0, 0, 0.013, 0.334, 0.611, 0.07, 0.03);
  b.block('steel', graphite, 0, 0.012, 0.044, 0.269, 0.453, 0.019);
  for (const s of sides) {
    b.block('amber', 0, s * 0.105, 0, 0.055, 0.01, 0.39, 0.003);
    for (let i = 0; i < 5; i++) {
      b.block('steel', silver, s * 0.076, -0.17 + i * 0.085, 0.055, 0.028, 0.009, 0.006);
    }
  }
  if (station === 'sensor') {
    b.rod('steel', metal, 0, 0.249, 0.051, 0.035, 0.01, halfTurn);
    b.rod('guide', 0, 0, 0.249, 0.057, 0.022, 0.006, halfTurn);
  } else {
    // The marker on either side matches the local interaction prompt.
    b.block('steel', metal, 0, 0.702, -0.075, 0.52, 0.53, 0.066, 0.032);
    b.block('steel', rubber, 0, 0.702, -0.045, 0.465, 0.472, 0.041, 0.018);
    if (station === 'A') {
      for (const s of sides)
        b.block('lamp', 0, s * 0.081, 0.702, -0.021, 0.045, 0.325, 0.013, 0, 0, s * 0.32);
      b.block('lamp', 0, 0, 0.67, -0.021, 0.164, 0.043, 0.013);
      b.block('lamp', 0, 0, 0.844, -0.021, 0.063, 0.043, 0.013);
    } else {
      b.block('lamp', 0, -0.091, 0.702, -0.021, 0.045, 0.33, 0.013);
      for (const s of sides)
        b.block('lamp', 0, 0.088, 0.702 + s * 0.071, -0.021, 0.046, 0.115, 0.013);
      for (const y of [0.561, 0.702, 0.843])
        b.block('lamp', 0, -0.008, y, -0.021, 0.181, 0.045, 0.013);
    }
    for (const y of [-0.258, -0.224])
      for (const x of [-0.061, 0, 0.061]) {
        b.block('guide', 0, x, y, 0.052, 0.044, 0.015, 0.013);
      }
  }
  return b.finish();
}

function wall(b: Fabricator) {
  const { panel, paint, metal } = accents(b.shop);
  b.block('steel', graphite, 0.132, 0.179, 0, 0.264, 0.358, length);
  b.block('steel', silver, 0.173, 0.359, 0, 0.242, 0.039, length);
  b.block('glass', 0, 0.061, 2.06, 0, 0.047, 3.39, length);
  b.block('enamel', panel, 0.104, 3.806, 0, 0.208, 0.352, length);
  b.block('amber', 0, 0.209, 3.675, 0, 0.016, 0.047, length);
  for (const s of sides) {
    // Full-height glass over the approach, lined pressure vessel in the middle.
    for (const z of [3.05, 4.35, 5.65, 6.95, 8.43]) {
      b.block('steel', graphite, 0.136, 2, s * z, 0.185, 3.38, 0.096);
      b.block('steel', silver, 0.231, 2, s * z, 0.016, 3.38, 0.046);
      b.block('steel', metal, 0.247, 1, s * z, 0.096, 0.087, 0.052);
    }
    b.rod('steel', metal, 0.284, 1, s * 5.61, 0.031, 5.66, halfTurn);
    b.block('enamel', panel, 0.133, 2, s * 1.707, 0.252, 3.34, 0.9, 0.047);
    b.block('enamel', paint, 0.243, 2, s * 1.69, 0.062, 3.34, 0.355);
    b.block('lamp', 0, 0.277, 2.18, s * 1.69, 0.012, 2.12, 0.058);
    for (const z of [1.11, 1.221]) {
      b.rod('steel', metal, 0.287, 2, s * z, 0.045, 3.26);
      for (const h of [0.487, 1.45, 3.464]) b.rod('steel', silver, 0.287, h, s * z, 0.054, 0.096);
    }
    for (const z of [1.767, 4.35, 6.95]) {
      b.block('amber', 0, 0.267, 0.153, s * z, 0.012, 0.089, 0.51);
      b.block('core', 0, 0.275, 0.153, s * z, 0.009, 0.041, 0.37);
    }
  }
  b.block('steel', rubber, 0.116, 2, 0, 0.195, 3.33, 2.57);
  b.block('enamel', paint, 0.028, 2, 0, 0.052, 3.21, 2.38, 0.022);
  for (const s of sides) {
    b.block('steel', metal, 0.015, 2, s * 1.022, 0.025, 3.17, 0.029);
    b.block('steel', graphite, 0.021, 2 + s * 0.991, 0, 0.04, 0.728, 1.702, 0.016);
    for (let i = 0; i < 6; i++)
      b.block('steel', silver, 0.009, 1.743 + s * 0.991 + i * 0.098, 0, 0.015, 0.037, 1.512);
  }
  b.block('enamel', panel, 0.23, 2, 0, 0.14, 3.33, 1.987, 0.055);
  b.block('enamel', paint, 0.301, 1.95, 0, 0.047, 2.6, 1.706, 0.02);
  for (let i = 0; i < 8; i++) {
    b.block('steel', graphite, 0.326, 2.392 + i * 0.09, 0, 0.023, 0.049, 1.4);
  }
  for (const s of sides) {
    b.rod('steel', metal, 0.33, 1.613, s * 0.321, 0.039, 0.71, 0, 0);
    for (const h of [1.253, 1.973])
      b.block('steel', silver, 0.314, h, s * 0.321, 0.09, 0.064, 0.125);
  }
  return b.finish();
}

function thresholds(b: Fabricator) {
  const { bed } = accents(b.shop);
  b.block('deck', rubber, 0, -0.097, 0, width, 0.142, length);
  for (let i = 0; i < length; i++) {
    const z = i - 8;
    for (const s of sides) {
      b.block('deck', bed, s * 1.5, -0.016, z, 2.992, 0.032, 0.991);
    }
  }
  for (const s of sides) {
    for (const t of sides) {
      const z = t * 2.5;
      if (s > 0) b.block('deck', silver, 0, -0.004, z, 2.22, 0.013, 0.397);
      if (s > 0) b.block('deck', rubber, 0, 0.003, z, 2.22, 0.004, 0.15);
      for (const f of sides) {
        b.block('deck', rubber, s * 0.87, 0.002, z + f * 0.716, 0.052, 0.007, 1.014);
        b.block('guide', 0, s * 0.87, 0.007, z + f * 0.716, 0.024, 0.005, 1.014);
      }
    }
    for (const [z, d] of [
      [-5.701, 5.598],
      [0, 4.195],
      [5.701, 5.598],
    ] as const) {
      b.block('deck', silver, s * 1.72, 0.001, z, 0.158, 0.005, d);
      b.block('deck', rubber, s * 1.72, 0.005, z, 0.116, 0.005, d);
      b.block('guide', 0, s * 1.72, 0.008, z, 0.062, 0.003, d);
      b.block('white', 0, s * 1.72, 0.011, z, 0.022, 0.003, d);
    }
    for (const z of [-3.78, -1.22, 1.22, 3.78]) {
      for (let i = 0; i < 5; i++)
        b.block('amber', 0, s * (0.971 + 0.132 * i), 0.007, z, 0.082, 0.009, 0.036);
    }
  }
  return b.finish();
}

function roof(b: Fabricator) {
  const { metal, panel } = accents(b.shop);
  b.block('enamel', panel, 0, 3.847, 0, width, 0.138, length);
  // The exchanger is visible from outside and comes away with the roof.
  for (const z of [-7, -4, -1.25, 1.25, 4, 7]) {
    const span = Math.abs(z) < 2 ? 2.45 : 2.954;
    b.block('steel', graphite, 0, 3.93, z, 4.608, 0.052, span, 0.024);
    b.block('enamel', panel, 0, 3.952, z, 2.31, 0.059, span - 0.075, 0.026);
    for (const s of sides) {
      b.block('vent', 0, s * 1.749, 3.957, z, 0.887, 0.011, span - 0.31);
      b.block('enamel', panel, s * 2.634, 3.937, z, 0.661, 0.076, span, 0.028);
      b.block('steel', metal, s * 2.356, 3.975, z, 0.04, 0.025, span - 0.064);
      for (const t of sides)
        b.block('steel', silver, s * 0.874, 3.983, z + t * (span / 2 - 0.186), 0.332, 0.023, 0.114);
    }
  }
  for (const s of sides) {
    b.block('steel', graphite, 1.852 * s, 3.735, 0, 0.965, 0.126, length);
    for (const z of [-6.5, -4.5, -1, 1, 4.5, 6.5])
      b.block('vent', 0, 1.852 * s, 3.669, z, 0.81, 0.013, 1.85);
    for (const x of [1.396, 2.312]) b.block('steel', metal, x * s, 3.675, 0, 0.031, 0.061, length);
    b.block('amber', 0, 2.372 * s, 3.761, 0, 0.042, 0.024, length);
  }
  for (const z of [-7, -4.6, 0, 4.6, 7]) {
    b.block('steel', rubber, 0, 3.711, z, 2.11, 0.128, 0.728, 0.046);
    b.block('steel', metal, 0, 3.667, z, 2.043, 0.089, 0.612, 0.032);
    b.block('lamp', 0, 0, 3.639, z, 1.972, 0.061, 0.511, 0.022);
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: '03',
  name: 'Doors & Airlocks',
  plan,
  variants: doorLayouts,
  parts: [
    'Bulkhead',
    'Sliding leaf',
    'Security gate',
    'Access reader',
    'Pressure wall',
    'Thresholds',
  ],
  views: { Bulkhead: [-3, 1, 8], 'Pressure wall': [5, 2, 5], Thresholds: [4, 8, 7] },
  models(shop) {
    const b = new Fabricator(shop);
    b.block('access', 0, 0, 0, 0, 0.184, 0.023, 0.009);
    return {
      'Travel gauge': b.finish(),
      Bulkhead: bulkhead(b),
      'Sliding leaf': leaf(b, false),
      'Security gate': leaf(b, true),
      Sensor: reader(b, 'sensor'),
      'Access reader': reader(b, 'A'),
      'Reader B': reader(b, 'B'),
      'Pressure wall': wall(b),
      Thresholds: thresholds(b),
      'Air curtain': roof(b),
    };
  },
};
