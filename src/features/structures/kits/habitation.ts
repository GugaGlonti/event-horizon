import { CylinderGeometry, PlaneGeometry } from 'three';
import { habitationName, plan, residences } from '@/engine/stations/kits/habitation';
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

function models(shop: Shop, layout: KitPlan) {
  const b = new Fabricator(shop);
  const orbital = shop.style === 'Solara Orbital',
    haven = shop.style === 'Pelagos Haven';
  const linen = haven ? 0xfcf1d8 : 0xffebd8,
    wood = haven ? 0xc79050 : orbital ? 0x754533 : 0xa3613b;
  const blanket = haven
    ? 0x38a08e
    : orbital
      ? 0xaf6432
      : shop.style === 'Port Helios'
        ? 0xbc470c
        : 0x17616a;
  const trim = shop.trim;
  const ember = haven ? 0xd46750 : 0xcf642e;

  // Ribbed headboard, inset reading lamps and a folded runner across the duvet.
  b.block('steel', rubber, 0, 0.108, 0, 1.81, 0.212, 2.218, 0.08);
  b.block('amber', 0, 0, 0.172, 0, 1.85, 0.039, 2.24, 0.018);
  b.block('enamel', ivory, 0, 0.261, 0, 2.05, 0.162, 2.44, 0.076);
  b.block('matte', linen, 0, 0.414, 0, 1.96, 0.169, 2.355, 0.075);
  b.block('matte', blanket, 0, 0.508, 0.195, 2.015, 0.164, 2.031, 0.076);
  b.block('matte', linen, 0, 0.571, -0.662, 2.015, 0.085, 0.276, 0.042);
  b.block('matte', ember, 0, 0.581, 0.831, 2.027, 0.073, 0.397, 0.036);
  for (const z of [0.682, 0.721, 0.942, 0.981])
    b.block('matte', linen, 0, 0.618, z, 1.978, 0.008, 0.013);
  for (const s of sides) {
    b.block('matte', linen, s * 0.478, 0.633, -0.929, 0.909, 0.234, 0.409, 0.115, -0.25);
    b.block('matte', ember, s * 0.645, 0.724, -0.696, 0.365, 0.298, 0.196, 0.085, -0.25);
    b.block('matte', blanket, s * 0.982, 0.437, 0.193, 0.043, 0.213, 1.962, 0.02);
    b.block('matte', ember, s * 0.994, 0.445, 0.831, 0.048, 0.281, 0.391, 0.023);
    const x = s * 1.328;
    b.block('steel', graphite, x, 0.074, -0.8, 0.438, 0.139, 0.435, 0.047);
    b.block('enamel', trim, x, 0.353, -0.8, 0.552, 0.489, 0.548, 0.055);
    b.block('enamel', ivory, x, 0.599, -0.8, 0.568, 0.076, 0.57, 0.036);
    b.block('steel', brass, x, 0.435, -0.521, 0.142, 0.019, 0.021);
    b.rod('steel', brass, x, 0.664, -0.8, 0.149, 0.055);
    b.rod('steel', brass, x, 0.909, -0.8, 0.022, 0.441);
    b.add(new CylinderGeometry(0.123, 0.172, 0.252, 28), 'lamp', 0, x, 1.133, -0.8);
    b.rod('steel', brass, x, 1.269, -0.8, 0.137, 0.025);
    b.rod('steel', brass, x, 1.011, -0.8, 0.181, 0.019);
  }
  b.block('enamel', ivory, 0, 1.55, -1.22, 3.35, 3.1, 0.19, 0.087);
  b.block('enamel', trim, 0, 1.65, -1.116, 3.14, 2.756, 0.053, 0.025);
  for (let i = -9; i <= 9; i++)
    b.block('matte', wood, i * 0.159, 1.657, -1.071, 0.133, 1.313, 0.075, 0.026);
  b.block('matte', blanket, 0, 0.966, -1.023, 2.034, 0.897, 0.216, 0.105);
  b.block('amber', 0, 0, 2.914, -1.08, 2.884, 0.036, 0.027);
  b.block('steel', brass, 0, 2.559, -1.089, 2.03, 0.451, 0.026, 0.012);
  b.block('enamel', trim, 0, 2.556, -1.071, 1.97, 0.403, 0.016);
  const bed = b.finish();

  // Open-front individual pressurised berths, oriented along the window.
  b.block('steel', graphite, 0, 0.106, 0, 1.86, 0.209, 2.62, 0.054);
  b.block('enamel', ivory, 0, 0.273, 0, 2.025, 0.195, 2.793, 0.091);
  b.block('matte', blanket, -0.054, 0.441, 0, 1.812, 0.158, 2.371, 0.077);
  b.block('matte', linen, -0.065, 0.588, -0.913, 1.42, 0.155, 0.435, 0.076);
  b.block('matte', ember, -0.054, 0.519, 0.855, 1.794, 0.042, 0.401, 0.02);
  b.block('enamel', trim, 0.894, 1.161, 0, 0.208, 1.415, 2.717, 0.066);
  for (const s of sides) {
    b.block('enamel', ivory, 0, 1.136, s * 1.288, 2.018, 1.568, 0.209, 0.092);
    b.block('enamel', trim, -1.001, 1.152, s * 1.278, 0.066, 1.431, 0.154, 0.03);
    b.block('lamp', 0, -1.036, 1.194, s * 1.278, 0.011, 1.146, 0.035);
    b.block('steel', brass, -0.991, 0.3, s * 1.14, 0.064, 0.045, 0.182);
  }
  b.block('enamel', ivory, 0, 1.94, 0, 2.029, 0.225, 2.796, 0.101);
  b.block('steel', brass, -1.018, 1.958, 0, 0.041, 0.219, 1.213, 0.02);
  b.block('lamp', 0, 0.014, 1.819, 0.02, 1.28, 0.032, 0.458);
  b.block('steel', graphite, 0.78, 1.189, 0.23, 0.041, 0.574, 0.995);
  for (let i = 0; i < 5; i++)
    b.block(
      i ? 'guide' : 'amber',
      0,
      0.757,
      1.369 - i * 0.084,
      0.159,
      0.015,
      0.013,
      0.644 - 0.084 * i,
    );
  const pod = b.finish();

  b.block('steel', rubber, 0, 0.107, 0, 2.438, 0.211, 0.926, 0.051);
  b.block('amber', 0, 0, 0.144, 0.461, 2.206, 0.035, 0.034);
  b.block('enamel', ivory, 0, 0.238, 0, 2.689, 0.165, 1.13, 0.082);
  b.block('enamel', ivory, 0, 0.699, -0.435, 2.685, 1.017, 0.252, 0.117);
  for (const s of sides) {
    b.block('matte', blanket, s * 0.56, 0.389, 0.128, 1.096, 0.182, 0.871, 0.087);
    b.block('matte', blanket, s * 0.56, 0.816, -0.241, 1.098, 0.718, 0.26, 0.124, -0.141);
    b.block('enamel', ivory, s * 1.238, 0.467, 0, 0.212, 0.486, 1.096, 0.099);
    b.block('steel', brass, s * 1.238, 0.708, 0.041, 0.153, 0.041, 0.945, 0.02);
    b.block('matte', ember, s * 0.883, 0.795, -0.016, 0.426, 0.475, 0.226, 0.103, -0.24, s * 0.142);
  }
  const seat = b.finish();

  b.block('enamel', ivory, 0, 1.255, 0, 1.748, 2.51, 0.902, 0.101);
  for (const s of sides) {
    b.block('enamel', trim, s * 0.397, 1.267, 0.45, 0.789, 2.319, 0.072, 0.036);
    b.block('steel', brass, s * 0.097, 1.113, 0.51, 0.035, 0.464, 0.045, 0.016);
    for (let j = 0; j < 7; j++)
      b.block('steel', graphite, s * 0.408, 2.195 - j * 0.038, 0.487, 0.571, 0.017, 0.007);
    b.rod('access', 0, s * 0.094, 1.43, 0.492, 0.022, 0.014, halfTurn);
  }
  b.block('amber', 0, 0, 0.097, 0.452, 1.507, 0.035, 0.034);
  const Wardrobe = b.finish();

  b.block('enamel', trim, 0, 1.048, -0.404, 3.47, 2.096, 0.143);
  b.block('enamel', ivory, 0, 0.455, 0, 3.47, 0.913, 0.941, 0.067);
  b.block('steel', brass, 0, 0.946, 0, 3.47, 0.069, 0.962, 0.025);
  for (const x of [-1.254, -0.418, 0.418, 1.254]) {
    b.block('enamel', trim, x, 0.467, 0.469, 0.816, 0.686, 0.04, 0.019);
    b.block('steel', brass, x, 0.719, 0.507, 0.206, 0.029, 0.045);
    b.block('enamel', ivory, x, 2.087, -0.18, 0.815, 0.817, 0.581, 0.059);
    b.block('lamp', 0, x, 1.675, -0.154, 0.71, 0.019, 0.186);
  }
  b.block('steel', rubber, -0.809, 0.986, 0.064, 1.136, 0.018, 0.685);
  for (const x of [-1.054, -0.566]) b.ring('amber', 0, x, 0.996, 0.087, 0.19, 0.009);
  b.block('steel', graphite, 0.94, 1.251, -0.103, 0.656, 0.528, 0.412, 0.066);
  b.block('enamel', trim, 0.94, 1.369, 0.137, 0.653, 0.238, 0.138, 0.047);
  b.block('guide', 0, 0.94, 1.402, 0.212, 0.318, 0.04, 0.013);
  b.rod('steel', brass, 0.94, 1.233, 0.094, 0.049, 0.103);
  b.rod('enamel', linen, 0.94, 1.068, 0.137, 0.102, 0.164);
  const Galley = b.finish();
  b.block('enamel', trim, 0, 0.438, 0, 1.862, 0.871, 0.415, 0.081);
  b.block('enamel', ivory, 0, 0.88, 0, 2.156, 0.116, 0.689, 0.052);
  b.block('steel', brass, 0, 0.826, 0, 2.016, 0.034, 0.664);
  const Bar = b.finish();
  for (const s of sides) b.block('enamel', trim, 0, 1.301, s * 1.016, 0.12, 2.597, 0.098, 0.032);
  for (let i = -9; i <= 9; i++) b.block('matte', wood, 0, 1.301, i * 0.101, 0.074, 2.582, 0.051);
  const Screen = b.finish();
  b.block('glass', 0, 0, 0, 0, 0.026, 2.618, 1.642);
  b.block('enamel', trim, 0, -0.091, 0, 0.044, 1.79, 1.636, 0.017);
  for (const s of sides) {
    b.block('steel', brass, 0, 0, 0.797 * s, 0.074, 2.612, 0.058);
    b.block('steel', brass, 0, 1.273 * s, 0, 0.074, 0.067, 1.652);
    b.block('enamel', ivory, 0, -0.115, 0.643 * s, 0.109, 0.588, 0.074, 0.026);
    b.block('guide', 0, 0, -0.099, 0.643 * s, 0.114, 0.036, 0.031);
  }
  const Privacy = b.finish();
  return {
    'Suite bed': bed,
    'Sleep pod': pod,
    'Window seat': seat,
    Wardrobe,
    Galley,
    Bar,
    Screen,
    Privacy,
    Washroom: bath(b),
    ...shell(b, layout),
  };
}
function bath(b: Fabricator) {
  const trim = b.shop.trim;
  // Walk-in shower, wall-hung WC and a round, backlit looking glass.
  b.block('enamel', ivory, 0, 1.46, -1.82, 3.257, 2.911, 0.1, 0.049);
  b.block('glass', 0, 0, 1.46, 1.82, 3.257, 2.911, 0.061);
  b.block('glass', 0, -1.59, 1.46, -0.88, 0.061, 2.911, 1.88);
  b.block('glass', 0, 0.41, 1.135, -1.2, 0.04, 2.269, 1.125);
  b.block('steel', brass, 0.41, 1.135, -0.64, 0.06, 2.269, 0.058);
  for (const x of [-1.59, 1.568]) {
    b.block('enamel', trim, x, 1.46, 1.82, 0.094, 2.911, 0.108, 0.031);
  }
  for (const y of [0.123, 2.81]) {
    b.block('enamel', trim, 0, y, 1.82, 3.254, 0.223, 0.114, 0.046);
    b.block('enamel', trim, -1.59, y, -0.88, 0.117, 0.223, 1.88, 0.046);
  }
  for (let i = 0; i < 15; i++) {
    b.block('enamel', ivory, 0, 0.499 + i * 0.09, 1.822, 3.161, 0.052, 0.082);
    b.block('enamel', ivory, -1.59, 0.499 + i * 0.09, -0.88, 0.082, 0.052, 1.849);
  }
  b.block('steel', brass, -0.84, 2.49, 1.84, 1.516, 0.366, 0.069, 0.03);
  b.block('enamel', trim, 1.2, 0.394, 1.11, 0.85, 0.77, 1.179, 0.083);
  b.block('enamel', ivory, 1.2, 0.805, 1.11, 0.856, 0.157, 1.178, 0.074);
  b.rod('steel', silver, 1.12, 0.889, 1.11, 0.314, 0.014);
  b.rod('enamel', ivory, 1.12, 0.907, 1.11, 0.254, 0.024);
  b.rod('steel', brass, 1.47, 1.018, 1.11, 0.029, 0.264);
  b.rod('steel', brass, 1.316, 1.147, 1.11, 0.03, 0.337, 0, halfTurn);
  b.rod('lamp', 0, 1.55, 1.812, 1.11, 0.472, 0.034, 0, halfTurn);
  b.rod('steel', silver, 1.526, 1.812, 1.11, 0.425, 0.023, 0, halfTurn);
  b.rod('enamel', ivory, -0.98, 0.25, -1.27, 0.343, 0.464);
  b.block('enamel', ivory, -0.98, 0.504, -1.546, 0.663, 0.323, 0.318, 0.106);
  b.block('enamel', ivory, -0.98, 0.459, -1.197, 0.706, 0.109, 0.794, 0.054);
  b.block('steel', brass, -0.98, 0.873, -1.743, 0.31, 0.16, 0.054);
  b.rod('steel', brass, 1.02, 1.146, -1.71, 0.033, 2.28);
  b.rod('steel', brass, 1.02, 2.274, -1.268, 0.038, 0.961, halfTurn);
  b.rod('steel', graphite, 1.02, 2.227, -0.82, 0.325, 0.098);
  b.rod('lamp', 0, 1.02, 2.172, -0.82, 0.28, 0.02);
  b.block('steel', graphite, 1.02, 0.983, -1.667, 0.266, 0.489, 0.071, 0.032);
  for (const y of [0.845, 0.96, 1.075]) b.rod('guide', 0, 1.02, y, -1.629, 0.032, 0.011, halfTurn);
  return b.finish();
}

