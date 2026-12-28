import { BoxGeometry } from 'three';
import { cargoLayouts, depot, plan } from '@/engine/stations/kits/cargo';
import type { KitPlan } from '@/engine/stations/structureKit';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  ivory,
  liftFabricator,
  rubber,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

const hazard = 0xf5a123;
const { height, width, length, liftX, liftWidth, liftDepth, rise } = depot;

function apron(b: Fabricator, p: KitPlan) {
  // Leave the entire moving support cutout clear of static panels.
  for (const f of p.floor) {
    if (f.height === 0) b.block('deck', graphite, f.x, -0.12, f.z + 8, f.width, 0.24, f.depth);
  }
  for (const s of sides) {
    b.block('steel', rubber, s * 1.72, 0.002, 0, 0.24, 0.004, length);
    b.block('steel', silver, s * 1.84, 0.005, 0, 0.042, 0.006, length);
    b.block('enamel', hazard, s * 2.22, 0.004, 0, 0.059, 0.006, length);
    for (let i = 0; i < 20; i++) {
      const z = i - 9.5;
      b.block('guide', 0, s * 1.72, 0.006, z, 0.062, 0.007, 0.93);
      if (i % 2 === 0)
        b.add(
          new BoxGeometry(0.44, 0.008, 0.072).rotateY(-s * 0.5),
          'enamel',
          hazard,
          s * 1.15,
          0.006,
          z,
        );
      b.rod('steel', silver, s * 1.57, 0.004, z + 0.36, 0.031, 0.007);
    }
    for (let i = 0; i < 7; i++)
      b.add(
        new BoxGeometry(0.144, 0.006, 0.35).rotateY(s * 0.57),
        'enamel',
        hazard,
        liftX + s * (0.122 + i * 0.244),
        0.005,
        5.26,
      );
  }
  return b.finish();
}

function warehouse(b: Fabricator, accent: number) {
  for (const s of sides) {
    b.block('glass', 0, s * 8.9, height / 2, 0, 0.08, height, length);
    for (const y of [0.5, 6.6]) b.block('enamel', ivory, s * 8.87, y, 0, 0.24, 1, length);
    for (const y of [0.4, 5.65]) b.block('amber', 0, s * 8.71, y, 0, 0.08, 0.063, length);
    for (let i = 0; i < 10; i++)
      b.block('steel', graphite, s * 8.84, 3.54, i * 2 - 9, 0.16, 5.58, 0.094);
    for (const y of [5.9, 6.24]) b.rod('steel', brass, s * 8.54, y, 0, 0.11, length, halfTurn);
  }
  for (const z of [-8, -4, 0, 4, 8]) {
    b.arch('enamel', ivory, width - 0.05, height, 1.08, 0.29, z, 0.44, 0.012);
    b.arch('steel', b.shop.trim, width - 0.56, height - 0.255, 0.82, 0.16, z, 0.32, 0, 5.26);
    b.arch('amber', 0, width - 0.77, height - 0.36, 0.715, 0.043, z, 0.338, 0, 5.26);
    for (const s of sides) {
      b.block('enamel', accent, s * 8.7, 1.66, z, 0.116, 3.3, 0.46);
      b.block('lamp', 0, s * 8.634, 1.81, z, 0.042, 2.21, 0.087);
    }
  }
  // The suspended sign remains attached to the transverse member in cutaway.
  b.block('steel', gunmetal, 0, 6.5, 0, 17.4, 0.42, 0.26);
  for (const s of sides) {
    b.rod('steel', brass, s * 1.53, 5.3, 0, 0.042, 2.15);
    b.block('amber', 0, s * 4.86, 6.31, 0, 4.84, 0.081, 0.29);
  }
  b.block('enamel', ivory, 0, 3.8, 0, 3.88, 0.94, 0.44, 0.077);
  b.block('enamel', b.shop.trim, 0, 3.8, 0, 3.7, 0.8, 0.452, 0.053);
  return b.finish();
}

const gunmetal = 0x30363c;

function canopy(b: Fabricator, accent: number, cold: boolean) {
  b.block('steel', gunmetal, 0, 6.958, 0, width, 0.234, length);
  for (let i = 0; i < 5; i++) {
    const z = i * 4 - 8;
    b.block('enamel', ivory, 0, 6.82, z, 17.25, 0.134, 3.83);
    b.block('enamel', accent, 0, 7.096, z, 17.64, 0.062, 3.89);
    for (const side of sides) {
      b.block('steel', graphite, side * 4.65, 6.716, z, 4.82, 0.15, 1.55);
      b.block(cold ? 'guide' : 'lamp', 0, side * 4.65, 6.629, z, 4.57, 0.046, 1.29);
      b.block('vent', 0, side * 4.65, 7.137, z, 4.68, 0.04, 1.86);
      b.block('steel', b.shop.trim, side * 1.74, 7.16, z, 0.39, 0.052, 3.91);
      b.block('amber', 0, side * 1.74, 7.19, z, 0.092, 0.017, 3.92);
    }
  }
  return b.finish();
}

