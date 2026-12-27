import { BoxGeometry, CylinderGeometry, TorusGeometry } from 'three';
import { layouts, plan, powerName } from '@/engine/stations/kits/power';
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

const copper = 0xbf7043;
const tau = Math.PI * 2;
function finish(shop: Shop) {
  switch (shop.style) {
    case 'Port Helios':
      return { ceramic: 0xead6b4, pipe: 0xe67825, plate: 0x68594d, leaf: 0x6a983e };
    case 'Solara Orbital':
      return { ceramic: 0xc9c9cd, pipe: brass, plate: 0x393e58, leaf: 0x4f9768 };
    case 'Pelagos Haven':
      return { ceramic: 0xf3efe1, pipe: 0x2ba6a1, plate: 0xad9d89, leaf: 0x398051 };
    default:
      return { ceramic: ivory, pipe: copper, plate: 0x535360, leaf: 0x54894b };
  }
}
function plantDeck(b: Fabricator) {
  const { plate } = finish(b.shop);
  b.block('deck', graphite, 0, -0.139, 0, 12, 0.2, 16);
  for (const s of sides) {
    for (let i = 0; i < 16; i++) {
      const z = i - 7.5;
      b.block('deck', plate, s * 0.812, -0.024, z, 1.612, 0.048, 0.991);
      b.block('deck', plate, s * 3.91, -0.024, z, 4.14, 0.048, 0.991);
      for (const t of sides)
        b.block('deck', silver, s * 1.551, 0.001, z + t * 0.42, 0.041, 0.002, 0.041);
    }
    for (const x of [1.64, 1.8]) b.block('deck', silver, s * x, -0.018, 0, 0.03, 0.04, 16);
    b.block('guide', 0, s * 1.72, -0.009, 0, 0.058, 0.024, 16);
    b.block('white', 0, s * 1.72, 0.004, 0, 0.017, 0.002, 16);
    for (const z of [-6, -2, 2, 6]) {
      b.block('steel', rubber, s * 4.04, 0.015, z, 3.319, 0.027, 3.6, 0.01);
      b.block('steel', brass, s * 2.421, 0.032, z, 0.024, 0.009, 3.4);
      for (const t of sides)
        b.block('amber', 0, s * 2.424, 0.037, z + t * 1.42, 0.045, 0.009, 0.318);
    }
  }
  return b.finish();
}

