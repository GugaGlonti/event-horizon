import { ConeGeometry, Matrix4, PlaneGeometry, SphereGeometry, TorusGeometry } from 'three';
import {
  centre,
  galleryDepth,
  incline,
  plan,
  portals,
  railRuns,
  variants,
} from '@/engine/stations/kits/maritime';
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

function finish(shop: Shop) {
  const haven = shop.style === 'Pelagos Haven';
  const orbit = shop.style === 'Solara Orbital';
  const port = shop.style === 'Port Helios';
  return {
    shell: haven ? 0xffefdd : ivory,
    band: haven ? 0x197e7b : shop.trim,
    rib: port ? silver : brass,
    planks: haven
      ? [0xbf9168, 0xc79974, 0xad825d]
      : orbit
        ? [0x534048, 0x644d51, 0x614b4c]
        : [0xbc8253, 0xa26b42, 0x95613a],
    buoy: port ? 0xf9bd29 : orbit ? 0xdd8730 : 0xe25625,
    water: haven ? 0x35b9bf : port ? 0x36779c : orbit ? 0x254375 : 0x208fa6,
  };
}

// A small wave mesh supplies real changing surface normals for the studio environment.
function water(b: Fabricator, submerged: boolean) {
  const { water } = finish(b.shop);
  for (const side of sides) {
    const plane = new PlaneGeometry(6.52, 24, 30, 84).rotateX(-halfTurn);
    const p = plane.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i);
      p.setY(
        i,
        0.043 * Math.sin(3.21 * x + 1.62 * z) +
          0.039 * Math.cos(4.4 * z - 0.86 * x) +
          0.021 * Math.sin(17 * x + 12 * z),
      );
    }
    plane.computeVertexNormals();
    b.add(plane, 'enamel', water, side * 5.74, 0, 0);
    for (let i = 0; i < 92; i++) {
      const x = side * (5.72 + 2.88 * Math.sin(i * 37.18)),
        z = 11.81 * Math.sin(i * 29.84);
      b.block('steel', 0xb7e6ea, x, 0.049, z, 0.092 + 0.29 * Math.abs(Math.sin(i)), 0.006, 0.022);
    }
  }
  if (submerged) b.block('enamel', water, 0, 0, 0, 5, 0.04, 6.41);
  return b.finish();
}

function boardwalk(b: Fabricator) {
  const { planks, rib } = finish(b.shop);
  b.block('steel', graphite, 0, -0.224, 0, 5, 0.34, 24);
  for (let i = 0; i < 96; i++) {
    const z = (i + 0.5) * 0.25 - 12;
    b.block(
      'deck',
      planks[(i * 17 + Math.floor(i / 4)) % 3] ?? 0xa26942,
      0,
      -0.03,
      z,
      4.92,
      0.06,
      0.244,
    );
    for (const s of sides) b.block('steel', rib, 2.218 * s, 0.002, z, 0.034, 0.004, 0.027);
  }
  for (const s of sides) {
    b.block('steel', rubber, s * 1.72, 0.002, 0, 0.104, 0.006, 24);
    b.block('guide', 0, s * 1.72, 0.006, 0, 0.04, 0.004, 24);
    b.block('steel', rib, s * 2.466, 0.001, 0, 0.054, 0.014, 24);
  }
  return b.finish();
}

