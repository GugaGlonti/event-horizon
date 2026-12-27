import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  IcosahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { garden, gardenLayouts, plan } from '@/engine/stations/kits/landscaping';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  ivory,
  rubber,
  type Shop,
  sides,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

const { width, length, seatPitch, seatTop, basin } = garden;
const tau = Math.PI * 2;
const golden = 2.39996323;
const bark = 0x5d321d;

function plaza(b: Fabricator) {
  const pearl = b.shop.style === 'Pelagos Haven';
  const orbital = b.shop.style === 'Solara Orbital';
  const tile = pearl ? 0xbba381 : orbital ? 0x434556 : 0x786960;
  b.block('deck', graphite, 0, -0.116, 0, width, 0.181, length);
  for (const s of sides) {
    for (let i = 0; i < 10; i++) {
      const z = i * 2 - 9;
      b.block('deck', tile, s * 0.86, -0.015, z, 1.71, 0.03, 1.987);
      for (let k = 0; k < 4; k++) {
        const crossed = i === 1 || i === 4 || i === 6 || i === 9;
        b.block(
          'deck',
          crossed ? tile : orbital ? 0x252d40 : 0x514b47,
          s * (2.63 + k * 1.82),
          -0.015,
          z,
          1.808,
          0.03,
          1.986,
        );
      }
    }
    for (const z of [-8, -2, 2, 8]) {
      for (const d of sides)
        b.block('steel', brass, s * 4.54, 0.005, z + d * 0.095, 5.48, 0.01, 0.023);
      b.block('amber', 0, s * 4.54, 0.004, z, 5.48, 0.008, 0.016);
    }
    b.block('steel', rubber, s * 1.72, 0.002, 0, 0.148, 0.004, length);
    b.block('guide', 0, s * 1.72, 0.005, 0, 0.064, 0.003, length);
    b.block('white', 0, s * 1.72, 0.007, 0, 0.021, 0.002, length);
    for (const x of [1.617, 1.826, 7.138])
      b.block('steel', brass, x * s, 0.004, 0, 0.021, 0.007, length);
  }
  // Brass radial inlays mark the meeting place and double as a compass under the sign.
  for (const radius of [1.22, 1.38])
    b.add(
      new RingGeometry(radius - 0.028, radius, 64).rotateX(-halfTurn),
      'steel',
      brass,
      0,
      0.009,
      1,
    );
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    b.add(
      new RingGeometry(0.16, 0.88, 10, 1, a, 0.305).rotateX(-halfTurn),
      'steel',
      brass,
      0,
      0.009,
      1,
    );
    b.add(
      new BoxGeometry(0.042, 0.005, 0.111).translate(0, 0, 1.075).rotateY(a),
      'amber',
      0,
      0,
      0.01,
      1,
    );
  }
  return b.finish();
}

// Continuous barrel vault and clerestory. All panels use the same ellipse as their ribs.
function glasshouse(b: Fabricator) {
  const radius = 8.84;
  const spring = 3.15;
  const rise = 4.02;
  const count = 16;
  for (const s of sides) {
    b.block('glass', 0, s * radius, 1.69, 0, 0.028, 2.964, length);
    for (const y of [0.155, 3.073]) b.block('enamel', ivory, s * radius, y, 0, 0.263, 0.31, length);
    b.block('steel', brass, s * 8.694, 3.075, 0, 0.043, 0.125, length);
    b.block('lamp', 0, s * 8.676, 3.075, 0, 0.024, 0.044, length);
    for (let j = 0; j < 10; j++)
      b.block('steel', graphite, s * radius, 1.62, 2 * j - 9, 0.156, 3.24, 0.088);
  }
  const point = (i: number) =>
    new Vector3(
      Math.cos((i * Math.PI) / count) * radius,
      spring + Math.sin((i * Math.PI) / count) * rise,
      0,
    );
  for (let i = 0; i < count; i++) {
    const a = point(i),
      c = point(i + 1);
    const mid = a.clone().lerp(c, 0.5);
    const tilt = Math.atan2(c.y - a.y, c.x - a.x);
    const span = a.distanceTo(c);
    b.block('glass', 0, mid.x, mid.y, 0, span, 0.021, length, 0, 0, tilt);
    if (i) b.block('steel', graphite, a.x, a.y, 0, 0.092, 0.102, length, 0, 0, tilt);
    for (const z of [-9, -5, -1, 3, 7]) {
      b.block('enamel', ivory, mid.x, mid.y, z, span + 0.036, 0.219, 0.209, 0, 0, tilt);
      b.block(
        'enamel',
        b.shop.trim,
        mid.x - 0.105 * Math.sin(tilt),
        mid.y + 0.105 * Math.cos(tilt),
        z,
        span + 0.009,
        0.069,
        0.175,
        0,
        0,
        tilt,
      );
      b.block(
        'amber',
        0,
        mid.x - 0.141 * Math.sin(tilt),
        mid.y + 0.141 * Math.cos(tilt),
        z,
        span + 0.006,
        0.021,
        0.047,
        0,
        0,
        tilt,
      );
    }
  }
  return b.finish();
}

