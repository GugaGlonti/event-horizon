import { PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import { interiorLayouts, interiorName, plan } from '@/engine/stations/kits/interiors';
import type { KitPlan } from '@/engine/stations/structureKit';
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

function furnishings(shop: Shop, layout: KitPlan) {
  const b = new Fabricator(shop);
  const haven = shop.style === 'Pelagos Haven';
  const orbital = shop.style === 'Solara Orbital';
  const helios = shop.style === 'Port Helios';
  const shell = haven ? 0xf0ebd4 : orbital ? 0xd4cac1 : ivory;
  const leather = haven ? 0x269889 : helios ? 0x9b3514 : orbital ? 0x923e29 : 0xc75925;
  const wood = haven ? 0xc19465 : orbital ? 0x823e21 : 0x9f542a;
  const trim = shop.trim;
  const ink = 0x092328;

  // A low floating concierge counter with walnut tambour, a brass belt and a scale orrery.
  b.block('steel', rubber, 0, 0.088, 0, 3.3, 0.176, 0.78, 0.061);
  b.block('amber', 0, 0, 0.141, 0, 3.31, 0.04, 0.8, 0.016);
  b.block('enamel', shell, 0, 0.49, 0, 3.47, 0.66, 0.9, 0.13);
  b.block('steel', brass, 0, 0.79, 0, 3.56, 0.07, 0.948, 0.034);
  b.block('enamel', trim, 0, 0.877, 0, 3.6, 0.129, 1, 0.056);
  b.block('enamel', shell, 0, 0.983, 0, 3.58, 0.129, 0.99, 0.056);
  b.block('lamp', 0, 0, 0.94, 0.498, 3.38, 0.013, 0.008);
  b.block('steel', ink, 0, 0.49, 0.449, 2.85, 0.54, 0.035, 0.015);
  for (let i = -21; i <= 21; i++)
    b.block('matte', wood, i * 0.064, 0.49, 0.477, 0.042, 0.499, 0.028);
  for (const s of sides) {
    b.block('steel', brass, s * 1.52, 0.484, 0.455, 0.027, 0.421, 0.014);
    b.rod('steel', graphite, s * 1.12, 0.496, -0.456, 0.09, 0.024, halfTurn);
  }
  b.rod('steel', brass, 1.15, 1.077, 0, 0.173, 0.059);
  b.rod('steel', brass, 1.15, 1.185, 0, 0.012, 0.16);
  b.add(new SphereGeometry(0.117, 20, 12), 'enamel', trim, 1.15, 1.336, 0);
  for (const tilt of [-0.38, 0.69]) {
    b.add(
      new TorusGeometry(0.21, 0.009, 6, 40).rotateX(0.56).rotateZ(0.4).rotateY(tilt),
      'steel',
      brass,
      1.15,
      1.336,
      0,
    );
  }
  b.add(new SphereGeometry(0.036, 10, 6), 'amber', 0, 1.352, 1.355, 0.02);
  register(-0.94, 1.05);
  const Counter = b.finish();

  // Inset keys and a miniature route diagram, shared with the stand-alone ticket reader.
  function register(x: number, y: number) {
    b.block('steel', graphite, x, y + 0.226, 0, 0.77, 0.445, 0.255, 0.062);
    b.block('enamel', shell, x, y + 0.223, 0.02, 0.759, 0.428, 0.25, 0.053);
    b.block('matte', ink, x - 0.063, y + 0.238, 0.145, 0.549, 0.315, 0.026, 0.012);
    for (let i = 0; i < 5; i++) {
      const u = x - 0.249 + i * 0.095;
      b.rod(
        i === 3 ? 'amber' : 'guide',
        0,
        u,
        y + 0.265,
        0.16,
        i === 3 ? 0.02 : 0.011,
        0.006,
        halfTurn,
      );
      b.block('guide', 0, u, y + 0.21, 0.16, 0.046, 0.006, 0.003);
    }
    b.block('guide', 0, x - 0.06, y + 0.265, 0.16, 0.38, 0.005, 0.004);
    b.block('lamp', 0, x - 0.168, y + 0.338, 0.16, 0.228, 0.011, 0.003);
    b.block('amber', 0, x + 0.118, y + 0.128, 0.16, 0.09, 0.017, 0.003);
    for (const dy of [0.255, 0.351]) {
      b.rod('steel', graphite, x + 0.284, y + dy, 0.155, 0.037, 0.035, halfTurn);
      b.rod('steel', brass, x + 0.284, y + dy, 0.174, 0.027, 0.009, halfTurn);
    }
    b.block('steel', rubber, x + 0.288, y + 0.132, 0.155, 0.094, 0.035, 0.018);
    b.block('access', 0, x + 0.288, y + 0.132, 0.166, 0.057, 0.013, 0.005);
    b.block('steel', graphite, x, y + 0.035, 0.18, 0.72, 0.07, 0.12, 0.021);
    for (let i = 0; i < 12; i++)
      b.block(
        i === 11 ? 'amber' : 'enamel',
        shell,
        x - 0.297 + i * 0.054,
        y + 0.074,
        0.191,
        0.047,
        0.015,
        0.05,
      );
  }
  b.block('steel', graphite, 0, 0.052, 0, 0.88, 0.104, 0.68, 0.044);
  b.block('amber', 0, 0, 0.108, 0, 0.793, 0.02, 0.584);
  b.block('steel', graphite, 0, 0.124, 0, 0.793, 0.014, 0.584);
  b.block('enamel', trim, 0, 0.566, -0.074, 0.47, 0.898, 0.351, 0.072);
  b.block('enamel', shell, 0, 0.58, 0.095, 0.395, 0.85, 0.138, 0.047);
  b.block('steel', rubber, 0, 0.799, 0.167, 0.286, 0.091, 0.022, 0.01);
  b.block('guide', 0, 0, 0.806, 0.18, 0.233, 0.01, 0.006);
  for (let i = 0; i < 7; i++)
    b.block('steel', graphite, 0, 0.27 + i * 0.032, 0.166, 0.244, 0.013, 0.007);
  b.block('enamel', shell, 0, 1.046, 0, 0.86, 0.204, 0.65, 0.051);
  b.block('steel', brass, 0, 1.031, 0, 0.866, 0.02, 0.655);
  register(0, 1.15);
  const Terminal = b.finish();

  b.block('enamel', shell, 0, 0, 0, 0.19, 0.005, 0.14);
  b.block('enamel', trim, 0, 0.003, 0.052, 0.188, 0.002, 0.023);
  for (let i = 0; i < 14; i++)
    b.block(
      'enamel',
      ink,
      -0.07 + i * 0.01,
      0.003,
      0.006,
      i % 3 === 0 ? 0.007 : 0.003,
      0.002,
      0.041,
    );
  const Ticket = b.finish();

  b.block('steel', rubber, 0, 0.096, 0, 2.59, 0.192, 0.84, 0.065);
  b.block('amber', 0, 0, 0.117, 0.42, 2.39, 0.031, 0.023);
  b.block('enamel', shell, 0, 0.232, 0, 2.81, 0.171, 1, 0.084);
  b.block('steel', brass, 0, 0.305, 0, 2.72, 0.035, 0.949);
  b.block('enamel', shell, 0, 0.68, -0.404, 2.814, 0.911, 0.207, 0.097);
  for (const i of [-1, 0, 1]) {
    const x = i * 0.819;
    b.block('matte', leather, x, 0.409, 0.116, 0.807, 0.204, 0.751, 0.079);
    b.block('matte', trim, x, 0.815, -0.208, 0.809, 0.59, 0.22, 0.089, -0.125);
    b.block('matte', leather, x, 0.992, -0.09, 0.508, 0.113, 0.09, 0.042, -0.125);
    for (let j = -2; j <= 2; j++)
      b.block('matte', 0x542411, x + j * 0.117, 0.422, 0.492, 0.008, 0.072, 0.003);
  }
  for (const s of sides) {
    b.block('enamel', shell, 1.317 * s, 0.476, 0.017, 0.197, 0.485, 0.955, 0.088);
    b.block('matte', trim, 1.317 * s, 0.714, 0.05, 0.172, 0.074, 0.78, 0.036);
    b.block('steel', brass, 1.317 * s, 0.489, 0.492, 0.089, 0.129, 0.009);
    b.block('guide', 0, 1.317 * s, 0.51, 0.5, 0.057, 0.018, 0.009);
  }
  const Banquette = b.finish();

  b.rod('steel', graphite, 0, 0.038, 0, 0.322, 0.076);
  b.rod('steel', brass, 0, 0.088, 0, 0.198, 0.04);
  b.rod('enamel', trim, 0, 0.271, 0, 0.095, 0.345);
  b.block('steel', brass, 0, 0.456, 0, 1.292, 0.063, 0.667, 0.031);
  b.block('enamel', shell, 0, 0.517, 0, 1.332, 0.079, 0.692, 0.037);
  b.block('enamel', trim, -0.22, 0.575, 0, 0.324, 0.032, 0.277, 0.012);
  b.block('steel', brass, -0.27, 0.593, 0, 0.012, 0.006, 0.262);
  b.rod('steel', brass, 0.237, 0.57, 0, 0.147, 0.024);
  b.rod('enamel', shell, 0.237, 0.653, 0, 0.085, 0.139);
  b.rod('steel', 0x4c2114, 0.237, 0.724, 0, 0.071, 0.003);
  b.add(new TorusGeometry(0.038, 0.009, 6, 12), 'enamel', shell, 0.325, 0.66, 0);
  const tea = b.finish();

  // The centre luggage drawer is independent so its collider travels with the contents.
  b.block('steel', rubber, 0, 1.19, -0.336, 2.84, 2.36, 0.128, 0.05);
  for (const x of [-1.352, -0.607, 0.607, 1.352])
    b.block('enamel', shell, x, 1.19, 0, 0.12, 2.373, 0.767, 0.046);
  for (const y of [0.14, 0.914, 1.59, 2.285])
    b.block('enamel', shell, 0, y, 0, 2.84, y === 0.14 ? 0.28 : 0.15, 0.795, 0.057);
  b.block('lamp', 0, 0, 2.259, 0.401, 2.51, 0.021, 0.01);
  for (const [x, w] of [
    [-0.98, 0.605],
    [0, 1.063],
    [0.98, 0.605],
  ] as const) {
    for (const y of [0.56, 1.25, 1.932]) {
      if (!x && y === 0.56) continue;
      b.block('enamel', trim, x, y, 0.285, w, 0.516, 0.19, 0.04);
      b.block('steel', rubber, x, y - 0.097, 0.381, w * 0.43, 0.097, 0.012);
      b.block('steel', brass, x, y - 0.074, 0.395, w * 0.385, 0.034, 0.025);
      b.block('amber', 0, x - w * 0.356, y + 0.162, 0.384, 0.066, 0.015, 0.014);
      for (let j = 0; j < 3; j++)
        b.block('steel', rubber, x + w * 0.26, y + 0.092 + j * 0.029, 0.381, 0.151, 0.012, 0.008);
    }
  }
  b.block('steel', rubber, 0, 0.916, 0.4, 0.297, 0.114, 0.024);
  b.block('access', 0, 0, 0.916, 0.419, 0.173, 0.029, 0.015);
  const Lockers = b.finish();

  b.block('steel', graphite, 0, -0.209, 0, 1.034, 0.09, 0.657, 0.035);
  b.block('enamel', trim, 0, 0.002, 0.276, 1.035, 0.488, 0.114, 0.035);
  b.block('steel', brass, 0, -0.076, 0.343, 0.4, 0.042, 0.021);
  b.block('guide', 0, 0, 0.104, 0.334, 0.14, 0.012, 0.01);
  b.block('enamel', leather, 0, -0.028, -0.057, 0.833, 0.273, 0.412, 0.052);
  for (const x of [-0.248, 0.248])
    b.block('steel', brass, x, -0.028, -0.057, 0.054, 0.28, 0.422, 0.021);
  const Tray = b.finish();

  b.rod('steel', rubber, 0, 0.046, 0, 0.325, 0.092);
  b.rod('enamel', shell, 0, 0.351, 0, 0.378, 0.543);
  b.rod('steel', brass, 0, 0.574, 0, 0.386, 0.033);
  b.rod('matte', 0x3e2318, 0, 0.628, 0, 0.311, 0.014);
  for (let i = 0; i < 34; i++) {
    const a = 2.4 * i,
      r = 0.105 + (i % 6) * 0.024,
      tilt = 0.25 + 0.12 * (i % 8);
    const y = 1.37 - 0.5 * tilt;
    const c = haven && i % 4 === 0 ? 0xc25558 : i % 3 === 0 ? 0x668645 : 0x24584a;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    b.rod('matte', 0x395438, x, (y + 0.615) / 2, z, 0.012, y - 0.615);
    b.leaf(x, y, z, c, a, tilt, 0.453);
  }
  const Planter = b.finish();
  return {
    Counter,
    Terminal,
    Ticket,
    Banquette,
    'Tea table': tea,
    Lockers,
    Tray,
    Planter,
    ...room(b, shell, wood, layout),
  };
}

function room(b: Fabricator, shell: number, wood: number, layout: KitPlan) {
  const { style, trim } = b.shop;
  const bright = style === 'Pelagos Haven';
  const orbital = style === 'Solara Orbital';
  const bays = [-4, 0, 4];
  b.block('deck', rubber, 0, -0.116, 0, 9, 0.128, 12);
  for (const s of sides) {
    for (let i = 0; i < 12; i++) {
      const z = i - 5.5;
      for (const [x, w] of [
        [0.806, 1.608],
        [2.28, 0.94],
        [3.625, 1.738],
      ] as const)
        b.block('deck', bright ? 0xbbada2 : 0x575965, s * x, -0.029, z, w, 0.058, 0.993, 0.01);
    }
    b.block('deck', silver, s * 1.72, -0.028, 0, 0.226, 0.055, 12);
    b.block('deck', rubber, s * 1.72, 0.001, 0, 0.161, 0.004, 12);
    b.block('guide', 0, s * 1.72, 0.005, 0, 0.064, 0.005, 12);
    b.block('white', 0, s * 1.72, 0.008, 0, 0.024, 0.002, 12);
    for (const z of bays) b.block('deck', brass, s * 2.83, 0.002, z, 0.017, 0.004, 3.98);
  }
  // The contact patches share the deck batch and disappear during the mirror pass.
  for (const item of layout.pieces) {
    if (!item.solid || item.drive) continue;
    const [w, , d] = item.solid;
    const [x, , z] = item.at;
    b.add(new PlaneGeometry(w + 0.65, d + 0.85).rotateX(-halfTurn), 'shadow', 0, x, 0.011, z + 4);
  }
  const Deck = b.finish();

  b.block('glass', 0, 0.055, 2, 0, 0.045, 3.52, 12);
  for (const y of [0.137, 3.828]) {
    b.block('steel', graphite, 0.104, y, 0, 0.206, 0.272, 12);
    b.block('steel', brass, 0.211, y, 0, 0.016, 0.049, 12);
  }
  for (let i = -6; i <= 6; i++) {
    const z = i * 0.984;
    const wide = (i + 2) % 4 === 0;
    b.block(
      'steel',
      wide ? trim : graphite,
      0.104,
      2,
      z,
      wide ? 0.199 : 0.117,
      3.479,
      wide ? 0.122 : 0.067,
    );
    if (wide) {
      b.block('enamel', shell, 0.2, 2, z, 0.088, 3.45, 0.17, 0.036);
      b.block('amber', 0, 0.245, 2, z, 0.013, 2.964, 0.018);
    }
  }
  b.block('lamp', 0, 0.214, 0.25, 0, 0.031, 0.023, 12);
  const Panorama = b.finish('window');

  b.block('steel', graphite, -0.051, 2, 0, 0.102, 4, 12);
  for (const z of bays) {
    b.block('enamel', shell, -0.104, 2, z, 0.119, 3.62, 3.94, 0.054);
    b.block('enamel', trim, -0.131, 1.843, z, 0.096, 2.934, 3.563, 0.046);
    for (let i = -19; i <= 19; i++) {
      b.block(
        'matte',
        i % 3 === 0 ? wood : wood + 0x100702,
        -0.189,
        1.869,
        z + i * 0.09,
        0.044,
        2.746,
        0.049,
      );
    }
    b.block('steel', brass, -0.206, 3.189, z, 0.043, 0.058, 3.482);
    b.block('amber', 0, -0.22, 3.112, z, 0.023, 0.028, 3.456);
    b.block('enamel', trim, -0.178, 0.226, z, 0.128, 0.447, 3.96, 0.053);
    b.block('lamp', 0, -0.247, 0.157, z, 0.023, 0.052, 3.513);
  }
  // Brass planetary relief above the concierge desk.
  b.rod('steel', brass, -0.229, 2.273, 0, 0.581, 0.032, 0, halfTurn);
  b.rod('enamel', trim, -0.255, 2.273, 0, 0.555, 0.025, 0, halfTurn);
  b.rod('lamp', 0, -0.273, 2.273, 0, 0.238, 0.018, 0, halfTurn);
  b.rod('enamel', trim, -0.289, 2.298, 0.066, 0.213, 0.019, 0, halfTurn);
  b.add(
    new TorusGeometry(0.66, 0.021, 6, 56).scale(1, 0.22, 1).rotateZ(0.37).rotateY(-halfTurn),
    'steel',
    brass,
    -0.322,
    2.273,
    0,
  );
  for (const s of sides)
    for (let j = 0; j < 3; j++)
      b.block(
        'steel',
        brass,
        -0.232,
        2.273 - j * 0.095,
        s * (1.114 - j * 0.072),
        0.031,
        0.034,
        0.814 - j * 0.144,
      );
  const Wainscot = b.finish();

  for (const z of bays) {
    b.block('glass', 0, 0, 3.911, z, 3.06, 0.023, 3.963);
    b.block('steel', brass, 0, 3.861, z, 3.13, 0.185, 0.092);
    for (const s of sides) {
      b.block('enamel', shell, s * 2.995, 3.869, z, 3, 0.178, 3.994, 0.039);
      b.block('enamel', trim, s * 1.493, 3.899, z, 0.151, 0.199, 3.996, 0.044);
      b.block('steel', brass, s * 1.378, 3.902, z, 0.062, 0.105, 3.995);
      b.block('steel', trim, 0, 3.9, z + s * 1.94, 3.014, 0.175, 0.119);
      b.block('steel', graphite, s * 3.183, 3.956, z, 1.98, 0.034, 3.697, 0.016);
      b.block('enamel', trim, s * 3.18, 3.973, z, 1.863, 0.026, 3.572, 0.01);
      b.block('vent', 0, s * 2.964, 3.992, z, 1.172, 0.006, 3.281);
      b.block('amber', 0, s * 3.77, 3.99, z, 0.035, 0.005, 3.19);
      b.block('vent', 0, s * 1.75, 3.781, z, 0.47, 0.031, 3.859);
      b.block('steel', brass, s * 2.99, 3.765, z, 1.35, 0.065, 0.762, 0.027);
      b.block('lamp', 0, s * 2.99, 3.731, z, 1.262, 0.013, 0.689);
      b.block('enamel', trim, s * 4.095, 3.74, z, 0.388, 0.216, 3.967, 0.067);
      b.block('amber', 0, s * 4.095, 3.629, z, 0.075, 0.009, 3.961);
      b.rod('steel', brass, s * 0.99, 3.556, z, 0.022, 0.408);
    }
    b.ring('steel', brass, 0, 3.384, z, 0.99, 0.079);
    b.ring('amber', 0, 0, 3.347, z, 0.991, 0.062);
    b.ring('core', 0, 0, 3.298, z, 0.99, 0.027);
    if (orbital) {
      b.rod('steel', brass, 0, 3.595, z, 0.022, 0.314);
      b.ring('lamp', 0, 0, 3.453, z, 0.59, 0.024);
      b.rod('enamel', trim, 0, 3.48, z, 0.6, 0.043);
    }
  }
  const Canopy = b.finish();
  return { Deck, Panorama, Wainscot, Canopy };
}

export const kit: KitSpec = {
  id: '06',
  name: interiorName,
  plan,
  models: furnishings,
  variants: interiorLayouts,
  parts: ['Counter', 'Terminal', 'Banquette', 'Tea table', 'Lockers', 'Planter'],
  views: {
    Counter: [4, 2.4, 8],
    Terminal: [-4, 2.4, 8],
    Banquette: [4, 3.4, 8],
    'Tea table': [-4, 4, 8],
    Lockers: [-4, 2.5, 8],
    Planter: [4, 2, 8],
  },
};
