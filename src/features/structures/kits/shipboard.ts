import { PlaneGeometry, TorusGeometry } from 'three';
import {
  boardingZ,
  frames,
  lockZ,
  plan,
  shipboardName,
  shipTypes,
} from '@/engine/stations/kits/shipboard';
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

function models(shop: Shop, p: KitPlan) {
  const b = new Fabricator(shop);
  const orbital = shop.style === 'Solara Orbital',
    haven = shop.style === 'Pelagos Haven';
  const leather = haven ? 0x288e83 : orbital ? 0x8c4532 : 0xc05321;
  const trim = shop.trim,
    metal = orbital ? brass : silver,
    iv = haven ? 0xefe9d2 : ivory;
  const ink = 0x052128;
  function dial(x: number, y: number, z: number, r: number) {
    b.rod('steel', metal, x, y, z, r, 0.034, halfTurn);
    b.rod('enamel', ink, x, y, z + 0.019, r * 0.86, 0.019, halfTurn);
    for (let j = 0; j < 13; j++) {
      const a = j * 0.34 - 0.46;
      b.block(
        j > 10 ? 'amber' : 'lamp',
        0,
        x + 0.644 * r * Math.cos(a),
        y + 0.644 * r * Math.sin(a),
        z + 0.033,
        0.019,
        0.009,
        0.006,
        0,
        0,
        a,
      );
    }
    b.block(
      'guide',
      0,
      x + 0.23 * r,
      y + 0.226 * r,
      z + 0.037,
      r * 0.754,
      0.014,
      0.006,
      0,
      0,
      0.778,
    );
  }
  // Twin mechanical flight controls, shoulder harness and a phosphor flight director.
  b.block('steel', rubber, 0, 0.105, 0, 0.786, 0.21, 0.802, 0.059);
  b.rod('steel', metal, 0, 0.31, 0, 0.178, 0.234);
  b.block('enamel', trim, 0, 0.422, 0, 0.81, 0.132, 0.804, 0.062);
  b.block('matte', leather, 0, 0.492, -0.06, 0.694, 0.11, 0.675, 0.051);
  b.block('enamel', iv, 0, 0.69, 0.335, 0.813, 0.6, 0.192, 0.086);
  b.block('matte', leather, 0, 0.742, 0.229, 0.69, 0.474, 0.143, 0.065);
  for (const s of sides) {
    b.block('matte', rubber, s * 0.191, 0.766, 0.151, 0.078, 0.405, 0.014, 0, 0, -s * 0.2);
    b.block('steel', brass, s * 0.207, 0.779, 0.139, 0.084, 0.085, 0.014, 0.006);
    b.block('steel', metal, s * 0.405, 0.608, -0.035, 0.089, 0.286, 0.686, 0.041);
    b.block('enamel', trim, s * 0.405, 0.762, -0.031, 0.094, 0.058, 0.489, 0.022);
    b.rod('steel', graphite, s * 0.402, 0.827, -0.282, 0.032, 0.173, 0.216);
    b.rod('amber', 0, s * 0.402, 0.921, -0.261, 0.031, 0.023);
  }
  b.block('enamel', trim, 0, 0.607, -1.546, 1.34, 1.187, 0.422, 0.075);
  b.block('steel', graphite, 0, 0.821, -1.389, 1.456, 0.189, 0.628, 0.073);
  b.block('enamel', iv, 0, 1.177, -1.479, 1.459, 0.561, 0.519, 0.084);
  b.block('steel', rubber, 0, 1.184, -1.231, 1.343, 0.436, 0.079, 0.033);
  b.block('enamel', ink, 0, 1.182, -1.185, 0.601, 0.391, 0.019);
  for (let i = -2; i <= 2; i++)
    b.block(
      i === 0 ? 'guide' : 'lamp',
      0,
      0,
      1.184 + 0.05 * i,
      -1.172,
      i === 0 ? 0.521 : 0.126,
      0.007,
      0.004,
    );
  for (let i = 0; i < 6; i++)
    b.block('steel', rubber, 0, 0.26 + i * 0.044, -1.332, 0.435, 0.017, 0.014);
  b.block('steel', metal, 0, 0.086, -1.334, 1.193, 0.046, 0.026);
  b.block('amber', 0, 0, 0.114, -1.327, 0.73, 0.011, 0.024);
  b.block('amber', 0, 0, 1.178, -1.166, 0.021, 0.111, 0.008);
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      b.block(
        'steel',
        rubber,
        s * 0.414,
        0.366 + i * 0.043,
        -1.026 - i * 0.013,
        0.164,
        0.017,
        0.016,
        0.005,
        -0.302,
      );
      b.block(
        i === 2 ? 'amber' : 'guide',
        0,
        s * 0.227,
        1.26 - i * 0.047,
        -1.17,
        0.036,
        0.009,
        0.006,
      );
      b.block(
        i ? 'steel' : 'amber',
        metal,
        s * 0.405,
        0.795,
        -0.121 + i * 0.056,
        0.056,
        0.011,
        0.028,
      );
    }
    b.rod('steel', graphite, s * 0.402, 0.857, -0.269, 0.044, 0.077, 0.216);
    b.rod('steel', metal, s * 0.402, 0.891, -0.263, 0.043, 0.012, 0.216);
    b.block('steel', rubber, s * 0.405, 0.592, 0.31, 0.064, 0.148, 0.014, 0.006);
    dial(s * 0.473, 1.185, -1.192, 0.148);
    b.rod('steel', rubber, s * 0.414, 0.462, -1.28, 0.032, 0.41, halfTurn);
    b.block('steel', metal, s * 0.414, 0.431, -1.082, 0.222, 0.262, 0.064, 0.023, -0.302);
  }
  for (let i = -8; i <= 8; i++)
    b.block(i % 3 === 0 ? 'amber' : 'guide', 0, i * 0.071, 0.924, -1.124, 0.049, 0.024, 0.048);
  const helm = b.finish();
  b.block('enamel', iv, 0, 0.296, 0, 1.492, 0.307, 2.911, 0.091);
  b.block('steel', rubber, 0, 0.077, 0, 1.439, 0.154, 2.821, 0.059);
  b.block('matte', trim, 0.05, 0.391, 0, 1.32, 0.146, 2.534, 0.071);
  b.block('matte', iv, 0.04, 0.529, -0.909, 1.157, 0.159, 0.372, 0.078);
  b.block('enamel', trim, -0.662, 1.11, 0, 0.148, 1.35, 2.887, 0.052);
  b.block('enamel', iv, 0, 1.874, 0, 1.492, 0.212, 2.911, 0.099);
  for (const s of sides) {
    b.block('enamel', iv, 0, 1.128, s * 1.338, 1.477, 1.402, 0.195, 0.093);
    b.block('steel', graphite, 0.734, 1.13, s * 1.319, 0.043, 1.28, 0.132, 0.02);
    b.block('lamp', 0, 0.758, 1.13, s * 1.319, 0.009, 1.08, 0.044);
    b.block('matte', leather, 0.05, 0.473, s * 0.477, 1.32, 0.025, 0.089);
    b.block('steel', metal, 0.522, 0.496, s * 0.477, 0.133, 0.037, 0.119);
  }
  b.block('amber', 0, 0.745, 0.258, 0, 0.009, 0.043, 2.378);
  b.block('lamp', 0, 0, 1.76, -0.614, 0.255, 0.019, 0.797);
  const bunk = b.finish();

  function collar(eva: boolean) {
    b.block('enamel', iv, 0, 1.308, -0.108, 3.193, 2.612, 0.185, 0.077);
    b.block('enamel', trim, 0, 1.277, -0.003, 2.324, 2.492, 0.063, 0.029);
    b.rod('steel', graphite, 0, 1.099, 0.044, 1.039, 0.082, halfTurn);
    b.rod('steel', metal, 0, 1.099, 0.094, 0.926, 0.061, halfTurn);
    b.rod('enamel', trim, 0, 1.099, 0.135, 0.82, 0.039, halfTurn);
    b.rod('steel', rubber, 0, 1.197, 0.157, 0.381, 0.036, halfTurn);
    b.rod('enamel', ink, 0, 1.197, 0.177, 0.318, 0.017, halfTurn);
    b.add(new TorusGeometry(0.861, 0.016, 6, 56), eva ? 'amber' : 'guide', 0, 0, 1.099, 0.131);
    b.add(new TorusGeometry(0.334, 0.017, 6, 36), 'steel', brass, 0, 1.197, 0.183);
    for (let i = 0; i < 16; i++) {
      const a = (2 * Math.PI * i) / 16;
      b.block(
        'steel',
        silver,
        0.988 * Math.sin(a),
        1.099 + 0.988 * Math.cos(a),
        0.092,
        0.106,
        0.067,
        0.042,
        0.013,
        0,
        -a,
      );
    }
    b.block('steel', graphite, 0, 2.37, 0.054, 1.763, 0.389, 0.15, 0.044);
    for (const s of sides) {
      const x = s * 1.29;
      b.rod('steel', metal, x, 1.222, 0.129, 0.03, 1.426);
      for (const y of [0.53, 1.912]) b.rod('steel', graphite, x, y, 0.062, 0.047, 0.248, halfTurn);
      b.block('steel', graphite, x, 0.263, 0.077, 0.397, 0.318, 0.177, 0.044);
      b.block('lamp', 0, x, 0.273, 0.167, 0.279, 0.081, 0.017);
      b.block('enamel', eva ? leather : iv, s * 0.587, 1.095, 0.157, 0.117, 0.444, 0.054, 0.025);
    }
    if (eva) {
      for (let j = 0; j < 4; j++)
        b.add(
          new TorusGeometry(0.161, 0.017, 6, 28),
          'matte',
          leather,
          -1.348,
          0.968 + j * 0.05,
          0.166,
        );
      b.block('steel', trim, 0, 2.414, 1.519, 3.193, 0.428, 0.195, 0.058);
      for (const s of sides) {
        b.block('enamel', iv, 1.22 * s, 1.1, 1.519, 0.752, 2.196, 0.195, 0.058);
        b.block('steel', graphite, 1.197 * s, 1.127, 1.613, 0.211, 0.61, 0.038);
        for (let j = 0; j < 4; j++)
          b.block(
            j ? 'amber' : 'access',
            0,
            1.197 * s,
            1.311 - j * 0.122,
            1.641,
            0.125,
            0.043,
            0.018,
          );
      }
    }
    return b.finish();
  }
  const boarding = collar(false),
    eva = collar(true);
  b.block('enamel', trim, 0, 0, 0, 0.831, 2.191, 0.062, 0.03);
  for (const s of sides) {
    b.block('steel', metal, 0, 0, s * 0.03, 0.686, 1.962, 0.02);
    b.block('enamel', iv, 0, -0.246, s * 0.041, 0.599, 1.26, 0.012);
    for (let i = 0; i < 5; i++)
      b.block('steel', graphite, 0, -0.524 + i * 0.053, s * 0.049, 0.413, 0.023, 0.009);
    b.rod('steel', graphite, 0, 0.672, s * 0.031, 0.274, 0.038, halfTurn);
    b.rod('enamel', ink, 0, 0.672, s * 0.045, 0.203, 0.018, halfTurn);
    b.add(new TorusGeometry(0.232, 0.012, 6, 32), 'amber', 0, 0, 0.672, s * 0.057);
  }
  const leaf = b.finish();
  return {
    'Flight deck': helm,
    'Crew berth': bunk,
    'Boarding lock': boarding,
    'EVA lock': eva,
    'Inner leaf': leaf,
    ...equipment(b, leather),
    ...hull(b, p),
  };
}

