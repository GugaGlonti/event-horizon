import { CylinderGeometry, type Group, Mesh, SphereGeometry, TorusGeometry } from 'three';
import { apothem, chord, halfAngle, layouts, plan, radius } from '@/engine/stations/kits/orbital';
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
    case 'Solara Orbital':
      return {
        white: 0xd9cbb9,
        rail: 0xf9b465,
        band: shop.trim,
        tiles: 0x393e51,
        seat: 0xb4592e,
        solar: 0x384480,
      };
    case 'Port Helios':
      return {
        white: 0xf1d1b4,
        rail: silver,
        band: shop.trim,
        tiles: 0x605655,
        seat: 0x883b20,
        solar: 0x364271,
      };
    case 'Pelagos Haven':
      return {
        white: 0xfff0da,
        rail: 0xbb7d4d,
        band: 0x12868b,
        tiles: 0xb3ad9c,
        seat: 0x147572,
        solar: 0x206a83,
      };
    default:
      return {
        white: ivory,
        rail: brass,
        band: shop.trim,
        tiles: 0x51545e,
        seat: 0xdb6f32,
        solar: 0x293d7c,
      };
  }
}

// Bake the same polar coordinates as the walking hull. Keep the end cuts on their
// radial planes. Rotate vertex normals so curved enamel keeps its continuous glint.
function sweep(group: Group, arc: boolean) {
  if (!arc) return group;
  for (const mesh of group.children) {
    if (!(mesh instanceof Mesh)) continue;
    const pos = mesh.geometry.getAttribute('position'),
      n = mesh.geometry.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const angle = (pos.getZ(i) * halfAngle) / (chord / 2),
        c = Math.cos(angle),
        s = Math.sin(angle);
      const r = radius + pos.getX(i);
      pos.setXYZ(i, r * c - apothem, pos.getY(i), r * s);
      const u = n.getX(i),
        v = n.getZ(i);
      n.setXYZ(i, u * c - v * s, n.getY(i), u * s + v * c);
    }
  }
  return group;
}

function pressureDeck(b: Fabricator, arc: boolean) {
  const { tiles, white, band, rail } = palette(b.shop);
  for (let i = 0; i < chord; i++) {
    const z = i - 9.5;
    b.block('steel', rubber, 0, -0.22, z, 12, 0.357, 1);
    b.block('enamel', white, 0, -0.407, z, 11.8, 0.249, 0.997);
    for (const s of sides) {
      for (const [x, w] of [
        [0.815, 1.62],
        [2.66, 1.664],
        [4.74, 2.46],
      ] as const) {
        b.block('deck', tiles, x * s, -0.025, z, w, 0.049, 0.991);
      }
      b.block('deck', rail, s * 1.72, -0.022, z, 0.183, 0.043, 0.997);
      b.block('deck', rubber, s * 1.72, 0.001, z, 0.125, 0.005, 0.998);
      b.block('guide', 0, s * 1.72, 0.005, z, 0.066, 0.005, 0.998);
      b.block('white', 0, s * 1.72, 0.007, z, 0.024, 0.004, 0.994);
      b.block('deck', rubber, s * 3.51, 0.002, z, 0.13, 0.004, 0.988);
      b.block('deck', rail, s * 3.51, 0.005, z, 0.039, 0.004, 0.722);
      b.block('enamel', band, s * 5.985, -0.247, z, 0.085, 0.234, 0.984);
      if (i % 2 === 0) b.block('lamp', 0, s * 6.033, -0.223, z, 0.019, 0.058, 0.672);
    }
  }
  return sweep(b.finish(), arc);
}