function seawall(b: Fabricator) {
  const { shell, band, buoy, rib } = finish(b.shop);
  // A stepped breakwater shields the western slips.
  for (let i = 0; i < 12; i++) {
    const z = -11 + i * 2;
    b.block('steel', graphite, -8.664, -0.13, z, 0.659, 1.81, 1.977, 0.052);
    b.block('enamel', shell, -8.656, 0.753, z, 0.68, 0.26, 1.965, 0.059);
    b.block('steel', band, -8.319, 0.308, z, 0.052, 0.548, 1.82);
    b.block('amber', 0, -8.287, 0.379, z, 0.023, 0.043, 1.227);
    if (i % 3 === 0) {
      b.rod('steel', band, -8.64, 1.34, z, 0.202, 0.956);
      b.rod('lamp', 0, -8.64, 1.96, z, 0.182, 0.34);
      b.rod('steel', rib, -8.64, 2.16, z, 0.221, 0.095);
    }
  }
  for (const [side, a, d] of railRuns) {
    const x = side * 2.42,
      z = (a + d) * 0.5 - centre,
      length = a - d;
    b.block('steel', band, x, 0.091, z, 0.145, 0.182, length);
    for (const y of [0.44, 0.73]) b.rod('steel', silver, x, y, z, 0.018, length, halfTurn);
    b.rod('steel', rib, x, 0.993, z, 0.046, length, halfTurn);
    const n = Math.ceil(length / 1.76);
    for (let i = 0; i <= n; i++) {
      const p = z + (length - 0.16) * (i / n - 0.5);
      b.rod('steel', band, x, 0.52, p, 0.065, 0.949);
      b.rod('enamel', shell, x, 0.22, p, 0.091, 0.433);
      b.rod('amber', 0, x, 0.326, p, 0.095, 0.041);
    }
  }
  for (const [i, d] of portals.entries()) {
    const z = d - centre;
    b.arch('enamel', shell, 5.035, 3.977, 0.762, 0.165, z, 0.248, 0.01);
    b.arch('steel', band, 4.709, 3.814, 0.602, 0.1, z, 0.237, 0.01);
    b.arch('amber', 0, 4.525, 3.735, 0.511, 0.034, z, 0.269, 0);
    if (i === 0) b.block('enamel', band, 0, 3.547, z, 3.699, 0.782, 0.289, 0.115);
    for (const s of sides) {
      b.add(
        new TorusGeometry(0.282, 0.067, 8, 32).rotateY(halfTurn),
        'enamel',
        buoy,
        s * 2.219,
        1.207,
        z,
      );
      for (const y of [0.934, 1.48]) b.block('enamel', shell, 2.219 * s, y, z, 0.145, 0.148, 0.085);
    }
  }
  return b.finish();
}

function pier(b: Fabricator) {
  const { band, rib, planks } = finish(b.shop);
  b.block('steel', graphite, 0, -0.149, 0, 5.59, 0.204, 2);
  for (let j = 0; j < 20; j++)
    b.block('steel', planks[j % 3] ?? rib, (j - 9.5) * 0.28, -0.026, 0, 0.272, 0.052, 1.974);
  for (const side of sides) {
    b.rod('steel', band, 0, -0.373, side * 0.611, 0.254, 5.479, 0, halfTurn);
    b.rod('steel', rib, 0, 0.998, 0.921 * side, 0.039, 5.525, 0, halfTurn);
    b.rod('steel', silver, 0, 0.489, 0.921 * side, 0.016, 5.489, 0, halfTurn);
    for (let i = 0; i < 5; i++) {
      const x = 1.998 - i * 1.18;
      b.rod('steel', band, x, 0.414, 0.921 * side, 0.071, 1.23);
      b.block('amber', 0, x, 0.151, 0.921 * side, 0.178, 0.044, 0.175);
    }
    b.rod('steel', rubber, -2.716, 0.359, 0.914 * side, 0.095, 1.721);
    b.rod('lamp', 0, -2.716, 1.239, 0.914 * side, 0.099, 0.074);
  }
  b.rod('steel', rib, -2.711, 0.998, 0, 0.038, 1.84, halfTurn);
  return b.finish();
}

