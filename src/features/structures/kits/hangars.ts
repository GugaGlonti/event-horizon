import { BoxGeometry, RingGeometry } from 'three';
import { hangar, plan } from '@/engine/stations/kits/hangars';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  ivory,
  rubber,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

const caution = 0xffae33;
const gunmetal = 0x303442;
const { width, height, aperture, lintel } = hangar;

function apron(b: Fabricator) {
  b.block('deck', rubber, 0, -0.16, 0, width, 0.26, 24);
  for (let i = 0; i < 12; i++) {
    const z = 2 * i - 11;
    for (const s of sides) {
      for (const [x, w] of [
        [0.85, 1.7],
        [3.3, 3.2],
        [6.68, 3.56],
        [9.73, 2.54],
      ] as const) {
        const panel = x > 8 ? gunmetal : i % 3 === 0 ? 0x646571 : 0x575964;
        b.block('deck', panel, s * x, -0.025, z, w - 0.016, 0.05, 1.977);
      }
      b.block('steel', rubber, s * 1.72, 0.002, z, 0.13, 0.004, 1.97);
      b.block('guide', 0, s * 1.72, 0.005, z, 0.047, 0.003, 1.82);
      b.block('steel', brass, s * 1.86, 0.003, z, 0.027, 0.005, 1.98);
      b.block('steel', rubber, s * 8.46, 0.003, z, 0.27, 0.005, 1.98);
      b.block('lamp', 0, s * 8.46, 0.007, z, 0.072, 0.005, 0.57);
      if (i % 2 === 0) {
        for (const offset of [-0.25, 0.25])
          b.add(
            new BoxGeometry(0.42, 0.007, 0.084).rotateY(-s * 0.52),
            'enamel',
            caution,
            s * 1.27,
            0.006,
            z + offset,
          );
      }
    }
  }
  return b.finish();
}

// Flush concentric striping leaves a level surface for a pilot and the approach lane.
function berth(b: Fabricator, twin: boolean) {
  const r = twin ? 3.26 : 6.42;
  const count = twin ? 32 : 64;
  for (const x of twin ? [-5.48, 5.48] : [0]) {
    const band = (
      radius: number,
      w: number,
      y: number,
      finish: 'enamel' | 'guide' | 'amber' | 'steel',
      tint: number,
    ) =>
      b.add(
        new RingGeometry(radius - w / 2, radius + w / 2, 96).rotateX(-halfTurn),
        finish,
        tint,
        x,
        y,
        0,
      );
    band(r, 0.52, 0.011, 'steel', rubber);
    band(r + 0.245, 0.035, 0.012, 'enamel', caution);
    band(r - 0.17, 0.048, 0.013, 'guide', 0);
    band(r - 0.44, 0.063, 0.012, 'enamel', ivory);
    band(r * 0.45, 0.072, 0.013, 'enamel', ivory);
    band(r * 0.41, 0.032, 0.014, 'amber', 0);
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      const marker = i % 4 === 0;
      b.add(
        new BoxGeometry(marker ? 0.39 : 0.13, 0.006, marker ? 0.22 : 0.11).rotateY(a),
        marker ? 'amber' : 'enamel',
        silver,
        x + r * Math.sin(a),
        0.017,
        r * Math.cos(a),
      );
    }
    for (const s of sides) {
      b.block('enamel', ivory, x + s * r * 0.129, 0.014, 0, r * 0.058, 0.004, r * 0.42);
      b.block('lamp', 0, x + s * r * 0.287, 0.014, 0, r * 0.028, 0.005, r * 0.12);
      for (const q of sides) {
        const axis = r * 0.53;
        b.block('enamel', caution, x + s * axis, 0.014, q * axis, 0.72, 0.005, 0.09);
        b.block(
          'enamel',
          caution,
          x + s * (axis + 0.315),
          0.014,
          q * (axis - 0.31),
          0.09,
          0.005,
          0.54,
        );
      }
    }
    b.block('enamel', ivory, x, 0.014, 0, r * 0.2, 0.004, r * 0.067);
  }
  return b.finish();
}