function equipment(b: Fabricator, leather: number) {
  const { trim } = b.shop;
  b.block('steel', graphite, 0, 1.219, -0.576, 3.096, 2.434, 0.375, 0.047);
  b.block('enamel', trim, 0, 1.014, 0.126, 1.51, 1.852, 1.114, 0.088);
  b.block('steel', rubber, 0, 1.089, 0.68, 1.186, 0.884, 0.143, 0.066);
  for (let j = 0; j < 7; j++) {
    const x = (j - 3) * 0.131;
    b.block('steel', brass, x, 1.09, 0.757, 0.067, 0.582, 0.033);
    b.block(j === 2 ? 'amber' : 'guide', 0, x, 1.197, 0.781, 0.051, 0.23, 0.012);
  }
  for (const s of sides) {
    b.rod('steel', graphite, s * 1.117, 1.17, 0.071, 0.369, 2.187);
    for (let j = 0; j < 9; j++) {
      b.rod('steel', silver, s * 1.117, 0.391 + j * 0.199, 0.071, 0.411, 0.113);
      b.rod('guide', 0, s * 1.117, 0.444 + j * 0.199, 0.071, 0.398, 0.028);
    }
    for (let i = 0; i < 3; i++)
      b.rod('steel', i === 1 ? brass : silver, s * (0.959 + i * 0.143), 1.252, 0.513, 0.043, 2.063);
    b.block('enamel', trim, s * 1.106, 0.198, 0.125, 0.809, 0.398, 1.13, 0.061);
    b.block('enamel', ivory, s * 1.106, 2.249, 0.14, 0.809, 0.402, 1.13, 0.061);
    b.block('amber', 0, s * 1.104, 0.222, 0.694, 0.47, 0.057, 0.018);
  }
  const core = b.finish();
  b.block('enamel', ivory, 0, 0, 0, 1.069, 0.736, 0.072, 0.036);
  b.block('steel', graphite, 0, 0, 0.033, 0.85, 0.58, 0.022);
  for (let j = 0; j < 8; j++)
    b.block('steel', rubber, 0, 0.201 - 0.057 * j, 0.049, 0.688, 0.022, 0.012);
  b.block('amber', 0, 0, -0.303, 0.042, 0.483, 0.022, 0.007);
  const panel = b.finish();

  b.block('steel', rubber, 0, 0.08, 0, 2.876, 0.158, 1.544, 0.047);
  for (const side of sides) {
    const x = side * 0.696;
    for (let j = 0; j < 2; j++) {
      const y = 0.529 + 0.754 * j;
      b.block('enamel', j ? trim : ivory, x, y, 0, 1.372, 0.744, 1.421, 0.079);
      b.block('steel', graphite, x, y, 0.714, 1.168, 0.552, 0.03);
      b.block('enamel', j ? ivory : trim, x, y, 0.736, 0.991, 0.39, 0.02);
      for (const s of sides) {
        const xx = x + s * 0.433;
        b.block('matte', leather, xx, y, 0.749, 0.092, 0.751, 0.022);
        b.block('steel', brass, xx, y, 0.761, 0.129, 0.114, 0.019);
        b.block('matte', leather, xx, y + 0.374, 0, 0.091, 0.022, 1.505);
      }
      b.block('steel', rubber, x, y - 0.033, 0.748, 0.392, 0.091, 0.034);
      b.block('amber', 0, x, y + 0.066, 0.756, 0.186, 0.018, 0.016);
    }
    b.rod('steel', metallic(b), side * 1.39, 0.909, 0.721, 0.044, 1.683);
  }
  const cargo = b.finish();

  b.block('enamel', trim, 0, 1.247, -0.167, 2.851, 2.491, 0.166, 0.057);
  for (let i = -1; i < 2; i++) {
    const x = i * 0.873;
    b.block('steel', graphite, x, 1.225, -0.033, 0.769, 2.053, 0.124, 0.038);
    for (const s of sides) {
      b.block('matte', leather, x + s * 0.176, 1.416, 0.048, 0.077, 1.157, 0.034, 0, 0, -s * 0.162);
      b.rod('steel', brass, x + s * 0.312, 1.386, 0.142, 0.031, 1.388);
      for (const y of [0.694, 2.07])
        b.rod('steel', silver, x + s * 0.312, y, 0.058, 0.046, 0.279, halfTurn);
      b.add(new TorusGeometry(0.113, 0.019, 6, 20), 'matte', leather, x + s * 0.144, 0.391, 0.074);
    }
    b.block('steel', metallic(b), x, 0.857, 0.106, 0.298, 0.117, 0.086);
    b.block('lamp', 0, x, 2.356, -0.079, 0.407, 0.071, 0.034);
  }
  const Restraints = b.finish();
  return { 'Drive core': core, 'Access panel': panel, 'Cargo cradle': cargo, Restraints };
}