// Twin-hull research launch with a raised wheelhouse, radar and running lights.
function launch(b: Fabricator) {
  const { shell, band, buoy, rib } = finish(b.shop);
  for (const s of sides) {
    b.add(
      new SphereGeometry(1, 18, 8).scale(0.415, 0.446, 2.124),
      'enamel',
      band,
      s * 0.85,
      0.023,
      0,
    );
    b.add(
      new SphereGeometry(1, 18, 8).scale(0.454, 0.241, 2.091),
      'enamel',
      shell,
      s * 0.85,
      0.215,
      0,
    );
    b.block('steel', rubber, s * 0.852, 0.142, 1.673, 0.547, 0.741, 0.395, 0.12);
    b.block('lamp', 0, s * 0.866, 0.449, -1.77, 0.29, 0.067, 0.112);
    b.rod('steel', rib, s * 0.938, 0.783, 0.475, 0.027, 1.07);
    b.block('enamel', buoy, s * 0.631, 0.596, 1.147, 0.337, 0.216, 0.624, 0.08);
  }
  b.block('steel', graphite, 0, 0.394, 0, 2.133, 0.177, 3.216, 0.081);
  b.block('enamel', shell, 0, 0.583, -0.233, 1.754, 0.418, 1.957, 0.164);
  b.block('enamel', 0x163951, 0, 0.934, -0.23, 1.58, 0.512, 1.473, 0.185);
  b.block('enamel', shell, 0, 1.233, -0.222, 1.952, 0.164, 1.713, 0.069);
  b.block('amber', 0, 0, 1.235, 0.642, 1.52, 0.044, 0.021);
  b.rod('steel', rib, 0, 1.491, 0, 0.066, 0.442);
  b.block('enamel', band, 0, 1.71, 0, 0.87, 0.151, 0.24, 0.055);
  b.rod('access', 0, 0, 1.83, 0, 0.077, 0.103);
  return b.finish();
}

function nursery(b: Fabricator) {
  const { shell, band, buoy, rib } = finish(b.shop);
  b.ring('steel', band, 0, 0.033, 0, 1.53, 0.168);
  b.ring('steel', rib, 0, 0.516, 0, 1.54, 0.038);
  for (let i = 0; i < 14; i++) {
    const x = Math.sin((i * Math.PI) / 7) * 1.537,
      z = Math.cos((i * Math.PI) / 7) * 1.537;
    b.rod('steel', silver, x, -0.021, z, 0.024, 1.11);
    b.rod('enamel', i % 2 ? buoy : shell, x, 0.048, z, 0.193, 0.322);
  }
  for (const s of sides) {
    b.rod('steel', band, s * 1.633, 0.822, 0, 0.081, 2.391);
    b.rod('amber', 0, s * 1.633, 1.944, 0, 0.089, 0.148);
  }
  b.block('enamel', shell, 0, 2.021, 0, 3.523, 0.228, 0.226, 0.069);
  b.block('steel', rib, 0, 1.962, 0, 0.381, 0.36, 0.359, 0.042);
  b.block('guide', 0, 0, 1.94, 0.183, 0.212, 0.08, 0.02);
  return b.finish();
}

function cradle(b: Fabricator) {
  const { rib, buoy } = finish(b.shop);
  for (const y of [-0.11, 0.272, 0.65]) {
    b.ring('steel', rib, 0, y, 0, 1.098, 0.041);
    for (let i = -5; i <= 5; i++)
      b.rod(
        'steel',
        graphite,
        i * 0.177,
        y,
        0,
        0.022,
        2.12 * Math.sqrt(1 - (i * 0.16) ** 2),
        halfTurn,
      );
  }
  for (const s of sides) {
    b.rod('steel', rib, 1.37 * s, 0.61, 0, 0.033, 0.534, 0, halfTurn);
    b.rod('steel', graphite, 1.631 * s, 0.61, 0, 0.114, 0.169);
  }
  for (let i = 0; i < 16; i++) {
    const t = (i * Math.PI) / 8;
    b.rod('steel', silver, 1.098 * Math.cos(t), 0.279, 1.098 * Math.sin(t), 0.032, 0.814);
    for (const h of [0, 0.38])
      b.add(
        new SphereGeometry(1, 6, 4).scale(0.179, 0.084, 0.144).rotateY(t),
        'matte',
        i % 3 ? 0x81988a : buoy,
        0.789 * Math.cos(t),
        h,
        0.789 * Math.sin(t),
      );
  }
  return b.finish();
}

function sampler(b: Fabricator) {
  const { band, rib, shell } = finish(b.shop);
  b.block('enamel', band, 0, 0.65, 0, 0.761, 1.292, 0.433, 0.076);
  b.block('steel', rib, 0, 0.159, 0, 0.858, 0.319, 0.481, 0.062);
  b.block('enamel', shell, 0, 1.135, 0, 0.919, 0.632, 0.535, 0.078);
  b.block('steel', rubber, 0, 1.116, 0.252, 0.88, 0.485, 0.057, 0.024);
  for (const x of [-0.257, -0.148, -0.039])
    b.block('guide', 0, x, 0.995, 0.285, 0.063, 0.029, 0.016);
  b.rod('access', 0, 0.231, 1.018, 0.296, 0.091, 0.059, halfTurn);
  return b.finish();
}

