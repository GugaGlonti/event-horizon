import { Mesh, PlaneGeometry, Shape, ShapeGeometry } from 'three';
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
} from './fabrication';

function footlight(b: Fabricator, x: number, z: number) {
  b.block('steel', rubber, x, 0.133, z, 0.32, 0.115, 0.028, 0.012);
  b.block('amber', 0, x, 0.133, z + 0.016, 0.268, 0.078, 0.012);
  b.block('core', 0, x, 0.133, z + 0.023, 0.22, 0.036, 0.004);
}
export function frame(b: Fabricator) {
  b.arch('enamel', ivory, 5.97, 3.98, 0.93, 0.265, 0, 0.286, 0.018);
  b.arch('steel', rubber, 5.45, 3.72, 0.67, 0.168, 0, 0.284);
  b.arch('enamel', b.shop.trim, 5.42, 3.705, 0.655, 0.14, 0, 0.293);
  b.arch('enamel', b.shop.trim, 5.14, 3.565, 0.515, 0.045, 0, 0.27, 0, 3.05);
  for (const sign of sides) {
    b.arch('amber', 0, 5.136, 3.563, 0.513, 0.05, sign * 0.15, 0.022, 0, 3.05);
    b.arch('core', 0, 5.11, 3.55, 0.5, 0.022, sign * 0.162, 0.006, 0, 3.05);
  }
  for (const s of sides) {
    const x = s * 2.766;
    b.block('steel', graphite, x, 0.21, 0, 0.499, 0.42, 0.408, 0.03);
    b.block('enamel', b.shop.trim, s * 2.589, 1.732, 0, 0.105, 2.625, 0.307, 0.012);
    b.block('steel', silver, x, 0.057, 0, 0.505, 0.026, 0.41, 0.009);
    b.block('steel', rubber, s * 2.983, 1.837, 0, 0.013, 2.37, 0.302);
    b.block('steel', graphite, s * 2.846, 1.751, 0.154, 0.263, 0.009, 0.003);
    b.block('steel', silver, x, 0.414, 0, 0.498, 0.038, 0.402, 0.013);
    b.block('enamel', ivory, x + s * 0.064, 0.52, 0, 0.35, 0.2, 0.34, 0.026);
    footlight(b, x, 0.207);
    for (const t of sides) {
      for (const y of [0.64, 3.048]) {
        b.block('steel', rubber, s * 2.847, y, 0.153, 0.245, 0.01, 0.004);
        b.rod('steel', graphite, s * 2.93, y + 0.044 * t, 0.155, 0.017, 0.007, halfTurn);
      }
      for (const i of [1.46, 2.045]) {
        b.block('steel', graphite, s * i, 3.843, 0, 0.011, 0.274, 0.324);
        b.rod('steel', graphite, s * (i - 0.046), 3.843 + t * 0.081, 0.162, 0.014, 0.006, halfTurn);
      }
    }
  }
  return b.finish('arch');
}

function deck(b: Fabricator) {
  b.block('deck', graphite, 0, -0.153, 0, 6, 0.245, 4, 0.036);
  const bright = b.shop.style === 'Pelagos Haven';
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const z = i - 1.5;
      for (const [x, w] of [
        [0.815, 1.623],
        [2.403, 1.18],
      ] as const) {
        b.block('deck', bright ? 0xc0ad96 : 0x555660, s * x, -0.025, z, w, 0.049, 0.992, 0.009);
        for (const t of sides) {
          b.rod('deck', rubber, s * (x + w * 0.5 - 0.05), 0.0005, z + t * 0.44, 0.024, 0.002);
          b.rod('deck', silver, s * (x + w * 0.5 - 0.05), 0.002, z + t * 0.44, 0.014, 0.002);
        }
      }
    }
    for (const x of [1.617, 1.825]) b.block('deck', silver, s * x, 0.001, 0, 0.013, 0.003, 4);
    b.block('deck', silver, s * 1.72, -0.019, 0, 0.18, 0.04, 4);
    b.block('deck', rubber, s * 1.72, 0.002, 0, 0.136, 0.004, 4);
    b.block('guide', 0, s * 1.72, 0.005, 0, 0.073, 0.003, 4);
    b.block('white', 0, s * 1.72, 0.007, 0, 0.032, 0.003, 4);
    b.block('deck', silver, s * 2.23, -0.047, 2, 0.924, 0.016, 0.005);
    b.block('deck', rubber, s * 2.27, -0.147, 2, 0.365, 0.129, 0.025, 0.01);
    b.block('amber', 0, s * 2.27, -0.147, 2.015, 0.286, 0.075, 0.009);
    b.block('core', 0, s * 2.27, -0.147, 2.021, 0.223, 0.037, 0.005);
  }
  return b.finish();
}

