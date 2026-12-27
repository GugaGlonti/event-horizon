import { BoxGeometry, TorusGeometry } from 'three';
import { plan, serviceBays, serviceName } from '@/engine/stations/kits/services';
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

const copper = 0xb5663c;
const safety = 0xe99532;

function paint(shop: Shop) {
  switch (shop.style) {
    case 'Solara Orbital':
      return { shell: 0xd9d3ca, pipe: brass, returnPipe: 0x556689, floor: 0x3e4353 };
    case 'Pelagos Haven':
      return { shell: 0xe9efe1, pipe: 0x35a696, returnPipe: 0x227584, floor: 0xab9985 };
    case 'Port Helios':
      return { shell: 0xe0cdb7, pipe: 0xe56929, returnPipe: 0x533e3a, floor: 0x58525a };
    default:
      return { shell: ivory, pipe: copper, returnPipe: petrol, floor: 0x535360 };
  }
}

function walkway(b: Fabricator, length: number) {
  const c = paint(b.shop);
  b.block('deck', rubber, 0, -0.116, 0, 6, 0.16, length);
  for (const s of sides) {
    for (let i = 0; i < length; i++) {
      const z = length / 2 - 0.5 - i;
      b.block('deck', c.floor, s * 0.81, -0.021, z, 1.61, 0.042, 0.99);
      b.block('vent', graphite, s * 2.15, -0.021, z, 0.61, 0.039, 0.985);
      for (const edge of sides) {
        b.block('deck', silver, s * 1.548, 0.001, z + edge * 0.42, 0.038, 0.002, 0.038);
        b.block('deck', rubber, s * 1.548, 0.003, z + edge * 0.42, 0.019, 0.002, 0.019);
      }
    }
    for (const x of [1.64, 1.8]) b.block('deck', silver, s * x, -0.019, 0, 0.03, 0.04, length);
    b.block('guide', 0, s * 1.72, -0.009, 0, 0.062, 0.025, length);
    b.block('white', 0, s * 1.72, 0.005, 0, 0.018, 0.003, length);
    for (let z = 2 - length / 2; z < length / 2; z += 4) {
      for (const t of sides) {
        b.block('deck', rubber, s * 1.49, 0.004, z + t * 1.18, 0.16, 0.005, 1);
        for (let i = -2; i <= 2; i++)
          b.add(
            new BoxGeometry(0.126, 0.004, 0.077).rotateY(-0.46 * s),
            'deck',
            safety,
            s * 1.49,
            0.008,
            z + t * 1.18 + i * 0.18,
          );
      }
    }
  }
  return b.finish();
}

function ribs(b: Fabricator, length: number) {
  const { shell } = paint(b.shop);
  for (let z = 4 - length / 2; z < length / 2; z += 4) {
    b.arch('enamel', shell, 5.55, 3.8, 1.06, 0.59, z, 0.23, 0.015);
    b.arch('steel', rubber, 4.4, 3.24, 0.5, 0.21, z, 0.252, 0);
    b.arch('enamel', b.shop.trim, 4.35, 3.21, 0.48, 0.18, z, 0.264, 0.009);
    b.arch('steel', brass, 4.02, 3.05, 0.31, 0.05, z, 0.275, 0);
    b.arch('amber', 0, 3.95, 3.016, 0.27, 0.043, z, 0.281, 0);
    b.arch('core', 0, 3.911, 2.996, 0.25, 0.013, z, 0.285, 0);
    for (const s of sides) {
      b.block('steel', graphite, s * 2.35, 0.245, z, 0.89, 0.49, 0.32, 0.052);
      b.block('steel', brass, s * 2.35, 0.474, z, 0.89, 0.032, 0.33);
      b.block('enamel', b.shop.trim, s * 2.46, 1.74, z, 0.27, 2.43, 0.25, 0.046);
      for (const t of sides) {
        b.block('amber', 0, s * 2.2, 0.22, z + t * 0.165, 0.37, 0.09, 0.013);
        b.block('core', 0, s * 2.2, 0.22, z + t * 0.173, 0.3, 0.035, 0.005);
        for (const y of [0.66, 2.78])
          b.rod('steel', silver, s * 2.45, y, z + t * 0.13, 0.034, 0.018, halfTurn);
      }
    }
  }
  return b.finish();
}

