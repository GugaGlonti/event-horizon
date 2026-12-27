import { mantaBoard, mantaColumns } from '@/engine/stations/mantaLounge';
import { furnishLounge } from './mantaFurniture';
import {
  brass,
  bronze,
  bulb,
  ebony,
  glass,
  LoungeBuilder,
  plaster,
  strip,
  walnut,
} from './mantaShapes';

function atrium(m: LoungeBuilder) {
  m.part('Observation gallery');
  m.box(0, 0, 0.001, 0, 26, 0.004, 48);
  m.box(plaster, -12.87, 4.42, 0, 0.26, 8.84, 48);
  m.box(walnut, -12.68, 1.63, 0, 0.14, 3.26, 48);
  for (const y of [0.15, 3.27, 8.15]) m.box(y > 4 ? strip : brass, -12.56, y, 0, 0.13, 0.09, 48);
  m.box(plaster, 11.86, 0.24, 0, 0.44, 0.48, 48);
  m.box(bronze, 11.78, 0.5, 0, 0.43, 0.09, 48);
  m.box(brass, 11.47, 1.04, 0, 0.084, 0.085, 48);
  for (let i = 0; i <= 16; i++) {
    const z = -24 + i * 3;
    m.part('Panorama mullion', i);
    m.line(ebony, [11.8, 0.4, z], [13, 8.5, z], 0.086);
    m.line(bronze, [11.71, 0.4, z], [12.91, 8.5, z], 0.05);
    m.line(brass, [11.46, 0.04, z], [11.46, 1.07, z], 0.036);
    m.line(brass, [11.46, 0.34, z], [11.76, 0.34, z], 0.033);
  }
  m.part('Panorama glass');
  m.sheet(glass, 1, 1, (i, j) => [11.8 + 1.2 * i, 0.4 + 8.1 * i, -24 + 48 * j]);
  for (const h of [2.67, 5.63, 7.44])
    m.box(bronze, 11.8 + 0.148 * (h - 0.4), h, 0, 0.14, 0.088, 48);
  for (const [x, z] of mantaColumns) {
    m.part('Flared concrete tree', `${x}-${z}`);
    // A smooth fluted shaft branches longitudinally below the roof.
    m.sheet(plaster, 24, 16, (i, j) => {
      const a = (i * Math.PI) / 12,
        t = j / 16;
      const f = t ** 4;
      const r = 0.305 + 0.14 * (1 - t) ** 5 + 0.33 * t * t;
      return [
        x + Math.cos(a) * (r + 2.42 * f),
        0.015 + 8.53 * (1 - (1 - t) ** 1.42),
        z + Math.sin(a) * (r + 4 * f),
      ];
    });
    m.rod(brass, x, 0.09, z, 0.48, 0.18, 28, 0.451);
    m.ring(bronze, x, 0.19, z, 0.45, 0.025, 28);
  }

  // The slot widens above the gate, then narrows to a barrel vault.
  const slot = (z: number) => -2 + 0.88 * Math.sin(z * 0.166);
  const half = (z: number) => 1.84 + 0.75 * Math.cos(z * 0.18);
  for (const s of [-1, 1]) {
    m.part('Vault', s);
    m.sheet(plaster, 64, 5, (i, j) => {
      const z = 24 - i * 0.75;
      const edge = slot(z) + s * half(z),
        x = edge + ((13 * s - edge) * j) / 5;
      return [x, 8.46 - 0.18 * Math.cos((Math.PI * j) / 2.5), z];
    });
    for (const [j, color] of [bronze, strip, brass, plaster].entries()) {
      m.sheet(color, 64, 1, (i, k) => {
        const z = 24 - i * 0.75;
        return [slot(z) + s * half(z), 8.22 + ([0, 0.09, 0.157, 0.21, 0.65][j + k] ?? 0), z];
      });
    }
    m.box(plaster, s * 12.98, 8.45, 0, 0.2, 0.9, 48);
    for (let i = -5; i <= 5; i++) {
      const z = i * 4;
      const x = slot(z) + s * (half(z) + 1.85);
      m.rod(bronze, x, 8.332, z, 0.24, 0.074);
      m.rod(bulb, x, 8.288, z, 0.176, 0.04);
    }
  }
  m.part('Celestial clerestory');
  const sky = (z: number, a: number) =>
    [slot(z) + half(z) * Math.cos(a), 8.87 + 1.16 * Math.sin(a), z] as const;
  m.sheet(glass, 64, 12, (i, j) => sky(24 - i * 0.75, (j * Math.PI) / 12));
  for (const z of [-24, 24]) {
    m.sheet(glass, 12, 1, (i, k) => {
      const [x, y] = sky(z, (Math.PI * i) / 12);
      return [x, k ? y : 8.28, z];
    });
  }
  for (let i = -12; i <= 12; i++) {
    const z = i * 2;
    m.sheet(bronze, 12, 1, (j, k) => sky(z + 0.094 * k - 0.047, (j * Math.PI) / 12));
  }
  for (const a of [0, Math.PI * 0.33, Math.PI * 0.67, Math.PI])
    m.sheet(bronze, 64, 1, (i, j) => sky(24 - i * 0.75, a + 0.035 * j));

  const {
    at: [x, y, z],
    width: w,
    height: h,
    yaw: a,
  } = mantaBoard;
  m.part('Departures frame');
  for (const [offset, width, height, color] of [
    [-0.192, 0.39, 0.39, bronze],
    [-0.116, 0.28, 0.28, brass],
    [-0.079, 0.19, 0.19, ebony],
  ] as const)
    m.box(
      color,
      x + offset * Math.sin(a),
      y,
      z + offset * Math.cos(a),
      w + width,
      h + height,
      0.14,
      0.064,
      a,
    );
  for (const sign of [-1, 1]) {
    m.rod(
      bronze,
      x + sign * 1.73 * Math.cos(a),
      7.52,
      z - sign * 1.73 * Math.sin(a),
      0.046,
      2.1,
      8,
    );
  }
}