function habitat(b: Fabricator, arc: boolean) {
  const { band, white, rail } = palette(b.shop);
  for (const s of sides) {
    for (let i = 0; i < 10; i++) {
      const z = 2 * i - 9;
      const sealed = Math.abs(z) < 2 && s === -1;
      b.block('steel', graphite, s * 5.821, 0.264, z, 0.36, 0.527, 1.999);
      b.block('enamel', band, s * 5.648, 0.315, z, 0.088, 0.352, 1.967);
      b.block('steel', rail, s * 5.817, 0.537, z, 0.355, 0.043, 1.997);
      b.block('lamp', 0, s * 5.586, 0.173, z, 0.067, 0.053, 0.492);
      b.block(sealed ? 'enamel' : 'glass', white, s * 5.882, 2.435, z, 0.076, 3.913, 2);
      b.block('enamel', white, s * 5.765, 4.441, z, 0.469, 0.641, 2);
      b.block('amber', 0, s * 5.513, 4.187, z, 0.041, 0.045, 1.96);
      b.block('steel', rail, s * 5.627, 1.073, z, 0.053, 0.069, 2);
      // The exterior skin carries service panels between recessed pressure frames.
      if (i % 2 !== 0) {
        b.block('enamel', white, s * 5.97, 3.79, z, 0.094, 0.612, 1.946);
        b.block('enamel', band, s * 6.021, 3.745, z, 0.016, 0.095, 1.86);
      }
    }
    for (let i = 0; i <= 10; i++) {
      const z = (i - 5) * 1.978;
      b.block('steel', graphite, s * 5.847, 2.346, z, 0.267, 3.85, 0.115);
      b.block('steel', rail, s * 5.697, 2.346, z, 0.04, 3.85, 0.042);
      b.block('steel', graphite, s * 5.636, 0.794, z, 0.048, 0.574, 0.057);
    }
  }
  for (const z of [-8, -4, 4, 8]) {
    b.arch('enamel', white, 11.94, 4.845, 1.165, 0.392, z, 0.31, 0);
    b.arch('enamel', band, 11.232, 4.498, 0.808, 0.13, z, 0.322, 0);
    b.arch('amber', 0, 11.122, 4.44, 0.754, 0.033, z, 0.34, 0);
    for (const side of sides) {
      b.block('steel', graphite, side * 5.733, 0.291, z, 0.589, 0.582, 0.427, 0.057);
      b.block('steel', rail, side * 5.73, 0.571, z, 0.601, 0.039, 0.423);
      for (const dz of sides)
        b.block('lamp', 0, side * 5.73, 0.185, z + dz * 0.217, 0.338, 0.062, 0.015);
    }
  }
  // Inner spoke access remains sealed in the laboratory.
  b.rod('steel', rubber, -5.529, 2.122, 0, 1.813, 0.204, 0, halfTurn);
  b.rod('steel', rail, -5.412, 2.122, 0, 1.697, 0.057, 0, halfTurn);
  b.rod('enamel', band, -5.366, 2.122, 0, 1.561, 0.067, 0, halfTurn);
  b.rod('guide', 0, -5.326, 2.122, 0, 0.465, 0.023, 0, halfTurn);
  b.rod('steel', graphite, -5.302, 2.122, 0, 0.413, 0.023, 0, halfTurn);
  b.block('steel', rail, 0, 3.72, -4, 4.104, 0.879, 0.267, 0.037);
  b.block('enamel', band, 0, 3.72, -4, 4, 0.787, 0.284, 0.031);
  for (const s of sides) b.rod('steel', graphite, s * 1.832, 4.386, -4, 0.052, 0.548);
  return sweep(b.finish(), arc);
}

function dome(b: Fabricator, arc: boolean) {
  const { white, band, rail } = palette(b.shop);
  for (let i = 0; i < chord; i++) {
    const z = i - 9.5;
    for (const s of sides) {
      b.block('enamel', white, s * 3.977, 4.802, z, 4.028, 0.393, 0.997);
      b.block('steel', graphite, s * 4.235, 4.633, z, 1.85, 0.137, 0.989);
      b.block('lamp', 0, s * 3.827, 4.552, z, 0.076, 0.033, 0.955);
      b.block('enamel', band, s * 5.996, 4.804, z, 0.071, 0.139, 0.987);
      b.block('steel', rail, s * 5.775, 5.002, z, 0.047, 0.021, 0.994);
      b.block('steel', graphite, s * 4.74, 5.016, z, 1.203, 0.049, 0.933);
      b.block('enamel', band, s * 4.74, 5.049, z, 1.033, 0.048, 0.771);
      b.block('steel', rail, s * 4.73, 5.076, z, 0.861, 0.014, 0.026);
      if (Math.abs(z) > 3) {
        b.block('steel', graphite, s * 2.091, 5.036, z, 0.116, 0.148, 0.997);
        b.block('steel', rail, s * 1.959, 5.032, z, 0.077, 0.131, 0.997);
        if (i % 3 === 0) b.block('enamel', band, s * 2.04, 5.094, z, 0.356, 0.169, 0.108);
      }
    }
    if (Math.abs(z) < 2) continue;
    b.block('enamel', white, 0, 4.802, z, 3.955, 0.393, 0.997);
    if (i % 2 === 0) b.block('lamp', 0, 0, 4.593, z, 1.63, 0.036, 0.34);
  }
  const ceiling = sweep(b.finish(), arc);
  const x = arc ? radius - apothem : 0;
  b.add(new SphereGeometry(3.018, 32, 12, 0, Math.PI * 2, 0, halfTurn), 'glass', 0, x, 4.925, 0);
  b.ring('steel', rail, x, 4.958, 0, 3.03, 0.099);
  b.ring('enamel', band, x, 4.806, 0, 2.323, 0.459);
  b.ring('amber', 0, x, 4.558, 0, 1.934, 0.047);
  b.ring('steel', rail, x, 6.743, 0, 2.419, 0.048);
  for (let i = 0; i < 6; i++)
    b.add(
      new TorusGeometry(3.028, 0.046, 5, 24, Math.PI).rotateY((i * Math.PI) / 6),
      'enamel',
      white,
      x,
      4.92,
      0,
    );
  b.rod('steel', rail, x, 7.911, 0, 0.548, 0.139);
  b.rod('lamp', 0, x, 7.819, 0, 0.424, 0.057);
  ceiling.add(b.finish());
  return ceiling;
}