function conveyor(b: Fabricator, d: number, accent: number) {
  const freight = depot.freightX - depot.beltX;
  b.block('steel', rubber, 0, 0.005, 0, 2.2, 0.01, d);
  for (let i = 0; i < d * 4; i++) {
    const z = i * 0.25 + 0.125 - d / 2;
    b.block('steel', graphite, 0, 0.011, z, 2.19, 0.006, 0.222);
    b.rod('steel', silver, freight, 0.444, z, 0.085, 2.29, 0, halfTurn);
  }
  b.block('enamel', b.shop.trim, freight, 0.213, 0, 2.42, 0.426, d);
  for (const s of sides) {
    b.block('steel', gunmetal, s * 1.24, 0.275, 0, 0.253, 0.54, d, 0.025);
    b.block('enamel', accent, s * 1.24, 0.44, 0, 0.265, 0.19, d);
    b.block('amber', 0, s * 1.24, 0.55, 0, 0.053, 0.024, d);
    b.block('enamel', accent, freight + s * 1.155, 0.477, 0, 0.11, 0.11, d);
    b.rod('steel', brass, s * 1.32, 1.65, d / 2, 0.055, 2.35);
  }
  b.block('enamel', ivory, 0, 3.05, d / 2, 2.98, 0.72, 0.36, 0.069);
  b.block('steel', gunmetal, 0, 3.05, d / 2, 2.77, 0.57, 0.369);
  return b.finish();
}

function container(b: Fabricator, accent: number) {
  b.block('enamel', accent, 0, 0.854, 0, 1.83, 1.5, 2.08, 0.096);
  for (const y of [0.092, 1.595]) {
    b.block('steel', gunmetal, 0, y, 0, 1.9, 0.17, 2.18, 0.042);
    b.block('steel', silver, 0, y, 0, 1.908, 0.028, 2.19);
  }
  for (const s of sides) {
    b.block('steel', b.shop.trim, 0, 0.835, s * 1.036, 1.54, 1.04, 0.057);
    b.block('enamel', ivory, 0, 0.9, s * 1.062, 0.89, 0.417, 0.036, 0.017);
    for (let i = 0; i < 12; i++)
      b.block(
        'steel',
        rubber,
        i * 0.055 - 0.34,
        0.92,
        s * 1.081,
        i % 3 === 0 ? 0.046 : 0.022,
        0.211,
        0.008,
      );
    for (const q of sides) {
      b.block('steel', brass, s * 0.788, 0.82, q * 1.016, 0.098, 1.38, 0.118);
      b.block('lamp', 0, s * 0.789, 1.32, q * 1.08, 0.074, 0.18, 0.018);
    }
    for (let i = 0; i < 6; i++)
      b.block('steel', graphite, s * 0.913, 0.835, i * 0.277 - 0.692, 0.071, 1.38, 0.065);
  }
  return b.finish();
}

function racks(b: Fabricator, accent: number, cold: boolean) {
  const paint = [b.shop.trim, accent, ivory, 0x697b80];
  for (const z of [-8, -4, 0, 4, 8]) {
    for (const s of sides) {
      b.block('steel', gunmetal, s * 1.056, 2.87, z, 0.148, 5.74, 0.146);
      b.block('enamel', accent, s * 1.06, 0.53, z, 0.198, 1.06, 0.192);
      b.block('amber', 0, s * 1.143, 3.44, z, 0.026, 1.62, 0.076);
    }
  }
  for (const h of [0, 1.86, 3.72, 5.58]) {
    b.block('steel', graphite, 0, h + 0.089, 0, 2.27, 0.178, 16);
    b.block('steel', brass, -1.147, h + 0.09, 0, 0.026, 0.067, 15.95);
  }
  for (const [i, d] of depot.rackZ.entries())
    for (let j = 0; j < 3; j++) {
      if ((j === 2 && i === 1) || (cold && i === 3 && j === 1)) continue;
      const z = d + 8,
        y = j * 1.86 + 1;
      b.block(
        'enamel',
        cold ? ivory : (paint[(i + j * 2) % 4] ?? ivory),
        0,
        y,
        z,
        1.94,
        1.61,
        3.65,
        0.084,
      );
      b.block('steel', gunmetal, -0.97, y, z, 0.063, 1.25, 3.37);
      for (let n = 0; n < 11; n++)
        b.block(
          'enamel',
          cold ? 0x58a8b2 : accent,
          -1.005,
          y,
          z + n * 0.285 - 1.42,
          0.041,
          1.18,
          0.113,
        );
      for (const s of sides) {
        b.block('steel', silver, -1.029, y, z + s * 1.09, 0.043, 1.58, 0.064);
        b.block('guide', 0, -1.062, y + 0.46, z + s * 1.09, 0.026, 0.13, 0.076);
        b.block('steel', gunmetal, 0, y, z + s * 1.83, 1.67, 1.32, 0.049);
        b.block('enamel', accent, 0, y, z + s * 1.849, 1.48, 1.12, 0.04);
        for (const q of sides)
          b.block('steel', silver, q * 0.42, y, z + s * 1.872, 0.082, 1.32, 0.045);
      }
      b.block('enamel', ivory, -1.039, y + 0.19, z, 0.046, 0.258, 0.43);
    }
  return b.finish();
}