function wall(b: Fabricator) {
  const { pipe, ceramic } = finish(b.shop);
  b.block('glass', 0, 0, 3, -0.03, 16, 5.9, 0.05);
  for (const y of [0.42, 5.51]) {
    b.block('enamel', ceramic, 0, y, 0, 16, 0.82, 0.16);
    b.block('steel', b.shop.trim, 0, y, 0.09, 16, 0.52, 0.06);
    for (const t of sides)
      b.rod('steel', t < 0 ? pipe : silver, 0, y + t * 0.15, 0.188, 0.09, 16, 0, halfTurn);
  }
  for (let i = -8; i <= 8; i++) {
    const wide = i % 4 === 0;
    b.block(
      'enamel',
      wide ? ceramic : b.shop.trim,
      i * 0.99,
      2.95,
      0,
      wide ? 0.158 : 0.044,
      5.9,
      0.17,
    );
    if (wide) b.block('steel', brass, i * 0.99, 2.97, 0.115, 0.045, 4.19, 0.071);
  }
  return b.finish();
}
function girders(b: Fabricator) {
  const { ceramic } = finish(b.shop);
  for (const z of [-4, 0, 4]) {
    b.arch('enamel', ceramic, 11.67, 5.84, 1.43, 0.44, z, 0.19, 0.013);
    b.arch('steel', b.shop.trim, 10.81, 5.42, 1.014, 0.19, z, 0.204, 0.009);
    for (const s of sides) {
      b.arch('amber', 0, 10.62, 5.316, 0.91, 0.044, z + s * 0.108, 0.015, 0);
      b.block('steel', graphite, s * 5.484, 0.414, z, 0.71, 0.828, 0.28, 0.044);
      b.block('steel', brass, s * 5.484, 0.85, z, 0.71, 0.059, 0.275);
    }
  }
  b.block('steel', brass, 0, 3.45, 0, 3.586, 0.772, 0.21, 0.062);
  b.block('enamel', b.shop.trim, 0, 3.45, 0, 3.488, 0.702, 0.25, 0.053);
  for (const s of sides) b.rod('steel', brass, s * 1.39, 4.56, 0, 0.048, 1.57);
  return b.finish();
}
function wells(b: Fabricator) {
  const { ceramic, pipe } = finish(b.shop);
  for (const s of sides) {
    b.block('steel', graphite, s * 3.8, 5.826, 0, 4.4, 0.105, 16);
    b.block('steel', graphite, s * 1.684, 5.68, 0, 0.426, 0.42, 16);
    b.rod('steel', pipe, s * 2.143, 5.613, 0, 0.141, 16, halfTurn);
    b.block('amber', 0, s * 1.687, 5.463, 0, 0.116, 0.021, 16);
    for (const z of [-6, -2, 2, 6]) {
      b.block('enamel', ceramic, s * 3.79, 5.919, z, 4.234, 0.09, 3.862, 0.043);
      b.block('steel', b.shop.trim, s * 3.79, 5.978, z, 1.644, 0.031, 3.115);
      for (let i = -5; i <= 5; i++)
        b.block('steel', silver, s * 3.79, 5.994, z + i * 0.258, 1.358, 0.011, 0.085);
      b.block('steel', b.shop.trim, s * 3.89, 5.764, z, 2.78, 0.086, 3.62, 0.041);
      for (const t of sides) b.block('lamp', 0, s * 3.98 + t * 1.076, 5.705, z, 0.215, 0.045, 3.16);
    }
  }
  b.block('glass', 0, 0, 5.94, 0, 3.3, 0.04, 16);
  for (let i = -7; i <= 7; i++) b.block('steel', brass, 0, 5.774, i, 3.28, 0.222, 0.058);
  for (const z of [-6, -2, 2, 6]) {
    b.ring('steel', brass, 0, 5.472, z, 1.13, 0.089);
    b.ring('lamp', 0, 0, 5.411, z, 1.13, 0.052);
  }
  return b.finish();
}

function consoleUnit(b: Fabricator) {
  const { ceramic } = finish(b.shop);
  b.block('steel', graphite, 0, 0.105, 0, 1.18, 0.21, 0.62, 0.045);
  b.block('enamel', ceramic, 0, 0.641, -0.039, 0.98, 0.878, 0.435, 0.081);
  b.block('steel', b.shop.trim, 0, 0.658, 0.171, 0.77, 0.703, 0.061, 0.027);
  b.block('steel', brass, 0, 0.914, 0.21, 0.63, 0.061, 0.036);
  b.block('steel', rubber, 0, 0.761, 0.21, 0.662, 0.137, 0.039);
  for (let i = -3; i <= 3; i++)
    b.block('steel', silver, 0, 0.453 + i * 0.035, 0.217, 0.527, 0.012, 0.038);
  b.block('steel', brass, 0, 1.269, 0, 1.18, 0.499, 0.549, 0.049);
  b.block('enamel', b.shop.trim, 0, 1.27, 0.266, 1.104, 0.391, 0.046, 0.017);
  for (let i = -3; i <= 3; i++)
    b.block('steel', i < 3 ? silver : copper, i * 0.119, 1.136, 0.288, 0.076, 0.064, 0.043);
  return b.finish();
}
function indicator(b: Fabricator) {
  for (let i = -2; i <= 2; i++) b.block('access', 0, i * 0.12, 0.762, 0.233, 0.092, 0.084, 0.013);
  return b.finish();
}
function reactor(b: Fabricator) {
  const { pipe, ceramic } = finish(b.shop);
  const drum = (y: number, r: number, h: number, c: number) =>
    b.add(new CylinderGeometry(r, r, h, 32), 'steel', c, 0, y, 0);
  drum(0.22, 1.492, 0.394, graphite);
  drum(0.48, 1.464, 0.122, brass);
  drum(2.71, 1.026, 4.3, rubber);
  b.add(new CylinderGeometry(1.156, 1.156, 2.88, 32, 1, true), 'glass', 0, 0, 2.67, 0);
  for (const t of sides) {
    const y = 2.67 + t * 1.874;
    drum(y, 1.361, 0.538, b.shop.trim);
    drum(y - t * 0.355, 1.316, 0.165, pipe);
    drum(y - t * 0.507, 1.243, 0.125, silver);
    b.ring('steel', brass, 0, y - 0.186, 0, 1.37, 0.04);
  }
  for (let i = 0; i < 12; i++) {
    const t = (i * tau) / 12,
      x = Math.sin(t),
      z = Math.cos(t);
    for (const y of [0.79, 4.55])
      b.add(
        new BoxGeometry(0.49, 0.39, 0.166).rotateY(t),
        'enamel',
        ceramic,
        x * 1.37,
        y,
        z * 1.37,
      );
    if (i % 2 === 0) {
      b.rod('steel', pipe, x * 1.259, 2.67, z * 1.259, 0.071, 3.014);
      for (const y of [1.572, 3.768]) b.rod('steel', brass, x * 1.259, y, z * 1.259, 0.113, 0.195);
    }
    b.rod('steel', silver, x * 0.83, 5.294, z * 0.83, 0.086, 0.992);
  }
  drum(5.3, 0.596, 0.97, b.shop.trim);
  drum(5.682, 1.069, 0.181, brass);
  return b.finish();
}
function plasma(b: Fabricator) {
  for (let i = -3; i <= 3; i++) {
    const y = 2.67 + i * 0.347;
    b.add(new TorusGeometry(1.064, 0.043, 6, 36).rotateX(halfTurn), 'guide', 0, 0, y, 0);
    b.add(new TorusGeometry(1.103, 0.01, 5, 36).rotateX(halfTurn), 'white', 0, 0, y, 0);
  }
  return b.finish();
}

