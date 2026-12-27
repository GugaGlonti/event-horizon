import { SphereGeometry, TorusGeometry } from 'three';
import { checkpoint, plan, securityLayouts, securityName } from '@/engine/stations/kits/security';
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

const { width, length, leaf, clear } = checkpoint;

function livery(shop: Shop) {
  switch (shop.style) {
    case 'Solara Orbital':
      return { armor: 0x30374c, paint: 0x151d35, shell: 0xc2bdbb, edge: 0xe1a950, pad: 0xa44824 };
    case 'Pelagos Haven':
      return { armor: 0x536e70, paint: 0x0a716f, shell: 0xf9eacb, edge: 0xd9a364, pad: 0x399b8e };
    case 'Port Helios':
      return { armor: 0x535057, paint: 0xbd5015, shell: 0xdac6a6, edge: silver, pad: 0xde7426 };
    default:
      return { armor: 0x424957, paint: shop.trim, shell: ivory, edge: brass, pad: 0xbf5127 };
  }
}
function gate(b: Fabricator) {
  const { armor, shell, paint, edge } = livery(b.shop);
  const cheek = width / 2 - leaf;
  b.block('steel', graphite, 0, (clear + 5) / 2, 0, 2 * leaf, 5 - clear, 0.48);
  for (const s of sides) {
    b.block('steel', graphite, s * 4.68, 2.5, 0, 2.64, 5, 0.64);
    for (const f of sides) {
      const x = s * (leaf + cheek / 2);
      b.block('enamel', shell, x, 2.5, f * 0.267, cheek, 5, 0.184, 0.053);
      b.block('steel', armor, x, 0.34, f * 0.354, cheek, 0.66, 0.086, 0.038);
      b.block('steel', edge, x, 0.671, f * 0.374, cheek, 0.045, 0.054);
      b.block('enamel', paint, s * 4.19, 2.12, f * 0.354, 2.49, 2.57, 0.087, 0.038);
      b.block('steel', rubber, s * 4.19, 2.17, f * 0.395, 2.192, 2.215, 0.049, 0.017);
      for (let i = 0; i < 7; i++) {
        b.block('steel', armor, s * 4.19, 1.371 + 0.265 * i, f * 0.422, 2.055, 0.199, 0.058, 0.024);
        b.block('steel', silver, s * 4.19, 1.454 + 0.265 * i, f * 0.448, 2.041, 0.014, 0.017);
      }
      b.block('steel', graphite, s * 2.444, 1.568, f * 0.363, 0.443, 0.726, 0.072, 0.036);
      b.block('steel', rubber, s * 2.444, 1.57, f * 0.397, 0.362, 0.633, 0.041, 0.018);
      for (let i = 0; i < 3; i++)
        b.block('access', 0, s * 2.444, 1.49 + i * 0.084, f * 0.422, 0.22, 0.025, 0.01);
      b.block('amber', 0, s * 2.458, 0.211, f * 0.402, 0.713, 0.081, 0.013);
      b.block('core', 0, s * 2.458, 0.211, f * 0.411, 0.594, 0.031, 0.009);
      b.block('steel', graphite, s * 4.059, 3.951, f * 0.366, 2.849, 0.396, 0.061);
      b.block('lamp', 0, s * 4.059, 3.951, f * 0.397, 2.623, 0.12, 0.021);
      for (let i = 0; i < 6; i++)
        b.block('steel', graphite, s * (3.092 + i * 0.39), 3.951, f * 0.411, 0.042, 0.257, 0.012);
    }
  }
  for (const f of sides) {
    b.block('enamel', shell, 0, 4.088, f * 0.263, 3.36, 1.719, 0.173);
    b.arch('enamel', shell, 4.36, 3.519, 0.98, 0.249, f * 0.272, 0.213, 0.013);
    b.arch('steel', edge, 3.889, 3.288, 0.749, 0.068, f * 0.289, 0.242, 0);
    b.arch('enamel', paint, 3.746, 3.213, 0.674, 0.208, f * 0.263, 0.216, 0);
    b.arch('amber', 0, 3.49, 3.089, 0.55, 0.067, f * 0.378, 0.026, 0);
    b.arch('core', 0, 3.454, 3.071, 0.532, 0.026, f * 0.396, 0.012, 0);
    b.arch('steel', silver, 3.34, 3.011, 0.472, 0.124, f * 0.219, 0.155, 0);
    b.block('steel', edge, 0, 3.43, f * 0.374, 3.844, 0.763, 0.103, 0.038);
  }
  return b.finish();
}

