import { CylinderGeometry, LatheGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { layouts, plan, watchWidth } from '@/engine/stations/kits/command';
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
  switch (shop.style) {
    case 'Pelagos Haven':
      return { shell: 0xfff0d7, band: 0x148484, metal: 0xc6894a, tile: 0xa8a496, seat: 0x197e7e };
    case 'Port Helios':
      return { shell: 0xf0d7bd, band: shop.trim, metal: silver, tile: 0x665654, seat: 0x61362c };
    case 'Solara Orbital':
      return { shell: 0xd9cbb8, band: shop.trim, metal: 0xecac56, tile: 0x424456, seat: 0xa44125 };
    default:
      return { shell: ivory, band: shop.trim, metal: brass, tile: 0x555660, seat: 0xd06c30 };
  }
}

function deck(b: Fabricator) {
  const { shell, band, metal, tile } = palette(b.shop);
  b.block('steel', rubber, 0, -0.199, 0, watchWidth, 0.32, 16);
  b.block('enamel', shell, 0, -0.494, 0, 14.4, 0.51, 15.99, 0.179);
  b.block('enamel', band, 0, -0.809, 0, 13.79, 0.215, 15.61, 0.083);
  // Flared underside of the raised watch room.
  b.add(new CylinderGeometry(6.76, 3.98, 1.19, 32), 'enamel', shell, 0, -1.45, 0);
  b.rod('steel', metal, 0, -2.059, 0, 4.24, 0.148);
  b.rod('steel', graphite, 0, -2.65, 0, 3.82, 1.16);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    b.rod('enamel', band, 3.81 * Math.cos(a), -2.67, 3.81 * Math.sin(a), 0.128, 1.1);
  }
  for (const s of sides) {
    b.block('deck', silver, s * 1.72, -0.024, 0, 0.187, 0.047, 16);
    b.block('deck', rubber, s * 1.72, 0, 0, 0.144, 0.006, 16);
    b.block('guide', 0, s * 1.72, 0.004, 0, 0.062, 0.004, 16);
    b.block('white', 0, s * 1.72, 0.007, 0, 0.021, 0.003, 16);
    b.block('amber', 0, s * 7.195, -0.468, 0, 0.018, 0.062, 15.44);
    for (let i = 0; i < 16; i++) {
      const z = i - 7.5;
      for (const [x, w] of [
        [0.815, 1.62],
        [2.65, 1.65],
        [4.32, 1.66],
        [6.073, 1.82],
      ] as const) {
        b.block('deck', tile, s * x, -0.025, z, w, 0.049, 0.991);
      }
      b.block('deck', metal, s * 1.519, 0.0006, z, 0.039, 0.003, 0.144);
      b.block('deck', rubber, s * 5.156, 0.0006, z, 0.246, 0.003, 0.907);
      for (let j = 0; j < 7; j++)
        b.block('deck', graphite, s * 5.156, 0.002, z + j * 0.122 - 0.366, 0.242, 0.002, 0.064);
    }
  }
  return b.finish();
}