function glazing(b: Fabricator, span = 4) {
  b.block('steel', graphite, 0, 0.122, 0, span, 0.244, 0.157, 0.019);
  b.block('steel', silver, 0, 0.26, 0, span, 0.042, 0.153);
  b.block('glass', 0, 0, 2.07, 0, span, 3.6, 0.018);
  for (let i = 0; i <= span; i++) {
    const x = (span / 2 - 0.046) * ((2 * i) / span - 1);
    b.block('steel', graphite, x, 2.06, 0, 0.064, 3.65, 0.115, 0.012);
    b.block('steel', silver, x - 0.019, 2.06, 0.06, 0.012, 3.61, 0.006);
  }
  b.block('steel', rubber, 0, 3.89, 0, span, 0.22, 0.135, 0.015);
  b.block('steel', silver, 0, 3.95, 0.072, span, 0.055, 0.018);
  b.block('amber', 0, 0, 3.804, 0.073, span - 0.115, 0.021, 0.011);
  b.rod('steel', brass, 0, 0.8, -0.1, 0.027, span, 0, halfTurn);
  for (let i = 0; i < span * 2; i++)
    b.rod('steel', brass, i * 0.5 - span / 2 + 0.24, 0.49, -0.1, 0.013, 0.59);
  return b.finish('window');
}

