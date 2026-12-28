import { ExtrudeGeometry, Shape } from 'three';
import {
  bridgeLength,
  galleryWidth,
  grade,
  lane,
  plan,
  rise,
  span,
  variants,
} from '@/engine/stations/kits/vertical';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  ivory,
  liftFabricator,
  rubber,
  type Shop,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

function finishes(shop: Shop) {
  const haven = shop.style === 'Pelagos Haven';
  const orbit = shop.style === 'Solara Orbital';
  const port = shop.style === 'Port Helios';
  return {
    shell: haven ? 0xece9d9 : ivory,
    reveal: haven ? 0x24786f : shop.trim,
    fascia: orbit ? 0x323346 : haven ? 0xa57452 : port ? 0x922f10 : 0x244e56,
    tread: haven ? 0xbfab8a : orbit ? 0x414458 : 0x57585b,
    rail: haven ? 0xb78158 : port ? silver : brass,
  };
}

// The two flights use the same inclined support and rail positions as the walking plan.
// Each nosing is centred on its grade so the visual error stays below half a step.
function flight(b: Fabricator, stairs: boolean) {
  const { shell, reveal, fascia, tread, rail } = finishes(b.shop);
  const length = Math.hypot(span, rise),
    angle = Math.atan(grade);
  const end = span / 2;
  const cheek = new Shape();
  cheek.moveTo(-end, 0);
  cheek.lineTo(end, 0);
  cheek.lineTo(end, rise);
  cheek.closePath();
  b.add(
    new ExtrudeGeometry(cheek, { depth: lane - 0.05, bevelEnabled: false }).rotateY(halfTurn),
    'enamel',
    fascia,
    -lane / 2 + 0.025,
    stairs ? -0.063 : -0.012,
    0,
  );
  if (stairs) {
    const count = 32,
      d = span / count,
      h = rise / count;
    for (let i = 0; i < count; i++) {
      const y = h * (i + 0.5),
        z = end - d * (i + 0.5);
      b.block('steel', graphite, 0, y - h * 0.56, z, lane - 0.14, h + 0.004, d - 0.005);
      b.block('steel', tread, 0, y - 0.012, z, lane - 0.26, 0.024, d - 0.012);
      b.block('steel', rail, 0, y - 0.02, z + d / 2 - 0.022, lane - 0.34, 0.041, 0.045);
      b.block('amber', 0, 0, y - 0.063, z + d / 2 - 0.002, 2.38, 0.014, 0.006);
      for (const side of sides)
        b.block('guide', 0, 1.244 * side, y + 0.002, z, 0.046, 0.006, d - 0.03);
    }
  } else {
    b.block('steel', tread, 0, rise / 2 - 0.034, 0, lane - 0.08, 0.067, length, 0, angle);
    for (let i = 1; i < 40; i++) {
      const z = end - (i * span) / 40,
        y = rise / 2 - grade * z;
      b.block('steel', rubber, 0, y + 0.004, z, 2.2, 0.007, 0.024, 0, angle);
      if (i % 8 === 0)
        for (const s of sides)
          b.block('guide', 0, s * 0.982, y + 0.009, z, 0.231, 0.009, 0.011, 0, angle);
    }
    for (const s of sides) {
      b.block('steel', rubber, 1.22 * s, rise / 2, 0, 0.14, 0.012, length, 0, angle);
      b.block('guide', 0, 1.22 * s, rise / 2 + 0.008, 0, 0.044, 0.008, length, 0, angle);
    }
  }
  for (const s of sides) {
    const x = (lane / 2 - 0.091) * s;
    b.block('enamel', shell, x, rise / 2 + 0.026, 0, 0.16, 0.24, length, 0, angle);
    b.block('enamel', reveal, x, rise / 2 + 0.162, 0, 0.15, 0.043, length, 0, angle);
    b.block('glass', 0, x, rise / 2 + 0.57, 0, 0.031, 0.75, length - 0.25, 0, angle);
    b.block('steel', graphite, x, rise / 2 + 0.94, 0, 0.11, 0.08, length, 0, angle);
    b.block('amber', 0, x, rise / 2 + 0.912, 0, 0.118, 0.016, length, 0, angle);
    b.rod('steel', rail, x, rise / 2 + 1.013, 0, 0.052, length, halfTurn + angle);
    for (let i = 0; i <= 5; i++) {
      const z = (0.5 - i / 5) * (span - 0.22),
        y = rise / 2 - z * grade;
      b.block('steel', rail, x, y + 0.55, z, 0.057, 0.816, 0.072);
      b.block('enamel', reveal, x, y + 0.208, z, 0.137, 0.24, 0.14);
    }
  }
  return b.finish();
}