function lining(b: Fabricator, length: number) {
  b.block('steel', graphite, 0, 2, -0.052, length, 4, 0.104);
  for (const y of [0.12, 3.68]) b.block('steel', silver, 0, y, 0.024, length, 0.14, 0.048);
  for (let x = 2 - length / 2; x < length / 2; x += 4) {
    b.block('enamel', b.shop.trim, x, 3.41, 0.03, 3.95, 0.36, 0.06);
    b.block('amber', 0, x, 3.245, 0.065, 3.77, 0.035, 0.018);
    // Outboard access covers remain visible when the run is viewed from the apron.
    b.block('enamel', paint(b.shop).shell, x, 2, -0.12, 3.8, 3.62, 0.054, 0.024);
    b.block('steel', b.shop.trim, x, 2.44, -0.15, 3.78, 1.42, 0.022);
    for (const s of sides) {
      b.block('steel', brass, x + s * 1.72, 1.97, -0.158, 0.048, 3.46, 0.027);
      b.block('amber', 0, x + s * 1.38, 0.54, -0.158, 0.36, 0.078, 0.024);
      for (let i = 0; i < 8; i++)
        b.block('steel', silver, x + s * 0.84, 2.02 + i * 0.12, -0.169, 1.33, 0.047, 0.018);
    }
  }
  return b.finish();
}

function cableTray(b: Fabricator, length: number) {
  const { shell, pipe } = paint(b.shop);
  b.block('steel', graphite, 0, 3.864, 0, 6, 0.088, length);
  for (const s of sides) {
    b.rod('steel', pipe, s * 1.29, 3.44, 0, 0.164, length, halfTurn);
    b.rod('steel', silver, s * 1.61, 3.45, 0, 0.092, length, halfTurn);
    b.block('steel', rubber, s * 0.68, 3.48, 0, 0.76, 0.53, length);
    b.block('amber', 0, s * 1.044, 3.198, 0, 0.036, 0.044, length);
    b.block('enamel', b.shop.trim, s * 0.35, 3.225, 0, 0.14, 0.14, length);
  }
  for (let z = 2 - length / 2; z < length / 2; z += 4) {
    b.block('vent', graphite, 0, 3.55, z, 0.55, 0.3, 3.97);
    b.block('vent', graphite, 0, 3.935, z, 1.39, 0.082, 3.75);
    for (let i = -4; i <= 4; i++)
      b.block('steel', silver, 0, 3.976, z + i * 0.406, 1.49, 0.045, 0.045);
    for (const s of sides) {
      b.block('enamel', shell, s * 1.84, 3.935, z, 2.08, 0.085, 3.88, 0.038);
      b.block('steel', b.shop.trim, s * 2.52, 3.98, z, 0.31, 0.022, 3.8);
      b.block('enamel', shell, s * 0.681, 3.2, z, 0.59, 0.19, 2.98, 0.062);
      b.block('steel', rubber, s * 0.681, 3.104, z, 0.41, 0.026, 2.76);
      b.block('lamp', 0, s * 0.681, 3.086, z, 0.343, 0.012, 2.69);
      for (const t of sides) {
        b.block('steel', graphite, s * 1.36, 3.28, z + t * 1.19, 0.695, 0.093, 0.122);
        b.block('steel', silver, s * 1.7, 3.54, z + t * 1.19, 0.067, 0.53, 0.122);
      }
    }
  }
  return b.finish();
}

// Each wall cassette is 3.58 m long, with a plinth and an overhead air return.
function cassette(b: Fabricator) {
  const { shell } = paint(b.shop);
  b.block('steel', rubber, 0, 1.56, 0.024, 3.59, 3.08, 0.048);
  for (const y of [0.17, 2.83]) {
    b.block('enamel', shell, 0, y, 0.202, 3.58, 0.33, 0.404, 0.051);
    b.block('steel', graphite, 0, y, 0.409, 3.38, 0.165, 0.022);
    for (const s of sides) {
      b.block('steel', brass, s * 1.51, y, 0.424, 0.032, 0.14, 0.011);
      b.block('amber', 0, s * 1.17, y, 0.424, 0.36, 0.066, 0.013);
      b.block('core', 0, s * 1.17, y, 0.432, 0.28, 0.022, 0.005);
    }
    for (let i = -8; i <= 8; i++)
      b.block('steel', silver, i * 0.1, y, 0.429, 0.027, 0.115, 0.014, 0, 0, -0.28);
  }
  for (const s of sides) {
    b.block('enamel', b.shop.trim, s * 1.72, 1.51, 0.166, 0.14, 2.34, 0.332);
    b.block('steel', brass, s * 1.72, 1.51, 0.339, 0.022, 2.33, 0.012);
  }
}