function doorLeaf(b: Fabricator) {
  b.block('steel', rubber, 0, 1.25, 0, 0.998, 2.5, 0.124, 0.022);
  for (const s of sides) {
    b.block('enamel', petrol, 0, 1.25, s * 0.063, 0.967, 2.47, 0.026, 0.012);
    b.block('steel', silver, 0, 0.136, s * 0.079, 0.956, 0.232, 0.023, 0.011);
    for (const [i, w] of [0.467, 0.414, 0.36, 0.298].entries()) {
      const z = s * (0.084 + i * 0.012);
      const c = [rubber, brass, rubber, 0x945020][i] ?? rubber;
      b.block('steel', c, 0, 1.41, z, w, 1.06, 0.014);
      for (const t of sides) b.rod('steel', c, 0, 1.41 + t * 0.53, z, w / 2, 0.014, halfTurn);
    }
    b.block('steel', brass, 0.101, 1.41, s * 0.13, 0.018, 1.04, 0.002);
    b.block('amber', 0, -0.119, 1.41, s * 0.131, 0.014, 1.04, 0.002);
    for (const y of [1.01, 1.735]) b.block('lamp', 0, 0, y, s * 0.131, 0.292, 0.018, 0.002);
  }
  return b.finish('door');
}
function airlock(b: Fabricator, span = 4) {
  for (const s of sides) {
    const w = span / 2 - 1;
    const x = s * (1 + w / 2);
    // The automatic leaves recess behind both faces of the end wall.
    if (span === 6) {
      for (const face of sides) {
        b.block('enamel', ivory, x, 1.53, face * 0.147, w, 2.178, 0.03, 0.012);
        b.block('steel', graphite, x, 0.219, face * 0.147, w, 0.436, 0.035, 0.012);
      }
    }
    b.block('steel', graphite, x, 2, 0, w, 4, 0.14, 0.02);
    b.block('enamel', ivory, x, 1.555, 0, w - 0.008, 2.14, 0.187, 0.014);
    b.block('steel', graphite, x, 2.628, 0.094, w, 0.009, 0.006);
    b.block('steel', silver, x, 0.506, 0.088, w, 0.023, 0.023);
    b.block('steel', graphite, x, 0.216, 0, w, 0.432, 0.224, 0.015);
    b.block('steel', silver, x, 0.053, 0.106, w, 0.018, 0.02);
    b.block('enamel', ivory, x, 0.453, 0, w, 0.091, 0.215, 0.014);
    for (const y of [0.58, 2.55, 3.846])
      b.rod('steel', graphite, s * (span / 2 - 0.12), y, 0.096, 0.018, 0.009, halfTurn);
  }
  b.block('enamel', ivory, 0, 3.313, 0, span, 1.37, 0.187, 0.019);
  b.block('steel', rubber, 0, 2.567, 0, 2, 0.14, 0.153);
  b.arch('enamel', ivory, 2.665, 2.849, 0.57, 0.204, 0.137, 0.177, 0.024);
  b.arch('steel', silver, 2.26, 2.645, 0.366, 0.091, 0.139, 0.129);
  b.arch('steel', graphite, 2.07, 2.55, 0.271, 0.039, 0.096, 0.089);
  b.block('amber', 0, 0, 2.598, 0.211, 0.692, 0.028, 0.009);
  const recess = span === 6 ? 0.07 : 0;
  b.block('steel', silver, 1.57, 1.38, recess + 0.139, 0.305, 0.46, 0.085, 0.032);
  b.block('steel', rubber, 1.57, 1.38, recess + 0.18, 0.25, 0.393, 0.05, 0.024);
  b.block('access', 0, 1.57, 1.407, recess + 0.209, 0.16, 0.052, 0.009);
  b.block('steel', silver, 1.183, 3.14, 0.1, 1.241, 0.439, 0.081, 0.037);
  b.block('steel', graphite, 1.183, 3.14, 0.124, 1.19, 0.401, 0.064, 0.03);
  b.add(new PlaneGeometry(1.09, 0.314), 'sign', 0, 1.183, 3.14, 0.158);
  footlight(b, 1.55, recess + 0.12);
  return b.finish('panel');
}
function ceiling(b: Fabricator) {
  const style = b.shop.style;
  const sky = style === 'Pelagos Haven';
  for (const s of sides) {
    b.block('enamel', ivory, 2.45 * s, 4.063, 0, 1.1, 0.3, 4, 0.1);
    b.block('steel', silver, 2.452 * s, 4.062, 0, 1.111, 0.302, 0.015);
    b.block('enamel', ivory, 2.744 * s, 3.763, 0, 0.624, 0.126, 3.665, 0.059, 0, -s * 0.75);
    b.block('steel', graphite, 2.744 * s, 3.763, 0, 0.63, 0.127, 0.013, 0, 0, -s * 0.75);
    b.block('steel', silver, 1.915 * s, 3.911, 0, 0.044, 0.024, 3.698);
    b.block('steel', graphite, 1.55 * s, 4.044, 0, 0.801, 0.27, 4, 0.04);
    for (const z of [-1, 1]) b.block('vent', 0, 1.55 * s, 3.905, z, 0.71, 0.023, 1.938);
    b.block('steel', silver, 1.155 * s, 3.916, 0, 0.034, 0.079, 4);
    if (sky) {
      b.block('lamp', 0, 1.991 * s, 3.909, 0, 0.044, 0.014, 3.9);
      if (s > 0)
        for (const z of [-1, 0, 1, 1.965]) b.block('steel', graphite, 0, 4, z, 2.32, 0.08, 0.066);
      b.block('steel', graphite, 0.493 * s, 4, 0, 0.053, 0.08, 4);
    }
    if (style === 'Port Helios')
      for (let i = 0; i < 3; i++) {
        const x = s * (1.294 + i * 0.241);
        b.rod('steel', i === 1 ? 0xff8210 : silver, x, 3.8, 0, 0.083, 3.68, halfTurn);
        for (const z of [-1.46, 1.46]) b.rod('steel', graphite, x, 3.8, z, 0.097, 0.097, halfTurn);
      }
  }
  if (sky) b.block('glass', 0, 0, 4.065, 0, 2.31, 0.02, 4);
  else {
    b.block('steel', graphite, 0, 4.05, 0, 2.34, 0.27, 4, 0.052);
    for (const z of [-1, 1]) b.block('vent', 0, 0, 3.909, z, 2.23, 0.019, 1.92);
    if (style === 'Solara Orbital') {
      b.ring('steel', brass, 0, 3.617, 0, 1.035, 0.069);
      b.ring('amber', 0, 0, 3.584, 0, 1.035, 0.06);
      b.ring('core', 0, 0, 3.543, 0, 1.035, 0.028);
      for (const s of sides) b.rod('steel', brass, s * 1.035, 3.789, 0, 0.017, 0.31);
    } else {
      b.block('steel', graphite, 0, 3.89, 0, 2.292, 0.117, 0.717, 0.053);
      b.block('steel', silver, 0, 3.839, 0, 2.14, 0.059, 0.601, 0.028);
      b.block('lamp', 0, 0, 3.816, 0, 2.066, 0.054, 0.507, 0.026);
    }
  }
  return b.finish('ceiling');
}