function shell(b: Fabricator, layout: KitPlan) {
  const { style, trim } = b.shop;
  const haven = style === 'Pelagos Haven';
  const gold = style === 'Solara Orbital' ? brass : trim;
  const wood = haven ? 0xbc9567 : 0x9d5b32;
  const panels = [-4, 0, 4];
  b.block('deck', rubber, 0, -0.116, 0, 10, 0.126, 12);
  for (const s of sides) {
    for (let i = 0; i < 12; i++) {
      b.block(
        'deck',
        haven ? 0xc0ad96 : 0x585762,
        s * 0.812,
        -0.029,
        i - 5.5,
        1.619,
        0.058,
        0.993,
        0.009,
      );
      for (let j = 0; j < 7; j++)
        b.block(
          'deck',
          j % 3 === 0 ? wood : wood + 0x100b06,
          s * (2.042 + j * 0.454),
          -0.028,
          i - 5.5,
          0.448,
          0.056,
          0.991,
        );
    }
    b.block('deck', silver, s * 1.72, -0.028, 0, 0.2, 0.056, 12);
    b.block('deck', rubber, s * 1.72, 0.001, 0, 0.143, 0.004, 12);
    b.block('guide', 0, s * 1.72, 0.004, 0, 0.069, 0.004, 12);
    b.block('white', 0, s * 1.72, 0.007, 0, 0.029, 0.003, 12);
  }
  for (const t of layout.pieces) {
    if (['Privacy', 'Deck', 'Panorama', 'Skylight', 'Lining', 'Screen'].includes(t.model)) continue;
    const bed = t.model === 'Suite bed' || t.model === 'Sleep pod';
    b.add(
      new PlaneGeometry(bed ? 3.48 : 1.455, bed ? 3.65 : 3.06).rotateX(-halfTurn),
      'shadow',
      0,
      t.at[0],
      0.011,
      t.at[2] + 4,
    );
  }
  const Deck = b.finish();
  b.block('glass', 0, 0.106, 2, 0, 0.021, 3.611, 12);
  for (let i = -6; i <= 6; i++) {
    b.block('steel', graphite, 0.099, 2, i * 0.989, 0.166, 3.875, 0.081);
    if (i % 4 === 2 || i % 4 === -2) {
      b.block('enamel', ivory, 0.123, 2, i * 0.989, 0.179, 3.903, 0.125, 0.031);
      b.block('amber', 0, 0.214, 2, i * 0.989, 0.011, 3.263, 0.027);
    }
  }
  for (const y of [0.153, 3.845]) {
    b.block('enamel', trim, 0.099, y, 0, 0.191, 0.304, 11.99, 0.052);
    b.block('steel', brass, 0.198, y, 0, 0.011, 0.029, 11.99);
  }
  const Panorama = b.finish('window');
  b.block('steel', graphite, -0.042, 2, 0, 0.084, 4, 12);
  for (const z of panels) {
    b.block('enamel', ivory, -0.091, 1.973, z, 0.131, 3.909, 3.952, 0.064);
    b.block('enamel', trim, -0.141, 1.735, z, 0.07, 2.972, 3.776, 0.034);
    for (let i = -15; i <= 15; i++)
      b.block('matte', wood, -0.171, 1.724, z + 0.118 * i, 0.046, 2.836, 0.094);
    b.block('amber', 0, -0.199, 0.186, z, 0.026, 0.045, 3.787);
  }
  const Lining = b.finish();
  for (const z of panels) {
    b.block('glass', 0, 0, 3.912, z, 3.03, 0.026, 3.972);
    for (const s of sides) {
      b.block('enamel', ivory, s * 3.25, 3.895, z, 3.49, 0.199, 3.984, 0.076);
      b.block('enamel', trim, s * 1.513, 3.845, z, 0.243, 0.279, 3.991, 0.064);
      b.block('steel', brass, s * 1.372, 3.849, z, 0.053, 0.136, 3.992);
      b.block('enamel', gold, 0, 3.868, z + 1.891 * s, 3.021, 0.239, 0.21, 0.068);
      b.block('vent', 0, s * 3.02, 3.992, z, 1.75, 0.014, 2.267);
      b.block('steel', graphite, s * 3.247, 3.787, z, 1.477, 0.066, 0.674, 0.031);
      b.block('lamp', 0, s * 3.247, 3.751, z, 1.39, 0.018, 0.587);
      b.block('enamel', trim, s * 4.631, 3.781, z, 0.501, 0.333, 3.978, 0.066);
      b.block('amber', 0, s * 4.631, 3.611, z, 0.147, 0.011, 3.881);
    }
  }
  for (const z of [-2, 2]) {
    for (const s of sides) b.rod('steel', brass, s * 0.911, 3.544, z, 0.019, 0.443);
    b.ring('steel', brass, 0, 3.371, z, 0.911, 0.073);
    b.ring('amber', 0, 0, 3.343, z, 0.911, 0.064);
    b.ring('lamp', 0, 0, 3.289, z, 0.911, 0.031);
  }
  const Skylight = b.finish();
  return { Deck, Panorama, Lining, Skylight };
}

export const kit: KitSpec = {
  id: '11',
  name: habitationName,
  plan,
  variants: residences,
  models,
  parts: ['Suite bed', 'Sleep pod', 'Window seat', 'Wardrobe', 'Galley', 'Washroom'],
  views: {
    'Suite bed': [4, 3.4, 8],
    'Sleep pod': [-8, 2, 3],
    'Window seat': [4, 2, 8],
    Wardrobe: [4, 3, 8],
    Galley: [4, 3, 8],
    Washroom: [-6, 5, 8],
  },
};