function runningLights(b: Fabricator, x: number, length: number, z = 0) {
  b.block('steel', rubber, x, 0.003, z, 0.113, 0.009, length);
  b.block('guide', 0, x, 0.009, z, 0.062, 0.005, length);
  b.block('white', 0, x, 0.012, z, 0.017, 0.003, length);
}

function landing(b: Fabricator, upper: boolean) {
  const { tread, reveal, rail } = finishes(b.shop);
  const z = upper ? 0 : 7.5;
  const depth = upper ? 0.31 : 0.18;
  b.block('steel', graphite, 0, -depth / 2 - 0.018, z, galleryWidth, depth - 0.036, 5);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 8; j++) {
      b.block('deck', tread, (j - 3.5) * 1.8, -0.018, z + i - 2, 1.789, 0.036, 0.99);
    }
  }
  for (const s of sides) {
    runningLights(b, s * 1.22, 5, z);
    for (const x of [3.2, 6]) {
      b.block('steel', rail, x * s, 0.003, z, 0.042, 0.005, 5);
    }
    if (upper) {
      b.block('glass', 0, s * 6, 0.51, 2.48, 2.36, 0.98, 0.04);
      b.block('enamel', reveal, s * 6, 0.092, 2.48, 2.4, 0.182, 0.13);
      b.rod('steel', rail, s * 6, 1.012, 2.48, 0.052, 2.4, 0, halfTurn);
      for (const t of sides)
        b.block('steel', graphite, s * 6 + 1.13 * t, 0.52, 2.48, 0.078, 1, 0.088);
      b.block('lamp', 0, s * 6, -0.315, 1.37, 0.78, 0.024, 1.7);
    } else {
      b.block('deck', tread, 6 * s, -0.09, 0, 2.4, 0.18, 10);
      runningLights(b, 6 * s, 10);
    }
  }
  if (!upper) {
    b.block('deck', tread, 0, -0.09, -7.5, galleryWidth, 0.18, 5);
    b.block('deck', tread, lane, -0.09, -5 + bridgeLength / 2, lane, 0.18, bridgeLength);
    b.block('glass', 0, 0, 1.58, -9.91, galleryWidth, 3.16, 0.06);
    b.block('enamel', reveal, 0, 0.26, -9.88, galleryWidth, 0.52, 0.176);
    b.block('amber', 0, 0, 0.545, -9.88, galleryWidth, 0.036, 0.156);
    for (let i = -5; i <= 5; i++) b.block('steel', rail, i * 1.3, 1.49, -9.91, 0.068, 2.98, 0.134);
  } else {
    b.block('enamel', reveal, 0, -0.157, 2.5, galleryWidth, 0.265, 0.022);
    b.block('lamp', 0, 0, -0.31, 0, 8, 0.024, 0.32);
  }
  return b.finish();
}

function skywalk(b: Fabricator) {
  const { shell, rail, tread, reveal } = finishes(b.shop);
  const d = bridgeLength;
  b.block('steel', graphite, 0, -0.165, 0, lane, 0.286, d);
  b.block('deck', tread, 0, -0.013, 0, lane, 0.026, d);
  for (const s of sides) {
    const x = s * 1.535;
    runningLights(b, s * 1.22, d);
    b.block('enamel', shell, x, -0.06, 0, 0.16, 0.44, d);
    b.block('steel', reveal, x, 0.148, 0, 0.17, 0.055, d);
    b.block('glass', 0, x, 0.54, 0, 0.03, 0.87, d);
    b.rod('steel', rail, x, 1.012, 0, 0.05, d, halfTurn);
    b.block('amber', 0, x, 0.951, 0, 0.08, 0.019, d);
    for (let i = 0; i < 5; i++)
      b.block('steel', rail, x, 0.54, (i - 2) * 1.657, 0.066, 0.93, 0.068);
  }
  b.block('lamp', 0, 0, -0.314, 0, 0.27, 0.024, d - 0.84);
  return b.finish();
}