function metallic(b: Fabricator) {
  return b.shop.style === 'Solara Orbital' ? brass : silver;
}

function hull(b: Fabricator, layout: KitPlan) {
  const { trim, style } = b.shop;
  const steel = metallic(b),
    bright = style === 'Pelagos Haven';
  b.block('deck', graphite, 0, -0.107, 0, 6.392, 0.105, 18);
  for (const s of sides) {
    for (let i = 0; i < 18; i++) {
      const z = i - 8.5;
      b.block(
        'deck',
        bright ? 0xc1b8aa : 0x505664,
        s * 0.483,
        -0.028,
        z,
        0.957,
        0.056,
        0.991,
        0.011,
      );
      b.block('deck', bright ? 0x8c928e : 0x343b47, s * 2.138, -0.028, z, 2.113, 0.056, 0.994);
      for (const x of [0.16, 0.742])
        b.block('deck', silver, s * x, 0.001, z + 0.357, 0.061, 0.003, 0.029);
      if (i < 4)
        for (let j = 0; j < 3; j++)
          b.block('deck', brass, s * (0.491 + j * 0.13), 0.002, z, 0.046, 0.003, 0.332);
    }
    b.block('deck', silver, s * 1.019, -0.029, 0, 0.122, 0.058, 18);
    b.block('deck', rubber, s * 1.019, 0.001, 0, 0.104, 0.005, 18);
    b.block('guide', 0, s * 1.019, 0.005, 0, 0.049, 0.004, 18);
    b.block('white', 0, s * 1.019, 0.008, 0, 0.021, 0.003, 18);
  }
  for (const piece of layout.pieces) {
    if (piece.model === 'Flight deck' || piece.model === 'Cargo cradle')
      b.add(
        new PlaneGeometry(
          piece.model === 'Flight deck' ? 1.39 : 2.1,
          piece.model === 'Flight deck' ? 1.35 : 3.413,
        ).rotateX(-halfTurn),
        'shadow',
        0,
        piece.at[0],
        0.012,
        piece.at[2] + 7,
      );
  }
  const Deck = b.finish();
  for (const s of sides) {
    b.block('enamel', trim, s * 3.071, 1.362, -2.211, 0.117, 2.722, 13.578);
    b.block('glass', 0, s * 3.113, 1.432, 6.79, 0.037, 2.373, 4.405);
    for (const z of [4.67, 6.082, 7.67, 8.933])
      b.block('steel', steel, s * 3.092, 1.398, z, 0.177, 2.589, 0.116, 0.032);
    for (const y of [0.168, 2.522]) {
      b.block('enamel', ivory, s * 3.063, y, 0, 0.265, 0.334, 17.989, 0.06);
      b.block('amber', 0, s * 2.927, y, 0, 0.011, 0.036, 17.986);
    }
    b.rod('steel', brass, s * 2.96, 1.03, 6.793, 0.035, 4.331, halfTurn);
    for (const z of [-8, -6, -4, -2, 0, 2, 4]) {
      if (s > 0 && (z === 2 || z === -4)) continue;
      b.block('steel', graphite, s * 3.156, 1.44, z, 0.084, 2.743, 0.196);
      b.block('steel', steel, s * 3.149, 0.668, z + 0.38, 0.038, 0.452, 0.526, 0.018);
      for (let j = 0; j < 4; j++)
        b.block('steel', rubber, s * 3.171, 0.544 + j * 0.078, z + 0.38, 0.011, 0.043, 0.386);
      b.block('amber', 0, s * 3.174, 2.035, z + 0.457, 0.013, 0.046, 0.473);
    }
  }
  // Exterior matching collars remain flush with the spacecraft collision envelope.
  for (const z of [boardingZ + 7, lockZ + 7]) {
    b.rod('steel', graphite, 3.151, 1.349, z, 0.949, 0.052, 0, halfTurn);
    b.rod('steel', steel, 3.176, 1.349, z, 0.777, 0.015, 0, halfTurn);
    b.rod('enamel', trim, 3.187, 1.349, z, 0.677, 0.012, 0, halfTurn);
    b.add(
      new TorusGeometry(0.837, 0.015, 6, 56).rotateY(halfTurn),
      z > 0 ? 'guide' : 'amber',
      0,
      3.18,
      1.349,
      z,
    );
    for (const s of sides)
      b.block('steel', metallic(b), 3.191, 1.349, z + s * 0.352, 0.015, 0.415, 0.081);
  }
  const Hull = b.finish();
  for (let i = 0; i < 9; i++) {
    const z = i * 2 - 8;
    if (i < 7) b.block('enamel', ivory, 0, 2.804, z, 2.624, 0.207, 1.992, 0.046);
    else b.block('glass', 0, 0, 2.852, z, 2.624, 0.061, 1.991);
    for (const s of sides) {
      b.block('enamel', ivory, s * 2.198, 2.85, z, 1.99, 0.284, 1.991, 0.06);
      b.block('steel', trim, s * 1.261, 2.818, z, 0.238, 0.354, 1.99, 0.047);
      b.block('vent', 0, s * 2.184, 2.994, z, 1.219, 0.008, 1.174);
      b.block('lamp', 0, s * 1.258, 2.637, z, 0.098, 0.011, 1.627);
    }
    if (i < 7) {
      b.block('steel', graphite, 0, 2.692, z, 1.23, 0.053, 0.432);
      b.block('lamp', 0, 0, 2.664, z, 1.068, 0.011, 0.328);
    }
  }
  const Roof = b.finish();
  for (const at of frames) {
    const z = at + 7;
    for (const s of sides) {
      b.block('enamel', ivory, s * 2.106, 1.346, z, 1.872, 2.692, 0.17, 0.073);
      b.block('enamel', trim, s * 2.169, 1.366, z + 0.088, 1.22, 2.256, 0.039, 0.018);
      for (let j = 0; j < 5; j++)
        b.block('steel', steel, s * 2.167, 0.694 + j * 0.081, z + 0.112, 0.779, 0.025, 0.018);
      b.block('amber', 0, s * 1.415, 0.161, z + 0.093, 0.276, 0.061, 0.023);
    }
    b.block('steel', graphite, 0, 2.513, z, 2.526, 0.349, 0.183);
    b.arch('enamel', trim, 2.585, 2.663, 0.392, 0.163, z, 0.205, 0);
    b.arch('amber', 0, 2.33, 2.554, 0.258, 0.026, z, 0.213, 0);
    b.arch('core', 0, 2.326, 2.55, 0.254, 0.01, z, 0.221, 0);
  }
  for (const s of sides) {
    b.block('enamel', trim, s * 2.173, 1.344, -0.3, 1.638, 2.676, 2.594, 0.066);
    b.block('enamel', ivory, s * 1.331, 1.35, -0.3, 0.141, 2.403, 2.296, 0.057);
    for (const y of [0.677, 1.571]) {
      b.rod('steel', brass, s * 1.177, y, -0.299, 0.037, 2.354, halfTurn);
      for (const z of [-1.374, -0.311, 0.789])
        b.rod('steel', graphite, s * 1.229, y, z, 0.048, 0.134, 0, halfTurn);
    }
    for (let i = 0; i < 5; i++) {
      const z = -8.417 + i * 0.683;
      b.rod('steel', brass, s * 0.551, 2.484, z, 0.03, 0.347, halfTurn);
      for (const off of [-0.149, 0.149])
        b.rod('steel', silver, s * 0.551, 2.59, z + off, 0.026, 0.228);
    }
  }
  const Passage = b.finish();
  return { Deck, Hull, Roof, Passage };
}

export const kit: KitSpec = {
  id: '24',
  name: shipboardName,
  variants: shipTypes,
  plan,
  models,
  parts: ['Flight deck', 'Crew berth', 'Boarding lock', 'EVA lock', 'Drive core', 'Cargo cradle'],
  views: {
    'Flight deck': [-7, 5, 7],
    'Crew berth': [8, 2, 3],
    'Boarding lock': [3, 2, 8],
    'EVA lock': [3, 3, 8],
    'Drive core': [5, 3, 8],
    'Cargo cradle': [4, 3, 8],
  },
};