function arcade(b: Fabricator) {
  b.block('enamel', b.shop.trim, 0, 3.83, 0, 3.91, 0.833, 0.236, 0.065);
  for (const s of sides) {
    b.rod('steel', brass, s * 1.49, 5.661, 0, 0.038, 2.94);
    b.rod('steel', graphite, s * 1.49, 4.384, 0, 0.072, 0.44);
    b.block('steel', brass, 0, 3.83 + s * 0.376, 0, 3.79, 0.038, 0.244);
    b.block('core', 0, s * 1.892, 3.83, 0, 0.026, 0.64, 0.242);
  }
  for (let i = 0; i < 3; i++) {
    const radius = 1.84 + i * 0.47;
    b.ring('steel', brass, 0, 5.05 + i * 0.46, 0, radius, 0.066);
    b.ring('lamp', 0, 0, 4.994 + i * 0.46, 0, radius, 0.039);
    for (const s of sides)
      b.rod('steel', brass, s * radius, 6.016 + i * 0.23, 0, 0.016, 1.91 - i * 0.53);
  }
  return b.finish();
}

function gardenSeat(b: Fabricator) {
  const haven = b.shop.style === 'Pelagos Haven';
  const orbital = b.shop.style === 'Solara Orbital';
  const cushion = orbital ? 0xbb5427 : haven ? 0x318e78 : 0xc9621e;
  b.add(new PlaneGeometry(4.09, 2.018).rotateX(-halfTurn), 'shadow', 0, 0, 0.012, 0);
  b.block('steel', graphite, 0, 0.166, 0, 2.59, 0.335, 0.778, 0.078);
  b.block('amber', 0, 0, 0.166, 0.393, 2.3, 0.037, 0.015);
  b.block('enamel', ivory, 0, 0.329, 0, 2.782, 0.116, 0.93, 0.051);
  for (let i = 0; i < 7; i++)
    b.block(
      'matte',
      haven ? 0x985e37 : 0xb76f41,
      0,
      0.48 + i * 0.09,
      -0.395,
      2.8,
      0.076,
      0.087,
      0.015,
    );
  for (const s of sides) {
    b.block('enamel', ivory, s * 1.314, 0.665, 0, 0.168, 0.63, 0.914, 0.082);
    b.block('steel', brass, s * 1.314, 0.975, 0, 0.122, 0.037, 0.742, 0.018);
  }
  for (const i of [-1, 0, 1]) {
    const x = i * seatPitch;
    b.block('matte', cushion, x, seatTop - 0.078, 0.104, 0.809, 0.156, 0.736, 0.06);
    b.block(
      'matte',
      haven ? 0xffdda3 : b.shop.trim,
      x,
      0.793,
      -0.22,
      0.813,
      0.573,
      0.217,
      0.092,
      -0.088,
    );
    b.block('steel', brass, x, 0.311, 0.469, 0.723, 0.013, 0.012);
    for (const d of sides)
      b.block('matte', rubber, x + d * 0.201, 0.838, -0.11, 0.019, 0.02, 0.026, 0.008);
  }
  return b.finish();
}

// One shared path per branch, tapered towards the leaf clusters.
function branch(b: Fabricator, start: Vector3, end: Vector3, r: number) {
  const middle = start.clone().lerp(end, 0.5);
  const stem = new CylinderGeometry(r * 0.39, r, start.distanceTo(end), 7);
  const dy = end.y - start.y,
    dz = end.z - start.z;
  stem.rotateZ(-Math.atan2(end.x - start.x, Math.hypot(dy, dz)));
  stem.rotateX(Math.atan2(dz, dy));
  b.add(stem, 'matte', bark, middle.x, middle.y, middle.z);
}