function plinth(b: Fabricator) {
  b.block('steel', graphite, 0, 0.236, 0, 3.135, 0.391, 2.704, 0.097);
  b.block('steel', brass, 0, 0.436, 0, 3.097, 0.044, 2.641);
  b.block('enamel', b.shop.trim, 0, 0.562, 0, 2.97, 0.217, 2.58, 0.075);
  for (const s of sides) b.block('amber', 0, s * 1.179, 0.227, 1.356, 0.44, 0.071, 0.016);
}
function generator(b: Fabricator) {
  plinth(b);
  const { ceramic, pipe } = finish(b.shop);
  const y = 1.631;
  for (const [z, r, d, c] of [
    [-1.135, 0.91, 0.145, b.shop.trim],
    [-1.24, 0.655, 0.14, pipe],
    [-1.33, 0.44, 0.078, graphite],
    [-0.14, 1.02, 1.942, graphite],
    [0.837, 0.991, 0.199, b.shop.trim],
    [0.99, 0.911, 0.149, pipe],
    [1.08, 0.796, 0.11, rubber],
    [1.162, 0.427, 0.212, brass],
    [1.282, 0.318, 0.074, graphite],
  ] as const)
    b.add(new CylinderGeometry(r, r, d, 28).rotateX(halfTurn), 'steel', c, 0, y, z);
  for (let i = 0; i < 20; i++) {
    const t = (i * tau) / 20,
      x = Math.sin(t),
      h = Math.cos(t);
    b.add(
      new BoxGeometry(0.171, 0.15, 1.48).rotateZ(-t),
      'steel',
      pipe,
      x * 1.026,
      y + h * 1.026,
      -0.114,
    );
    b.add(
      new BoxGeometry(0.063, 0.328, 0.085).rotateZ(-t - 0.27),
      'steel',
      silver,
      x * 0.598,
      y + h * 0.598,
      1.153,
    );
  }
  b.add(new TorusGeometry(0.425, 0.026, 6, 32), 'amber', 0, 0, y, 1.265);
  for (const s of sides) {
    b.block('enamel', ceramic, s * 1.234, 1.318, 0.023, 0.386, 1.357, 2.217, 0.124);
    b.block('steel', b.shop.trim, s * 1.435, 1.384, 0, 0.035, 0.816, 1.784);
    for (let i = -5; i <= 5; i++)
      b.block('steel', silver, s * 1.456, 1.384, i * 0.148, 0.02, 0.573, 0.073);
    b.block('steel', b.shop.trim, s * 1.234, 1.339, 1.126, 0.32, 1.04, 0.076);
    for (let j = 0; j < 7; j++)
      b.block('steel', silver, s * 1.234, 0.929 + j * 0.132, 1.184, 0.252, 0.04, 0.05);
  }
  return b.finish();
}

