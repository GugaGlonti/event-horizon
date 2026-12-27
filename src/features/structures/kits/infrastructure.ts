import { BoxGeometry, CylinderGeometry, RingGeometry } from 'three';
import { plan, terminal, terminalLayouts } from '@/engine/stations/kits/infrastructure';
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

const { width, length, depth, padX } = terminal;
const slate = 0x343b4c,
  safety = 0xf5a639;

// Kit 18 structural bay, also repeated around raised city platforms.
export function retainingPanel(b: Fabricator, accent: number, x: number, z: number) {
  b.block('steel', b.shop.trim, x, -4.78, z, 36, 2.87, 2);
  b.block('amber', 0, x, -2.2, z + Math.sign(z) * 1.05, 32, 0.21, 0.08);
  for (let j = 0; j < 9; j++)
    b.block(
      'steel',
      accent,
      x + j * 3.89 - 15.56,
      -4.85,
      z,
      0.51,
      4.35,
      1.91,
      0,
      0,
      (j % 2 ? 1 : -1) * 0.86,
    );
}

// Seven 40 m piers carry the same modular foundation under all three stands.
function foundation(b: Fabricator, accent: number) {
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 40;
    b.block('steel', slate, x, -4.47, 0, 39.88, 8.06, length, 1.43);
    b.block('enamel', ivory, x, -2.16, 0, 39.82, 2.4, length, 0.32);
    for (const s of sides) {
      const z = 80.91 * s;
      retainingPanel(b, accent, x, z);
    }
  }
  for (const s of sides) {
    b.block('steel', b.shop.trim, s * 138.77, -4.08, 0, 2.4, 6.21, 160, 0.24);
    for (let i = 0; i < 16; i++) {
      b.block('enamel', accent, s * 139.51, -4.01, i * 10 - 75, 0.95, 6.54, 1.6);
      b.block('amber', 0, s * 139.94, -2.16, i * 10 - 75, 0.1, 0.18, 7.36);
    }
  }
  return b.finish();
}

function apron(b: Fabricator) {
  b.block('deck', rubber, 0, -0.7, 0, width, 1.1, length);
  for (let i = 0; i < 28; i++) {
    const x = i * 10 - 135;
    for (let j = 0; j < 16; j++) {
      const z = (j - 7.5) * 10.25;
      b.block('deck', (j + i) % 2 ? 0x656771 : 0x60626d, x, -0.1, z, 9.968, 0.2, 10.22);
    }
  }
  for (const side of sides) {
    b.block('steel', graphite, side * 139.8, 0.66, 0, 0.4, 1.32, length);
    b.block('steel', graphite, side * 73, 0.66, 81.8, 134, 1.32, 0.4);
    b.block('amber', 0, side * 139.8, 1.33, 0, 0.26, 0.033, length);
    b.block('amber', 0, side * 73, 1.33, 81.8, 134, 0.033, 0.28);
    for (const x of padX) {
      const u = x + side * 1.72;
      b.block('steel', rubber, u, 0.003, 0, 0.23, 0.006, length);
      b.block('guide', 0, u, 0.008, 0, 0.074, 0.006, length);
      b.block('steel', brass, u + side * 0.24, 0.004, 0, 0.028, 0.005, length);
      for (let i = 0; i < 23; i++) {
        const z = i * 7 - 77;
        b.add(
          new BoxGeometry(0.67, 0.009, 0.147).rotateY(-side * 0.65),
          'enamel',
          safety,
          x + side * 1.04,
          0.008,
          z,
        );
      }
    }
    for (const z of [-17, 5]) {
      b.block('steel', rubber, 0, 0.004, z + side * 1.69, 216, 0.008, 0.3);
      b.block('guide', 0, 0, 0.012, z + side * 1.69, 216, 0.008, 0.094);
    }
    for (const x of [-100, 100]) {
      b.block('enamel', safety, x + side * 14, 0.008, -35, 0.42, 0.015, 68);
      for (let i = 0; i < 14; i++)
        b.block('amber', 0, x + side * 15, 0.015, i * 5 - 69, 0.4, 0.026, 0.81);
    }
  }
  return b.finish();
}