function shutter(b: Fabricator) {
  const span = aperture / 2;
  b.block('steel', gunmetal, 0, 0, 0, span - 0.012, lintel - 0.026, 0.24, 0.05);
  for (const face of sides) {
    for (let i = 0; i < 4; i++) {
      const y = (i - 1.5) * 1.33;
      b.block('enamel', b.shop.trim, 0, y, face * 0.133, 4.27, 1.29, 0.069, 0.047);
      b.block('steel', graphite, -0.04, y, face * 0.168, 3.66, 1.055, 0.028, 0.026);
      for (const s of sides) b.block('steel', silver, s * 1.55, y, face * 0.187, 0.04, 0.78, 0.017);
      if (i === 2) {
        b.block('steel', rubber, 0, y, face * 0.19, 2.55, 0.47, 0.03, 0.015);
        b.block('guide', 0, 0, y, face * 0.208, 2.36, 0.083, 0.013);
      } else {
        for (let n = 0; n < 3; n++)
          b.block('steel', brass, -0.84 - 0.3 * n, y, face * 0.19, 0.095, 0.64, 0.018, 0, 0, -0.48);
      }
    }
    b.block('steel', brass, 2.054, 0, face * 0.165, 0.208, 5.51, 0.054);
    b.block('amber', 0, 2.055, 0, face * 0.198, 0.069, 5.32, 0.021);
    b.block('steel', rubber, 1.49, -1.23, face * 0.19, 0.56, 1.15, 0.014);
    for (const s of sides) {
      b.block(
        'amber',
        0,
        1.51,
        -1.23 + s * 0.179,
        face * 0.203,
        0.122,
        0.56,
        0.018,
        0,
        0,
        s * 0.74,
      );
    }
    for (let i = 0; i < 14; i++)
      b.block(
        'enamel',
        caution,
        -1.94 + i * 0.295,
        -2.61,
        face * 0.185,
        0.132,
        0.24,
        0.026,
        0,
        0,
        -0.56,
      );
  }
  return b.finish();
}

function bulkhead(b: Fabricator, accent: number) {
  b.block('steel', gunmetal, 0, (height + lintel) / 2, 0, width, height - lintel, 0.72);
  for (const s of sides) {
    const x = (s * (width + aperture)) / 4;
    // Door leaves slide into the gap between the pressure skins.
    for (const f of sides) {
      b.block('steel', graphite, x, lintel / 2, f * 0.31, 6.5, lintel, 0.12);
      b.block('enamel', ivory, x, 3.37, f * 0.397, 6.42, 6.67, 0.085);
      for (const y of [0.5, 6.12]) b.block('steel', b.shop.trim, x, y, f * 0.45, 6.43, 0.93, 0.086);
      b.block('enamel', accent, s * 7.58, 3.26, f * 0.47, 3.26, 4.25, 0.104, 0.052);
      b.block('steel', rubber, s * 7.58, 3.15, f * 0.521, 2.87, 3.67, 0.033);
      for (let i = 0; i < 10; i++)
        b.block('steel', silver, s * 7.58, 1.62 + i * 0.32, f * 0.555, 2.58, 0.1, 0.049);
      b.block('lamp', 0, s * 7.58, 5.187, f * 0.528, 2.52, 0.118, 0.026);
      for (const y of [0.5, 1.05, 1.6])
        b.block('amber', 0, s * 5.31, y, f * 0.462, 0.14, 0.38, 0.064);
    }
  }
  b.arch('enamel', accent, 10.36, 6.3, 1.27, 0.39, 0, 0.98);
  b.arch('steel', rubber, 9.58, 5.91, 0.88, 0.29, 0, 1.02);
  b.arch('amber', 0, 9.43, 5.835, 0.805, 0.059, 0, 1.04, 0);
  b.arch('core', 0, 9.41, 5.825, 0.795, 0.023, 0, 1.05, 0);
  for (const face of sides) {
    b.block('enamel', b.shop.trim, 0, 7.3, face * 0.405, 18.9, 1.9, 0.13, 0.065);
    b.block('steel', rubber, 0, 7.3, face * 0.485, 3.68, 1.79, 0.085, 0.042);
    // Seven-segment bay identification reads 08 from both approaches.
    for (const d of sides) {
      const x = face * d * 0.68;
      for (const side of sides) {
        b.block('lamp', 0, x, 7.3 + side * 0.68, face * 0.538, 0.76, 0.116, 0.016);
        for (const y of [6.96, 7.64])
          b.block('lamp', 0, x + side * 0.435, y, face * 0.538, 0.12, 0.58, 0.016);
      }
      if (d > 0) b.block('lamp', 0, x, 7.3, face * 0.538, 0.76, 0.116, 0.016);
      b.block('steel', brass, d * 5.58, 7.3, face * 0.485, 6.92, 0.17, 0.052);
      b.block('amber', 0, d * 5.58, 7.3, face * 0.519, 6.7, 0.05, 0.024);
    }
  }
  return b.finish();
}