function chiller(b: Fabricator) {
  plinth(b);
  const { pipe, ceramic } = finish(b.shop);
  b.block('enamel', ceramic, 0, 1.88, -0.33, 3, 2.51, 1.828, 0.14);
  b.block('steel', rubber, 0, 1.932, 0.599, 2.72, 2.107, 0.11);
  for (let i = -9; i <= 9; i++)
    b.block('steel', graphite, i * 0.134, 1.932, 0.67, 0.027, 2.08, 0.03);
  for (let i = 0; i < 12; i++) {
    const y = 1.018 + i * 0.159;
    b.rod('steel', pipe, 0, y, 0.772, 0.058, 2.24, 0, halfTurn);
    if (i === 11) continue;
    const s = i % 2 === 0 ? 1 : -1;
    b.add(
      new TorusGeometry(0.0795, 0.058, 6, 12, Math.PI).rotateZ(-s * halfTurn),
      'steel',
      pipe,
      s * 1.12,
      y + 0.0795,
      0.772,
    );
  }
  for (const s of sides) {
    b.rod('steel', b.shop.trim, s * 1.356, 1.904, 0.866, 0.156, 2.944);
    for (const y of [0.885, 2.91]) b.rod('steel', brass, s * 1.356, y, 0.866, 0.203, 0.122);
    b.block('enamel', ceramic, s * 0.618, 1.953, 1.007, 1.126, 1.511, 0.185, 0.084);
    b.rod('steel', rubber, s * 0.618, 1.953, 1.129, 0.511, 0.12, halfTurn);
    for (let j = 0; j < 8; j++) {
      const t = (j * tau) / 8;
      b.add(
        new BoxGeometry(0.137, 0.331, 0.033).rotateY(0.55).rotateZ(-t + 0.38),
        'steel',
        silver,
        s * 0.618 + 0.29 * Math.sin(t),
        1.953 + 0.29 * Math.cos(t),
        1.26,
      );
    }
    b.rod('steel', brass, s * 0.618, 1.953, 1.285, 0.16, 0.135, halfTurn);
    b.add(new TorusGeometry(0.503, 0.025, 6, 24), 'guide', 0, s * 0.618, 1.953, 1.235);
  }
  return b.finish();
}

