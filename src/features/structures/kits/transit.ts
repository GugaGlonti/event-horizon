import { Group } from 'three';
import {
  cabinSide,
  carDepth,
  carWidth,
  plan,
  platformDepth,
  variants,
  walkwayLength,
  walkwayWidth,
} from '@/engine/stations/kits/transit';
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

function palette(shop: Shop) {
  const haven = shop.style === 'Pelagos Haven';
  const solara = shop.style === 'Solara Orbital';
  const port = shop.style === 'Port Helios';
  return {
    shell: haven ? 0xffead5 : solara ? 0xead8c7 : ivory,
    line: haven ? 0x287f78 : shop.trim,
    piping: port ? silver : brass,
    seat: haven ? 0x659877 : port ? 0x663428 : solara ? 0xa64a24 : 0xd0682b,
    deck: haven ? 0xb5ab9a : solara ? 0x434658 : 0x51555a,
    dash: port ? 0xffc054 : haven ? 0xc28554 : solara ? brass : 0xed8330,
  };
}

// Both terminals share this platform in opposing orientations. The track is at -Z.
function platform(b: Fabricator) {
  const { deck, piping, dash } = palette(b.shop);
  b.block('steel', graphite, 0, -0.191, 0, 12, 0.31, platformDepth);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 6; j++)
      b.block('deck', deck, (j - 2.5) * 2, -0.019, i - 3.5, 1.987, 0.038, 0.99);
  }
  for (const s of sides) {
    b.block('steel', rubber, s * 1.72, 0.002, 0, 0.128, 0.004, platformDepth);
    b.block('guide', 0, s * 1.72, 0.005, 0, 0.062, 0.004, platformDepth);
    b.block('white', 0, s * 1.72, 0.008, 0, 0.021, 0.003, platformDepth);
    for (const x of [3.8, 5.61]) b.block('steel', piping, x * s, 0.004, 0, 0.031, 0.009, 8);
  }
  b.block('steel', rubber, 0, 0.004, -3.775, 4.9, 0.01, 0.356);
  b.block('amber', 0, 0, 0.011, -3.922, 4.74, 0.009, 0.024);
  for (let i = -10; i <= 10; i++)
    b.block('steel', dash, i * 0.216, 0.012, -3.754, 0.119, 0.012, 0.193);
  return b.finish();
}

function station(b: Fabricator) {
  const { shell, line, piping, seat, dash } = palette(b.shop);
  // Suspended destination board and rounded enamel collar.
  b.block('enamel', line, 0, 4.26, -3.788, 4.77, 1.004, 0.397, 0.131);
  b.block('steel', piping, 0, 4.254, -3.683, 4.58, 0.902, 0.186, 0.06);
  b.block('lamp', 0, 0, 3.762, -3.741, 3.534, 0.038, 0.143);
  for (const s of sides) {
    b.rod('steel', piping, s * 1.731, 4.995, -3.84, 0.041, 0.556);
    const x = s * 4.25;
    b.block('enamel', shell, x, 2.7, -3.924, 3.5, 5.4, 0.15);
    b.block('enamel', line, x, 1.645, -3.83, 2.93, 2.696, 0.084, 0.035);
    b.block('steel', graphite, x, 0.397, -3.791, 3.39, 0.766, 0.046);
    b.block('amber', 0, x, 0.119, -3.758, 2.541, 0.037, 0.023);
    for (let i = -7; i <= 7; i++) {
      b.block('steel', piping, x + i * 0.163, 1.497, -3.773, 0.021, 1.278, 0.036);
    }
    for (const y of [3.426, 3.567, 3.708])
      b.block('steel', line, x, y, -3.838, 2.357, 0.066, 0.047);

    // High panoramic windows with a brass kickplate and strip light.
    b.block('glass', 0, 5.928 * s, 2.655, 0, 0.048, 5.242, 8);
    b.block('enamel', line, 5.889 * s, 0.276, 0, 0.198, 0.552, 8);
    b.block('steel', piping, 5.862 * s, 0.59, 0, 0.167, 0.08, 8);
    for (let j = -4; j <= 4; j++) {
      const pillar = j % 2 === 0;
      const z = 0.964 * j;
      b.block(
        pillar ? 'enamel' : 'steel',
        pillar ? shell : graphite,
        5.839 * s,
        2.671,
        z,
        pillar ? 0.298 : 0.114,
        5.342,
        pillar ? 0.211 : 0.075,
      );
      if (pillar) b.block('lamp', 0, 5.681 * s, 2.752, z, 0.023, 3.82, 0.042);
    }
  }
  b.arch('enamel', shell, 5.529, 4.963, 0.964, 0.257, -3.727, 0.226, 0.016);
  b.arch('steel', piping, 5.042, 4.72, 0.724, 0.089, -3.738, 0.226, 0.01);
  b.arch('amber', 0, 4.949, 4.672, 0.681, 0.021, -3.738, 0.262, 0);
  // Three-place waiting bench. Its centre cushion is reservable.
  b.block('steel', piping, -5.117, 0.18, 0, 0.73, 0.331, 3.012, 0.045);
  b.block('enamel', line, -5.064, 0.316, 0, 0.913, 0.151, 3.253, 0.034);
  for (const z of [-1.025, 0, 1.025]) {
    b.block('matte', seat, -5.096, 0.414, z, 0.916, 0.116, 0.982, 0.053);
    b.block('matte', line, -5.51, 0.716, z, 0.132, 0.74, 0.98, 0.061, 0, 0.1);
  }
  for (const z of [-1.553, 1.553]) {
    b.block('enamel', shell, -5.116, 0.435, z, 0.92, 0.4, 0.132, 0.065);
    b.block('lamp', 0, -4.653, 0.428, z, 0.018, 0.193, 0.054);
  }
  // Map plinth with an inset route diagram below the interactive plaque.
  b.block('enamel', shell, 2.32, 0.875, 0.433, 1.16, 1.75, 0.496, 0.13);
  b.block('steel', line, 2.32, 1.116, 0.61, 1.061, 1.052, 0.152, 0.067);
  b.block('guide', 0, 2.32, 1.021, 0.69, 0.767, 0.023, 0.011);
  for (const s of sides) {
    b.rod('steel', piping, 2.32 + s * 0.355, 1.021, 0.697, 0.082, 0.021, halfTurn);
    b.rod('lamp', 0, 2.32 + s * 0.355, 1.021, 0.715, 0.051, 0.023, halfTurn);
  }
  b.block('steel', dash, 2.32, 0.195, 0.433, 1.175, 0.105, 0.502, 0.041);
  b.rod('access', 0, 2.32, 0.734, 0.695, 0.075, 0.034, halfTurn);
  return b.finish();
}