function spoke(b: Fabricator, arc: boolean) {
  const { white, rail, band } = palette(b.shop);
  const length = arc ? radius - 10 : 11;
  // Radial spokes taper into the eight-sided hub. Leave room for the adjacent sector.
  b.add(
    new CylinderGeometry(arc ? 1.19 : 1.829, 1.91, length, 24).rotateZ(halfTurn),
    'enamel',
    white,
    -length / 2,
    2.1,
    0,
  );
  for (let i = 0; i < 8; i++) {
    const x = ((i + 0.5) * length) / 8;
    const r = 1.957 - ((arc ? 0.72 : 0.081) * x) / length;
    b.rod('enamel', band, -x, 2.1, 0, r, 0.362, 0, halfTurn);
    b.rod('steel', rail, -x + 0.124, 2.1, 0, r + 0.029, 0.058, 0, halfTurn);
    if (i % 2 === 0) b.rod('amber', 0, -x - 0.134, 2.1, 0, r + 0.018, 0.035, 0, halfTurn);
  }
  for (const s of sides) {
    b.block('steel', graphite, -length * 0.33, 2.08, s * 1.739, length * 0.66, 0.424, 0.271, 0.068);
    b.block('amber', 0, -length * 0.33, 2.09, s * 1.883, length * 0.56, 0.045, 0.02);
    // Folded radiator banks under the service trunk.
    for (let i = 0; i < 12; i++) {
      b.block('steel', silver, -0.775 - i * 0.563, 0.889, s * 2.424, 0.484, 0.086, 2.471);
      b.block('enamel', band, -0.775 - i * 0.563, 0.946, s * 2.67, 0.361, 0.031, 1.884);
    }
    b.block('steel', rail, -3.762, 0.882, s * 3.507, 6.788, 0.211, 0.106);
  }
  return b.finish();
}

function collar(b: Fabricator, arc: boolean) {
  const { white, band, rail } = palette(b.shop);
  if (arc) {
    // One eighth of the central hub. Adjacent walls meet along the same radial cuts.
    for (let i = 0; i < 6; i++) {
      const z = ((i - 2.5) * chord) / 6;
      b.block('enamel', white, 3.54 - radius, 2, z, 1.16, 4.1, chord / 6);
      b.block('enamel', band, 3.53 - radius, 4.13, z, 1.294, 0.386, chord / 6);
      b.block('amber', 0, 3.56 - radius, 4.354, z, 1.11, 0.066, chord / 6);
      b.block('steel', rail, 3.52 - radius, 0.021, z, 1.267, 0.257, chord / 6);
    }
    const hub = sweep(b.finish(), true);
    for (const child of hub.children) child.position.set(apothem - 4, -2.1, 0);
    return hub;
  }
  b.rod('steel', graphite, -0.481, 0, 0, 2.271, 1.096, 0, halfTurn);
  b.rod('enamel', white, -0.554, 0, 0, 2.345, 0.619, 0, halfTurn);
  b.rod('steel', rail, -1.052, 0, 0, 2.096, 0.125, 0, halfTurn);
  b.rod('enamel', band, -1.117, 0, 0, 1.876, 0.061, 0, halfTurn);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    b.rod('amber', 0, -1.135, 2.006 * Math.cos(a), 2.006 * Math.sin(a), 0.046, 0.048, 0, halfTurn);
  }
  for (const s of sides) b.block('steel', graphite, -1.161, s * 0.698, 0, 0.067, 1.391, 0.05);
  return b.finish();
}

function wing(b: Fabricator) {
  const { solar, rail, white, band } = palette(b.shop);
  b.rod('steel', graphite, 6.6, 2.6, 0, 0.255, 13.2, 0, halfTurn);
  b.rod('enamel', white, 0.659, 2.6, 0, 0.468, 1.53, 0, halfTurn);
  for (const s of sides) {
    b.block('steel', rail, 7.13, 2.6, s * 4.85, 11.67, 0.091, 8.35);
    for (let i = 0; i < 5; i++) {
      const x = 2.455 + i * 2.34;
      b.rod('enamel', band, x, 2.6, 0, 0.322, 0.265, 0, halfTurn);
      b.block('steel', graphite, x, 2.6, s * 0.541, 0.157, 0.18, 0.692);
      for (let j = 0; j < 4; j++) {
        const z = s * (1.725 + j * 2.08);
        b.block('steel', rubber, x, 2.6, z, 2.305, 0.146, 2.021);
        b.block('enamel', solar, x, 2.6, z, 2.215, 0.174, 1.959);
        b.block('steel', rail, x, 2.6, z, 0.016, 0.184, 1.961);
        for (let l = -2; l <= 2; l++)
          b.block('steel', graphite, x, 2.6, z + l * 0.33, 2.223, 0.191, 0.021);
      }
    }
    b.block('guide', 0, 12.974, 2.6, s * 8.404, 0.086, 0.107, 0.734);
  }
  return b.finish();
}