function panorama(b: Fabricator) {
  const { shell, band, metal } = palette(b.shop);
  for (const s of sides) {
    // Sloping window band and brass rail overlooking the apron.
    b.block('glass', 0, 7.18 * s, 2.38, 0, 0.034, 3.46, 15.93, 0, 0, -s * 0.241);
    b.block('steel', rubber, 6.808 * s, 0.38, 0, 0.36, 0.76, 15.94);
    b.block('enamel', band, 6.78 * s, 0.418, 0, 0.38, 0.453, 15.93, 0.041);
    b.block('steel', metal, 6.809 * s, 0.762, 0, 0.442, 0.07, 15.84);
    b.rod('steel', metal, s * 6.608, 1.087, 0, 0.042, 15.94, halfTurn);
    b.block('enamel', shell, 7.47 * s, 4.008, 0, 0.506, 0.29, 15.94, 0.035);
    b.block('amber', 0, 7.25 * s, 3.863, 0, 0.038, 0.057, 15.87);
    for (let i = 0; i <= 8; i++) {
      const z = 1.95 * (i - 4);
      b.block('steel', graphite, 7.19 * s, 2.37, z, 0.196, 3.523, 0.115, 0, 0, -s * 0.241);
      b.block('steel', metal, 7.079 * s, 2.37, z, 0.038, 3.45, 0.048, 0, 0, -s * 0.241);
      b.block('steel', graphite, s * 6.608, 0.872, z, 0.049, 0.42, 0.045);
      b.block('lamp', 0, s * 6.582, 0.365, z, 0.032, 0.066, 0.288);
      if (i % 2 === 0) {
        b.block('enamel', shell, 7.39 * s, 2.378, z, 0.354, 3.654, 0.216, 0.047, 0, -s * 0.241);
        b.block('enamel', band, 7.576 * s, 2.378, z, 0.034, 3.336, 0.146, 0, 0, -s * 0.241);
      }
    }
  }
  b.block('steel', brass, 0, 3.26, 0, 4.116, 0.848, 0.236, 0.057);
  b.block('enamel', band, 0, 3.26, 0, 4.044, 0.788, 0.251, 0.046);
  for (const s of sides) b.rod('steel', graphite, s * 1.718, 3.943, 0, 0.058, 0.64);
  return b.finish();
}

function crown(b: Fabricator) {
  const { shell, band, metal } = palette(b.shop);
  b.block('enamel', shell, 0, 0.193, 0, 15.92, 0.65, 15.972, 0.27);
  b.block('enamel', band, 0, 0.503, 0, 14.918, 0.21, 15.01, 0.094);
  b.block('steel', graphite, 0, -0.123, 0, 14.489, 0.098, 15.75, 0.044);
  for (const s of sides) {
    b.block('enamel', band, s * 7.928, 0.185, 0, 0.076, 0.184, 15.52);
    b.block('amber', 0, s * 7.969, 0.184, 0, 0.012, 0.046, 15.39);
    // Slotted rooftop heat exchangers connect to the mast conduits.
    b.block('steel', rubber, -s * 3.93, 0.632, s * 4.74, 3.54, 0.09, 3.84, 0.041);
    for (let i = 0; i < 9; i++) {
      const z = s * (3.125 + i * 0.4);
      b.block('enamel', shell, -s * 3.93, 0.756, z, 3.31, 0.18, 0.261, 0.058);
      b.block('steel', metal, -s * 3.93, 0.849, z, 3.12, 0.018, 0.048);
    }
    for (const t of sides) {
      b.rod('steel', metal, s * 4.816 + t * 0.204, 0.689, s * 2.17, 0.071, 4.36, halfTurn);
      b.rod('steel', metal, s * 2.412, 0.689, t * 0.204, 0.071, 4.82, 0, halfTurn);
    }
    for (let i = 0; i < 4; i++) {
      b.block('steel', silver, s * 4.816, 0.777, s * (0.63 + i * 0.7), 0.65, 0.054, 0.084);
      b.block('steel', silver, s * (1.73 + i * 0.78), 0.777, 0, 0.084, 0.054, 0.65);
    }
    b.block('steel', metal, s * 6.31, -0.173, 0, 0.096, 0.041, 15.61);
    b.block('lamp', 0, s * 6.12, -0.189, 0, 0.143, 0.029, 15.44);
    for (let i = 0; i < 8; i++) {
      b.block('enamel', shell, s * 6.62, 0.625, i * 1.762 - 6.167, 1.185, 0.144, 1.739, 0.066);
      b.block('vent', 0, s * 6.62, 0.7, i * 1.762 - 6.167, 0.932, 0.028, 1.44);
    }
    for (const t of sides) {
      const x = s * 3.58,
        z = t * 4.235;
      b.rod('enamel', band, x, -0.169, z, 2.214, 0.073);
      b.rod('steel', metal, x, -0.212, z, 1.955, 0.026);
      b.rod('steel', rubber, x, -0.233, z, 1.847, 0.027);
      b.rod('lamp', 0, x, -0.252, z, 1.684, 0.015);
      b.rod('enamel', shell, x, -0.266, z, 1.535, 0.023);
    }
  }
  for (const z of [-5.62, 0, 5.62]) {
    b.block('steel', metal, 0, -0.2, z, 2.404, 0.06, 1.017, 0.028);
    b.block('lamp', 0, 0, -0.237, z, 2.168, 0.021, 0.817);
  }
  return b.finish();
}