function concourse(b: Fabricator) {
  const { shell, line, piping } = palette(b.shop);
  b.block('glass', 0, 0, 5.418, 0, 12, 0.04, 8);
  for (const s of sides) {
    b.block('enamel', shell, s * 5.2, 5.336, 0, 1.6, 0.295, 8);
    b.block('enamel', line, s * 2.08, 5.351, 0, 0.81, 0.286, 8);
    for (const z of [-3, -1, 1, 3]) {
      b.block('steel', piping, s * 2.08, 5.165, z, 0.633, 0.096, 1.638, 0.044);
      b.block('lamp', 0, s * 2.08, 5.116, z, 0.523, 0.023, 1.523);
    }
  }
  for (const z of [-3.88, -1.96, 0, 1.96, 3.88]) {
    b.arch('enamel', shell, 11.945, 5.542, 0.782, 0.307, z, 0.219, 0, 4.395);
    b.arch('steel', piping, 11.336, 5.238, 0.48, 0.085, z, 0.171, 0, 4.395);
    b.arch('amber', 0, 11.196, 5.166, 0.404, 0.035, z, 0.164, 0, 4.395);
  }
  return b.finish();
}

function walkway(b: Fabricator) {
  const { line, piping } = palette(b.shop);
  const d = walkwayLength;
  b.block('steel', rubber, 0, 0.005, 0, walkwayWidth, 0.01, d);
  for (let i = -10; i <= 10; i++)
    b.block('steel', graphite, 0, 0.012, i * 0.145, walkwayWidth, 0.007, 0.13);
  for (const s of sides) {
    const x = s * 1.35;
    b.block('steel', piping, 0, 0.016, s * 1.561, 2.61, 0.004, 0.073);
    b.block('enamel', line, x, 0.136, 0, 0.193, 0.272, d, 0.053);
    b.block('glass', 0, x, 0.592, 0, 0.052, 0.658, d - 0.13);
    b.block('guide', 0, x, 0.28, 0, 0.116, 0.023, d - 0.1);
    b.block('steel', piping, x, 0.878, 0, 0.123, 0.062, d - 0.14);
    b.block('steel', rubber, x, 0.926, 0, 0.138, 0.064, d, 0.029);
    for (const z of [-1.509, 1.509]) {
      b.block('enamel', line, x, 0.544, z, 0.168, 0.835, 0.18, 0.071);
      b.block('amber', 0, x, 0.744, z, 0.174, 0.059, 0.188);
    }
  }
  return b.finish();
}

