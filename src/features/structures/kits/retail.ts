import { CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { plan, retailLayouts, retailName } from '@/engine/stations/kits/retail';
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

function palette(shop: Shop) {
  switch (shop.style) {
    case 'Solara Orbital':
      return { wood: 0x893e26, paint: 0x202534, cloth: 0xbc4731, trim: 0xeda84f, cream: 0xf2dad1 };
    case 'Pelagos Haven':
      return { wood: 0xba7745, paint: 0x14746c, cloth: 0x46a897, trim: 0xd49765, cream: 0xffe6c6 };
    case 'Port Helios':
      return { wood: 0x874329, paint: 0xb74411, cloth: 0xe69632, trim: silver, cream: 0xeacead };
    default:
      return { wood: 0xad592e, paint: shop.trim, cloth: 0xd95818, trim: brass, cream: ivory };
  }
}
function cup(b: Fabricator, x: number, y: number, z: number) {
  b.rod('enamel', ivory, x, y + 0.012, z, 0.119, 0.024);
  b.rod('enamel', ivory, x, y + 0.084, z, 0.071, 0.125);
  b.rod('matte', 0x542a1b, x, y + 0.148, z, 0.061, 0.005);
  b.add(new TorusGeometry(0.037, 0.011, 4, 12), 'enamel', ivory, x + 0.08, y + 0.088, z);
}
function bottle(b: Fabricator, x: number, y: number, z: number, c: number, scale = 1) {
  b.rod('enamel', c, x, y + 0.108 * scale, z, 0.073, 0.216 * scale);
  b.rod('matte', ivory, x, y + 0.112 * scale, z, 0.075, 0.087 * scale);
  b.add(new CylinderGeometry(0.034, 0.073, 0.06 * scale, 12), 'enamel', c, x, y + 0.243 * scale, z);
  b.rod('enamel', c, x, y + 0.31 * scale, z, 0.034, 0.084 * scale);
  b.rod('steel', brass, x, y + 0.358 * scale, z, 0.037, 0.025 * scale);
}
function pendant(b: Fabricator, x: number, y: number, z: number, drop: number) {
  const { paint, trim } = palette(b.shop);
  b.rod('steel', trim, x, y - drop / 2, z, 0.015, drop);
  b.add(new CylinderGeometry(0.079, 0.234, 0.197, 20), 'enamel', paint, x, y - drop, z);
  b.rod('steel', trim, x, y - drop - 0.09, z, 0.244, 0.029);
  b.rod('lamp', 0, x, y - drop - 0.112, z, 0.209, 0.029);
}
function booth(b: Fabricator) {
  const { wood, paint, cloth, trim, cream } = palette(b.shop);
  for (const s of sides) {
    const z = 1.23 * s;
    b.block('steel', graphite, 0, 0.157, z, 2.38, 0.314, 0.93, 0.039);
    b.block('enamel', cream, 0, 0.31, z, 2.52, 0.194, 0.946, 0.068);
    b.block('enamel', wood, 0, 0.628, z + s * 0.348, 2.53, 0.66, 0.24, 0.084);
    b.block('steel', trim, 0, 0.785, z + s * 0.479, 2.39, 0.039, 0.037);
    b.block('amber', 0, 0, 0.109, z + s * 0.469, 2.16, 0.037, 0.015);
    for (const f of sides) {
      b.block('amber', 0, f * 1.193, 0.109, z, 0.016, 0.034, 0.67);
      b.block('matte', cloth, 0.602 * f, 0.414, z - 0.065 * s, 1.173, 0.132, 0.789, 0.058);
    }
    for (let i = 0; i < 8; i++) {
      b.block(
        'matte',
        paint,
        (i - 3.5) * 0.298,
        0.688,
        z + 0.201 * s,
        0.286,
        0.49,
        0.142,
        0.058,
        -s * 0.13,
      );
    }
    b.rod('steel', trim, s * 0.71, 0.357, 0, 0.069, 0.71);
    b.rod('steel', graphite, s * 0.71, 0.04, 0, 0.265, 0.069);
  }
  b.block('steel', trim, 0, 0.676, 0, 2.232, 0.105, 0.953, 0.049);
  b.block('enamel', cream, 0, 0.719, 0, 2.22, 0.063, 0.94, 0.03);
  for (const s of sides) {
    b.block('matte', paint, s * 0.618, 0.753, 0, 0.637, 0.005, 0.79);
    cup(b, s * 0.619, 0.76, 0.197 * s);
    b.rod('enamel', ivory, s * 0.619, 0.769, -0.156 * s, 0.166, 0.024);
    b.rod('matte', 0xd37518, s * 0.619, 0.797, -0.156 * s, 0.115, 0.039);
  }
  b.rod('enamel', wood, 0, 0.849, 0, 0.096, 0.2);
  for (let i = 0; i < 15; i++) {
    const a = 2.4 * i;
    b.leaf(
      0.069 * Math.sin(a),
      1.032,
      0.069 * Math.cos(a),
      i % 2 ? 0x557121 : 0x308653,
      a,
      0.65,
      0.156,
    );
  }
  return b.finish();
}

function vending(b: Fabricator) {
  const { paint, cloth, trim, cream } = palette(b.shop);
  b.block('steel', rubber, 0, 0.1, 0, 1.422, 0.2, 0.961, 0.05);
  b.block('enamel', paint, 0, 1.323, -0.167, 1.56, 2.405, 0.657, 0.094);
  b.block('enamel', cream, 0, 2.273, 0.205, 1.54, 0.513, 0.612, 0.059);
  b.block('steel', trim, 0, 2.28, 0.511, 1.389, 0.314, 0.017);
  b.block('steel', rubber, 0, 1.38, 0.185, 1.38, 1.257, 0.102);
  for (const s of sides)
    b.block('enamel', cream, s * 0.661, 1.31, 0.31, 0.211, 1.597, 0.371, 0.038);
  b.block('glass', 0, 0, 1.418, 0.515, 1.135, 1.194, 0.01);
  for (let i = 0; i < 3; i++) {
    const y = 0.86 + i * 0.394;
    b.block('steel', trim, 0, y, 0.371, 1.146, 0.035, 0.28);
    b.block('guide', 0, 0, y, 0.512, 1.083, 0.014, 0.006);
    for (let j = 0; j < 5; j++)
      bottle(
        b,
        (j - 2) * 0.209,
        y + 0.021,
        0.358,
        [cloth, petrol, 0xe29d15][(i + j) % 3] ?? cloth,
        0.884,
      );
  }
  b.block('steel', graphite, 0, 0.292, 0.298, 1.508, 0.317, 0.406, 0.041);
  b.block('amber', 0, 0, 0.263, 0.503, 0.981, 0.037, 0.018);
  b.block('steel', rubber, 0.654, 1.252, 0.511, 0.172, 0.42, 0.056);
  b.block('access', 0, 0.654, 1.27, 0.546, 0.124, 0.038, 0.007);
  return b.finish();
}
function tray(b: Fabricator) {
  b.block('steel', graphite, 0, 0, 0, 0.93, 0.066, 0.38, 0.026);
  b.block('guide', 0, 0, 0, 0.192, 0.741, 0.016, 0.007);
  for (const s of sides) bottle(b, s * 0.145, 0.033, 0, s === 1 ? petrol : 0xb83818, 0.688);
  return b.finish();
}

type Tenant = 'Café' | 'Restaurant' | 'Shop' | 'Bar' | 'Market';
function storefront(b: Fabricator, name: Tenant) {
  const { wood, paint, cloth, trim, cream } = palette(b.shop);
  const canopy = {
    Café: paint,
    Market: cloth,
    Restaurant: 0xad352a,
    Shop: 0x2a6670,
    Bar: 0x3d3244,
  }[name];
  // The split fascia leaves a head-height sightline down the staff aisle.
  b.block('enamel', cream, 0, 1.492, -1.356, 3.8, 2.924, 0.487, 0.069);
  b.block('enamel', canopy, 0, 1.592, -1.112, 3.506, 2.376, 0.104, 0.049);
  b.block('steel', graphite, 0, 0.098, 1.132, 3.53, 0.196, 0.823, 0.044);
  b.block('enamel', canopy, 0, 0.545, 1.12, 3.69, 0.872, 0.893, 0.079);
  b.block('steel', trim, 0, 0.914, 1.12, 3.725, 0.081, 0.95, 0.038);
  b.block('enamel', name === 'Bar' ? wood : cream, 0, 0.982, 1.12, 3.728, 0.084, 0.962, 0.038);
  b.block('amber', 0, 0, 0.144, 1.568, 3.49, 0.044, 0.026);
  for (let i = 0; i < 23; i++) {
    b.block('steel', i % 3 === 0 ? trim : wood, (i - 11) * 0.151, 0.54, 1.571, 0.084, 0.583, 0.027);
  }
  for (const s of sides) {
    b.rod('steel', trim, s * 1.791, 1.877, 1.07, 0.049, 1.879);
    b.rod('steel', graphite, s * 1.791, 1.113, 1.07, 0.083, 0.176);
  }
  b.block('enamel', canopy, 0, 2.914, 0.103, 3.98, 0.401, 3.354, 0.105);
  b.block('steel', trim, 0, 2.94, 1.784, 2.625, 0.549, 0.081, 0.031);
  b.block('amber', 0, 0, 2.713, 1.655, 3.78, 0.047, 0.045);
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * 0.227;
    b.block(
      'enamel',
      i % 2 || name === 'Bar' ? canopy : cream,
      x,
      3.131,
      0.222,
      0.226,
      0.139,
      3.024,
      0,
      0.055,
    );
    if (name === 'Market' || name === 'Café')
      b.block('enamel', i % 2 ? canopy : cream, x, 2.749, 1.756, 0.225, 0.365, 0.096, 0.041);
  }
  for (const x of [-1.183, 0, 1.183]) pendant(b, x, 2.72, 0.81, 0.551);

  // Stock the rear shelves with each tenant's inventory.
  for (const [i, y] of [0.819, 1.34, 1.861].entries()) {
    b.block('enamel', wood, 0, y, -0.929, 3.457, 0.066, 0.377);
    b.block('lamp', 0, 0, y - 0.039, -0.782, 3.274, 0.019, 0.02);
    for (let j = 0; j < 9; j++) {
      const x = (j - 4) * 0.367;
      const tint = [ivory, cloth, paint, 0x849b38, 0xc26328][(i * 9 + j) % 5] ?? cream;
      if (name === 'Bar') bottle(b, x, y + 0.035, -0.886, tint, j % 2 ? 1.15 : 0.911);
      else {
        const height = j % 3 === 0 ? 0.34 : 0.27;
        b.block('matte', tint, x, y + 0.034 + height / 2, -0.92, 0.293, height, 0.244);
        b.block('enamel', cream, x, y + 0.17, -0.794, 0.127, 0.061, 0.009);
      }
    }
  }
  if (name === 'Market') {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.811;
      b.block('enamel', wood, x, 1.099, 1.096, 0.782, 0.154, 0.72);
      for (let j = 0; j < 9; j++) {
        const color = [0xe68c16, 0xbe3710, 0x7f9d1c, 0x843453][i] ?? cloth;
        b.add(
          new SphereGeometry(0.111, 7, 5),
          'matte',
          color,
          x + ((j % 3) - 1) * 0.233,
          1.221 + (j === 4 ? 0.079 : 0),
          1.114 + (Math.floor(j / 3) - 1) * 0.231,
        );
      }
    }
  } else if (name === 'Shop') {
    for (const [i, c] of [cloth, cream, paint].entries()) {
      const x = (i - 1) * 1.019;
      b.block('enamel', c, x, 1.275, 1.069, 0.696, 0.49, 0.367, 0.065);
      b.block('steel', graphite, x, 1.551, 1.069, 0.223, 0.071, 0.066, 0.021);
      for (const s of sides)
        b.block('steel', trim, x + s * 0.212, 1.275, 1.069, 0.05, 0.497, 0.373);
    }
  } else if (name === 'Restaurant') {
    for (const x of [-1.1, 0, 1.1]) {
      b.rod('steel', silver, x, 1.064, 1.106, 0.371, 0.072);
      b.add(
        new SphereGeometry(0.327, 16, 6, 0, Math.PI * 2, 0, halfTurn).scale(1, 0.72, 1),
        'steel',
        trim,
        x,
        1.097,
        1.106,
      );
      b.rod('steel', graphite, x, 1.36, 1.106, 0.051, 0.056);
    }
  } else if (name === 'Bar') {
    for (const s of sides) {
      for (const x of [0.48, 0.91, 1.38]) bottle(b, x * s, 1.026, 1.167, s > 0 ? cloth : paint);
    }
    b.rod('steel', trim, 0, 1.216, 1.056, 0.066, 0.37);
    b.rod('steel', trim, 0, 1.398, 1.056, 0.05, 0.561, 0, halfTurn);
  } else {
    b.block('steel', graphite, 0, 1.081, 1.044, 0.929, 0.117, 0.591, 0.049);
    b.block('steel', silver, 0, 1.285, 0.833, 0.927, 0.388, 0.133, 0.029);
    b.block('enamel', cloth, 0, 1.507, 1.043, 0.934, 0.228, 0.592, 0.073);
    for (const s of sides) {
      b.rod('steel', trim, s * 0.2, 1.372, 1.1, 0.059, 0.12);
      cup(b, s * 0.2, 1.139, 1.1);
      cup(b, s * 0.94, 1.025, 1.104);
    }
  }
  return b.finish();
}