function array(b: Fabricator, relay: boolean) {
  const { shell, band, metal } = palette(b.shop);
  for (const x of relay ? [-3.9, 3.9] : [0]) {
    b.add(new CylinderGeometry(1.47, 2.054, 0.763, 24), 'enamel', shell, x, 0.354, 0);
    b.rod('steel', metal, x, 0.747, 0, 1.546, 0.122);
    b.rod('enamel', band, x, 1.063, 0, 1.208, 0.629);
    b.rod('amber', 0, x, 1.307, 0, 1.217, 0.064);
    b.rod('steel', graphite, x, 1.513, 0, 0.922, 0.423);
  }
  // Opposite corners carry a tall sector aerial and a short relay cluster.
  for (const s of sides) {
    const x = 4.82 * s,
      z = 4.618 * s;
    b.block('enamel', shell, x, 0.373, z, 2.179, 0.783, 2.968, 0.194);
    b.block('steel', graphite, x, 0.841, z, 1.933, 0.226, 2.614, 0.064);
    b.add(new CylinderGeometry(0.39, 0.743, 2.544, 12), 'enamel', band, x, 2.117, z);
    b.rod('steel', metal, x, 3.42, z, 0.588, 0.195);
    b.rod('steel', graphite, x, 4.965, z, 0.137, 3.136);
    for (let i = 0; i < 5; i++) {
      b.rod('steel', silver, x, 3.86 + i * 0.474, z, 0.946 - i * 0.111, 0.076);
      b.rod('amber', 0, x, 3.905 + i * 0.474, z, 0.884 - i * 0.111, 0.033);
    }
    b.rod('steel', metal, x, 7.237, z, 0.062, 1.615);
    b.rod('amber', 0, x, 8.118, z, 0.101, 0.171);
    for (const t of sides) {
      b.rod('steel', metal, x + t * 0.69, 2.08, z + t * 0.9, 0.066, 2.424);
      b.rod('enamel', shell, x + t * 0.69, 3.411, z + t * 0.9, 0.12, 0.87);
      b.rod('guide', 0, x + t * 0.69, 3.879, z + t * 0.9, 0.104, 0.074);
    }
  }
  return b.finish();
}

// Revolve a shallow parabolic reflector and raise the whole yoke on a telescopic shaft.
function radar(b: Fabricator) {
  const { shell, band, metal } = palette(b.shop);
  b.rod('steel', silver, 0, -0.393, 0, 0.648, 2.423);
  b.rod('enamel', band, 0, 0.614, 0, 1.114, 0.362);
  b.rod('steel', metal, 0, 0.806, 0, 1.151, 0.114);
  for (const s of sides)
    b.block('enamel', shell, s * 0.792, 1.611, -0.77, 0.338, 2.32, 0.391, 0.089, -0.457);
  const tilt = 0.92;
  const surface = Array.from({ length: 15 }, (_, i) => new Vector2(i * 0.174, 0.0044 * i * i));
  b.add(new LatheGeometry(surface, 48).rotateX(tilt), 'enamel', shell, 0, 2.365, 0);
  const back = surface.map((p) => new Vector2(p.x, p.y - 0.123)).reverse();
  b.add(new LatheGeometry(back, 48).rotateX(tilt), 'enamel', band, 0, 2.365, 0);
  function pivot(y: number) {
    return new Vector3(0, 2.365 + y * Math.cos(tilt), y * Math.sin(tilt));
  }
  for (const [r, y, t] of [
    [2.436, 0.798, 0.094],
    [1.995, 0.58, 0.024],
    [0.85, 0.108, 0.02],
  ] as const) {
    const at = pivot(y);
    b.add(
      new TorusGeometry(r, t, 6, 48).rotateX(halfTurn + tilt),
      'steel',
      metal,
      at.x,
      at.y,
      at.z,
    );
  }
  for (const s of sides) {
    const target = new Vector3(s * 2.174, 0.722, 0)
      .applyAxisAngle(new Vector3(1, 0, 0), tilt)
      .add(new Vector3(0, 2.365, 0));
    const source = pivot(2.07);
    const dir = target.clone().sub(source);
    const mid = source.lerp(target, 0.5);
    b.add(
      new CylinderGeometry(0.039, 0.039, dir.length(), 8).rotateX(halfTurn).lookAt(dir),
      'steel',
      graphite,
      mid.x,
      mid.y,
      mid.z,
    );
  }
  const hub = pivot(2.072);
  b.rod('steel', metal, hub.x, hub.y, hub.z, 0.214, 0.513, tilt);
  const lens = pivot(2.349);
  b.rod('guide', 0, lens.x, lens.y, lens.z, 0.135, 0.067, tilt);
  return b.finish();
}