function pad(b: Fabricator, freight: boolean) {
  const band = (
    r: number,
    w: number,
    y: number,
    f: 'steel' | 'enamel' | 'guide' | 'amber',
    c = 0,
  ) => b.add(new RingGeometry(r - w / 2, r + w / 2, 120).rotateX(-halfTurn), f, c, 0, y, 0);
  band(19.2, 3.8, 0.019, 'steel', slate);
  band(21.3, 0.25, 0.021, 'enamel', safety);
  band(20.64, 0.21, 0.024, 'guide');
  band(17.91, 0.146, 0.024, 'amber');
  band(16.6, 0.24, 0.022, 'enamel', ivory);
  band(8.42, 0.25, 0.022, 'enamel', ivory);
  band(8, 0.12, 0.021, 'guide');
  for (let i = 0; i < 72; i++) {
    const a = (2 * Math.PI * i) / 72;
    const major = i % 3 === 0;
    b.add(
      new BoxGeometry(major ? 1.09 : 0.24, 0.009, major ? 1.58 : 0.76).rotateY(a),
      major ? 'amber' : 'enamel',
      ivory,
      Math.sin(a) * 19.26,
      0.025,
      Math.cos(a) * 19.26,
    );
  }
  for (const side of sides) {
    b.block('enamel', ivory, side * 3, 0.022, 0, 1.06, 0.008, 8.9);
    for (const q of sides) {
      b.block('enamel', safety, side * 9.56, 0.024, q * 10.86, 3, 0.009, 0.47);
      b.block('enamel', safety, side * 10.83, 0.024, q * 9.36, 0.47, 0.009, 2.53);
      if (freight) {
        b.block('steel', rubber, side * 18, 0.026, q * 18, 6, 0.037, 6, 0.016);
        b.block('amber', 0, side * 18, 0.05, q * 18, 5.23, 0.019, 0.36);
      }
    }
  }
  b.block('enamel', ivory, 0, 0.022, 0, 4.94, 0.008, 1.04);
  return b.finish();
}

function curtain(b: Fabricator, accent: number) {
  b.block('glass', 0, 0, 12, 21.68, 49.94, 24, 0.23);
  b.block('glass', 0, 0, 12, -21.6, 49.94, 24, 0.23);
  for (const face of sides) {
    for (let i = 0; i <= 20; i++) {
      const x = (i - 10) * 2.475;
      b.block('steel', graphite, x, 12, face * 21.62, 0.118, 24, 0.52);
      if (i % 4 === 0) {
        b.block('enamel', accent, x, 12, face * 21.62, 0.44, 24, 0.68);
        b.block('lamp', 0, x, 11.86, face * 21.97, 0.087, 19, 0.025);
      }
    }
    for (const h of [1, 5, 10, 15, 20, 23]) {
      b.block('steel', b.shop.trim, 0, h, face * 21.62, 50, h === 1 || h === 23 ? 2 : 0.12, 0.66);
    }
    for (let i = 0; i < 5; i++) {
      b.block(
        'steel',
        brass,
        (i - 2) * 9.9,
        12,
        face * 21.62,
        0.266,
        22,
        0.58,
        0,
        0,
        (i % 2 === 0 ? 1 : -1) * 0.416,
      );
    }
  }
  return b.finish();
}

function hangar(b: Fabricator, accent: number, freight: boolean) {
  b.block('steel', slate, 0, 14, -21, 72, 28, 2);
  for (const side of sides) {
    b.block('enamel', ivory, 38 * side, 14, 0, 4, 28, depth, 0.36);
    b.block('steel', b.shop.trim, 38 * side, 10, 21.98, 3.42, 19.5, 0.26);
    b.block('amber', 0, 38 * side, 10, 22.128, 0.48, 18, 0.077);
    b.block('enamel', accent, 38 * side, 1.85, 21.71, 3.72, 3.7, 0.74);
    for (let i = 0; i < 7; i++) {
      const z = i * 6.28 - 18.84;
      b.block('steel', graphite, side * 36.46, 12.4, z, 1.16, 24.8, 1.19);
      b.block('lamp', 0, side * 35.88, 13.2, z, 0.17, 14.31, 0.84);
      b.block('enamel', accent, side * 39.76, 13, z, 0.44, 26, 2.38);
    }
  }
  b.block('steel', slate, 0, 25, 21, 72, 6, 3);
  b.block('enamel', b.shop.trim, 0, 25, 22.44, 42, 5.54, 0.21);
  b.arch('enamel', accent, 74.54, 23.72, 4.47, 1.25, 22, 0.79, 0.087);
  b.arch('amber', 0, 72.04, 22.47, 3.22, 0.19, 22, 0.78, 0);
  for (let i = 0; i < 12; i++) {
    const x = i * 5.96 - 32.78;
    b.block('steel', graphite, x, 11, -19.76, 5.82, 20.6, 0.35);
    b.block('enamel', freight ? accent : b.shop.trim, x, 14, -19.48, 5.7, 11, 0.27);
    b.block('lamp', 0, x, 18, -19.32, 4, 0.34, 0.06);
    b.block('steel', brass, x, 25, 22.36, 0.44, 7.41, 0.28, 0, 0, i % 2 === 0 ? 0.81 : -0.81);
  }
  return b.finish();
}