function planting(b: Fabricator, lush: boolean) {
  b.block('steel', graphite, 1.135, 0.36, 0, 0.896, 0.72, 0.799, 0.052);
  b.block('steel', silver, 1.135, 0.7, 0, 0.902, 0.045, 0.794, 0.02);
  b.block('matte', rubber, 1.135, 0.726, 0, 0.813, 0.016, 0.705);
  footlight(b, 1.135, 0.402);
  const crown = lush ? 2.135 : 1.765;
  b.rod('matte', 0x633f20, 1.135, (crown + 0.68) / 2, 0, 0.046, crown - 0.68);
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4,
      x = 1.135 + Math.sin(a) * 0.277,
      z = Math.cos(a) * 0.218;
    const y = crown + 0.177 * Math.sin(j * 3.86);
    b.rod(
      'matte',
      0x654425,
      (x + 1.135) / 2,
      y - 0.208,
      z / 2,
      0.025,
      0.51,
      Math.atan2(z, 0.42),
      -Math.atan2(x - 1.135, 0.42),
    );
    for (let k = 0; k < 29; k++) {
      const angle = k * 2.4 + j;
      const tint = [0x40740a, 0x739218, 0x346112, 0x283805, 0x91aa1b][k % 5] ?? 0x417018;
      b.leaf(
        x + 0.144 * Math.sin(angle),
        y + 0.122 * Math.sin(k * 7.7),
        z + 0.148 * Math.cos(angle),
        lush && k % 6 === 0 ? 0xff5d8e : tint,
        angle,
        k * 0.34,
        lush ? 0.222 : 0.172,
      );
      if (k % 2 === 0) b.leaf(x, 0.806, z, tint, angle, k * 0.18, 0.136);
    }
  }
}
function seating(b: Fabricator) {
  const lush = b.shop.style === 'Pelagos Haven';
  const orbital = b.shop.style === 'Solara Orbital';
  const utility = b.shop.style === 'Port Helios';
  const wood = 0xb36a37;
  b.block('steel', graphite, -0.433, 0.127, 0, 2.304, 0.244, 0.709, 0.059);
  b.block('amber', 0, -0.433, 0.107, 0.36, 2.11, 0.021, 0.015);
  if (utility) {
    for (let i = 0; i < 3; i++) {
      const x = -1.194 + i * 0.764;
      b.block('steel', i === 2 ? 0xb95813 : 0x655f57, x, 0.537, 0, 0.743, 0.926, 0.779, 0.053);
      for (let j = 0; j < 4; j++) {
        b.block('steel', graphite, x, 0.239 + j * 0.207, 0.39, 0.699, 0.19, 0.018);
        b.block('steel', silver, x, 0.294 + j * 0.207, 0.403, 0.549, 0.034, 0.029);
      }
      b.block('steel', graphite, x, 1.019, 0, 0.76, 0.062, 0.795);
    }
    b.block('steel', 0xde7412, 1.151, 0.448, 0, 0.83, 0.89, 0.76, 0.053);
    for (const x of [0.89, 1.41]) b.block('steel', graphite, x, 0.448, 0, 0.082, 0.92, 0.78);
  } else {
    b.block('enamel', lush ? wood : ivory, -0.427, 0.264, 0, 2.321, 0.223, 0.772, 0.049);
    b.block('enamel', ivory, -0.427, 0.648, -0.31, 2.317, 0.796, 0.153, 0.067);
    for (let i = 0; i < 3; i++) {
      const x = -1.126 + i * 0.697;
      b.block('matte', lush ? 0x177979 : 0xd65c05, x, 0.47, 0.084, 0.692, 0.19, 0.616, 0.069);
      b.block(
        'matte',
        orbital ? 0xbb5420 : petrol,
        x,
        0.797,
        -0.169,
        0.692,
        0.542,
        0.228,
        0.093,
        -0.126,
      );
      b.block(
        'matte',
        orbital ? 0x9b4518 : 0x0d3737,
        x,
        0.797,
        -0.17,
        0.017,
        0.544,
        0.233,
        0.007,
        -0.126,
      );
      if (orbital) b.block('matte', 0x8c411e, x - 0.321, 0.59, 0.109, 0.079, 0.311, 0.531, 0.036);
    }
    for (const x of [-1.514, 0.66]) {
      b.block('enamel', ivory, x, 0.475, 0, 0.123, 0.584, 0.778, 0.058);
      b.block('enamel', ivory, x, 0.773, -0.208, 0.123, 0.54, 0.369, 0.058);
    }
    if (orbital) {
      b.rod('steel', brass, 1.135, 0.388, 0, 0.058, 0.756);
      b.rod('steel', brass, 1.135, 0.78, 0, 0.381, 0.052);
      b.rod('steel', brass, 1.135, 1.145, 0, 0.022, 0.755);
      b.rod('lamp', 0, 1.135, 1.51, 0, 0.221, 0.038);
      b.rod('steel', brass, 1.135, 1.598, 0, 0.24, 0.14);
    } else planting(b, lush);
  }
  return b.finish('seat');
}