function platform(b: Fabricator) {
  const { band, white, rail } = palette(b.shop);
  b.block('steel', graphite, 1.551, -0.165, 0, 3.54, 0.254, 4.59);
  b.block('enamel', band, 1.51, -0.323, 0, 3.633, 0.155, 4.618, 0.063);
  for (let i = 0; i < 17; i++)
    b.block('steel', silver, 1.581, -0.03, (i - 8) * 0.262, 3.302, 0.067, 0.196);
  for (const s of sides) {
    b.block('enamel', white, 1.61, 0.111, s * 2.202, 3.312, 0.219, 0.161, 0.044);
    b.rod('steel', rail, 1.61, 1.081, s * 2.202, 0.061, 3.312, 0, halfTurn);
    for (let i = 0; i < 4; i++) b.rod('steel', rail, 0.221 + i, 0.612, s * 2.202, 0.048, 0.973);
    b.block('amber', 0, 1.61, 0.124, s * 2.29, 2.671, 0.044, 0.024);
  }
  b.rod('steel', rail, 3.22, 1.081, 0, 0.061, 4.416, halfTurn);
  b.rod('steel', rail, 3.22, 0.516, 0, 0.04, 4.416, halfTurn);
  return b.finish();
}

function bench(b: Fabricator) {
  const { white, rail, seat, band } = palette(b.shop);
  b.block('steel', graphite, 0, 0.181, 0, 0.837, 0.362, 2.33, 0.038);
  b.block('enamel', white, 0, 0.261, 0, 1, 0.215, 2.527, 0.069);
  b.block('enamel', band, 0.393, 0.625, 0, 0.182, 0.71, 2.516, 0.066);
  b.block('steel', rail, -0.498, 0.266, 0, 0.024, 0.044, 2.315);
  for (let i = -1; i <= 1; i++) {
    b.block('matte', seat, -0.071, 0.41, i * 0.794, 0.787, 0.12, 0.781, 0.058);
    b.block('matte', seat, 0.295, 0.701, i * 0.794, 0.128, 0.449, 0.781, 0.051);
  }
  b.block('amber', 0, -0.416, 0.111, 0, 0.016, 0.055, 2.172);
  return b.finish();
}

function reader(b: Fabricator) {
  const { white, band, rail } = palette(b.shop);
  b.block('steel', graphite, 0, 0.092, 0, 0.665, 0.184, 0.612, 0.048);
  b.block('enamel', white, 0, 0.746, 0, 0.542, 1.232, 0.451, 0.084);
  b.block('enamel', band, 0, 0.982, 0.233, 0.49, 0.622, 0.071, 0.032);
  b.block('steel', rail, 0, 1.072, 0.272, 0.389, 0.297, 0.017);
  b.block('steel', rubber, 0, 1.072, 0.284, 0.352, 0.26, 0.012);
  for (let i = 0; i < 4; i++)
    b.block('guide', 0, 0, 0.989 + i * 0.056, 0.293, 0.277 - i * 0.014, 0.026, 0.008);
  b.block('access', 0, 0, 0.857, 0.288, 0.245, 0.031, 0.014);
  return b.finish();
}

export const kit: KitSpec = {
  id: '20',
  name: 'Orbital Construction',
  variants: layouts,
  plan,
  parts: ['Pressure deck', 'Habitat', 'Observation dome', 'Spoke', 'Docking collar', 'Solar wing'],
  views: {
    'Pressure deck': [4, 6, 6],
    Habitat: [-2, 2, 9],
    'Observation dome': [5, 5, 8],
    Spoke: [-4, 5, 8],
    'Docking collar': [-4, 1, 1],
    'Solar wing': [4, 9, 3],
  },
  models(shop, p) {
    const arc = !!p.site?.openings;
    const b = new Fabricator(shop);
    return {
      'Pressure deck': pressureDeck(b, arc),
      Habitat: habitat(b, arc),
      'Observation dome': dome(b, arc),
      Spoke: spoke(b, arc),
      'Docking collar': collar(b, arc),
      'Solar wing': wing(b),
      'EVA platform': platform(b),
      Reader: reader(b),
      Bench: bench(b),
    };
  },
};