function tower(b: Fabricator, accent: number, freight: boolean) {
  const desk = freight ? 8 : 16;
  b.add(new CylinderGeometry(3.43, 4.48, 34, desk), 'enamel', ivory, 0, 17, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    b.block('steel', b.shop.trim, Math.sin(a) * 3.76, 16.9, Math.cos(a) * 3.76, 0.86, 33.8, 0.86);
    b.rod('amber', 0, Math.sin(a) * 4.27, 18, Math.cos(a) * 4.27, 0.079, 26);
  }
  b.add(new CylinderGeometry(8.7, 4.18, 3.8, desk), 'steel', accent, 0, 35, 0);
  b.add(new CylinderGeometry(8.96, 7.88, 4.94, desk), 'steel', 0x163146, 0, 39.22, 0);
  for (let i = 0; i < desk; i++) {
    const a = ((i + 0.5) * Math.PI * 2) / desk;
    const pane = new BoxGeometry(freight ? 4.7 : 2.55, 3, 0.32).rotateX(0.21).rotateY(a);
    b.add(pane, 'glass', 0, Math.sin(a) * 8.42, 39.24, Math.cos(a) * 8.42);
    b.add(
      new BoxGeometry(freight ? 3.7 : 2.16, 0.19, 0.16).rotateY(a),
      'lamp',
      0,
      Math.sin(a) * 8.57,
      39.76,
      Math.cos(a) * 8.57,
    );
  }
  b.rod('enamel', ivory, 0, 42.71, 0, 8.94, 2.4);
  b.rod('steel', b.shop.trim, 0, 43.89, 0, 7.78, 0.41);
  for (const [h, r] of [
    [8, 4.23],
    [31, 4.15],
    [36.91, 8.61],
    [41.65, 8.82],
    [43.36, 8.91],
  ] as const) {
    b.ring('amber', 0, 0, h, 0, r, 0.12);
    b.ring('steel', brass, 0, h - 0.23, 0, r, 0.13);
  }
  b.rod('steel', graphite, 0, 51, 0, 0.53, 14);
  b.rod('guide', 0, 0, 57.3, 0, 0.568, 1.35);
  for (const y of [45, 47, 49]) b.ring('steel', brass, 0, y, 0, 1.93, 0.19);
  return b.finish();
}

function truss(b: Fabricator, accent: number, freight: boolean) {
  // Four long-span Warren trusses above the terminal, shorter bridge cranes
  // beside them riding higher rails in the two open spacecraft bays.
  for (const z of [-19, -6, 6, 19]) {
    for (const h of [24.32, 27.68]) b.block('steel', b.shop.trim, 0, h, z, 120, 0.64, 0.59);
    for (let i = 0; i < 24; i++)
      b.block(
        'enamel',
        accent,
        i * 5 - 57.5,
        26,
        z,
        0.43,
        5.91,
        0.46,
        0,
        0,
        i % 2 === 0 ? 0.955 : -0.955,
      );
    b.block('amber', 0, 0, 24, z, 118, 0.145, 0.38);
  }
  for (const s of sides) {
    for (const z of freight ? [-11, 11] : [-9]) {
      const x = 100 * s;
      b.block('steel', graphite, x, 26, z, 72, 3.64, 1.55);
      b.block('enamel', accent, x, 26, z, 72, 3.04, 1.7);
      b.block('lamp', 0, x, 24.14, z, 67, 0.179, 0.92);
      for (let i = 0; i < 18; i++)
        b.block(
          'steel',
          brass,
          x + i * 4 - 34,
          26,
          z + 0.92,
          0.33,
          4.88,
          0.18,
          0,
          0,
          i % 2 === 0 ? 0.9 : -0.9,
        );
      b.block('steel', gunmetal, x + 26, 23.12, z, 6, 2.44, 4);
      for (const q of sides) b.rod('steel', brass, x + 26 + q * 1.6, 20.8, z, 0.12, 3);
      b.rod('enamel', accent, x + 26, 19.37, z, 2.35, 0.72);
      b.ring('amber', 0, x + 26, 19.35, z, 2.34, 0.14);
    }
  }
  return b.finish();
}