function gallery(b: Fabricator, accent: number, twin: boolean) {
  const span = hangar.length;
  if (!twin) b.block('glass', 0, 0, height / 2, 0, 0.063, height, span);
  b.block('enamel', ivory, 0, 0.48, 0, 0.38, 0.96, span);
  b.block('steel', b.shop.trim, 0.16, 0.29, 0, 0.12, 0.43, span);
  b.block('amber', 0, 0.227, 0.28, 0, 0.016, 0.045, span);
  b.block('steel', graphite, 1, 3.44, 0, 1.66, 0.47, span);
  b.block('enamel', accent, 1.79, 3.44, 0, 0.127, 0.33, span);
  b.block('lamp', 0, 1.861, 3.44, 0, 0.021, 0.088, span);
  b.block('steel', brass, 1.73, 4.7, 0, 0.064, 0.076, span);
  b.block('steel', graphite, 1.73, 4.26, 0, 0.054, 0.054, span);
  b.block('steel', gunmetal, 1.25, 7.79, 0, 0.54, 0.48, span);
  b.block('enamel', accent, 1.53, 7.79, 0, 0.037, 0.24, span);
  for (let i = 0; i < 24; i++) {
    b.block('steel', graphite, 1.73, 4.18, -11.5 + i, 0.068, 1.03, 0.068);
    if (!twin && i % 2 === 0) b.block('steel', silver, 0, 4.67, i - 11, 0.1, 7.62, 0.08);
  }
  for (const z of hangar.piers) {
    b.block('steel', gunmetal, 0, 4.61, z, 0.35, 7.73, 0.54);
    b.block('enamel', ivory, 0.62, 1.63, z, 0.86, 3.25, 0.72, 0.082);
    b.block('steel', brass, 0.6, 0.31, z, 0.93, 0.6, 0.76, 0.063);
    b.block('enamel', b.shop.trim, 0.96, 1.87, z, 0.23, 2.44, 0.55, 0.07);
    b.block('lamp', 0, 1.083, 1.87, z, 0.027, 1.81, 0.16);
    b.block('steel', graphite, 0.22, 6.08, z, 0.13, 4.84, 0.36);
    b.block('enamel', ivory, 0.68, 7.04, z, 0.36, 1.92, 0.36, 0, 0, -0.785);
    b.block('amber', 0, 0.28, 5, z, 0.055, 2.2, 0.15);
  }
  return b.finish();
}

function gantry(b: Fabricator, accent: number) {
  const span = hangar.pierX * 2 + 0.48;
  for (const s of sides) {
    b.block('steel', graphite, 0, 7.05, s * 0.42, span, 0.92, 0.16);
    for (const dy of [-0.42, 0.42]) {
      b.block('enamel', accent, 0, 7.05 + dy, s * 0.46, span, 0.206, 0.23);
      b.block('amber', 0, 0, 7.05 + dy, s * 0.587, span, 0.041, 0.018);
    }
    for (let i = 0; i < 24; i++) {
      b.block(
        'steel',
        brass,
        (i - 11.5) * 0.8,
        7.05,
        s * 0.516,
        0.1,
        1.03,
        0.063,
        0,
        0,
        i % 2 === 0 ? 0.81 : -0.81,
      );
    }
    b.block('steel', rubber, s * 9.41, 7.48, 0, 0.75, 0.22, 1.16);
  }
  return b.finish();
}

function hoist(b: Fabricator, accent: number) {
  // Twin vertical wire ropes support a retracted magnetic lifting head.
  b.block('enamel', ivory, 3.35, 6.66, 0, 1.69, 0.55, 1.17, 0.09);
  b.block('steel', gunmetal, 3.35, 6.38, 0, 1.39, 0.18, 0.81, 0.04);
  for (const s of sides) {
    b.rod('steel', silver, 3.35 + s * 0.44, 5.83, 0, 0.043, 1.08);
    b.rod('steel', brass, 3.35 + s * 0.44, 6.25, 0, 0.108, 0.26);
    b.block('lamp', 0, 3.35, 6.65, s * 0.591, 1.19, 0.079, 0.023);
  }
  b.rod('enamel', accent, 3.35, 5.2, 0, 0.48, 0.246);
  b.rod('steel', gunmetal, 3.35, 4.963, 0, 0.61, 0.255);
  b.ring('amber', 0, 3.35, 4.95, 0, 0.603, 0.042);
  b.rod('steel', brass, 3.35, 4.834, 0, 0.49, 0.078);
  return b.finish();
}

function beacons(b: Fabricator, accent: number) {
  for (const s of sides)
    for (const q of sides) {
      const x = hangar.beaconX * s,
        z = hangar.beaconZ * q;
      b.rod('steel', gunmetal, x, 0.105, z, 0.27, 0.21);
      b.rod('enamel', accent, x, 0.45, z, 0.17, 0.6);
      b.rod('steel', rubber, x, 0.74, z, 0.19, 0.12);
      b.rod('guide', 0, x, 0.92, z, 0.157, 0.24);
      b.rod('steel', brass, x, 1.08, z, 0.19, 0.085);
      b.rod('core', 0, x, 1.137, z, 0.08, 0.03);
    }
  return b.finish();
}