function tree(b: Fabricator, blossom: boolean) {
  const haven = b.shop.style === 'Pelagos Haven';
  const orbit = b.shop.style === 'Solara Orbital';
  const shades = blossom
    ? orbit
      ? [0xd39adb, 0xffb1cb, 0xea6388, 0x743c67]
      : haven
        ? [0xfa88b0, 0xffdfd1, 0xf8a1b5, 0xb64468]
        : [0xe97c83, 0xfbb584, 0xda4a61, 0xaf3848]
    : [0x718f18, 0x9cad36, 0x4c7b1d, 0x24522b];
  b.add(new PlaneGeometry(3.43, 3.43).rotateX(-halfTurn), 'shadow', 0, 0, 0.013, 0);
  b.add(new CylinderGeometry(1.014, 0.809, 0.54, 32), 'enamel', ivory, 0, 0.32, 0);
  b.rod('enamel', graphite, 0, 0.062, 0, 0.81, 0.124);
  b.add(new TorusGeometry(1, 0.031, 5, 32).rotateX(halfTurn), 'enamel', brass, 0, 0.557, 0);
  b.add(new TorusGeometry(0.89, 0.014, 5, 32).rotateX(halfTurn), 'amber', 0, 0, 0.225, 0);
  b.rod('matte', 0x342d1e, 0, 0.597, 0, 0.961, 0.044);
  for (let i = 0; i < 32; i++) {
    const a = golden * i;
    const r = 0.41 + 0.28 * Math.sin(i * 3.03);
    b.leaf(r * Math.sin(a), 0.738, r * Math.cos(a), i % 3 ? 0x48731c : 0x94a03c, a, 1.12, 0.286);
  }
  const limb = new Vector3(0.123, 2.25, 0.04);
  branch(b, new Vector3(0, 0.5, 0), limb, 0.181);
  for (let j = 0; j < 12; j++) {
    const angle = j * golden;
    const r = j < 9 ? 0.77 + 0.27 * Math.sin(j * 3.49) : 0.31;
    const top = new Vector3(
      r * Math.cos(angle),
      3.12 + j * 0.077 + 0.244 * Math.sin(2.39 * j),
      r * Math.sin(angle),
    );
    const fork = limb.clone().lerp(top, 0.54);
    fork.y -= 0.164;
    branch(b, limb, fork, 0.071);
    branch(b, fork, top, 0.046);
    b.add(
      new IcosahedronGeometry(0.478, 1).scale(1.13, 0.91, 1).rotateY(angle),
      'matte',
      shades[j % 4] ?? 0x557519,
      top.x,
      top.y,
      top.z,
    );
    for (let i = 0; i < 21; i++) {
      const a = golden * i + j;
      const elevation = (i - 10) * 0.088;
      const radius = 0.51 * Math.sqrt(1 - elevation ** 2);
      const x = top.x + Math.sin(a) * radius,
        y = top.y + elevation * 0.51,
        z = top.z + Math.cos(a) * radius;
      const c = shades[(i + j) % 4] ?? 0x77931c;
      b.leaf(x, y, z, c, a, i * 0.68, 0.223);
      if (!blossom && i % 8 === 0)
        b.add(new IcosahedronGeometry(0.066), 'matte', 0xff8a15, x, y - 0.092, z);
    }
  }
  return b.finish();
}

function orchidBed(b: Fabricator) {
  const color = b.shop.style === 'Solara Orbital' ? 0xe08ccb : 0xf0604a;
  b.block('steel', graphite, 0, 0.112, 0, 1.26, 0.224, 17.74, 0.06);
  b.block('enamel', b.shop.trim, 0, 0.319, 0, 1.412, 0.427, 17.9, 0.095);
  b.block('steel', brass, 0, 0.516, 0, 1.425, 0.087, 17.913, 0.032);
  b.block('matte', 0x314321, 0, 0.565, 0, 1.337, 0.076, 17.78, 0.036);
  b.block('amber', 0, -0.669, 0.123, 0, 0.018, 0.036, 17.59);
  for (let i = 0; i < 30; i++) {
    const x = 0.195 * Math.sin(i * 1.6),
      z = i * 0.586 - 8.5;
    for (let j = 0; j < 6; j++) {
      const a = j * golden + i * 2.08;
      b.leaf(
        x + 0.186 * Math.sin(a),
        0.763,
        z + 0.17 * Math.cos(a),
        j % 3 === 0 ? 0x2d853c : 0x6a951f,
        a,
        0.3 + j * 0.19,
        0.314,
      );
    }
    for (let k = 0; k < 4; k++) {
      const a = halfTurn * k + i;
      b.leaf(
        x + 0.088 * Math.sin(a),
        0.993,
        z + 0.088 * Math.cos(a),
        i % 4 ? color : 0xf5c03a,
        a,
        1.13,
        0.132,
      );
    }
  }
  return b.finish();
}