const gunmetal = 0x323234;
function roof(b: Fabricator, accent: number, freight: boolean) {
  b.block('steel', graphite, 0, 28.76, 0, width, 1.51, depth);
  for (let i = 0; i < 14; i++) {
    const x = i * 20 - 130;
    b.block('enamel', ivory, x, 30.26, 0, 19.83, 1.76, 43.94, 0.39);
    b.block('steel', b.shop.trim, x, 30.38, 0, 17.92, 1.93, 42.88);
    for (const z of [-10.2, 10.2]) {
      b.block(
        freight ? 'vent' : 'enamel',
        freight ? silver : accent,
        x,
        31.29,
        z,
        16.37,
        0.46,
        17.69,
        0.2,
      );
      b.block('lamp', 0, x, 27.99, z, 11, 0.16, 4.39);
    }
    for (const s of sides) {
      b.block('enamel', ivory, x + s * 9.27, 31.6, 0, 0.76, 0.76, 43.55);
      b.block('amber', 0, x + s * 8.46, 31.396, 0, 0.102, 0.069, 40);
      b.block('enamel', accent, x, 30.14, s * 21.85, 19.36, 2.43, 0.29);
      b.block('lamp', 0, x, 29.52, s * 22.015, 16, 0.22, 0.059);
    }
  }
  return b.finish();
}

function portal(b: Fabricator, accent: number, freight: boolean) {
  for (const s of sides) {
    b.block('enamel', ivory, s * 8, 4, 0, 4, 8, 2, 0.19);
    b.block('enamel', b.shop.trim, s * 8, 4, 1, 2.93, 7.82, 0.31, 0.12);
    for (const q of sides) b.block('lamp', 0, s * 8 + q * 0.91, 4, 1.166, 0.152, 6.53, 0.022);
    b.block('steel', brass, s * 8, 0.51, 0, 4.08, 1.02, 2.38, 0.07);
    b.block('glass', 0, s * 8, 12, -43.6, 4, 24, 0.29);
    b.block('steel', graphite, s * 6.12, 12, -43.6, 0.24, 24, 0.55);
  }
  b.block('enamel', ivory, 0, 16, 0, 20, 16, 3, 0.17);
  b.block('steel', b.shop.trim, 0, 10, 1.48, 15.42, 3.65, 0.133);
  b.arch('enamel', accent, 12.86, 8.51, 1.82, 0.48, 1.08, 0.61, 0.038);
  b.arch('amber', 0, 11.88, 8.03, 1.34, 0.093, 1.11, 0.61, 0);
  b.block('glass', 0, 0, 14.5, -43.6, 12, 19, 0.44);
  for (let i = 0; i < 5; i++)
    b.block('steel', graphite, 0, 5.3 + i * 4.6, -43.59, 19.99, 0.23, 0.55);
  b.block('steel', graphite, 0, 17.18, 1.49, 17.78, 8.22, 0.19);
  for (let i = 0; i < 11; i++) {
    b.block(
      'enamel',
      accent,
      i * 1.47 - 7.35,
      17.18,
      1.62,
      0.39,
      6.86,
      0.19,
      0,
      0,
      freight ? -0.52 : 0,
    );
  }
  return b.finish();
}