function shaft(b: Fabricator, accent: number) {
  b.block('steel', rubber, 0, -0.32, 0, liftWidth, 0.14, liftDepth);
  for (const s of sides) {
    b.block('amber', 0, s * 1.52, -0.243, 0, 0.033, 0.01, 3.8);
    b.block('steel', silver, s * 1.04, -0.245, 0, 0.164, 0.009, 3.56);
  }
  for (const s of sides) {
    for (const z of [-1.88, 1.88]) {
      b.block('steel', gunmetal, s * 1.86, 2.88, z, 0.171, 5.76, 0.24);
      b.block('enamel', accent, s * 1.86, 1.395, z, 0.178, 2.79, 0.253);
      b.rod('steel', brass, s * 1.85, 2.82, z, 0.061, 5.64);
      b.block('amber', 0, s * 1.86, 2.71, z + 0.13, 0.066, 4.89, 0.025);
    }
    b.block('glass', 0, s * 1.86, 2.54, 0, 0.044, 5.08, 3.54);
    for (const h of [0.19, 1.09, rise + 0.19, rise + 1.09, 5.28]) {
      b.block('steel', b.shop.trim, s * 1.86, h, 0, 0.166, 0.152, 3.81);
      b.block('steel', silver, s * 1.8, h, 0, 0.022, 0.048, 3.59);
    }
    b.block('steel', brass, s * 1.23, 5.62, 2, 0.084, 0.44, 0.088);
    b.block('steel', rubber, s * 1.737, 1.377, 2.09, 0.226, 0.59, 0.19, 0.04);
    b.block('access', 0, s * 1.737, 1.43, 2.202, 0.119, 0.201, 0.043);
  }
  b.arch('enamel', ivory, 3.93, 5.84, 0.55, 0.175, 1.886, 0.244, 0.017, 5.07);
  b.arch('enamel', ivory, 3.93, 5.84, 0.55, 0.175, -1.886, 0.244, 0.017, 5.07);
  b.block('enamel', ivory, 0, 5.2, 2, 3, 0.72, 0.39, 0.066);
  b.block('steel', graphite, 0, 5.2, 2, 2.81, 0.61, 0.397);
  b.block('steel', b.shop.trim, 0, 1.23, -2.066, 3.59, 2.46, 0.12);
  for (const x of [-1.4, -0.7, 0, 0.7, 1.4])
    b.block('steel', silver, x, 1.23, -2, 0.08, 2.46, 0.044);
  return b.finish();
}

function lift(b: Fabricator, accent: number) {
  b.block('deck', graphite, 0, -0.116, 0, liftWidth - 0.1, 0.232, liftDepth - 0.06);
  for (const s of sides) {
    b.block('enamel', accent, s * 1.55, 0.006, 0, 0.314, 0.012, 3.93);
    b.block('guide', 0, s * 1.31, 0.008, 0, 0.073, 0.014, 3.93);
    b.block('steel', rubber, 0, 0.009, s * 1.8, 3.49, 0.015, 0.312);
    for (let i = 0; i < 16; i++)
      b.add(
        new BoxGeometry(0.1, 0.007, 0.32).rotateY(-0.535),
        'enamel',
        hazard,
        i * 0.218 - 1.64,
        0.02,
        s * 1.8,
      );
    b.block('steel', gunmetal, s * 1.69, 0.048, 0, 0.12, 0.099, 3.48);
    for (const z of [-1.29, 1.29]) b.block('lamp', 0, s * 1.69, 0.107, z, 0.079, 0.019, 0.44);
  }
  for (let i = 0; i < 3; i++) {
    for (const s of sides)
      b.add(
        new BoxGeometry(0.79, 0.009, 0.15).rotateY(-s * 0.53),
        'enamel',
        ivory,
        s * 0.34,
        0.009,
        i * 0.5 - 0.5,
      );
  }
  return b.finish();
}

