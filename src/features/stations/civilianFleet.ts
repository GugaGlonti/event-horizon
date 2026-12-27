import type { OrbitalVesselType } from '@/engine/stations/orbitalTraffic';
import { meridianParts } from './ironMeridian';
import { type Point, PortBatch } from './terminalGeometry';

const chalk = '#fff4d9',
  orange = '#df451f',
  gold = '#ffb048',
  midnight = '#172536',
  steel = '#687783',
  petrol = '#166373',
  ice = '#96f6ff',
  rust = '#b34627';

// Cross sections in fractions of the swept hull envelope, bow at −Z.
type Section = [z: number, width: number, height: number, center?: number];
function shell(m: PortBatch, paint: string, sections: Section[], x = 0, facets = 16) {
  const point = ([z, w, h, c = 0]: Section, i: number): Point => [
    x + w * Math.cos((i * 2 * Math.PI) / facets),
    c + h * Math.sin((i * 2 * Math.PI) / facets),
    z,
  ];
  for (let k = 1; k < sections.length; k++) {
    const a = sections[k - 1],
      b = sections[k];
    if (!a || !b) continue;
    for (let i = 0; i < facets; i++)
      m.face(paint, point(a, i), point(a, i + 1), point(b, i + 1), point(b, i));
  }
}
function engine(m: PortBatch, l: PortBatch, x: number, y: number, r: number) {
  shell(
    m,
    midnight,
    [
      [0.19, 0, 0, y],
      [0.25, r, r, y],
      [0.43, r, r, y],
      [0.48, r * 0.7, r * 0.7, y],
    ],
    x,
    12,
  );
  shell(
    m,
    steel,
    [
      [0.28, r * 1.04, r * 1.04, y],
      [0.38, r * 1.04, r * 1.04, y],
    ],
    x,
    12,
  );
  shell(
    l,
    ice,
    [
      [0.467, r * 0.8, r * 0.8, y],
      [0.49, r * 0.67, r * 0.67, y],
      [0.49, 0, 0, y],
    ],
    x,
    12,
  );
}
function passenger(m: PortBatch, l: PortBatch, local: boolean) {
  const paint = local ? petrol : orange;
  shell(
    m,
    chalk,
    [
      [-0.5, 0, 0, -0.08],
      [-0.47, 0.128, 0.09, -0.063],
      [-0.375, 0.268, 0.203, -0.02],
      [-0.27, 0.32, 0.28],
      [0.22, 0.32, 0.28],
      [0.38, 0.22, 0.21, 0.03],
      [0.46, 0.092, 0.1, 0.07],
      [0.46, 0, 0, 0.07],
    ],
    0,
    24,
  );
  shell(
    m,
    midnight,
    [
      [-0.436, 0.18, 0.018, 0.052],
      [-0.36, 0.25, 0.107, 0.081],
      [-0.308, 0.26, 0.115, 0.104],
    ],
    0,
    20,
  );
  for (const s of [-1, 1]) {
    const mirror = (x: number) => s * x;
    m.box(paint, mirror(0.314), -0.038, -0.014, 0.016, 0.047, 0.515);
    m.box(midnight, mirror(0.301), 0.091, -0.014, 0.021, 0.111, 0.52);
    m.box(petrol, mirror(0.282), -0.125, -0.014, 0.019, 0.016, 0.51);
    m.box(chalk, mirror(0.32), 0.004, 0, 0.02, 0.22, 0.042);
    m.box(orange, mirror(0.33), 0.014, 0, 0.006, 0.178, 0.034);
    for (let i = -11; i < 10; i++)
      if (i < -1 || i > 0)
        l.box(i % 4 === 0 ? '#ffe9b2' : gold, mirror(0.316), 0.092, i * 0.023, 0.01, 0.068, 0.015);
    // Swept stabilisers under the boarding sill and paired aft nacelles.
    m.face(
      chalk,
      [mirror(0.12), -0.19, -0.041],
      [mirror(0.498), -0.18, 0.26],
      [mirror(0.485), -0.17, 0.38],
      [mirror(0.12), -0.165, 0.3],
    );
    m.beam(paint, [mirror(0.19), -0.19, 0.022], [mirror(0.485), -0.18, 0.268], 0.021, 0.02);
    m.beam(chalk, [mirror(0.2), 0.12, 0.19], [mirror(0.36), 0.462, 0.414], 0.091, 0.054);
    m.beam(paint, [mirror(0.35), 0.433, 0.378], [mirror(0.36), 0.453, 0.45], 0.04, 0.05);
    engine(m, l, mirror(0.303), -0.128, 0.115);
    l.box(s < 0 ? '#ff3e21' : '#4affca', mirror(0.485), -0.17, 0.298, 0.03, 0.042, 0.034);
    l.beam(ice, [mirror(0.14), -0.071, -0.458], [mirror(0.24), -0.071, -0.399], 0.018, 0.021);
  }
}
function survey(m: PortBatch, l: PortBatch, t: OrbitalVesselType) {
  const drone = t === 'probe' || t === 'inspection',
    r = drone ? 0.185 : 0.29;
  shell(
    m,
    drone ? gold : chalk,
    [
      [-0.5, 0.095, 0.095],
      [-0.5, 0, 0],
    ],
    0,
    12,
  );
  shell(
    m,
    drone ? gold : chalk,
    [
      [-0.5, 0.1, 0.1],
      [-0.408, r, r],
      [-0.22, r, r],
      [0.3, r, r],
      [0.38, 0.115, 0.115],
    ],
    0,
    12,
  );
  for (const z of [-0.29, -0.15, 0.003, 0.16, 0.29]) {
    shell(
      m,
      z === -0.29 ? petrol : steel,
      [
        [z - 0.025, r + 0.009, r + 0.009],
        [z + 0.024, r + 0.009, r + 0.009],
      ],
      0,
      12,
    );
    for (let i = 0; i < 8; i++)
      l.box(
        z < 0 ? gold : ice,
        (r + 0.015) * Math.cos((i * Math.PI) / 4),
        (r + 0.015) * Math.sin((i * Math.PI) / 4),
        z,
        0.024,
        0.024,
        0.014,
      );
  }
  for (const s of [-1, 1]) {
    if (t === 'supply') {
      m.box(rust, s * 0.339, 0.028, 0.021, 0.27, 0.39, 0.39);
      for (let j = -2; j <= 2; j++) m.box(chalk, s * 0.35, 0.034, 0.07 * j, 0.29, 0.41, 0.018);
    } else {
      m.box(steel, s * 0.327, 0, 0, 0.29, 0.055, 0.048);
      for (let j = -2; j <= 2; j++) {
        m.box('#233852', s * 0.392, 0, j * 0.111, 0.194, 0.035, 0.105);
        m.box(gold, s * 0.392, 0.02, j * 0.111, 0.194, 0.01, 0.006);
      }
    }
    engine(m, l, s * 0.139, -0.043, 0.121);
  }
  m.beam(chalk, [0, r - 0.035, 0.12], [0, 0.409, 0.06], 0.054);
  m.drum(steel, 0, 0.06, 0.36, 0.404, 0.038, 0.12);
  m.drum(gold, 0, 0.06, 0.4, 0.427, 0.126, 0.112);
  l.box('#ff6644', 0, 0.46, 0.06, 0.026, 0.052, 0.026);
}
function industrial(m: PortBatch, l: PortBatch, t: OrbitalVesselType) {
  const tug = t === 'tug',
    tank = t === 'tanker';
  m.box(midnight, 0, -0.255, 0, 0.66, 0.225, 0.86);
  m.box(rust, 0, -0.021, -0.389, 0.708, 0.585, 0.211);
  m.box(steel, 0, -0.274, -0.452, 0.732, 0.19, 0.093);
  m.box(tug ? gold : rust, 0, 0.191, -0.398, 0.78, 0.228, 0.18);
  m.box(midnight, 0, 0.18, -0.483, 0.735, 0.118, 0.024);
  for (let i = -4; i <= 4; i++) l.box(gold, i * 0.074, 0.184, -0.497, 0.06, 0.065, 0.005);
  m.box(steel, 0, -0.097, 0.352, 0.89, 0.596, 0.116);
  for (const s of [-1, 1]) {
    for (const z of [-0.285, 0.301]) m.box(steel, s * 0.398, -0.139, z, 0.107, 0.482, 0.065);
    for (let j = 0; j <= 9; j++) {
      m.box(steel, s * 0.36, -0.209, j * 0.058 - 0.26, 0.067, 0.265, 0.013);
      l.box(gold, s * 0.394, -0.102, j * 0.058 - 0.26, 0.018, 0.02, 0.01);
    }
    if (tank) {
      const x = s * 0.213;
      shell(
        m,
        chalk,
        [
          [-0.316, 0, 0],
          [-0.262, 0.2, 0.29, 0.11],
          [0.255, 0.2, 0.29, 0.11],
          [0.327, 0, 0, 0.11],
        ],
        x,
      );
      for (let i = -2; i <= 2; i++)
        shell(
          m,
          i === 0 ? orange : steel,
          [
            [i * 0.108 - 0.016, 0.209, 0.3, 0.11],
            [i * 0.108 + 0.016, 0.209, 0.3, 0.11],
          ],
          x,
        );
    }
    for (const y of [-0.25, 0.04]) engine(m, l, s * 0.242, y, 0.138);
    l.box(ice, 0.372 * s, -0.072, -0.48, 0.06, 0.054, 0.03);
  }
  if (tug)
    for (let i = -1; i <= 1; i++) {
      const z = i * 0.19;
      m.box(i === 0 ? rust : orange, 0, 0.05, z, 0.709, 0.44, 0.17);
      for (let j = -2; j <= 2; j++) m.box(steel, 0, 0.05, z + j * 0.036, 0.74, 0.46, 0.009);
    }
}
// Parts are shared by all gates at this station and disposed together on exit.
export function vesselParts(type: OrbitalVesselType) {
  if (type === 'freighter') return meridianParts();
  const m = new PortBatch(),
    l = new PortBatch();
  if (type === 'liner' || type === 'commuter') passenger(m, l, type === 'commuter');
  else if (type === 'tanker' || type === 'tug') industrial(m, l, type);
  else survey(m, l, type);
  return { body: m.build(true), lamps: l.build() };
}
export function equipmentParts() {
  const passage = new PortBatch(),
    trolley = new PortBatch(),
    bin = new PortBatch(),
    jets = new PortBatch();
  for (const s of [-1, 1]) {
    passage.box(chalk, 0, s * 0.422, 0, 1, 0.15, 1);
    passage.box('#e99535', s * 0.45, 0, 0, 0.066, 0.73, 1);
    passage.box(midnight, s * 0.466, -0.21, 0, 0.067, 0.18, 1);
    for (let i = -5; i <= 5; i++) passage.box(steel, s * 0.46, 0, i * 0.094, 0.08, 0.936, 0.04);
    shell(
      jets,
      ice,
      [
        [0.47, 0.082, 0.08, -0.13],
        [0.67, 0.04, 0.034, -0.13],
        [1.35, 0, 0, -0.13],
      ],
      s * 0.267,
      10,
    );
    trolley.box(gold, s * 0.38, 0.002, 0, 0.23, 0.49, 0.83);
    trolley.box(ice, s * 0.44, 0, 0.34, 0.11, 0.08, 0.14);
    for (const t of [-1, 1]) {
      bin.box(midnight, 0.453 * s, 0, t * 0.443, 0.092, 0.969, 0.094);
      bin.box(chalk, 0.487 * s, 0.15 * t, 0.32, 0.022, 0.12, 0.17);
      bin.box(steel, 0.28 * t, 0, 0.483 * s, 0.033, 0.921, 0.03);
      bin.box(steel, 0.479 * s, 0.33 * t, 0, 0.041, 0.046, 0.93);
    }
    bin.box(steel, 0, s * 0.4725, 0, 1, 0.055, 1);
    for (let i = -4; i <= 4; i++)
      bin.box(i === 2 ? gold : rust, s * 0.479, 0, i * 0.108, 0.04, 0.95, 0.051);
  }
  passage.box(midnight, 0, 0, 0, 0.9, 0.82, 0.99);
  trolley.box(midnight, 0, 0.04, 0, 0.77, 0.91, 0.94);
  trolley.box('#4597a6', 0, 0.11, 0, 0.87, 0.29, 0.96);
  bin.box('#9a4231', 0, 0, 0, 0.942, 0.92, 0.99);
  return {
    passage: passage.build(true),
    trolley: trolley.build(true),
    bin: bin.build(true),
    jets: jets.build(),
  };
}