function pontoons(b: Fabricator) {
  const { band, rib } = finish(b.shop);
  b.block('deck', graphite, 0, -0.116, 0, 6, 0.232, 5.2);
  for (const x of [-2.4, -0.8, 0.8, 2.4]) {
    b.rod('steel', band, x, -0.469, 0, 0.391, 5.08, halfTurn);
    for (const z of [-2.32, 2.32]) b.rod('steel', rib, x, -0.469, z, 0.411, 0.078, halfTurn);
  }
  for (const s of sides) b.block('guide', 0, 0, 0.003, 1.103 * s, 5.88, 0.006, 0.056);
  return b.finish();
}

function fieldLab(b: Fabricator) {
  const { band, rib, shell } = finish(b.shop);
  for (const s of sides) {
    b.block('glass', 0, 0, 1.744, s * 2.503, 5.959, 3.407, 0.025);
    b.block('enamel', band, 0, 0.333, s * 2.489, 5.961, 0.668, 0.192);
    b.block('amber', 0, 0, 0.663, s * 2.485, 5.775, 0.038, 0.203);
    b.block('enamel', shell, -2.899, 1.674, s * 2.005, 0.183, 3.354, 1.177, 0.066);
    for (let i = 0; i < 5; i++) {
      const x = 1.437 * (i - 2);
      b.block('steel', rib, x, 1.705, 2.49 * s, 0.091, 3.43, 0.209);
    }
    b.block('steel', band, -2.858, 1.495, s * 1.496, 0.249, 2.995, 0.158, 0.037);
    b.block('lamp', 0, -2.982, 1.47, s * 1.496, 0.029, 2.47, 0.057);
  }
  b.block('glass', 0, 2.914, 1.661, 0, 0.046, 3.332, 5.1);
  b.block('enamel', band, 2.901, 0.313, 0, 0.179, 0.632, 5.12);
  b.block('enamel', band, -2.881, 2.95, 0, 0.288, 0.798, 3.615, 0.065);
  b.block('steel', graphite, 1.948, 0.413, 0, 0.875, 0.811, 1.939, 0.052);
  b.block('enamel', shell, 1.933, 0.827, 0, 1.03, 0.115, 2.073, 0.053);
  for (const z of [-0.612, 0, 0.612]) {
    b.rod('glass', 0, 1.946, 1.039, z, 0.162, 0.368);
    b.rod('steel', rib, 1.946, 1.236, z, 0.172, 0.028);
    b.rod('guide', 0, 1.946, 0.91, z, 0.125, 0.061);
    b.add(new SphereGeometry(0.088, 8, 5), 'matte', 0xd77a35, 1.946, 1.074, z);
  }
  return b.finish();
}

function observatory(b: Fabricator) {
  const { band, shell, rib } = finish(b.shop);
  b.block('enamel', shell, 0, 3.428, 0, 6.237, 0.364, 5.498, 0.159);
  b.block('steel', band, 0, 3.648, 0, 5.817, 0.149, 5.018, 0.071);
  b.ring('lamp', 0, 0, 3.234, 0, 1.583, 0.047);
  b.rod('steel', rib, 1.29, 3.785, -1.05, 1.086, 0.199);
  b.add(
    new SphereGeometry(1.039, 24, 10, 0, 2 * Math.PI, 0, halfTurn),
    'enamel',
    shell,
    1.29,
    3.87,
    -1.05,
  );
  b.ring('guide', 0, 1.29, 3.843, -1.05, 0.994, 0.037);
  b.rod('steel', rib, -1.861, 4.679, -1.449, 0.067, 2.118);
  b.rod('amber', 0, -1.861, 5.738, -1.449, 0.085, 0.222);
  for (let i = 0; i < 9; i++)
    b.block('steel', silver, 0, 3.783, 0.518 + 0.189 * i, 4.82, 0.066, 0.136);
  return b.finish();
}