function tram(b: Fabricator) {
  const { deck, line, piping } = palette(b.shop);
  b.block('enamel', line, 0, -0.176, 0, carWidth, 0.257, carDepth - 0.014, 0.063);
  b.block('deck', deck, 0, -0.026, 0, carWidth - 0.031, 0.052, carDepth - 0.022);
  for (const s of sides) {
    b.block('steel', rubber, s * 0.967, 0.003, 0, 0.122, 0.009, carDepth - 0.03);
    b.block('guide', 0, s * 0.967, 0.009, 0, 0.061, 0.006, carDepth - 0.03);
    b.block('steel', piping, 0, 0.003, s * 2.922, 3.478, 0.006, 0.099);
    b.block('amber', 0, 0, 0.007, s * 2.922, 2.244, 0.006, 0.047);
    b.block('steel', rubber, s * 1.44, -0.414, 0, 0.77, 0.312, 5.05, 0.11);
    for (const z of [-1.933, 1.933]) {
      b.rod('steel', graphite, s * 1.436, -0.411, z, 0.233, 0.94, 0, halfTurn);
      b.rod('steel', piping, s * 1.919, -0.411, z, 0.15, 0.046, 0, halfTurn);
    }
  }
  return b.finish();
}

// One side shell including the panoramic window rail and integrated banquette.
function carriage(b: Fabricator) {
  const { line, shell, piping, seat, dash } = palette(b.shop);
  b.block('enamel', line, 0, 0.565, 0, 0.281, 1.176, 5.964, 0.093);
  b.block('enamel', shell, 0, 2.546, 0, 0.28, 0.67, 5.968, 0.076);
  b.block('glass', 0, 0.038, 1.62, 0, 0.063, 1.33, 5.926);
  for (const z of [-2.888, -1.444, 0, 1.444, 2.888]) {
    b.block('enamel', shell, 0, 1.527, z, 0.28, 2.951, 0.14, 0.037);
    b.block('steel', piping, -0.143, 1.63, z, 0.025, 1.28, 0.059);
  }
  for (const y of [0.544, 0.846, 2.315]) b.block('steel', dash, 0, y, 0, 0.291, 0.051, 5.881);
  b.block('steel', piping, -0.178, 1.064, 0, 0.122, 0.073, 5.781);
  b.block('enamel', shell, -0.374, 0.287, 0, 0.613, 0.223, 4.28, 0.083);
  for (let i = -2; i <= 2; i++) {
    b.block('matte', seat, -0.389, 0.467, i * 0.829, 0.635, 0.151, 0.805, 0.068);
    b.block('matte', line, -0.154, 0.756, i * 0.829, 0.142, 0.685, 0.806, 0.051, 0, -0.093);
  }
  for (const s of sides) {
    const z = s * 2.239;
    b.rod('steel', piping, -0.545, 1.437, z, 0.033, 2.874);
    for (const y of [0.134, 2.551]) b.rod('enamel', line, -0.545, y, z, 0.063, 0.198);
    b.block('enamel', shell, -0.364, 0.674, z, 0.632, 1.282, 0.12, 0.04);
    b.block('lamp', 0, -0.684, 0.272, z, 0.027, 0.093, 0.092);
    b.block('amber', 0, -0.42, 0.099, z, 0.336, 0.037, 0.138);
  }
  b.block('lamp', 0, -0.139, 2.354, 0, 0.046, 0.069, 5.36);
  return b.finish();
}

function carRoof(b: Fabricator) {
  const { shell, line, piping } = palette(b.shop);
  b.block('enamel', shell, 0, 3.022, 0, 4.78, 0.372, 5.984, 0.161);
  for (const s of sides) {
    b.block('enamel', line, s * 1.052, 2.815, 0, 0.303, 0.155, 5.576, 0.055);
    b.block('lamp', 0, s * 1.052, 2.729, 0, 0.217, 0.022, 5.324);
    b.block('steel', piping, s * 1.911, 3.191, 0, 0.227, 0.093, 5.365, 0.037);
    b.block('enamel', line, 0, 3.022, s * 2.96, 2.268, 0.275, 0.093, 0.04);
    for (let i = -3; i <= 3; i++)
      b.block('amber', 0, 0.179 * i, 3.029, s * 3.009, 0.095, 0.117, 0.012);
    const end = s * 2.824;
    b.arch('enamel', shell, 4.644, 3.076, 0.655, 0.282, end, 0.258, 0.009);
    b.arch('steel', line, 4.092, 2.804, 0.383, 0.114, end, 0.261, 0.008);
    b.arch('amber', 0, 3.882, 2.695, 0.277, 0.033, end, 0.276, 0);
  }
  b.block('steel', graphite, 0, 3.243, 0, 2.615, 0.229, 3.98, 0.1);
  for (let i = -8; i <= 8; i++) b.block('steel', piping, 0, 3.36, 0.196 * i, 2.13, 0.027, 0.069);
  return b.finish();
}