function utilityRack(b: Fabricator) {
  const { shell, pipe, returnPipe } = paint(b.shop);
  cassette(b);
  b.block('vent', 0, 0, 1.48, 0.06, 3.3, 2.34, 0.021);
  for (const s of sides) {
    b.block('steel', graphite, s * 1.13, 1.5, 0.115, 0.17, 2.32, 0.08);
    b.block('enamel', shell, s * 1.13, 1.51, 0.189, 0.083, 2.3, 0.089);
  }
  for (const [y, r, tint] of [
    [0.58, 0.091, silver],
    [0.92, 0.17, returnPipe],
    [1.38, 0.094, copper],
    [1.66, 0.08, brass],
    [2.12, 0.176, pipe],
    [2.48, 0.058, silver],
  ] as const) {
    b.rod('steel', tint, 0, y, 0.289, r, 3.57, 0, halfTurn);
    for (const s of sides) {
      b.rod('steel', graphite, s * 1.13, y, 0.289, r + 0.039, 0.122, 0, halfTurn);
      b.rod('steel', silver, s * 1.13, y, 0.289, r + 0.045, 0.067, 0, halfTurn);
    }
  }
  b.block('enamel', shell, 0, 1.39, 0.374, 1.32, 0.574, 0.188, 0.056);
  b.block('steel', b.shop.trim, 0, 1.39, 0.47, 1.16, 0.41, 0.022);
  for (let i = 0; i < 7; i++) {
    const x = i * 0.14 - 0.42;
    b.block('steel', rubber, x, 1.382, 0.492, 0.107, 0.33, 0.034);
    b.block(i < 5 ? 'guide' : 'amber', 0, x, 1.475, 0.512, 0.073, 0.043, 0.01);
    b.block('enamel', shell, x, 1.33, 0.513, 0.068, 0.084, 0.013);
  }
  return b.finish();
}

// Swept elbows turn from a longitudinal pipe up to a vertical riser.
function manifold(b: Fabricator) {
  const { shell, pipe, returnPipe } = paint(b.shop);
  cassette(b);
  for (const s of sides) {
    const c = s < 0 ? pipe : returnPipe;
    b.rod('steel', c, s * 1.09, 0.921, 0.298, 0.144, 1.38);
    b.rod('steel', c, s * 1.59, 1.94, 0.298, 0.144, 0.4, 0, halfTurn);
    b.add(
      new TorusGeometry(0.3, 0.144, 10, 16, halfTurn).rotateZ(s > 0 ? halfTurn : 0),
      'steel',
      c,
      s * 1.39,
      1.64,
      0.298,
    );
    for (const y of [0.61, 1.47]) {
      b.rod('steel', graphite, s * 1.09, y, 0.298, 0.189, 0.125);
      b.rod('steel', brass, s * 1.09, y, 0.298, 0.195, 0.055);
    }
    b.rod('steel', silver, s * 0.536, 1.07, 0.293, 0.123, 1.125, 0, halfTurn);
    b.rod('steel', brass, s * 1.09, 1.07, 0.47, 0.105, 0.317, halfTurn);
    b.add(new TorusGeometry(0.25, 0.029, 6, 24), 'enamel', 0xc64e23, s * 1.09, 1.07, 0.66);
    for (let i = 0; i < 3; i++)
      b.block('steel', brass, s * 1.09, 1.07, 0.66, 0.47, 0.03, 0.03, 0, 0, (i * Math.PI) / 3);
    b.rod('steel', silver, s * 1.09, 1.07, 0.68, 0.054, 0.076, halfTurn);
    b.rod('steel', brass, s * 1.09, 1.07, 0.728, 0.024, 0.024, halfTurn);
  }
  b.block('enamel', shell, 0, 1.51, 0.31, 1.17, 2.12, 0.53, 0.123);
  b.block('steel', b.shop.trim, 0, 1.51, 0.572, 0.974, 1.88, 0.059, 0.03);
  for (const s of sides) {
    const x = s * 0.24;
    b.rod('steel', brass, x, 2.1, 0.625, 0.207, 0.069, halfTurn);
    b.rod('enamel', ivory, x, 2.1, 0.664, 0.17, 0.011, halfTurn);
    for (let i = -4; i <= 4; i++) {
      const t = i * 0.49;
      b.block(
        'steel',
        graphite,
        x + 0.14 * Math.sin(t),
        2.1 + 0.14 * Math.cos(t),
        0.673,
        0.014,
        0.036,
        0.006,
        0,
        0,
        -t,
      );
    }
    b.block('enamel', 0xb03222, x + s * 0.043, 2.14, 0.68, 0.019, 0.164, 0.009, 0, 0, -0.78 * s);
    b.rod('steel', graphite, x, 2.1, 0.686, 0.027, 0.014, halfTurn);
    b.block('steel', rubber, x, 1.321, 0.618, 0.218, 0.861, 0.049);
    b.block(
      s > 0 ? 'guide' : 'amber',
      0,
      x,
      s > 0 ? 1.18 : 1.272,
      0.646,
      0.098,
      s > 0 ? 0.5 : 0.684,
      0.014,
    );
    for (let i = 0; i < 9; i++)
      b.block('enamel', ivory, x + s * 0.16, 0.943 + i * 0.095, 0.61, 0.063, 0.01, 0.015);
  }
  return b.finish();
}