// Each dry end descends to the same glazed tube. Tilted panels meet the horizontal
// slabs at their top face. The opposite approach turns 180 degrees in the plan.
function ramp(b: Fabricator) {
  const { shell, rib, band } = finish(b.shop);
  const theta = -Math.atan(galleryDepth / incline),
    len = Math.hypot(galleryDepth, incline);
  const y = galleryDepth / 2;
  // Shear the vertical sides, deck and roof so both end cuts remain vertical.
  const skew = new Matrix4().set(
    1,
    0,
    0,
    0,
    0,
    1,
    galleryDepth / incline,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  );
  b.block('steel', graphite, 0, -0.089, 0, 5, 0.178, incline).applyMatrix4(skew);
  b.block('steel', graphite, 0, y - 0.089, 4.5, 5, 0.178, 1.5);
  b.block('enamel', shell, 0, 2.947, 0, 5, 0.175, incline).applyMatrix4(skew);
  b.block('enamel', shell, 0, y + 2.947, 4.5, 5, 0.175, 1.5);
  for (let i = 1; i < 30; i++) {
    const z = incline * (i / 30 - 0.5);
    b.block(
      'steel',
      rubber,
      0,
      (z * galleryDepth) / incline + 0.004,
      z,
      2.81,
      0.006,
      0.041,
      0,
      theta,
    );
  }
  for (const s of sides) {
    b.block('enamel', band, 2.406 * s, 1.426, 0, 0.194, 2.891, incline).applyMatrix4(skew);
    b.block('enamel', band, 2.406 * s, y + 1.426, 4.5, 0.194, 2.891, 1.5);
    b.block('guide', 0, 1.72 * s, 0.006, 0, 0.061, 0.012, len, 0, theta);
    b.block('guide', 0, 1.72 * s, y + 0.006, 4.5, 0.061, 0.012, 1.5);
    b.rod('steel', rib, s * 2.211, 0.903, 0, 0.059, len, halfTurn + theta);
    b.block('amber', 0, s * 2.272, 0.183, 0, 0.127, 0.067, len, 0, theta);
    b.block('lamp', 0, s * 0.789, 2.841, 0, 0.179, 0.061, len, 0, theta);
  }
  for (let i = -1; i <= 1; i++)
    b.arch(
      'enamel',
      shell,
      4.837,
      2.856 + 1.3 * i,
      0.616,
      0.172,
      2.5 * i,
      0.158,
      0,
      -0.025 + 1.3 * i,
    );
  return b.finish();
}

function gallery(b: Fabricator) {
  const { rib, shell, band } = finish(b.shop);
  b.block('glass', 0, 0, 2.906, 0, 4.94, 0.035, 6);
  for (const s of sides) {
    b.block('glass', 0, s * 2.447, 1.463, 0, 0.033, 2.953, 6);
    b.block('enamel', band, s * 2.393, 0.206, 0, 0.211, 0.407, 6);
    b.block('guide', 0, s * 2.391, 0.412, 0, 0.221, 0.044, 6);
    b.rod('steel', rib, s * 2.234, 0.814, 0, 0.038, 6, halfTurn);
    b.block('enamel', shell, s * 2.341, 2.81, 0, 0.31, 0.284, 6);
  }
  for (const z of [-2.929, 0, 2.929]) {
    b.arch('enamel', shell, 4.989, 3.006, 0.742, 0.197, z, 0.183, 0.017);
    b.arch('steel', rib, 4.634, 2.839, 0.561, 0.097, z, 0.207, 0);
    b.arch('amber', 0, 4.466, 2.762, 0.479, 0.032, z, 0.218, 0);
  }
  return b.finish();
}

function promenade(b: Fabricator) {
  b.block('deck', graphite, 0, -0.118, 0, 5, 0.236, 6);
  for (const s of sides) b.block('guide', 0, s * 1.72, 0.005, 0, 0.063, 0.01, 6);
  return b.finish();
}