function consoleModel(b: Fabricator) {
  const { shell, band, metal } = palette(b.shop);
  b.block('steel', graphite, 0, 0.098, 0, 3.226, 0.196, 1.138, 0.061);
  b.block('enamel', shell, 0, 0.466, -0.133, 3.124, 0.76, 0.894, 0.133);
  b.block('enamel', band, 0, 0.478, 0.309, 2.638, 0.458, 0.052, 0.025);
  b.block('amber', 0, 0, 0.188, 0.546, 2.84, 0.041, 0.093);
  b.block('steel', metal, 0, 0.825, 0, 3.275, 0.076, 1.185, 0.033);
  b.block('enamel', band, 0, 0.923, 0, 3.31, 0.158, 1.207, 0.069);
  b.block('steel', graphite, 0, 1.322, -0.403, 3.278, 0.739, 0.256, 0.07);
  b.block('enamel', band, 0, 1.525, -0.277, 1.648, 0.33, 0.017);
  for (const s of sides) {
    const x = s * 1.182;
    b.block('steel', metal, x, 1.34, -0.262, 0.773, 0.577, 0.03);
    b.block('steel', 0x082533, x, 1.34, -0.244, 0.718, 0.534, 0.018);
    // Radar reticle with target blips on the two wing screens.
    for (const r of [0.081, 0.149, 0.22])
      b.add(new TorusGeometry(r, 0.004, 3, 28), 'guide', 0, x, 1.34, -0.229);
    b.block('guide', 0, x, 1.34, -0.228, 0.008, 0.481, 0.005);
    b.block('guide', 0, x, 1.34, -0.228, 0.601, 0.008, 0.005);
    b.block('amber', 0, x + 0.076 * s, 1.25, -0.224, 0.066, 0.059, 0.009);
    b.block('lamp', 0, x - 0.107 * s, 1.403, -0.224, 0.026, 0.026, 0.009);
    b.block('steel', rubber, s * 0.854, 1.006, 0.151, 1.279, 0.024, 0.598);
    for (let i = 0; i < 8; i++) {
      const tx = s * (0.316 + i * 0.156);
      b.block('steel', silver, tx, 1.027, 0.192, 0.061, 0.034, 0.336);
      b.block(i % 3 === 0 ? 'guide' : 'amber', 0, tx, 1.045, 0.381, 0.097, 0.012, 0.033);
      b.block('enamel', shell, tx, 1.067, 0.142 + (i % 3) * 0.07, 0.106, 0.066, 0.084);
    }
    b.block('enamel', shell, s * 1.575, 1.012, 0.133, 0.107, 0.079, 0.657, 0.026);
    b.block('steel', metal, s * 1.126, 0.467, 0.366, 0.036, 0.387, 0.01);
    b.block('lamp', 0, s * 1.282, 0.45, 0.352, 0.124, 0.036, 0.035);
  }
  for (let i = 0; i < 25; i++) {
    const height = 0.064 + 0.219 * (0.5 + 0.5 * Math.cos(i * 1.21));
    b.block(
      i % 4 === 0 ? 'lamp' : 'amber',
      0,
      (i - 12) * 0.053,
      1.046 + height * 0.5,
      -0.257,
      0.033,
      height,
      0.017,
    );
  }
  return b.finish();
}