function fountain(b: Fabricator) {
  b.add(new PlaneGeometry(4.33, 4.33).rotateX(-halfTurn), 'shadow', 0, 0, 0.014, 0);
  b.add(new CylinderGeometry(1.47, 1.27, 0.536, 48), 'enamel', ivory, 0, 0.328, 0);
  b.add(new CylinderGeometry(1.29, 1.29, 0.138, 48), 'steel', graphite, 0, 0.069, 0);
  b.ring('amber', 0, 0, 0.136, 0, 1.308, 0.028);
  b.ring('steel', b.shop.trim, 0, 0.584, 0, basin - 0.102, 0.102);
  b.ring('steel', brass, 0, 0.653, 0, basin - 0.069, 0.026);
  b.add(new CylinderGeometry(1.4, 1.4, 0.046, 48), 'enamel', 0x168998, 0, 0.611, 0);
  b.add(new CylinderGeometry(1.4, 1.4, 0.014, 48), 'glass', 0, 0, 0.64, 0);
  for (const r of [0.427, 0.843, 1.19])
    b.add(new RingGeometry(r - 0.012, r, 48).rotateX(-halfTurn), 'guide', 0, 0, 0.653, 0);
  b.rod('steel', brass, 0, 0.942, 0, 0.077, 0.576);
  b.add(new TorusGeometry(0.796, 0.057, 7, 48), 'steel', brass, 0, 1.918, 0);
  b.add(new TorusGeometry(0.731, 0.014, 6, 40), 'lamp', 0, 0, 1.918, 0);
  b.add(new TorusGeometry(0.558, 0.024, 6, 40).rotateY(0.635), 'steel', b.shop.trim, 0, 1.918, 0);
  b.add(new SphereGeometry(0.244, 24, 12), 'enamel', 0x14798a, 0, 1.918, 0);
  b.add(new TorusGeometry(0.264, 0.017, 5, 24).rotateX(halfTurn), 'amber', 0, 0, 1.92, 0);
  for (const side of sides) {
    b.block('steel', graphite, 0, 0.699, 0, 0.34, 0.111, 0.208, 0.035, 0, side * 0.02)
      .rotateY(side * 0.786)
      .translate(side * 1.079, 0, 1.051);
    b.rod('access', 0, side * 1.079, 0.76, 1.051, 0.057, 0.024);
  }
  return b.finish();
}

function spray(b: Fabricator) {
  // At rest the jets retract inside the pedestal. They rise together on the water drive.
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const curve = new CatmullRomCurve3(
      Array.from({ length: 9 }, (_, j) => {
        const t = j / 8;
        const r = 1.245 - 0.962 * t;
        return new Vector3(
          Math.sin(a) * r,
          -0.05 + 4 * t * (1 - t) * (i % 2 ? 0.415 : 0.599),
          Math.cos(a) * r,
        );
      }),
    );
    b.add(new TubeGeometry(curve, 14, 0.024, 5, false), 'glass', 0, 0, 0, 0);
    b.add(new TubeGeometry(curve, 14, 0.008, 4, false), 'guide', 0, 0, 0, 0);
    for (const t of [0.29, 0.63, 0.86]) {
      const p = curve.getPoint(t);
      b.add(new IcosahedronGeometry(0.017), 'white', 0, p.x, p.y, p.z);
    }
  }
  return b.finish();
}

function models(shop: Shop) {
  const b = new Fabricator(shop);
  return {
    Plaza: plaza(b),
    Glasshouse: glasshouse(b),
    Arcade: arcade(b),
    Fountain: fountain(b),
    Spray: spray(b),
    'Blossom tree': tree(b, true),
    'Citrus tree': tree(b, false),
    'Garden seat': gardenSeat(b),
    'Orchid bed': orchidBed(b),
  };
}
export const kit: KitSpec = {
  id: '10',
  name: 'Landscaping',
  plan,
  models,
  variants: gardenLayouts,
  parts: ['Glasshouse', 'Plaza', 'Blossom tree', 'Citrus tree', 'Fountain', 'Garden seat'],
  views: {
    Glasshouse: [3, 3, 7],
    Plaza: [4, 7, 5],
    'Blossom tree': [3, 1, 7],
    'Citrus tree': [-3, 1, 7],
    Fountain: [2, 3, 8],
    'Garden seat': [3, 2, 7],
  },
};