function car(b: Fabricator) {
  const { shell, rail, tread, reveal } = finishes(b.shop);
  b.block('steel', graphite, 0, -0.162, 0, 2.92, 0.277, 3.16, 0.042);
  b.block('deck', tread, 0, -0.025, 0, 2.92, 0.05, 3.16);
  b.ring('steel', rail, 0, -0.012, 0, 1.125, 0.027);
  b.ring('guide', 0, 0, 0.002, 0, 1.052, 0.014);
  for (const s of sides) {
    b.block('amber', 0, 0, 0.002, s * 1.476, 2.8, 0.007, 0.05);
    const x = 1.386 * s;
    b.rod('steel', rail, x, 0.857, 0, 0.046, 2.75, halfTurn);
    b.block('guide', 0, x, 0.805, 0, 0.054, 0.021, 2.6);
    for (const z of [-1.32, 1.32]) {
      b.block('enamel', reveal, x, 1.283, z, 0.148, 2.57, 0.14, 0.031);
      b.block('steel', rail, x, 1.05, z, 0.161, 0.135, 0.153);
    }
    // The car clears the lower entrance header while rising on its guides.
    b.block('enamel', shell, x, 2.526, 0, 0.158, 0.255, 2.96, 0.053);
    b.block('enamel', shell, 0, 2.526, s * 1.32, 2.61, 0.251, 0.18, 0.048);
  }
  b.ring('steel', rail, 0, 2.492, 0, 1.015, 0.057);
  b.ring('lamp', 0, 0, 2.457, 0, 1.01, 0.035);
  b.block('glass', 0, 0, 2.55, 0, 2.524, 0.027, 2.5);
  b.block('enamel', reveal, 1.356, 1.203, 0, 0.134, 0.56, 0.297, 0.056);
  b.rod('access', 0, 1.277, 1.2, 0, 0.072, 0.036, 0, halfTurn);
  return b.finish();
}

function shaft(b: Fabricator) {
  const { shell, reveal, rail, fascia } = finishes(b.shop);
  b.block('vent', 0, 0, -0.394, 0, lane, 0.13, lane);
  for (const s of sides) {
    b.block('amber', 0, 1.36 * s, -0.319, 0, 0.043, 0.018, 2.73);
    b.block('glass', 0, s * 1.567, 3.34, 0, 0.04, 6.68, lane);
    for (const z of [-1.548, 1.548]) {
      b.block('enamel', shell, s * 1.586, 3.396, z, 0.226, 6.8, 0.215, 0.05);
      b.block('steel', rail, s * 1.578, 3.396, z * 1.077, 0.093, 6.8, 0.033);
    }
    b.block('steel', rail, s * 1.588, 3.42, 0, 0.068, 6.84, 0.266);
    b.block('amber', 0, s * 1.54, 3.42, 0, 0.036, 6.84, 0.063);
    b.block('glass', 0, 0, 3.05 + s * 1.6, s * 1.676, 3.1, 2.9, 0.05);
    const y = s === 1 ? 0 : rise;
    b.block('enamel', reveal, 1.463, y + 1.128, s * 1.697, 0.32, 0.678, 0.195, 0.055);
    b.block('steel', rubber, 1.463, y + 1.128, s * 1.8, 0.273, 0.559, 0.062, 0.026);
    b.rod('access', 0, 1.463, y + 1.109, s * 1.84, 0.076, 0.027, halfTurn);
  }
  for (const [z, y] of [
    [1.74, 0],
    [-1.74, rise],
  ] as const) {
    b.block('enamel', shell, 0, y + 2.945, z, lane, 0.469, 0.246, 0.086);
    b.block('steel', fascia, 0, y + 2.945, z, 2.697, 0.367, 0.26, 0.055);
    b.block('lamp', 0, 0, y + 2.714, z, 2.278, 0.036, 0.207);
    for (const s of sides) {
      for (const t of [-1, 0, 1])
        b.block(
          'guide',
          0,
          0.116 * s,
          y + 2.958 + t * 0.091,
          z,
          0.268,
          0.035,
          0.275,
          0,
          0,
          -s * 0.445,
        );
    }
  }
  return b.finish();
}

function curtain(b: Fabricator) {
  const { shell, reveal, rail } = finishes(b.shop);
  const x = 7.008;
  b.block('glass', 0, x, 3.552, 0, 0.04, 6.897, 20);
  b.block('enamel', reveal, x, 0.274, 0, 0.211, 0.548, 20);
  for (const y of [0.577, 3.172, 6.479]) {
    b.block('steel', rail, x, y, 0, 0.137, 0.086, 20);
    b.block('amber', 0, x, y + 0.057, 0, 0.12, 0.02, 20);
  }
  for (let i = -9; i <= 9; i++) {
    if (i % 4 === 0) {
      b.block('enamel', shell, x, 3.49, i, 0.373, 6.98, 0.347, 0.063);
      b.block('steel', reveal, x - 0.186, 3.5, i, 0.055, 7, 0.166);
      b.block('lamp', 0, x - 0.221, 1.695, i, 0.02, 2.414, 0.065);
    } else b.block('steel', graphite, x, 3.55, i, 0.109, 7.1, 0.048);
  }
  return b.finish();
}