function shield(b: Fabricator) {
  const { armor, paint, shell, edge } = livery(b.shop);
  b.block('steel', rubber, 0, clear / 2, 0, leaf - 0.003, clear, 0.124, 0.026);
  for (const s of sides) {
    b.block('enamel', paint, 0, clear / 2, s * 0.071, leaf - 0.055, clear - 0.026, 0.023, 0.011);
    b.block('steel', silver, 0, 0.191, s * 0.088, leaf - 0.06, 0.302, 0.038, 0.016);
    for (let i = 0; i < 4; i++) {
      b.block('steel', armor, -0.041, 0.71 + 0.54 * i, s * 0.088, 1.236, 0.51, 0.04, 0.019);
      b.block('steel', graphite, -0.04, 0.71 + 0.54 * i, s * 0.107, 1.085, 0.102, 0.016);
      for (const x of [-0.516, 0.431])
        b.rod('steel', edge, x, 0.71 + 0.54 * i, s * 0.116, 0.024, 0.009, halfTurn);
    }
    b.block('enamel', shell, 0.637, 1.489, s * 0.089, 0.121, 2.206, 0.037, 0.018);
    b.block('amber', 0, 0.694, 1.477, s * 0.113, 0.039, 1.796, 0.012);
    for (let i = 0; i < 6; i++) {
      b.block(
        'enamel',
        0xe89325,
        -0.572 + i * 0.208,
        0.184,
        s * 0.112,
        0.104,
        0.213,
        0.013,
        0,
        0,
        -0.441,
      );
    }
    for (const x of [-0.144, 0.133])
      for (const f of sides) {
        b.block('lamp', 0, x, 1.509 + 0.104 * f, s * 0.119, 0.074, 0.322, 0.01, 0, 0, -f * 0.758);
      }
  }
  return b.finish();
}

function surveillance(b: Fabricator) {
  const { shell, paint, edge } = livery(b.shop);
  b.block('enamel', paint, 0, 0.107, 0.095, 0.651, 0.204, 0.54, 0.081);
  b.block('steel', edge, 0, 0.016, 0.195, 0.588, 0.074, 0.428, 0.03);
  b.add(new SphereGeometry(0.199, 18, 10).scale(1, 0.967, 1), 'steel', rubber, 0, -0.027, 0.239);
  b.block('enamel', shell, 0, 0.067, 0.261, 0.493, 0.148, 0.443, 0.055);
  b.add(new TorusGeometry(0.091, 0.018, 6, 24), 'steel', edge, 0, -0.085, 0.408);
  b.rod('steel', rubber, 0, -0.085, 0.423, 0.074, 0.026, halfTurn);
  b.rod('steel', paint, 0, -0.085, 0.444, 0.059, 0.011, halfTurn);
  return b.finish();
}
function indicator(b: Fabricator) {
  b.rod('guide', 0, 0, -0.085, 0.438, 0.074, 0.004, halfTurn);
  b.rod('access', 0, -0.027, -0.058, 0.451, 0.017, 0.007, halfTurn);
  return b.finish();
}