function arcade(b: Fabricator) {
  const { trim } = palette(b.shop);
  b.block('deck', graphite, 0, -0.126, 0, 12, 0.186, 18);
  for (const s of sides) {
    for (let i = 0; i < 18; i++) {
      const z = i - 8.5;
      b.block(
        'deck',
        b.shop.style === 'Pelagos Haven' ? 0xc1ac94 : 0x56545a,
        s * 0.833,
        -0.027,
        z,
        1.649,
        0.054,
        0.992,
      );
      b.block('deck', 0x935232, s * 3.897, -0.024, z, 4.186, 0.048, 0.989);
      for (let j = 0; j < 3; j++)
        b.block('deck', 0x593820, s * 3.897, -0.002, z + (j - 1) * 0.243, 4.186, 0.006, 0.014);
    }
    b.block('deck', trim, s * 1.72, -0.014, 0, 0.225, 0.033, 18);
    b.block('deck', rubber, s * 1.72, 0.003, 0, 0.13, 0.004, 18);
    b.block('guide', 0, s * 1.72, 0.006, 0, 0.071, 0.003, 18);
    b.block('white', 0, s * 1.72, 0.009, 0, 0.027, 0.003, 18);
  }
  return b.finish();
}

function windows(b: Fabricator) {
  const { cream, trim, paint } = palette(b.shop);
  b.block('steel', graphite, 0.132, 0.231, 0, 0.268, 0.462, 18);
  b.block('enamel', paint, 0.165, 0.293, 0, 0.254, 0.146, 18);
  b.block('amber', 0, 0.271, 0.154, 0, 0.012, 0.046, 17.92);
  b.block('glass', 0, 0.05, 2.388, 0, 0.025, 3.985, 18);
  b.block('enamel', cream, 0.122, 4.294, 0, 0.242, 0.61, 18);
  b.block('steel', trim, 0.116, 3.976, 0, 0.228, 0.045, 18);
  for (let i = 0; i < 10; i++) {
    const z = (i - 4.5) * 1.983;
    b.block('steel', graphite, 0.089, 2.198, z, 0.175, 3.712, 0.117, 0.017);
    b.block('steel', trim, 0.172, 2.198, z, 0.024, 3.7, 0.039);
  }
  b.rod('steel', trim, 0.215, 0.892, 0, 0.043, 18, halfTurn);
  return b.finish();
}
function canopy(b: Fabricator) {
  const { paint, trim, cream } = palette(b.shop);
  for (const s of sides) {
    b.block('enamel', cream, s * 3.91, 4.409, 0, 4.181, 0.27, 18, 0.086);
    b.block('steel', paint, s * 1.878, 4.314, 0, 0.279, 0.184, 18);
    b.block('amber', 0, s * 1.878, 4.23, 0, 0.081, 0.039, 18);
    b.block('steel', trim, s * 1.733, 4.396, 0, 0.046, 0.258, 18);
    for (const z of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5]) {
      b.block('steel', graphite, s * 3.927, 4.552, z, 3.925, 0.063, 2.86, 0.024);
      b.block('enamel', paint, s * 3.927, 4.582, z, 2.551, 0.026, 2.712);
      b.block('lamp', 0, s * 4.101, 4.267, z, 1.605, 0.044, 0.427, 0.02);
    }
  }
  b.block('glass', 0, 0, 4.431, 0, 3.446, 0.035, 18);
  for (let i = 0; i <= 12; i++) {
    b.block('steel', trim, 0, 4.396, (i - 6) * 1.486, 3.504, 0.158, 0.066);
  }
  for (const z of [-6, 0, 6]) b.block('steel', graphite, 0, 4.387, z * 0.993, 0.063, 0.078, 5.827);
  for (const z of [-6.4, -0.54, 5.605]) {
    b.ring('steel', paint, 0, 4.338, z, 1.24, 0.071);
    b.ring('lamp', 0, 0, 4.286, z, 1.24, 0.041);
    b.ring('steel', trim, 0, 4.339, z, 0.943, 0.037);
    for (const s of sides) b.block('steel', trim, s * 0.671, 4.35, z, 1.326, 0.054, 0.023);
  }
  return b.finish();
}
function marquee(b: Fabricator) {
  b.block('steel', palette(b.shop).trim, 0, 3.72, 0, 3.749, 0.779, 0.16, 0.064);
  b.block('steel', graphite, 0, 4.365, 0, 3.524, 0.092, 0.092);
  for (const s of sides) b.rod('steel', graphite, s * 1.162, 4.202, 0, 0.023, 0.397);
  return b.finish();
}
export const kit: KitSpec = {
  id: '12',
  name: retailName,
  plan,
  variants: retailLayouts,
  parts: ['Café', 'Restaurant', 'Bar', 'Shop', 'Market', 'Vending'],
  models(shop) {
    const b = new Fabricator(shop);
    return {
      Café: storefront(b, 'Café'),
      Restaurant: storefront(b, 'Restaurant'),
      Bar: storefront(b, 'Bar'),
      Shop: storefront(b, 'Shop'),
      Market: storefront(b, 'Market'),
      Vending: vending(b),
      Booth: booth(b),
      'Serving tray': tray(b),
      Arcade: arcade(b),
      Windows: windows(b),
      Clerestory: canopy(b),
      Marquee: marquee(b),
    };
  },
};