function extractor(b: Fabricator) {
  const { shell } = paint(b.shop);
  cassette(b);
  b.block('enamel', shell, 0, 1.465, 0.134, 3.27, 2.213, 0.161, 0.077);
  b.rod('steel', rubber, 0, 1.21, 0.223, 0.807, 0.048, halfTurn);
  b.add(new TorusGeometry(0.774, 0.047, 8, 40), 'steel', b.shop.trim, 0, 1.21, 0.279);
  b.add(new TorusGeometry(0.708, 0.011, 6, 40), 'amber', 0, 0, 1.21, 0.267);
  for (let i = 0; i < 10; i++) {
    const t = (i * Math.PI) / 5;
    b.add(
      new BoxGeometry(0.225, 0.52, 0.025).rotateY(0.45).rotateZ(t + 0.25),
      'steel',
      silver,
      -0.417 * Math.sin(t),
      1.21 + 0.417 * Math.cos(t),
      0.321,
    );
  }
  b.rod('steel', graphite, 0, 1.21, 0.331, 0.197, 0.16, halfTurn);
  b.rod('steel', brass, 0, 1.21, 0.417, 0.146, 0.021, halfTurn);
  b.rod('enamel', b.shop.trim, 0, 1.21, 0.432, 0.117, 0.012, halfTurn);
  for (const s of sides) {
    b.block('steel', graphite, s * 0.923, 1.94, 0.31, 0.061, 3.03, 0.22);
    b.block('steel', b.shop.trim, s * 1.279, 1.39, 0.231, 0.507, 1.89, 0.054);
    for (let i = 0; i < 15; i++)
      b.block('steel', silver, s * 1.279, 0.56 + i * 0.117, 0.278, 0.462, 0.045, 0.089, 0, 0.34);
    b.block('steel', rubber, s * 1.279, 2.426, 0.246, 0.497, 0.148, 0.073);
    b.block('access', 0, s * 1.279, 2.426, 0.29, 0.315, 0.051, 0.035);
  }
  return b.finish();
}

function guard(b: Fabricator) {
  b.block('steel', brass, 0, 0, 0, 0.043, 1.56, 0.079);
  for (let i = -8; i <= 8; i++) b.block('steel', graphite, 0, i * 0.089, 0, 1.716, 0.016, 0.058);
  for (const s of sides) {
    b.block('enamel', b.shop.trim, 0, s * 0.76, 0, 1.76, 0.08, 0.113, 0.016);
    b.block('steel', silver, s * 0.851, 0, 0, 0.051, 1.5, 0.104);
    b.block('amber', 0, s * 0.61, -0.76, 0.057, 0.279, 0.027, 0.005);
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: '05',
  name: serviceName,
  plan,
  variants: serviceBays,
  parts: ['Ribs', 'Walkway', 'Extractor', 'Guard', 'Manifold', 'Utility rack'],
  views: {
    Ribs: [-2, 2, 8],
    Walkway: [5, 9, 3],
    Manifold: [3, 1, 7],
    Extractor: [-2, 1, 7],
    Guard: [3, 1, 7],
    'Utility rack': [3, 1, 7],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    return {
      Ribs: ribs(b, p.length),
      Walkway: walkway(b, p.length),
      Lining: lining(b, p.length),
      'Cable tray': cableTray(b, p.length),
      Extractor: extractor(b),
      Guard: guard(b),
      Manifold: manifold(b),
      'Utility rack': utilityRack(b),
    };
  },
};