// A single bent extrusion profile serves the pressure frame and tunnel ribs.
function arch(
  m: LoungeBuilder,
  color: number,
  z: number,
  w: number,
  h: number,
  t: number,
  d: number,
) {
  const r = w > 8 ? w * 0.5 - 3 : 1.25;
  const rim = (i: number, b: number, q: number) => {
    const a = Math.max(0, Math.min(1, (i > 9 ? 18 - i : i - 1) / 8)) * Math.PI * 0.5;
    return [
      (i > 9 ? -1 : 1) * (w * 0.5 - r + (r + b) * Math.cos(a)),
      i === 0 || i === 19 ? 0 : h - r + (r + b) * Math.sin(a),
      q,
    ] as const;
  };
  m.sheet(color, 19, 1, (i, j) => rim(i, t * j, z));
  m.sheet(color, 19, 1, (i, j) => rim(i, 0, z - d * j));
  m.sheet(color, 19, 1, (i, j) => rim(i, t, z - d * j));
  m.sheet(color, 19, 1, (i, j) => rim(i, t * j, z - d));
}

function gate(m: LoungeBuilder) {
  m.part('Boarding portal');
  for (const s of [-1, 1]) {
    m.box(glass, s * 9, 4.34, -23.95, 8, 8.68, 0.04);
    m.box(ebony, s * 9, 0.27, -23.91, 8, 0.54, 0.24);
    m.box(brass, s * 9, 1.04, -23.77, 8, 0.085, 0.085);
    for (const x of [5, 7.6, 10.2, 12.85]) m.box(bronze, s * x, 4.34, -23.91, 0.132, 8.68, 0.24);
    m.box(plaster, s * 7.925, 4.34, 23.91, 10.15, 8.68, 0.18);
    m.box(walnut, s * 8.15, 1.53, 23.78, 9.65, 3.06, 0.1);
  }
  m.box(plaster, 0, 5.86, 23.91, 5.7, 5.66, 0.18);
  arch(m, brass, 23.78, 5.7, 3.03, 0.22, -0.16);
  arch(m, ebony, 23.67, 6.14, 3.25, 0.33, -0.28);
  arch(m, bulb, 23.62, 6.3, 3.36, 0.045, -0.06);
  m.box(plaster, 0, 7.16, -23.96, 10.6, 3.32, 0.14);
  for (const s of [-1, 1]) {
    m.box(plaster, s * 4.62, 5.08, -23.96, 1.02, 1.51, 0.14);
    m.box(brass, s * 8.15, 3.073, 23.69, 9.65, 0.079, 0.09);
    for (let i = 0; i < 5; i++) {
      const x = s * (4.56 + 1.6 * i);
      m.box(brass, x, 1.52, 23.696, 0.032, 3.06, 0.07);
      m.box(bronze, x, 4.76, 23.71, 0.19, 1.8, 0.12);
      m.box(strip, x, 4.76, 23.623, 0.053, 1.44, 0.073);
    }
    // Aglow against the walnut return wall, paired runway lines lead
    // back to the passenger gallery rather than the sealed gate.
    m.box(brass, s * 8.1, 0.22, 23.702, 9.6, 0.059, 0.068);
    m.box(strip, s * 8.1, 0.139, 23.712, 9.6, 0.028, 0.052);
    m.box(bronze, s * 8.57, 0.28, -23.83, 6.86, 0.18, 0.07);
    m.box(strip, s * 8.57, 0.27, -23.77, 6.86, 0.038, 0.057);
  }
  m.box(ebony, 0, 4.29, 23.72, 6.41, 1.25, 0.25, 0.13);
  letter(m, true);
  arch(m, ebony, -23.38, 8.5, 5.05, 0.91, 0.68);
  arch(m, brass, -23.34, 8.5, 5.05, 0.093, 0.13);
  arch(m, brass, -23.34, 10.24, 5.92, 0.045, 0.11);
  m.box(ebony, 0, 5.59, -23.53, 7.52, 1.09, 0.36, 0.15);
  letter(m, false);
  m.box(glass, 0, 2.47, -23.72, 8.45, 4.94, 0.035);
  for (const s of [-1, 1]) {
    m.box(bronze, s * 0.05, 2.49, -23.72, 0.07, 4.98, 0.089);
    m.box(brass, s * 2.12, 1.12, -23.62, 4.14, 0.078, 0.049);
    m.box(strip, s * 1.52, 1.12, -23.59, 0.48, 0.036, 0.012);
  }
  m.part('Embarkation tunnel');
  m.box(0, 0, 0, -38, 9, 0.006, 28);
  m.box(bronze, 0, -0.14, -38, 9.4, 0.28, 28);
  m.box(plaster, 0, 2.99, -51.9, 9, 5.98, 0.18);
  m.box(ebony, 0, 2.24, -51.72, 6, 4.48, 0.21, 0.09);
  arch(m, bulb, -51.55, 5.8, 4.42, 0.09, 0.12);
  for (let i = 0; i < 10; i++) {
    const z = -24 - 2.8 * i;
    arch(m, i % 4 === 3 ? glass : 0xdb9953, z, 8.9, 5.23, 0.23, 2.8);
    m.box(strip, 0, 5.17, z - 1.42, 0.97, 0.061, 1.91);
    for (const sign of [-1, 1]) {
      m.box(bronze, sign * 4.37, 1.23, z - 1.42, 0.13, 0.057, 2.8);
      m.box(brass, sign * 4.25, 2.31, z - 0.11, 0.128, 3.68, 0.22);
    }
    arch(m, bronze, z, 8.44, 5.03, 0.265, 0.27);
    arch(m, strip, z + 0.034, 8.39, 5.005, 0.074, 0.07);
    for (const s of [-1, 1]) {
      m.box(brass, s * 4.01, 0.22, z - 1.4, 0.21, 0.44, 2.8);
      m.box(strip, s * 3.89, 0.12, z - 1.4, 0.024, 0.05, 2.8);
    }
  }
}