function transfer(b: Fabricator, accent: number) {
  b.arch('enamel', ivory, 6.08, 5.08, 0.93, 0.375, -6, 0.43, 0.021);
  b.arch('steel', b.shop.trim, 5.36, 4.71, 0.56, 0.14, -6, 0.425);
  b.arch('amber', 0, 5.085, 4.57, 0.428, 0.035, -6, 0.442, 0);
  b.block('steel', graphite, 0, 3.915, -6, 5.23, 1.237, 0.402, 0.074);
  b.block('steel', brass, 0, 3.8, -5.796, 4.44, 0.95, 0.038, 0.017);
  for (const s of sides) {
    const x = 2.66 * s;
    b.block('steel', graphite, x, 0.156, 0, 1.49, 0.31, 0.479, 0.054);
    b.block('enamel', ivory, x, 0.82, 0, 1.284, 1.29, 0.407, 0.084);
    b.block('steel', b.shop.trim, x, 0.9, 0.202, 1.04, 0.87, 0.082);
    b.block('amber', 0, x, 0.79, 0.251, 0.79, 0.083, 0.026);
    b.block('enamel', accent, x, 1.64, 0, 1.52, 0.47, 0.474, 0.048);
    for (let i = 0; i < 6; i++)
      b.block(
        i === 0 ? 'access' : 'lamp',
        0,
        x - 0.39 + i * 0.156,
        1.18,
        0.245,
        0.097,
        0.12,
        0.021,
      );
    b.block('steel', brass, x, 0.15, -6, 0.638, 0.3, 0.64, 0.045);
    b.block('lamp', 0, x, 0.265, -5.666, 0.414, 0.082, 0.021);
  }
  return b.finish();
}

function fixtures(b: Fabricator, accent: number, freight: boolean) {
  for (const side of sides) {
    if (freight) {
      for (const h of [1.9, 5.7])
        for (let i = -1; i <= 1; i++) {
          const x = side * 28 + i * 4;
          b.block('enamel', i === 0 ? ivory : accent, x, h, 0, 3.88, 3.72, 11.86, 0.13);
          for (const face of sides) {
            b.block('steel', b.shop.trim, x, h, 5.92 * face, 3.26, 3.21, 0.12);
            for (const d of sides)
              b.block('steel', brass, x + d * 0.96, h, 5.982 * face, 0.138, 3.38, 0.032);
            b.block('amber', 0, x, h + 1.12, 5.994 * face, 1.28, 0.134, 0.015);
            for (let k = 0; k < 11; k++)
              b.block('steel', graphite, x + face * 1.94, h, k - 5, 0.085, 3.1, 0.29);
          }
        }
    } else
      for (const z of terminal.benches) {
        const x = side * 9;
        b.block('steel', graphite, x, 0.19, z, 5.32, 0.37, 0.93, 0.059);
        b.block('enamel', ivory, x, 0.624, z - 0.412, 5.39, 0.762, 0.19, 0.075);
        b.block('amber', 0, x, 0.141, z + 0.479, 5.05, 0.049, 0.036);
        for (let i = -2; i <= 2; i++) {
          b.block(
            'enamel',
            i % 2 === 0 ? accent : safety,
            x + i * 1.055,
            0.415,
            z + 0.075,
            1.03,
            0.13,
            0.794,
            0.057,
          );
          b.block('enamel', b.shop.trim, x + i * 1.055, 0.73, z - 0.29, 1.03, 0.47, 0.16, 0.075);
        }
      }
  }
  return b.finish();
}

export const kit: KitSpec = {
  id: terminal.id,
  name: terminal.name,
  plan,
  variants: terminalLayouts,
  parts: ['Foundation', 'Pad', 'Curtain', 'Truss', 'Hangar', 'Tower'],
  views: {
    Foundation: [-2, 1.6, 10],
    Pad: [1, 9, 6],
    Curtain: [-4, 2, 9],
    Truss: [-2, 4, 9],
    Hangar: [3, 2, 9],
    Tower: [3, 2, 9],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    const freight = p.pieces.some((piece) => piece.model === 'Freight');
    const accent =
      shop.style === 'Port Helios'
        ? shop.trim
        : shop.style === 'Pelagos Haven'
          ? 0x74c9b7
          : shop.style === 'Solara Orbital'
            ? brass
            : freight
              ? safety
              : 0x277674;
    return {
      Foundation: foundation(b, accent),
      Apron: apron(b),
      Pad: pad(b, freight),
      Curtain: curtain(b, accent),
      Hangar: hangar(b, accent, freight),
      Tower: tower(b, accent, freight),
      Truss: truss(b, accent, freight),
      'Long roof': roof(b, accent, freight),
      Portal: portal(b, accent, freight),
      Transfer: transfer(b, accent),
      [freight ? 'Freight' : 'Lounge']: fixtures(b, accent, freight),
    };
  },
};