function barricade(b: Fabricator) {
  const { armor, shell, paint, edge } = livery(b.shop);
  b.block('steel', armor, 0, 0.56, 0, 2.09, 1.067, 0.46, 0.084);
  b.block('enamel', shell, 0, 0.964, 0, 2.184, 0.352, 0.506, 0.063);
  b.block('steel', edge, 0, 0.828, 0, 2.194, 0.047, 0.517, 0.014);
  for (const s of sides) {
    b.block('steel', graphite, s * 0.926, 0.194, 0, 0.365, 0.386, 0.661, 0.066);
    b.block('enamel', paint, s * 0.926, 0.538, 0, 0.2, 0.696, 0.538, 0.054);
    b.block('amber', 0, 0, 0.983, s * 0.258, 0.701, 0.037, 0.015);
    for (let i = 0; i < 8; i++) {
      b.block('steel', rubber, (i - 3.5) * 0.198, 0.455, s * 0.235, 0.119, 0.463, 0.029, 0.012);
    }
  }
  return b.finish();
}

type Wing = 'Watch office' | 'Detention' | 'Armory' | 'Barracks';
function alcove(b: Fabricator, wing: Wing) {
  const { armor, paint, shell, edge, pad } = livery(b.shop);
  b.block('enamel', shell, 0, 1.387, -1.47, 3.709, 2.72, 0.131, 0.044);
  b.block('steel', graphite, 0, 2.937, 0, 3.8, 0.824, 3.244, 0.113);
  b.block('enamel', paint, 0, 2.86, 1.529, 3.617, 0.621, 0.119, 0.049);
  b.block('lamp', 0, 0, 2.497, 0.114, 2.76, 0.062, 0.2);
  b.block('steel', edge, 0, 2.587, 1.568, 3.461, 0.047, 0.064);
  for (const s of sides) {
    b.block('enamel', shell, s * 1.759, 1.361, 1.49, 0.182, 2.72, 0.181, 0.05);
    b.block('amber', 0, s * 1.759, 1.632, 1.584, 0.049, 1.552, 0.016);
    b.block('steel', armor, s * 1.759, 0.206, 1.487, 0.212, 0.412, 0.242, 0.029);
  }
  if (wing === 'Watch office') {
    b.block('steel', armor, 0, 0.482, 1.227, 3.616, 0.962, 0.596, 0.059);
    b.block('enamel', paint, 0, 0.556, 1.517, 3.259, 0.603, 0.054, 0.024);
    b.block('steel', edge, 0, 0.932, 1.252, 3.697, 0.036, 0.722);
    b.block('enamel', shell, 0, 0.981, 1.262, 3.679, 0.081, 0.711, 0.039);
    b.block('amber', 0, 0, 0.174, 1.536, 2.889, 0.021, 0.017);
    b.block('steel', graphite, 0, 0.563, -1.105, 3.69, 1.117, 0.791, 0.053);
    for (const s of sides) {
      b.block('steel', rubber, s * 1.14, 1.29, 1.225, 0.663, 0.367, 0.107, 0.029);
      b.block('enamel', paint, s * 1.14, 1.29, 1.283, 0.602, 0.29, 0.02);
      b.rod('steel', silver, s * 1.14, 1.084, 1.225, 0.041, 0.158);
      for (let i = 0; i < 4; i++)
        b.block('guide', 0, s * 1.14, 1.205 + 0.049 * i, 1.298, 0.386 - 0.047 * i, 0.014, 0.013);
    }
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 1.13;
      b.block('steel', graphite, x, 1.848, -1.309, 1.069, 1.193, 0.165, 0.053);
      b.block('enamel', paint, x, 1.848, -1.218, 0.979, 1.084, 0.031);
      for (let j = 0; j < 7; j++) {
        b.block(
          j === 2 ? 'amber' : 'guide',
          0,
          x - 0.13,
          1.452 + j * 0.091,
          -1.196,
          0.237 + ((i * 4 + j) % 3) * 0.131,
          0.026,
          0.008,
        );
      }
    }
  } else if (wing === 'Detention') {
    for (const s of sides) b.block('enamel', armor, s * 1.766, 1.253, -0.02, 0.108, 2.506, 3.081);
    b.block('steel', graphite, 0, 0.21, 1.49, 3.526, 0.42, 0.172);
    for (let i = 0; i < 18; i++)
      b.rod('steel', silver, (i - 8.5) * 0.179, 1.37, 1.468, 0.031, 2.31);
    for (const s of sides) b.block('enamel', paint, s * 0.812, 1.019, 1.482, 1.586, 0.164, 0.123);
    b.block('steel', graphite, 0, 1.104, 1.551, 0.261, 0.467, 0.078, 0.029);
    b.block('amber', 0, 0, 1.172, 1.596, 0.123, 0.039, 0.015);
    b.block('enamel', paint, 0, 0.226, -0.847, 3.076, 0.445, 0.806, 0.059);
    b.block('enamel', shell, 0, 0.47, -0.847, 3.062, 0.067, 0.791, 0.031);
    b.block('lamp', 0, 0, 2.19, -1.385, 1.788, 0.124, 0.049);
  } else if (wing === 'Armory') {
    b.block('steel', rubber, 0, 1.279, 0, 3.481, 2.534, 2.927);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.662;
      b.block('enamel', i % 2 === 0 ? paint : armor, x, 1.319, 1.491, 0.647, 2.338, 0.121, 0.046);
      b.block('steel', graphite, x, 1.81, 1.549, 0.341, 0.756, 0.025);
      for (let j = 0; j < 5; j++)
        b.block('steel', silver, x, 1.526 + 0.114 * j, 1.565, 0.286, 0.031, 0.013);
      b.block('steel', edge, x - 0.193, 1.031, 1.581, 0.052, 0.359, 0.067, 0.023);
      b.block('amber', 0, x + 0.052, 1.196, 1.558, 0.166, 0.031, 0.026);
      b.block('steel', armor, x, 0.377, 1.55, 0.59, 0.276, 0.055, 0.022);
    }
  } else {
    for (const s of sides) {
      b.block('enamel', paint, s * 1.69, 1.367, -0.897, 0.22, 2.669, 1.221, 0.062);
      b.block('amber', 0, s * 1.687, 1.361, -0.281, 0.044, 2.27, 0.015);
    }
    for (const h of [0, 1.36]) {
      b.block('steel', armor, 0, h + 0.179, -0.891, 3.289, 0.358, 1.232, 0.057);
      b.block('enamel', shell, 0, h + 0.411, -0.881, 3.109, 0.158, 1.211, 0.069);
      b.block('enamel', pad, -1.046, h + 0.534, -0.877, 0.602, 0.139, 0.973, 0.064);
      b.block('enamel', paint, 1.12, h + 0.519, -0.871, 0.789, 0.069, 1.144, 0.027);
      b.block('lamp', 0, 0, h + 0.82, -1.399, 2.091, 0.066, 0.044);
    }
  }
  return b.finish();
}