function crown(b: Fabricator) {
  const { shell, rail, reveal } = finishes(b.shop);
  b.arch('enamel', shell, 3.19, 3.29, 0.68, 0.186, 0, 0.222, 0.011);
  b.arch('steel', reveal, 2.845, 3.12, 0.501, 0.086, 0, 0.213, 0.008);
  b.arch('amber', 0, 2.731, 3.052, 0.45, 0.042, 0, 0.231, 0);
  b.arch('steel', rail, 2.65, 3.012, 0.41, 0.035, 0, 0.199, 0);
  for (const side of sides) {
    b.block('steel', rail, side * 1.467, 0.213, 0, 0.269, 0.432, 0.283, 0.031);
    b.block('core', 0, side * 1.467, 0.174, 0, 0.278, 0.047, 0.298, 0.012);
  }
  return b.finish();
}

function canopy(b: Fabricator) {
  const { shell, rail, reveal } = finishes(b.shop);
  const haven = b.shop.style === 'Pelagos Haven';
  // A glazed pressure roof keeps all three routes legible in the assembly.
  b.block('glass', 0, 0, 7.049, 0, galleryWidth, 0.036, 20);
  for (const s of sides) {
    b.block('enamel', shell, s * 6.92, 7.075, 0, 0.556, 0.22, 20, 0.051);
    b.block('steel', rail, s * 6.62, 7.083, 0, 0.046, 0.179, 20);
    b.block('enamel', shell, 0, 7.077, s * 9.841, galleryWidth, 0.22, 0.318, 0.041);
    b.block('steel', reveal, s * 4.86, 7.096, 0, 0.18, 0.194, 20);
    b.block('steel', rail, s * 4.86, 7.18, 0, 0.082, 0.038, 20);
    if (b.shop.style === 'Port Helios') {
      b.rod('steel', graphite, s * 5.13, 7.086, 0, 0.092, 19.65, halfTurn);
      b.rod('enamel', reveal, s * 5.38, 7.086, 0, 0.092, 19.65, halfTurn);
    }
    if (haven)
      for (let i = -16; i <= 16; i++)
        b.block('enamel', 0xab7752, s * 5.75, 7.106, i * 0.58, 1.63, 0.127, 0.074, 0, 0.21);
  }
  for (let i = -4; i <= 4; i++) {
    b.block('steel', reveal, 0, 7.093, i * 2, 13.3, 0.178, 0.139);
    b.block('steel', rail, 0, 7.171, i * 2, 13.3, 0.046, 0.061);
  }
  for (const x of [-lane, 0, lane]) {
    b.block('steel', reveal, x, 6.993, 0, 0.81, 0.115, 19.68);
    for (const z of [-7.5, -2.5, 2.5, 7.5]) {
      b.block('enamel', shell, x, 6.917, z, 0.975, 0.123, 3.408, 0.05);
      b.block('lamp', 0, x, 6.855, z, 0.662, 0.034, 3.069);
    }
  }
  if (b.shop.style === 'Solara Orbital')
    for (const z of [-6, -2, 2, 6]) {
      b.ring('steel', brass, 0, 6.61, z, 1.191, 0.063);
      b.ring('lamp', 0, 0, 6.564, z, 1.184, 0.038);
      for (const s of sides) b.rod('steel', brass, 0, 6.717, z + 1.19 * s, 0.028, 0.236);
    }
  for (const z of [-8, -4, 0, 4, 8]) {
    b.arch('enamel', shell, 14.23, 7.026, 0.978, 0.28, z, 0.301, 0, 5.83);
    b.arch('steel', rail, 13.69, 6.75, 0.716, 0.118, z, 0.247, 0, 5.83);
    b.arch('amber', 0, 13.484, 6.638, 0.604, 0.044, z, 0.163, 0, 5.83);
  }
  return b.finish();
}
export function verticalLiftModels(b: Fabricator) {
  return { Lift: car(b), Shaft: shaft(b) };
}

export const kit: KitSpec = {
  id: '04',
  name: 'Vertical Access',
  parts: ['Stairs', 'Ramp', 'Lift', 'Shaft', 'Skywalk', 'Mezzanine'],
  variants,
  plan,
  views: {
    Stairs: [6, 3, 7],
    Ramp: [-5, 4, 7],
    Lift: [-3, 3, 6],
    Shaft: [3, 2, 7],
    Skywalk: [4, 3, 6],
    Mezzanine: [3, 6, 9],
  },
  models(shop) {
    const b = new Fabricator(shop);
    return {
      Stairs: flight(b, true),
      Ramp: flight(b, false),
      ...verticalLiftModels(liftFabricator(shop)),
      Skywalk: skywalk(b),
      Mezzanine: landing(b, true),
      Atrium: landing(b, false),
      Glazing: curtain(b),
      Crown: crown(b),
      Canopy: canopy(b),
    };
  },
};