function plotter(b: Fabricator) {
  const { shell, band, metal } = palette(b.shop);
  b.rod('steel', graphite, 0, 0.062, 0, 1.069, 0.124);
  b.rod('amber', 0, 0, 0.147, 0, 0.971, 0.072);
  b.add(new CylinderGeometry(0.644, 0.944, 0.354, 30), 'enamel', band, 0, 0.327, 0);
  b.add(new CylinderGeometry(1.195, 0.657, 0.268, 30), 'enamel', shell, 0, 0.62, 0);
  b.rod('steel', metal, 0, 0.77, 0, 1.214, 0.072);
  b.rod('enamel', band, 0, 0.844, 0, 1.181, 0.119);
  b.rod('steel', rubber, 0, 0.913, 0, 1.112, 0.055);
  b.rod('steel', 0x122334, 0, 0.946, 0, 0.971, 0.019);
  b.ring('amber', 0, 0, 0.941, 0, 1.002, 0.016);
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    b.rod(
      i % 4 === 0 ? 'lamp' : 'guide',
      0,
      Math.cos(a) * 1.065,
      0.954,
      Math.sin(a) * 1.065,
      0.019,
      0.016,
    );
  }
  return b.finish();
}

function tracks(b: Fabricator) {
  // A projection of the approach plane and two inclined transfer tracks.
  for (const s of sides) {
    const ring = new TorusGeometry(0.817, 0.009, 3, 56).rotateX(halfTurn + s * 0.62).rotateZ(0.412);
    b.add(ring, s === 1 ? 'amber' : 'guide', 0, 0, 0.53, 0);
    b.rod('lamp', 0, s * 0.542, 0.754, 0, 0.052, 0.055);
    b.rod('guide', 0, s * 0.401, 0.661, 0.495, 0.04, 0.05);
  }
  b.ring('guide', 0, 0, 0.53, 0, 0.99, 0.012);
  b.rod('amber', 0, 0, 0.53, 0, 0.173, 0.064);
  b.rod('lamp', 0, 0, 0.53, 0, 0.068, 0.206);
  return b.finish();
}

function chair(b: Fabricator) {
  const { shell, seat, metal } = palette(b.shop);
  b.rod('steel', graphite, 0, 0.042, 0, 0.477, 0.084);
  b.rod('steel', metal, 0, 0.18, 0, 0.156, 0.284);
  b.block('enamel', shell, 0, 0.333, 0, 0.951, 0.166, 0.916, 0.066);
  b.block('matte', seat, 0, 0.409, 0, 0.849, 0.142, 0.872, 0.061);
  b.block('enamel', shell, 0, 0.672, 0.416, 0.957, 0.683, 0.139, 0.064);
  b.block('matte', seat, 0, 0.709, 0.344, 0.858, 0.541, 0.102, 0.049);
  return b.finish();
}

export const kit: KitSpec = {
  id: '17',
  name: 'Command & Operations',
  plan,
  variants: layouts,
  parts: ['Watch deck', 'Panorama', 'Console', 'Plotter', 'Array', 'Radar'],
  views: {
    'Watch deck': [4, 6, 6],
    Panorama: [2, 4, 8],
    Console: [-3, 3, 8],
    Plotter: [3, 5, 7],
    Array: [6, 5, 4],
    Radar: [-4, 2, 8],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    return {
      'Watch deck': deck(b),
      Panorama: panorama(b),
      Crown: crown(b),
      Array: array(b, p.pieces.filter((piece) => piece.model === 'Radar').length === 2),
      Radar: radar(b),
      Console: consoleModel(b),
      Plotter: plotter(b),
      Tracks: tracks(b),
      Chair: chair(b),
    };
  },
};