function consoleStation(b: Fabricator, accent: number) {
  b.block('steel', graphite, 0, 0.136, 0, 0.84, 0.27, 1.26, 0.08);
  b.block('enamel', ivory, 0, 0.61, 0, 0.61, 1.04, 1.11, 0.095);
  b.block('steel', b.shop.trim, 0.3, 0.62, 0, 0.048, 0.53, 0.85, 0.02);
  for (const y of [0.5, 0.6, 0.7]) b.block('steel', silver, 0.34, y, 0, 0.035, 0.045, 0.68);
  b.block('enamel', accent, 0, 1.17, 0, 0.758, 0.39, 1.24, 0.078, 0, -0.21);
  b.block('steel', rubber, 0, 1.327, 0, 0.654, 0.119, 1.085, 0.033, 0, -0.21);
  for (const q of sides) {
    b.block('guide', 0, -0.094, 1.427, q * 0.13, 0.029, 0.017, 0.577, 0, 0, -0.21);
    b.block('amber', 0, -0.094, 1.427, q * 0.398, 0.218, 0.019, 0.041, 0, 0, -0.21);
  }
  for (let i = 0; i < 6; i++)
    b.block(
      i === 0 ? 'access' : 'lamp',
      0,
      0.162,
      1.37,
      0.35 - 0.14 * i,
      0.072,
      0.036,
      0.089,
      0.009,
      0,
      -0.21,
    );
  return b.finish();
}

function canopy(b: Fabricator, twin: boolean) {
  const depth = twin ? 8 : 24;
  b.block('steel', gunmetal, 0, 8.31, 0, width, 0.22, depth);
  // Raised service spines and recessed heat exchangers on the exposed roof.
  for (const s of sides) {
    b.block('steel', brass, s * 10.83, 8.451, 0, 0.29, 0.075, depth);
    b.block('amber', 0, s * 10.83, 8.492, 0, 0.057, 0.012, depth);
    b.block('steel', b.shop.trim, s * 2.35, 8.45, 0, 0.49, 0.08, depth);
  }
  for (let i = 0; i < depth / 4; i++) {
    const z = i * 4 - depth / 2 + 2;
    b.block('enamel', ivory, 0, 8.21, z, width, 0.14, 3.87);
    b.block('steel', b.shop.trim, 0, 8.15, z, 5.6, 0.15, 3.94);
    for (const s of sides) {
      b.block('enamel', ivory, s * 6.6, 8.436, z, 7.93, 0.058, 3.8, 0.026);
      b.block('steel', graphite, s * 6.28, 8.468, z, 4.68, 0.04, 1.7);
      for (let j = -4; j <= 4; j++)
        b.block('steel', silver, s * 6.28, 8.49, z + j * 0.181, 4.48, 0.018, 0.062);
      b.block('steel', graphite, s * 6.28, 8.14, z, 4.67, 0.17, 1.48);
      b.block('lamp', 0, s * 6.28, 8.042, z, 4.44, 0.041, 1.21);
      b.block('steel', brass, s * 2.35, 8.069, z, 0.33, 0.068, 3.94);
      b.block('amber', 0, s * 2.35, 8.03, z, 0.128, 0.03, 3.73);
    }
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: hangar.id,
  name: hangar.name,
  plan,
  parts: ['Berth', 'Bulkhead', 'Shutter', 'Gallery', 'Gantry', 'Canopy'],
  variants: ['Hangar 08', 'Twin launch pads'],
  views: {
    Berth: [0.3, 9, 5],
    Bulkhead: [-3, 2, 9],
    Shutter: [4, 3, 9],
    Gallery: [10, 5, 5],
    Gantry: [4, -3, 9],
    Canopy: [-3, -7, 7],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    const accent =
      shop.style === 'Port Helios'
        ? shop.trim
        : shop.style === 'Pelagos Haven'
          ? 0x71ae9b
          : shop.style === 'Solara Orbital'
            ? brass
            : caution;
    const twin = p.drives.find((d) => d.id === 'shutter')?.kind === 'switch';
    return {
      Apron: apron(b),
      Berth: berth(b, twin),
      Shutter: shutter(b),
      Bulkhead: bulkhead(b, accent),
      Gallery: gallery(b, accent, twin),
      Gantry: gantry(b, accent),
      Hoist: hoist(b, accent),
      Beacons: beacons(b, accent),
      ...(!twin && { Console: consoleStation(b, accent) }),
      Canopy: canopy(b, twin),
    };
  },
};