function floor(b: Fabricator) {
  const { armor, edge } = livery(b.shop);
  b.block('deck', rubber, 0, -0.116, 0, width, 0.168, length);
  for (const s of sides) {
    for (let i = 0; i < 20; i++) {
      const z = i - 9.5;
      b.block(
        'deck',
        b.shop.style === 'Pelagos Haven' ? 0xa59782 : 0x505260,
        s * 0.741,
        -0.024,
        z,
        1.467,
        0.048,
        0.991,
      );
      b.block('deck', armor, s * 3.771, -0.024, z, 4.423, 0.048, 0.991);
    }
    b.block('deck', edge, s * 1.516, -0.012, 0, 0.117, 0.027, length);
    b.block('guide', 0, s * 1.516, 0.002, 0, 0.063, 0.004, length);
    b.block('white', 0, s * 1.516, 0.006, 0, 0.021, 0.004, length);
    b.block('deck', silver, 0, 0.004, 3 + s * 0.318, 3.027, 0.007, 0.127);
    for (let i = 0; i < 15; i++) {
      b.block('amber', 0, (i - 7) * 0.177, 0.006, 3 + s * 1.226, 0.114, 0.008, 0.038);
    }
  }
  return b.finish();
}

function rampart(b: Fabricator) {
  const { shell, armor, edge, paint } = livery(b.shop);
  b.block('enamel', shell, 0.197, 1.079, 0, 0.389, 2.158, length);
  b.block('enamel', armor, 0.175, 4.247, 0, 0.346, 1.505, length);
  b.block('glass', 0, 0.119, 2.82, 0, 0.017, 1.361, length);
  b.block('steel', edge, 0.174, 2.149, 0, 0.317, 0.055, length);
  b.block('amber', 0, 0.348, 3.582, 0, 0.029, 0.052, length);
  for (let i = 0; i < 10; i++) {
    const z = (i - 4.5) * 2;
    b.block('steel', graphite, 0.183, 2.87, z, 0.346, 1.501, 0.352, 0.069);
    b.block('enamel', paint, 0.101, 1.131, z, 0.239, 2.132, 1.742, 0.098);
    b.block('steel', rubber, 0.097, 3.978, z, 0.22, 0.513, 1.497, 0.066);
    for (let j = 0; j < 4; j++)
      b.block('steel', silver, 0.009, 3.807 + 0.114 * j, z, 0.073, 0.043, 1.318);
    b.block('amber', 0, 0.004, 1.987, z, 0.056, 0.042, 0.551);
  }
  return b.finish();
}