function reef(b: Fabricator) {
  // A finite water column behind each window grades from bright cyan to deep blue.
  for (const s of sides) {
    const backdrop = b.block('matte', 0x127c9f, 8.903 * s, 0.428, 0, 0.149, 5.894, 24);
    const color = backdrop.getAttribute('color'),
      p = backdrop.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) > 0 ? 1 : 0.059;
      color.setXYZ(i, 0.011 * t, 0.409 * t, 0.616 * t + 0.049);
    }
    b.block('matte', 0x1e6582, 5.677 * s, -1.169, 0, 6.56, 0.111, 24);
    for (const z of [-4.6, 4.6])
      b.block('matte', 0x176689, 5.735 * s, 1.083, z, 6.38, 4.571, 0.084);
    for (let i = 0; i < 36; i++) {
      const x = s * (4.19 + 1.229 * Math.cos(i * 13.39)),
        z = 4.31 * Math.sin(i * 37.61);
      const h = 0.92 + 0.391 * Math.sin(i * 9.67);
      b.add(
        new SphereGeometry(1, 8, 5).scale(0.722, h, 0.823),
        'matte',
        i % 2 ? 0x285868 : 0x28726c,
        x,
        -0.948,
        z,
      );
      for (let j = 0; j < 4; j++)
        b.leaf(
          x + 0.171 * j,
          h * 0.527 - 0.148,
          z,
          j % 2 ? 0x1ea399 : 0x438963,
          0.32 * j,
          i * 21.731,
          h * 0.863,
        );
      if (i % 3 === 0)
        for (let k = 0; k < 4; k++) {
          b.rod(
            'matte',
            k % 2 ? 0xe45a45 : 0xff9f4b,
            x + 0.092 * k,
            h * 0.714 - 0.207,
            z,
            0.071,
            0.438 + 0.12 * k,
            0,
            0.31 * k,
          );
        }
    }
    for (let i = 0; i < 29; i++) {
      const x = s * (3.772 + 0.88 * Math.cos(i * 2.31)),
        z = 3.106 * Math.sin(i * 1.98);
      const y = 1.501 + 0.621 * Math.cos(i * 0.928) + 0.092 * z;
      const tint = i % 4 ? 0xf9b34e : 0x3cbccd;
      b.add(new SphereGeometry(1, 10, 6).scale(0.076, 0.124, 0.258), 'matte', tint, x, y, z);
      b.add(new ConeGeometry(0.138, 0.182, 4).rotateX(-halfTurn), 'matte', tint, x, y, z + 0.267);
      b.add(new SphereGeometry(0.028, 6, 4), 'matte', rubber, x - s * 0.064, y + 0.022, z - 0.138);
      b.add(new SphereGeometry(0.017, 5, 3), 'guide', 0, x - s * 0.071, y + 0.032, z - 0.143);
    }
  }
  b.block('matte', 0x2989ad, 0, 3.307, 0, 5, 0.064, 6.58);
  return b.finish();
}

export const kit: KitSpec = {
  id: '22',
  name: 'Maritime & Waterfront Construction',
  variants,
  plan,
  parts: ['Boardwalk', 'Pier', 'Launch', 'Nursery', 'Field lab', 'Gallery'],
  views: {
    Boardwalk: [6, 8, 3],
    Pier: [3, 3, 7],
    Launch: [3, 2, -5],
    Nursery: [3, 3, 6],
    'Field lab': [-5, 3, 4],
    Gallery: [4, 3, 7],
  },
  models(shop, p) {
    const b = new Fabricator(shop);
    const below = p.pieces.some((piece) => piece.model === 'Gallery');
    const models = {
      Boardwalk: boardwalk(b),
      Pier: pier(b),
      Launch: launch(b),
      Nursery: nursery(b),
      'Field lab': fieldLab(b),
      Gallery: gallery(b),
      Sound: water(b, below),
      Sampler: sampler(b),
    };
    if (below) return { ...models, Reef: reef(b), Ramp: ramp(b), Promenade: promenade(b) };
    return {
      ...models,
      Seawall: seawall(b),
      Pontoons: pontoons(b),
      Observatory: observatory(b),
      Cradle: cradle(b),
    };
  },
};