function filtration(b: Fabricator) {
  const { pipe, ceramic } = finish(b.shop);
  plinth(b);
  for (const s of sides) {
    const x = 0.744 * s;
    b.rod('steel', b.shop.trim, x, 2.061, 0, 0.548, 3.055);
    b.add(new CylinderGeometry(0.651, 0.651, 2.545, 24), 'glass', 0, x, 2.109, 0);
    for (const y of [1.012, 1.657, 2.32, 2.997]) {
      b.rod('steel', brass, x, y, 0, 0.68, 0.074);
      b.rod('guide', 0, x, y + 0.07, 0, 0.603, 0.049);
    }
    for (const y of [0.82, 3.33]) b.rod('enamel', ceramic, x, y, 0, 0.701, 0.318);
    b.rod('steel', pipe, x, 3.562, 0, 0.139, 0.452);
    b.rod('steel', silver, 1.34 * s, 2.126, 0.658, 0.078, 2.946);
    b.rod('steel', graphite, x, 1.987, 0.656, 0.049, 1.83);
    b.rod('guide', 0, x, 1.856, 0.695, 0.026, 1.36);
    for (let i = 0; i < 11; i++)
      b.block('steel', silver, x + 0.124 * s, 1.23 + i * 0.15, 0.646, 0.13, 0.021, 0.047);
  }
  b.rod('steel', pipe, 0, 3.671, 0, 0.143, 1.663, 0, halfTurn);
  b.block('enamel', ceramic, 0, 0.907, 1.053, 1.747, 0.51, 0.444, 0.087);
  b.block('steel', b.shop.trim, 0, 0.907, 1.28, 1.592, 0.312, 0.063);
  for (let i = -4; i <= 4; i++)
    b.block('steel', i % 2 === 0 ? brass : silver, 0.15 * i, 0.907, 1.326, 0.083, 0.176, 0.041);
  return b.finish();
}
function garden(b: Fabricator) {
  const { ceramic, leaf } = finish(b.shop);
  b.rod('steel', graphite, 0, 0.178, 0, 1.5, 0.291);
  b.rod('enamel', ceramic, 0, 0.51, 0, 1.44, 0.411);
  b.rod('steel', brass, 0, 0.734, 0, 1.472, 0.094);
  b.rod('matte', 0x342519, 0, 0.755, 0, 1.344, 0.083);
  b.add(new CylinderGeometry(1.404, 1.404, 3.41, 32, 1, true), 'glass', 0, 0, 2.456, 0);
  for (let i = 0; i < 6; i++) {
    const t = (i * tau) / 6 + 0.21;
    b.rod('steel', b.shop.trim, 1.422 * Math.sin(t), 2.44, 1.422 * Math.cos(t), 0.042, 3.489);
  }
  b.rod('enamel', ceramic, 0, 4.232, 0, 1.471, 0.224);
  b.rod('steel', b.shop.trim, 0, 4.394, 0, 1.283, 0.122);
  b.ring('lamp', 0, 0, 4.082, 0, 1.201, 0.048);
  b.ring('steel', brass, 0, 4.459, 0, 0.88, 0.032);
  for (let i = 0; i < 36; i++) {
    const t = i * 2.4,
      r = i % 2 ? 0.954 : 1.168;
    b.leaf(r * Math.sin(t), 0.947, r * Math.cos(t), i % 3 ? leaf : 0x96a654, t, 0.68, 0.246);
  }
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.4,
      r = i === 0 ? 0 : 0.736;
    const x = Math.sin(angle) * r,
      z = Math.cos(angle) * r;
    const h = i === 0 ? 2.49 : 1.04 + 0.822 * Math.sin(i * 1.56);
    b.rod('matte', 0x65462b, x, 0.775 + h * 0.5, z, 0.046, h);
    for (let j = 0; j < 17; j++) {
      const t = angle + j * 2.4;
      const length = i === 0 ? 0.522 : 0.305;
      const tilt = 0.34 + j * 0.066;
      const spread = 0.91 * length * Math.sin(tilt);
      const tint = j % 3 === 0 ? 0x87a845 : j % 3 === 1 ? leaf : 0x21644b;
      b.leaf(
        x + Math.sin(t) * spread,
        0.76 + h * (1 - j * 0.025) + 0.64 * length * Math.cos(tilt),
        z + Math.cos(t) * spread,
        tint,
        t,
        tilt,
        length,
      );
    }
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: '15',
  name: powerName,
  plan,
  variants: layouts,
  parts: ['Reactor', 'Generator', 'Cooling bank', 'Oxygen garden', 'Filtration', 'Switchboard'],
  views: {
    Reactor: [4, 3, 8],
    Generator: [4, 3, 7],
    'Cooling bank': [-3, 2, 7],
    'Oxygen garden': [4, 2, 7],
    Filtration: [4, 2, 7],
    Switchboard: [3, 2, 7],
  },
  models(shop) {
    const b = new Fabricator(shop);
    return {
      'Plant deck': plantDeck(b),
      'Curtain wall': wall(b),
      'Light wells': wells(b),
      Girders: girders(b),
      Reactor: reactor(b),
      Plasma: plasma(b),
      Generator: generator(b),
      'Cooling bank': chiller(b),
      'Oxygen garden': garden(b),
      Filtration: filtration(b),
      Switchboard: consoleUnit(b),
      Indicator: indicator(b),
    };
  },
};