function dock(b: Fabricator, accent: number) {
  b.block('deck', graphite, 0, -0.165, 0, liftWidth, 0.33, 8);
  for (const s of sides) {
    b.block('steel', rubber, s * 1.74, -0.155, 0, 0.13, 0.34, 8);
    b.block('amber', 0, s * 1.805, -0.135, 0, 0.023, 0.084, 7.92);
    for (const h of [0.14, 0.59, 1.067])
      b.block('steel', h > 0.9 ? brass : silver, s * 1.73, h, 0, 0.11, 0.08, 8);
    for (let i = 0; i <= 6; i++)
      b.block('enamel', accent, s * 1.73, 0.54, i * 1.31 - 3.93, 0.117, 1.086, 0.096);
    b.block('lamp', 0, s * 1.43, 0.006, 0, 0.04, 0.011, 7.81);
    b.block('steel', gunmetal, s * 1.73, -1.55, -3.85, 0.137, 2.5, 0.18);
  }
  b.block('steel', graphite, 0, 0.56, -3.94, liftWidth, 1.12, 0.12);
  b.block('enamel', ivory, 0, 0.56, -3.87, 3.41, 0.84, 0.042);
  return b.finish();
}

function controls(b: Fabricator, accent: number) {
  for (const x of [-2.51, 2.68]) {
    b.block('steel', gunmetal, x, 0.132, 0, 0.76, 0.26, 0.45, 0.049);
    b.block('enamel', ivory, x, 0.648, 0, 0.53, 0.98, 0.372, 0.062);
    b.block('steel', b.shop.trim, x, 0.64, 0.18, 0.313, 0.66, 0.09, 0.033);
    b.block('amber', 0, x, 0.64, 0.232, 0.048, 0.55, 0.016);
    b.block('enamel', accent, x, 1.17, 0, 0.77, 0.374, 0.47, 0.063);
    b.block('steel', rubber, x, 1.362, 0, 0.68, 0.054, 0.352);
    b.block('access', 0, x, 1.393, 0, 0.28, 0.012, 0.148);
  }
  b.block('enamel', ivory, 2.68, 1.758, -0.031, 1.645, 0.78, 0.418, 0.051);
  b.block('steel', graphite, 2.68, 1.759, 0.103, 1.594, 0.716, 0.156);
  for (let i = 0; i < 9; i++)
    b.block(i < 7 ? 'guide' : 'amber', 0, 2.05 + i * 0.156, 1.56, 0.188, 0.105, 0.117, 0.017);
  return b.finish();
}

function cooler(b: Fabricator) {
  b.block('enamel', ivory, 0, 1.82, 0, 5.05, 3.64, 4.2, 0.146);
  for (const s of sides) {
    b.block('steel', b.shop.trim, s * 2.432, 1.81, 0, 0.196, 3.62, 4.198, 0.064);
    b.block('steel', gunmetal, s * 1.12, 1.35, 2.096, 2.07, 2.14, 0.051);
    for (let i = 0; i < 11; i++)
      b.block('steel', silver, s * 1.12, 0.46 + i * 0.172, 2.158, 1.93, 0.079, 0.103, 0, 0.352);
    b.block('guide', 0, s * 1.12, 2.424, 2.136, 1.91, 0.067, 0.036);
    for (let i = 0; i < 5; i++) b.rod('steel', silver, s * 2.51, 1.81, i * 0.75 - 1.5, 0.126, 3.27);
  }
  return b.finish();
}

function cargoAccent({ shop }: Fabricator, cold: boolean) {
  return shop.style === 'Port Helios'
    ? shop.trim
    : shop.style === 'Pelagos Haven'
      ? 0x71b5a5
      : shop.style === 'Solara Orbital'
        ? brass
        : cold
          ? 0x5ba5ba
          : hazard;
}

export function cargoLiftModels(b: Fabricator, cold: boolean) {
  const accent = cargoAccent(b, cold);
  return { Lift: lift(b, accent), Shaft: shaft(b, accent) };
}

export const kit: KitSpec = {
  id: depot.id,
  name: depot.name,
  plan,
  variants: cargoLayouts,
  parts: ['Container', 'Racks', 'Lift', 'Conveyor', 'Loading dock', 'Shaft'],
  views: {
    Container: [5, 4, 7],
    Racks: [-9, 3, 5],
    Lift: [4, 8, 7],
    Conveyor: [6, 5, 4],
    'Loading dock': [-5, 4, 4],
    Shaft: [4, 3, 8],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    const cold = p.pieces.some((item) => item.model === 'Cooler');
    const accent = cargoAccent(b, cold);
    return {
      Apron: apron(b, p),
      Warehouse: warehouse(b, accent),
      Canopy: canopy(b, accent, cold),
      Racks: racks(b, accent, cold),
      Container: container(b, accent),
      Conveyor: conveyor(b, p.belts[0]?.depth ?? 12, accent),
      ...cargoLiftModels(liftFabricator(shop), cold),
      'Loading dock': dock(b, accent),
      Controls: controls(b, accent),
      ...(cold && { Cooler: cooler(b) }),
    };
  },
};