function lining(b: Fabricator) {
  b.block('enamel', ivory, 0, 2, 0, 4, 4, 0.155, 0.048);
  b.block('steel', graphite, 0, 0.21, 0.062, 4, 0.42, 0.14);
  if (b.shop.style === 'Solara Orbital') {
    b.block('matte', rubber, 0, 2, 0.08, 3.63, 3.665, 0.041);
    for (let i = -16; i <= 16; i++)
      b.block('steel', brass, i * 0.108, 2, 0.1, 0.047, 3.6, 0.073, 0.01);
    b.block('amber', 0, 0, 3.733, 0.146, 3.62, 0.043, 0.018);
  } else if (b.shop.style === 'Port Helios') {
    b.block('vent', 0, 0, 1.893, 0.099, 3.636, 1.755, 0.057);
    b.block('steel', graphite, 0, 2.762, 0.35, 3.644, 0.14, 0.67);
    b.block('lamp', 0, 0, 2.689, 0.61, 3.328, 0.023, 0.048);
    for (let i = 0; i < 4; i++) {
      b.block(
        'steel',
        i % 2 ? graphite : 0xd4731e,
        i * 0.763 - 1.123,
        3.122,
        0.351,
        0.71,
        0.566,
        0.582,
        0.042,
      );
      b.rod('steel', silver, i * 0.252 - 1.08, 2.036, 0.189, 0.04, 0.487);
      b.block(
        'matte',
        i % 2 ? rubber : 0xeb6f17,
        i * 0.252 - 1.08,
        1.713,
        0.189,
        0.08,
        0.253,
        0.088,
        0.028,
      );
    }
  }
  return b.finish();
}
export function passengerParts(shop: Shop) {
  const b = new Fabricator(shop);
  b.ring('steel', brass, 0, 3.411, 0, 1.564, 0.081);
  b.ring('amber', 0, 0, 3.38, 0, 1.565, 0.067);
  b.ring('core', 0, 0, 3.33, 0, 1.566, 0.035);
  for (const side of sides) b.rod('steel', brass, side * 1.564, 3.648, 0, 0.022, 0.47);
  const Halo = b.finish();
  const arrow = new Shape();
  arrow.moveTo(-0.1, -0.28);
  arrow.lineTo(0, -0.28);
  arrow.lineTo(0.18, 0);
  arrow.lineTo(0, 0.28);
  arrow.lineTo(-0.1, 0.28);
  arrow.lineTo(0.08, 0);
  arrow.closePath();
  for (const x of [1.971, 2.214, 2.457])
    b.add(new ShapeGeometry(arrow).rotateX(-halfTurn), 'matte', 0xffa31a, x, 0.009, 0);
  const models = {
    Halo,
    Arrows: b.finish(),
    Frame: frame(b),
    Deck: deck(b),
    Glazing: glazing(b),
    Ceiling: ceiling(b),
    Airlock: airlock(b),
    Leaf: doorLeaf(b),
    Seating: seating(b),
    Lining: lining(b),
    End: airlock(b, 6),
    Window: glazing(b, 6),
  };
  for (const s of sides) {
    const leaf = models.Leaf.clone();
    leaf.position.x = s * 0.5;
    models.Airlock.add(leaf);
  }
  return {
    models,
    dispose() {
      for (const model of Object.values(models))
        for (const mesh of model.children) if (mesh instanceof Mesh) mesh.geometry.dispose();
    },
  };
}
export type Models = ReturnType<typeof passengerParts>['models'];