function tunnel(b: Fabricator, d: number) {
  const { shell, line, piping } = palette(b.shop);
  const ribs = Math.round((d - carDepth * 2) / 2) + 1;
  const enclosed = b.shop.style === 'Port Helios';
  const orbital = b.shop.style === 'Solara Orbital';
  b.block('glass', 0, 0, 4.536, 0, 6.65, 0.066, d);
  for (const s of sides) {
    b.block('glass', 0, s * 3.298, 1.989, 0, 0.068, 4.933, d);
    b.block('enamel', line, s * 3.31, 0.077, 0, 0.174, 1.486, d);
    b.block('amber', 0, s * 3.219, 0.584, 0, 0.053, 0.08, d);
    b.block('enamel', shell, s * 2.465, 4.442, 0, 1.82, 0.201, d);
    b.block('steel', piping, s * 1.565, 4.33, 0, 0.125, 0.076, d);
    b.block('lamp', 0, s * 1.558, 4.29, 0, 0.069, 0.021, d);
    if (orbital)
      for (let i = -1; i <= 1; i++)
        b.rod('steel', piping, s * 2.04, 4.566, (i * d) / 3, 0.071, d / 3 - 0.01, halfTurn);
  }
  for (let i = 0; i < ribs; i++) {
    const z = (i - (ribs - 1) / 2) * 2;
    b.arch('enamel', i % 2 === 0 ? shell : line, 6.833, 4.589, 0.991, 0.315, z, 0.303, 0, -0.372);
    b.arch('steel', piping, 6.235, 4.3, 0.677, 0.118, z, 0.291, 0, -0.382);
    b.arch('amber', 0, 6.016, 4.193, 0.568, 0.053, z, 0.186, 0, -0.422);
    for (const s of sides) {
      if (i > 0) {
        b.block(
          enclosed ? 'enamel' : 'steel',
          enclosed ? shell : graphite,
          s * 3.33,
          1.901,
          z - 1,
          0.125,
          4.679,
          enclosed ? 1.929 : 0.069,
        );
        if (orbital) b.block('steel', piping, s * 3.196, 1.9, z - 1, 0.381, 0.13, 1.955);
      }
      b.block('guide', 0, s * 2.935, 1.425, z, 0.039, 0.614, 0.184);
    }
  }
  return b.finish();
}

function guideway(b: Fabricator, d: number) {
  const { piping, line } = palette(b.shop);
  b.block('steel', graphite, 0, -0.813, 0, 6.67, 0.262, d);
  for (let i = 0; i < d; i++)
    b.block('steel', rubber, 0, -0.652, i - (d - 1) / 2, 4.842, 0.073, 0.251);
  for (const s of sides) {
    b.block('steel', silver, s * 1.444, -0.634, 0, 0.212, 0.111, d);
    b.block('steel', line, s * 2.771, -0.499, 0, 0.49, 0.286, d);
    b.block('steel', piping, s * 2.771, -0.331, 0, 0.294, 0.047, d);
    b.block('guide', 0, s * 2.771, -0.304, 0, 0.063, 0.011, d);
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: '16',
  name: 'Public Transportation',
  variants,
  plan,
  parts: ['Platform', 'Station', 'Walkway', 'Tram', 'Carriage', 'Tunnel'],
  views: {
    Platform: [2, 7, 5],
    Station: [-3, 3, 7],
    Walkway: [4, 3, 5],
    Tram: [4, 2, 6],
    Carriage: [-5, 2, 3],
    Tunnel: [-4, 4, 8],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    const d = p.length - platformDepth * 2;
    // Use the very same batches for the complete tram in the parts catalogue.
    const chassis = tram(b),
      side = carriage(b),
      roof = carRoof(b);
    const vehicle = new Group();
    vehicle.add(chassis.clone(), roof.clone());
    for (const s of sides) {
      const lining = side.clone();
      lining.rotation.y = s === 1 ? 0 : Math.PI;
      lining.position.x = s * cabinSide;
      vehicle.add(lining);
    }
    return {
      Platform: platform(b),
      Station: station(b),
      Concourse: concourse(b),
      Walkway: walkway(b),
      Tram: vehicle,
      Chassis: chassis,
      Carriage: side,
      'Car roof': roof,
      Tunnel: tunnel(b, d),
      Guideway: guideway(b, d),
    };
  },
};
export { platform as transitPlatform, tram as transitChassis };