function bunker(b: Fabricator) {
  const { paint, shell, armor, edge } = livery(b.shop);
  b.block('steel', armor, 0, 4.73, 0, width, 0.36, length, 0.076);
  for (const s of sides) {
    b.block('enamel', shell, 3.803 * s, 4.547, 0, 4.352, 0.083, length, 0.034);
    b.block('steel', edge, 1.759 * s, 4.524, 0, 0.177, 0.045, length);
    b.block('amber', 0, 1.759 * s, 4.504, 0, 0.054, 0.023, length);
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 3.997;
      b.block('enamel', paint, s * 2.995, 4.918, z, 5.902, 0.156, 3.896, 0.071);
      b.block('steel', silver, s * 5.261, 4.978, z, 0.432, 0.042, 3.727);
      b.block('steel', graphite, s * 0.876, 4.548, z, 1.382, 0.077, 1.181, 0.037);
      b.block('lamp', 0, s * 0.876, 4.517, z, 1.206, 0.056, 0.964, 0.024);
    }
  }
  // Raised observation cupola above the hardened shell, a useful exterior landmark.
  b.block('steel', graphite, 0, 5.405, -6.5, 6.446, 0.882, 4.169, 0.174);
  b.block('enamel', shell, 0, 5.637, -6.5, 6.497, 0.311, 4.192, 0.101);
  b.block('enamel', paint, 0, 6.111, -6.5, 5.872, 0.941, 3.669, 0.212);
  b.block('steel', armor, 0, 6.678, -6.5, 6.433, 0.443, 4.158, 0.183);
  for (const s of sides) {
    b.block('amber', 0, 0, 6.032, -6.5 + s * 1.842, 5.272, 0.128, 0.021);
    b.block('amber', 0, s * 2.943, 6.032, -6.5, 0.018, 0.128, 3.031);
    for (let i = 0; i < 8; i++) {
      b.block('steel', graphite, (i - 3.5) * 0.694, 6.152, -6.5 + s * 1.855, 0.072, 0.756, 0.097);
    }
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: '25',
  name: securityName,
  plan,
  variants: securityLayouts,
  parts: ['Checkpoint', 'Watch office', 'Detention', 'Barracks', 'Armory', 'Barricade'],
  views: { Checkpoint: [-2, 1.8, 8], Barracks: [-2, 1, 7], Detention: [-2, 1, 7] },
  models(shop) {
    const b = new Fabricator(shop);
    return {
      Checkpoint: gate(b),
      'Blast shield': shield(b),
      Surveillance: surveillance(b),
      'Camera indicator': indicator(b),
      'Watch office': alcove(b, 'Watch office'),
      Detention: alcove(b, 'Detention'),
      Barracks: alcove(b, 'Barracks'),
      Armory: alcove(b, 'Armory'),
      Barricade: barricade(b),
      Rampart: rampart(b),
      Bunker: bunker(b),
      Deck: floor(b),
    };
  },
};