// Rounded monoline brass-backed illuminated gate lettering, built without
// a canvas so geometry and provenance are identical inside the lab worker.
function letter(m: LoungeBuilder, returning: boolean) {
  const paths = [
    '52 41 21 12 16 27 47 56 54 34',
    '17 31 57',
    '24 44',
    '11 51',
    '31 37',
    '51 11 17 57',
    '14 44',
    '22 31 41 52 56 47 37 26 22',
    '22 31 37',
  ];
  // Read backwards along +X on the return face.
  if (returning)
    paths.splice(
      0,
      7,
      '11 17',
      '51 57',
      '14 54',
      '17 31 57',
      '24 44',
      '17 11 57 51',
      '52 41 21 12 16 27 47 56 54 34',
      '17 31 57',
      '24 44',
      '17 11 41 52 53 44 14',
      '34 57',
    );
  const offsets = returning
    ? [0, 0, 0, 1, 1, 2, 3, 4, 4, 5, 5, 6.65, 7.65]
    : [0, 1, 1, 2, 2, 3, 3, 4.65, 5.65];
  for (const [index, path] of paths.entries()) {
    const points = path
      .split(' ')
      .map(
        (pair) =>
          [
            (returning ? -1 : 1) *
              (((offsets[index] ?? 0) - (returning ? 4.19 : 3.19)) * 0.58 +
                Number(pair[0]) * 0.082),
            (returning ? 4.63 : 5.92) - Number(pair[1]) * 0.084,
            returning ? 23.545 : -23.303,
          ] as const,
      );
    let last = points[0];
    for (const point of points.slice(1)) {
      if (last) m.line(bulb, last, point, 0.043, 6);
      last = point;
    }
  }
}

export function mantaLoungeGeometry() {
  const m = new LoungeBuilder();
  atrium(m);
  gate(m);
  return m.batches(() => furnishLounge(m));
}
