import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { RimeBuilder } from './rimeBuilder';

type Ink = Parameters<RimeBuilder['add']>[0];
type Pt = [number, number, number];
const dark = 0x392020,
  chocolate = 0x69391e,
  chestnut = 0x955121,
  ochre = 0xc07832,
  tawny = 0xe89e46,
  sand = 0xf5c580,
  vanilla = 0xffe6be,
  milk = 0xfff0d7;
const lining = 0x292d31,
  hide = 0x853413,
  sail = 0xd35b20,
  piping = 0xeaa565;
const both = [-1, 1];
const tau = 2 * Math.PI;

// Sweep a tapered surface grid. Adjacent barbs share normals across each vane.
function patch(n: number, m: number, point: (u: number, v: number) => Pt, reverse = false) {
  const verts: number[] = [],
    triangles: number[] = [];
  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      verts.push(...point(j / n, i / m));
      if (!i || !j) continue;
      const a = (n + 1) * (i - 1) + j - 1,
        k = a + n + 1;
      if (reverse) triangles.push(a, k, a + 1, k, k + 1, a + 1);
      else triangles.push(a, a + 1, k, k, a + 1, k + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(verts, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g;
}

/** Juniper is modelled in metres from the floor. Local forward on the bird is +Z. */
export function june(b: RimeBuilder, x: number, z: number) {
  let turn = 0.305;
  function put(c: Ink, g: BufferGeometry) {
    b.add(c, g.rotateY(turn).translate(x, 0, z));
  }
  function oval(
    c: Ink,
    a: number,
    y: number,
    d: number,
    w: number,
    h: number,
    l: number,
    rz = 0,
    rx = 0,
    n = 12,
  ) {
    put(
      c,
      new SphereGeometry(1, n, Math.max(6, n / 2))
        .scale(w, h, l)
        .rotateX(rx)
        .rotateZ(rz)
        .translate(a, y, d),
    );
  }
  function stroke(c: Ink, r: number, points: Pt[], n = 8) {
    put(
      c,
      new TubeGeometry(
        new CatmullRomCurve3(points.map(([a, h, d]) => new Vector3(a, h, d))),
        n,
        r,
        6,
        false,
      ),
    );
  }
  function plume(c: Ink, base: Pt, tip: Pt, width: number, azimuth = 0, arch = 0.017) {
    // A narrow blunt root overlaps the previous rank. The vane ends in a fine tip.
    const nx = Math.sin(azimuth),
      nz = Math.cos(azimuth);
    put(
      c,
      patch(6, 7, (u, t) => {
        const q = Math.cos(u * tau),
          w = Math.sin(Math.PI * (0.18 + t * 0.82)) ** 0.735 * width * (1 - 0.39 * t);
        const lift = arch * Math.sin(t * Math.PI) + w * 0.29 * Math.sin(u * tau);
        return [
          base[0] * (1 - t) + tip[0] * t + q * nz * w + nx * lift,
          base[1] * (1 - t) + tip[1] * t,
          base[2] * (1 - t) + tip[2] * t - q * nx * w + nz * lift,
        ];
      }),
    );
  }

  // Rectrices fan behind the rail. The lighter undersides show beneath the perch.
  for (let i = -3; i <= 3; i++)
    plume(
      i % 2 ? tawny : ochre,
      [i * 0.024, 1.173, -0.128],
      [i * 0.047, 0.458 + Math.abs(i) * 0.038, -0.389],
      0.065,
      Math.PI,
      0.043,
    );
  oval(sand, 0, 1.193, -0.064, 0.311, 0.26, 0.271, 0, 0.128, 24);
  for (const side of both) {
    oval(tawny, side * 0.116, 1.027, -0.046, 0.092, 0.111, 0.094, 0, 0.119);
    for (let j = 0; j < 4; j++)
      plume(
        j % 2 ? sand : vanilla,
        [side * (0.058 + j * 0.04), 1.121, 0.095],
        [side * (0.068 + j * 0.045), 0.927 + j * 0.012, 0.086],
        0.044,
        0,
        0.052,
      );
    // Three curled digits and a short rear thumb grip the brass tube.
    oval(ochre, side * 0.114, 0.899, 0.027, 0.093, 0.042, 0.083);
    for (let j = -1; j < 2; j++) {
      const a = side * 0.116 + j * 0.054;
      const d = 0.124 - 0.013 * Math.abs(j);
      stroke(
        0xf4a13b,
        0.026,
        [
          [side * 0.109, 0.946, -0.006],
          [a, 0.916, 0.048],
          [a, 0.9, d - 0.026],
          [a, 0.872, d],
        ],
        6,
      );
      for (const t of [0, 0.5, 1])
        oval(0xde842d, a, 0.91 - 0.026 * t, d - 0.043 + 0.038 * t, 0.027, 0.008, 0.01, 0, -0.7, 8);
      for (let k = 0; k < 4; k++) {
        const t = k / 4;
        oval(
          0x301c16,
          a,
          0.866 - 0.061 * t,
          d + 0.013 * Math.sin(t * Math.PI),
          0.019 * (1 - 0.67 * t),
          0.021,
          0.018 * (1 - 0.67 * t),
          0,
          t - 0.3,
          8,
        );
      }
    }
    stroke(ochre, 0.021, [
      [side * 0.111, 0.925, 0.031],
      [side * 0.129, 0.89, -0.035],
      [side * 0.121, 0.844, -0.046],
    ]);
  }

  // Sleeveless expedition vest. Shape the cloth directly around the chest and roll
  // back the high collar below the chin. Separate inset orange panels leave a zip.
  function jacketPoint(angle: number, t: number, offset: number): Pt {
    const r = 0.313 + 0.037 * Math.sin(Math.PI * t) + 0.014 * t + offset;
    return [
      Math.sin(angle) * r,
      1.094 + 0.432 * t + 0.061 * Math.abs(Math.sin(angle)) - 0.052 * t * Math.cos(angle),
      (r + 0.009) * Math.cos(angle) - 0.008,
    ];
  }
  put(
    lining,
    patch(40, 8, (u, t) => jacketPoint(tau * u, t, 0)),
  );
  // A brass stripe and a white reflective panel read from
  // the skybridge, where visitors first see the back of her vest.
  for (const [color, y0, y1, span, offset] of [
    [hide, 0.093, 0.818, 1.016, 0.008],
    [sail, 0.132, 0.784, 0.969, 0.012],
    [lining, 0.277, 0.588, 0.61, 0.016],
    [piping, 0.487, 0.518, 0.478, 0.02],
    [milk, 0.332, 0.419, 0.51, 0.02],
  ] as const) {
    put(
      color,
      patch(20, 6, (u, t) => jacketPoint(Math.PI + span * (2 * u - 1), y0 + (y1 - y0) * t, offset)),
    );
  }
  for (const s of both) {
    put(
      sail,
      patch(12, 9, (u, t) => jacketPoint(s * (0.087 + u * 1.05), 0.067 + t * 0.885, 0.009), s < 0),
    );
    for (const a of [0.087, 1.137])
      stroke(
        hide,
        0.009,
        [0, 0.25, 0.5, 0.75, 1].map((t) => jacketPoint(a * s, 0.067 + t * 0.885, 0.012)),
      );
    for (const t of [0.067, 0.943])
      stroke(
        hide,
        0.011,
        [0, 0.25, 0.5, 0.75, 1].map((u) => jacketPoint((0.087 + u * 1.05) * s, t, 0.014)),
      );
    stroke(
      piping,
      0.007,
      [0, 0.25, 0.5, 0.75, 1].map((t) => jacketPoint(s * 1.013, 0.16 + t * 0.773, 0.015)),
    );
    // Reinforced pockets, brass name plates and leather shoulder binding.
    for (const [color, y0, y1, offset] of [
      [hide, 0.323, 0.564, 0.015],
      [dark, 0.377, 0.55, 0.019],
      [piping, 0.409, 0.525, 0.023],
    ] as const) {
      put(
        color,
        patch(
          8,
          3,
          (u, t) => jacketPoint(s * (0.286 + 0.475 * u), y0 + (y1 - y0) * t, offset),
          s < 0,
        ),
      );
    }
    stroke(lining, 0.018, [
      [s * 0.239, 1.328, 0.261],
      [s * 0.264, 1.468, 0.161],
      [s * 0.253, 1.53, 0.042],
      [s * 0.228, 1.49, -0.167],
    ]);
    stroke(piping, 0.01, [
      [s * 0.243, 1.362, 0.247],
      [s * 0.272, 1.476, 0.165],
      [s * 0.26, 1.536, 0.027],
      [s * 0.231, 1.498, -0.163],
    ]);
  }
  stroke(
    0x957060,
    0.005,
    [0.018, 0.3, 0.6, 0.98].map((t) => jacketPoint(0, t, 0.007)),
  );
  stroke('brass', 0.009, [
    [-0.017, 1.327, 0.369],
    [-0.016, 1.264, 0.378],
    [0.016, 1.264, 0.378],
    [0.017, 1.327, 0.369],
  ]);
  function collar(a: number, t: number): Pt {
    const r = 0.331 + t * 0.072;
    return [
      Math.sin(a) * r,
      1.365 +
        0.139 * t +
        0.056 * Math.abs(Math.sin(a)) -
        0.147 * Math.cos(a) * (1 - Math.abs(Math.sin(a))),
      r * Math.cos(a) - 0.013,
    ];
  }
  put(
    lining,
    patch(40, 4, (u, t) => collar(0.168 + u * (tau - 0.336), t)),
  );
  for (const s of both) {
    stroke(
      0x887563,
      0.012,
      [0, 0.25, 0.5, 0.75, 1].map((t) => collar(s * 0.168, t)),
    );
    stroke(
      lining,
      0.014,
      [0.168, 0.41, 0.69, 1, 1.5, 2.1, 2.6, Math.PI].map((a) => collar(a * s, 0.107)),
      17,
    );
  }
  for (const side of both)
    stroke(
      0x887563,
      0.012,
      [0.168, 0.41, 0.69, 1, 1.5, 2.1, 2.6, Math.PI].map((a) => collar(a * side, 1)),
      19,
    );

  // Long primary feathers sit behind shorter, scalloped coverts.
  for (const s of both) {
    oval(chocolate, s * 0.321, 1.184, -0.093, 0.085, 0.217, 0.166, -s * 0.198, 0.502, 16);
    for (let j = 0; j < 7; j++) {
      const a = j / 6;
      plume(
        j < 2 ? sand : j % 2 ? chestnut : ochre,
        [s * 0.336, 1.275, -0.234 + a * 0.361],
        [s * (0.343 + 0.053 * Math.sin(Math.PI * a)), 0.551 + 0.302 * a, -0.544 + a * 0.439],
        0.092,
        s * 1.36,
        0.091,
      );
    }
    for (let j = 0; j < 6; j++) {
      const a = j / 5;
      plume(
        j % 2 ? ochre : tawny,
        [s * 0.328, 1.401, -0.19 + a * 0.353],
        [s * 0.453, 0.861 + 0.181 * a, -0.413 + a * 0.466],
        0.094,
        s * 1.304,
        0.088,
      );
    }
    for (let j = 0; j < 5; j++) {
      const a = j / 4;
      plume(
        j % 2 ? tawny : ochre,
        [s * 0.314, 1.521, -0.192 + a * 0.336],
        [s * 0.479, 1.047 + 0.116 * a, -0.317 + a * 0.461],
        0.087,
        s * 1.237,
        0.054,
      );
      oval(
        chestnut,
        s * 0.453,
        1.216 + 0.068 * a,
        -0.233 + a * 0.376,
        0.014,
        0.032,
        0.016,
        -s * 0.37,
        0.51,
        8,
      );
    }
  }
  // Scapular feathers turn over the shoulder and carry a darker broken bar.
  for (const s of both) {
    for (let i = 0; i < 5; i++) {
      const d = -0.17 + i * 0.085;
      plume(
        i % 2 ? tawny : ochre,
        [0.318 * s, 1.501, d],
        [0.474 * s, 1.234, d - 0.039],
        0.068,
        s * 1.52,
        0.053,
      );
      oval(chestnut, s * 0.469, 1.323, d - 0.027, 0.011, 0.029, 0.017, -s * 0.238, 0.25, 9);
    }
    for (let i = 0; i < 4; i++) {
      const d = -0.124 + i * 0.074;
      plume(
        i % 2 ? sand : tawny,
        [0.289 * s, 1.514, d],
        [0.433 * s, 1.351, d - 0.029],
        0.066,
        s * 1.52,
        0.039,
      );
    }
  }
  // The facial disc is a convex, heart-shaped mask embedded into the crown.
  turn = -0.094;
  const cy = 1.808;
  oval(ochre, 0, cy, -0.034, 0.372, 0.356, 0.328, 0, 0.066, 32);
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24;
    const sx = Math.sin(a),
      sz = Math.cos(a);
    if (sz > 0.235) continue;
    for (let j = 0; j < 3; j++) {
      const tip = 0.363 + j * 0.009;
      plume(
        j === 0 ? ochre : i % 3 === 0 ? chestnut : tawny,
        [0.288 * sx, cy + 0.199 - j * 0.121, 0.232 * sz - 0.04],
        [tip * sx, cy - 0.082 - j * 0.099 + 0.01 * (i % 2), tip * sz - 0.053],
        0.091,
        a,
        0.053,
      );
    }
  }
  for (let i = -3; i <= 3; i++)
    plume(
      i % 2 ? vanilla : sand,
      [i * 0.06, 1.543, 0.121],
      [i * 0.044, 1.344 + Math.abs(i) * 0.042, 0.314 - 0.026 * Math.abs(i)],
      0.076,
      0,
      0.03,
    );
  function disc(a: number, t: number, extra: number): Pt {
    const sx = Math.sin(a),
      sy = Math.cos(a),
      q = Math.abs(sx);
    const notch = sy > 0 ? 0.101 * Math.exp(-q * 6) : 0.027 * (1 - q);
    return [
      0.348 * sx * t,
      cy + t * (0.294 * sy - notch + 0.036 * q),
      0.346 - (0.161 - 0.065 * Math.max(0, sy) ** 16) * t * t + extra,
    ];
  }
  // Fold the rim back into the crown. From oblique angles this prevents
  // a narrow gap between the ivory feathers and the brown cap.
  put(
    ochre,
    patch(72, 4, (u, t) => {
      const rim = disc(tau * u, 1.05, -0.012);
      return [rim[0] * (1 - 0.11 * t), cy + (rim[1] - cy) * (1 - 0.22 * t), rim[2] - 0.155 * t];
    }),
  );
  for (const [color, scale, lift] of [
    [chocolate, 1.05, -0.012],
    [dark, 1.021, -0.004],
    [milk, 1, 0],
  ] as const)
    put(
      color,
      patch(72, 10, (u, t) => disc(tau * u, t * scale, lift)),
    );
  for (let j = 0; j < 34; j++) {
    const angle = (tau * (j + 0.5)) / 34;
    const a = disc(angle, 0.926, 0.002),
      d = disc(angle + 0.045, 1.022, 0.01);
    if (Math.cos(angle) < 0.189) plume(vanilla, a, d, 0.018, 0, 0.003);
  }
  // Crown flecks follow the oval rather than a flat stripe.
  for (let i = 0; i < 51; i++) {
    const a = i * 2.399963,
      phi = 0.139 + Math.sqrt((i + 0.5) / 51) * 1.01;
    const sx = Math.sin(a) * Math.sin(phi),
      sy = Math.cos(phi),
      sz = Math.cos(a) * Math.sin(phi);
    if (sz > 0.51 && sy < 0.69) continue;
    oval(
      i % 3 === 0 ? vanilla : chestnut,
      0.372 * sx,
      cy + 0.352 * sy,
      -0.034 + 0.328 * sz,
      i % 3 === 0 ? 0.009 : 0.017,
      0.009,
      i % 3 === 0 ? 0.011 : 0.022,
      0,
      0,
      8,
    );
  }
  for (const s of both) {
    // Lash corners, a cream sclera, brown iris and twin bright catchlights.
    const x = s * 0.127;
    oval(0xd7ac79, x, cy + 0.045, 0.296, 0.104, 0.101, 0.027, s * 0.07, 0, 18);
    oval(dark, x, cy + 0.022, 0.307, 0.095, 0.079, 0.032, s * 0.088, 0, 20);
    oval(0xffefd7, x, cy + 0.018, 0.311, 0.089, 0.066, 0.033, s * 0.088, 0, 20);
    oval(0x673511, x + 0.002, cy + 0.017, 0.327, 0.064, 0.06, 0.023, 0, 0, 24);
    oval(0x1e100c, x + 0.001, cy + 0.025, 0.338, 0.05, 0.046, 0.022, 0, 0, 24);
    oval('white', x - 0.018, cy + 0.049, 0.357, 0.013, 0.014, 0.009, 0, 0, 10);
    oval(vanilla, x + 0.027, cy + 0.009, 0.357, 0.006, 0.006, 0.004, 0, 0, 8);
    stroke(
      dark,
      0.009,
      [
        [s * 0.037, cy - 0.023, 0.344],
        [s * 0.064, cy + 0.058, 0.345],
        [s * 0.116, cy + 0.094, 0.327],
        [s * 0.186, cy + 0.074, 0.318],
        [s * 0.219, cy + 0.035, 0.303],
        [s * 0.25, cy + 0.047, 0.286],
      ],
      16,
    );
    stroke(
      chocolate,
      0.008,
      [
        [s * 0.053, cy + 0.126, 0.306],
        [s * 0.092, cy + 0.167, 0.292],
        [s * 0.153, cy + 0.166, 0.27],
        [s * 0.206, cy + 0.128, 0.247],
      ],
      10,
    );
    for (let i = 0; i < 3; i++)
      stroke(
        0xd59f69,
        0.003,
        [
          [s * (0.204 + i * 0.011), cy - 0.047 - i * 0.024, 0.284 - i * 0.008],
          [s * (0.227 + i * 0.012), cy - 0.066 - i * 0.025, 0.268 - i * 0.011],
        ],
        4,
      );
  }
  // Hooked, tapered bill with a darker lower cutting edge.
  for (const edge of [true, false]) {
    put(
      edge ? dark : 0xf39622,
      patch(14, 9, (u, t) => {
        const w = (edge ? 0.061 : 0.054) * Math.sin((0.081 + 0.919 * t) * Math.PI);
        return [
          Math.sin(u * tau) * w,
          cy - 0.133 + 0.138 * t,
          0.34 +
            0.069 * Math.sin(t * Math.PI * 0.688) +
            w * 0.482 * Math.cos(u * tau) +
            (edge ? 0 : 0.012),
        ];
      }),
    );
  }
}
