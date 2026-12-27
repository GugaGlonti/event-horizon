import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { frontierName, plan, sites } from '@/engine/stations/kits/frontier';
import {
  brass,
  Fabricator,
  graphite,
  halfTurn,
  rubber,
  type Shop,
  sides,
  silver,
} from '../fabrication';
import type { KitSpec } from '../kitSpec';

const snow = 0xe6f4fa;
const flame = 0xcf522a;
function palette(shop: Shop, ice: boolean) {
  const trim = shop.trim;
  switch (shop.style) {
    case 'Port Helios':
      return { shell: 0xedcfac, trim, accent: 0xb34b26, deck: 0x594a44 };
    case 'Solara Orbital':
      return { shell: 0xd9d3c7, trim, accent: brass, deck: 0x41445a };
    case 'Pelagos Haven':
      return { shell: 0xf0f0d7, trim: 0x136059, accent: 0x269a93, deck: 0xa99d8d };
    default:
      return {
        shell: ice ? snow : 0xd8bd96,
        trim,
        accent: ice ? flame : 0xad3f18,
        deck: ice ? 0x465567 : 0x533d3b,
      };
  }
}
type Paint = ReturnType<typeof palette>;

function walkway(b: Fabricator, c: Paint) {
  b.block('deck', graphite, 0, -0.12, 0, 12, 0.17, 24);
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const z = i - 11.5;
      b.block('deck', c.deck, 0.808 * s, -0.022, z, 1.602, 0.044, 0.988);
      b.block('deck', c.deck, 3.887 * s, -0.022, z, 4.147, 0.044, 0.988);
      for (const t of sides)
        b.block('deck', silver, s * 1.546, 0.001, z + t * 0.42, 0.044, 0.002, 0.044);
    }
    for (const x of [1.627, 1.791]) b.block('deck', silver, s * x, -0.012, 0, 0.027, 0.026, 24);
    b.block('guide', 0, s * 1.71, 0.002, 0, 0.052, 0.003, 24);
    b.block('white', 0, s * 1.71, 0.005, 0, 0.018, 0.003, 24);
    for (const z of [-8.98, 8.98]) {
      b.block('steel', graphite, s * 2.366, 0.004, z, 0.386, 0.011, 5.88);
      b.block('steel', brass, s * 2.366, 0.01, z, 0.084, 0.013, 5.88);
      for (let i = -9; i <= 9; i++)
        b.block('steel', rubber, s * 1.97, 0.003, z + i * 0.291, 0.193, 0.008, 0.075);
    }
    b.block('steel', brass, s * 2.9, 0.004, 0, 0.026, 0.008, 11.94);
  }
  return b.finish();
}

function foundation(b: Fabricator, c: Paint, ice: boolean) {
  b.block('steel', c.trim, 0, -0.335, 0, 11.94, 0.274, 23.98);
  for (const s of sides) {
    b.block('steel', brass, s * 5.984, -0.26, 0, 0.026, 0.071, 23.94);
    for (const z of [-10.65, -5.34, 0, 5.34, 10.65]) {
      const x = s * 5.12;
      if (ice) {
        b.block('steel', graphite, x, -0.846, z, 1.36, 0.826, 1.83, 0.106);
        b.block('enamel', c.accent, x, -0.837, z, 1.459, 0.185, 1.88);
      } else {
        b.rod('steel', graphite, x, -2.52, z, 0.478, 4.17);
        for (const y of [-0.774, -2.3, -4.251]) {
          b.rod('steel', c.accent, x, y, z, 0.738, 0.538);
          b.rod('steel', brass, x, y + 0.26, z, 0.758, 0.082);
        }
        b.block('steel', silver, x * 0.773, -1.784, z, 0.227, 3.704, 0.314, 0, 0, s * 0.735);
        for (const d of sides) b.rod('steel', c.trim, x + d * 0.441, -2.47, z, 0.112, 3.82);
      }
      b.block('amber', 0, x, -0.363, z, 0.611, 0.084, 0.068);
    }
    if (ice) {
      b.block('steel', graphite, s * 5.26, -0.97, 0, 0.45, 0.36, 23.321, 0.077);
      b.block('matte', snow, s * 5.38, -0.78, 0, 1.16, 0.71, 23.18, 0.249, 0, -s * 0.44);
    } else {
      b.rod('steel', c.accent, s * 3.615, -0.803, 0, 0.171, 23.644, halfTurn);
      b.rod('steel', brass, s * 3.043, -0.748, 0, 0.116, 23.614, halfTurn);
      for (let i = -5; i <= 5; i++)
        b.block('steel', graphite, s * 3, -0.536, i * 2, 5.49, 0.17, 1.969, 0.069);
    }
  }
  return b.finish();
}

// Clip an actual triangulated icosphere at the sill. Neighbouring panes share one strut.
function dome(b: Fabricator, c: Paint, ice: boolean) {
  const sphere = new IcosahedronGeometry(1, 2);
  const vertices = sphere.getAttribute('position');
  const panes: number[] = [];
  const bars = new Set<string>();
  const key = (v: Vector3) => [v.x, v.y, v.z].map((n) => Math.round(n * 1e4)).join('/');
  const up = new Vector3(0, 1, 0);
  function strut(a: Vector3, d: Vector3) {
    const k = [key(a), key(d)].sort().join(':');
    if (bars.has(k) || a.distanceToSquared(d) < 1e-8) return;
    bars.add(k);
    const mid = a.clone().lerp(d, 0.5),
      axis = d.clone().sub(a);
    const beam = new CylinderGeometry(0.052, 0.052, axis.length() + 0.045, 6);
    beam.applyQuaternion(new Quaternion().setFromUnitVectors(up, axis.normalize()));
    b.add(beam, 'steel', ice ? c.trim : brass, mid.x, mid.y, mid.z);
  }
  for (let i = 0; i < vertices.count; i += 3) {
    const tri = [0, 1, 2].map((j) =>
      new Vector3().fromBufferAttribute(vertices, i + j).multiply(new Vector3(5.79, 4.76, 5.79)),
    );
    const polygon: Vector3[] = [];
    for (const [j, v] of tri.entries()) {
      const next = tri[(j + 1) % 3];
      if (!next) continue;
      if (v.y >= 0) polygon.push(v);
      if (v.y * next.y < 0) polygon.push(v.clone().lerp(next, v.y / (v.y - next.y)));
    }
    const first = polygon[0];
    if (!first || polygon.length < 3) continue;
    for (const [j, v] of polygon.entries()) {
      const next = polygon[(j + 1) % polygon.length];
      if (!next) continue;
      strut(v, next);
      if (j > 0 && j < polygon.length - 1)
        panes.push(...first.toArray(), ...v.toArray(), ...next.toArray());
    }
  }
  sphere.dispose();
  const glass = new BufferGeometry();
  glass.setAttribute('position', new Float32BufferAttribute(panes, 3));
  glass.setAttribute('uv', new Float32BufferAttribute(new Float32Array((panes.length / 3) * 2), 2));
  glass.computeVertexNormals();
  b.add(glass, 'glass', 0, 0, 0, 0);
  const coping = new Shape();
  coping.moveTo(-6, -6);
  coping.lineTo(6, -6);
  coping.lineTo(6, 6);
  coping.lineTo(-6, 6);
  coping.closePath();
  const hole = new Path();
  hole.absarc(0, 0, 5.35, 0, Math.PI * 2, true);
  coping.holes.push(hole);
  b.add(
    new ExtrudeGeometry(coping, { bevelEnabled: false, depth: 0.18, curveSegments: 26 }).rotateX(
      -halfTurn,
    ),
    'enamel',
    c.shell,
    0,
    -0.09,
    0,
  );
  b.ring('steel', c.accent, 0, 0.095, 0, 5.714, 0.143);
  b.ring('amber', 0, 0, -0.064, 0, 5.396, 0.078);
  b.ring('core', 0, 0, -0.105, 0, 5.353, 0.036);
  b.rod('steel', brass, 0, 4.677, 0, 1.049, 0.149);
  b.rod('enamel', c.shell, 0, 4.814, 0, 0.687, 0.236);
  b.ring('lamp', 0, 0, 4.591, 0, 0.746, 0.052);
  return b.finish();
}

function chamber(b: Fabricator, c: Paint) {
  for (const s of sides) {
    b.block('glass', 0, s * 5.911, 1.912, 0, 0.059, 3.693, 12);
    for (const y of [0.293, 3.469]) {
      b.block('enamel', c.shell, s * 5.867, y, 0, 0.254, 0.577, 12);
      b.block('steel', c.accent, s * 5.734, y, 0, 0.036, 0.184, 12);
      b.block('steel', c.trim, s * 5.986, y, 0, 0.023, 0.24, 12);
    }
    for (let i = -4; i <= 4; i++) {
      b.block('steel', c.trim, s * 5.869, 1.91, i * 1.471, 0.203, 3.788, 0.082);
      b.block('steel', brass, s * 5.768, 1.91, i * 1.471, 0.019, 3.302, 0.041);
    }
    b.block('amber', 0, s * 5.753, 0.541, 0, 0.061, 0.033, 11.99);
    for (const t of sides) {
      b.block('enamel', c.shell, s * 4.413, 1.895, t * 5.946, 3.16, 3.79, 0.103);
      b.block('steel', c.trim, s * 4.422, 1.844, t * 5.875, 2.626, 2.755, 0.056, 0.025);
      for (let j = 0; j < 12; j++)
        b.block('steel', silver, s * 4.422, 0.712 + 0.208 * j, t * 5.832, 2.428, 0.034, 0.046);
    }
  }
  return b.finish();
}
function link(b: Fabricator, c: Paint) {
  for (const s of sides) {
    b.block('steel', graphite, s * 4.44, 2.25, -0.119, 3.091, 4.492, 5.753);
    b.block('enamel', c.shell, s * 4.44, 2.218, 2.812, 2.933, 4.323, 0.197, 0.078);
    b.block('steel', c.trim, s * 4.44, 2.499, 2.914, 2.356, 2.17, 0.029);
    for (let i = 0; i < 8; i++) {
      b.block('steel', silver, s * 4.44, 1.687 + i * 0.226, 2.94, 2.072, 0.09, 0.028);
    }
    b.block('steel', c.accent, s * 4.44, 0.89, 2.914, 2.898, 0.465, 0.05);
    b.block('amber', 0, s * 4.44, 0.354, 2.913, 1.68, 0.087, 0.033);
    for (let i = 0; i < 3; i++) {
      const z = 2 - i * 2;
      b.block('enamel', c.shell, s * 2.894, 1.913, z, 0.136, 3.714, 1.95, 0.056);
      b.block('enamel', c.shell, s * 5.913, 2.216, z, 0.153, 4.25, 1.986, 0.062);
      b.block('steel', c.accent, s * 5.987, 1.748, z, 0.021, 0.347, 1.984);
      b.block('enamel', c.trim, s * 2.815, 1.512, z, 0.098, 1.612, 1.677, 0.048);
      for (let j = 0; j < 7; j++)
        b.block('steel', silver, s * 2.767, 1.034 + j * 0.165, z, 0.036, 0.068, 1.484);
      for (const y of [0.227, 2.67]) {
        b.block('steel', graphite, s * 2.811, y, z, 0.168, 0.17, 1.745, 0.022);
        b.block('amber', 0, s * 2.723, y, z, 0.019, 0.082, 1.558);
      }
      b.block('steel', c.accent, s * 2.778, 3.101, z, 0.21, 0.537, 1.583, 0.047);
    }
  }
  b.arch('enamel', c.shell, 5.787, 3.842, 0.838, 0.283, -2.82, 0.319, 0.014);
  b.arch('steel', c.trim, 5.329, 3.561, 0.577, 0.252, -2.82, 0.346, 0.009);
  b.arch('amber', 0, 4.85, 3.325, 0.349, 0.052, -2.82, 0.368, 0);
  b.block('steel', brass, 0, 3.335, -2.82, 3.428, 0.733, 0.39, 0.051);
  for (const s of sides)
    b.block('enamel', c.trim, 0, 3.335, -2.82 + s * 0.196, 3.356, 0.683, 0.022);
  return b.finish();
}
function shield(b: Fabricator, c: Paint, ice: boolean) {
  b.block('steel', graphite, 0, 4.285, 0, 6.102, 0.96, 6);
  b.block('enamel', c.shell, 0, 4.743, 0, 11.963, 0.488, 5.976, 0.096);
  for (const s of sides) {
    b.block('steel', brass, s * 1.424, 3.788, 0, 0.358, 0.142, 5.99);
    b.block('lamp', 0, s * 1.424, 3.697, 0, 0.208, 0.043, 5.843);
    for (let i = 0; i < 4; i++) {
      const z = -2.21 + i * 1.468;
      b.block('steel', c.trim, s * 3.231, 4.957, z, 3.69, 0.062, 1.394);
      b.block('steel', silver, s * 3.231, 4.989, z, 3.162, 0.014, 0.134);
    }
    if (ice) {
      b.block('steel', graphite, s * 6.89, 1.98, 0, 0.265, 4.737, 5.576, 0.051, 0, s * 0.372);
      for (let j = 0; j < 10; j++)
        b.block(
          'enamel',
          j % 3 === 0 ? c.accent : snow,
          s * (7.78 - j * 0.162),
          0.05 + 0.417 * j,
          0,
          0.315,
          0.337,
          5.546,
          0.045,
          0,
          0.372 * s,
        );
      b.block('matte', snow, s * 7.154, 0.193, 0, 1.547, 0.533, 5.58, 0.212);
    } else {
      b.block('steel', brass, s * 6.772, 4.41, 0, 2.55, 0.113, 5.57, 0.026, 0, -0.451 * s);
      for (let i = -4; i <= 4; i++)
        b.block(
          'enamel',
          c.accent,
          s * 6.761,
          4.521,
          i * 0.61,
          2.47,
          0.115,
          0.541,
          0.041,
          0,
          -0.451 * s,
        );
      for (const z of [-2.46, 0, 2.46])
        b.block('steel', c.trim, s * 6.632, 3.565, z, 2.01, 0.108, 0.13, 0, 0, 0.486 * s);
    }
  }
  return b.finish();
}

function scanner(b: Fabricator, c: Paint) {
  b.arch('enamel', c.accent, 5.01, 3.407, 0.637, 0.314, 0, 0.298, 0.014);
  b.arch('steel', c.trim, 4.417, 3.115, 0.384, 0.072, 0, 0.329, 0.007);
  for (const s of sides) {
    b.arch('guide', 0, 4.511, 3.159, 0.402, 0.043, 0.168 * s, 0.023, 0);
    b.block('steel', graphite, s * 2.366, 0.19, 0, 0.39, 0.353, 0.382, 0.054);
  }
  return b.finish();
}
function jets(b: Fabricator) {
  for (let i = 0; i < 6; i++) {
    const y = 0.475 + 0.392 * i;
    b.block('steel', rubber, 0, y, 0, 0.338, 0.24, 0.344, 0.028);
    for (const s of sides) b.block('guide', 0, 0, y, s * 0.177, 0.193, 0.041, 0.016);
    b.rod('steel', silver, 0, y, 0, 0.086, 0.402, 0, halfTurn);
  }
  return b.finish();
}

function shutter(b: Fabricator, c: Paint, ice: boolean) {
  for (const s of sides) b.block('steel', brass, s * 1.377, 0, 0, 0.049, 2.528, 0.163);
  for (let i = -5; i <= 5; i++) {
    const y = i * 0.229;
    b.block(
      'enamel',
      i % 4 === 0 ? c.accent : c.shell,
      0,
      y,
      0,
      2.738,
      ice ? 0.22 : 0.141,
      0.097,
      0.022,
      ice ? 0 : 0.476,
    );
  }
  return b.finish();
}

function desk(b: Fabricator, c: Paint) {
  b.block('steel', graphite, 0, 1.392, -0.519, 3.364, 2.568, 0.21, 0.076);
  for (const s of sides) {
    b.block('enamel', c.accent, s * 1.41, 1.501, -0.36, 0.452, 2.188, 0.164, 0.043);
    for (let i = 0; i < 9; i++)
      b.block('steel', silver, s * 1.41, 0.671 + 0.217 * i, -0.277, 0.383, 0.062, 0.047);
  }
  b.block('steel', brass, 0, 2.12, -0.378, 2.08, 0.528, 0.124, 0.05);
  b.block('enamel', c.accent, 0, 0.558, 0.034, 3.31, 0.953, 1.092, 0.075);
  b.block('steel', graphite, 0, 0.099, 0, 3.392, 0.166, 1.246, 0.041);
  b.block('steel', silver, 0, 1.049, 0.021, 3.37, 0.097, 1.24, 0.043);
  b.block('white', 0, 0, 0.897, 0.586, 3.037, 0.039, 0.017);
  for (let i = -7; i <= 7; i++)
    b.block('steel', i % 3 ? rubber : brass, i * 0.187, 0.508, 0.591, 0.11, 0.343, 0.032);
  // The ridge receiver has a blue coil and an amber scope like Rime's survey bench.
  b.rod('steel', rubber, 0, 1.428, 0, 0.224, 0.636);
  for (let i = 0; i < 5; i++)
    b.add(
      new TorusGeometry(0.249, 0.028, 5, 22).rotateX(halfTurn),
      'guide',
      0,
      0,
      1.185 + i * 0.113,
      0,
    );
  b.rod('steel', brass, 0, 1.77, 0, 0.273, 0.086);
  for (const s of sides) {
    b.block('steel', rubber, s * 0.856, 1.42, 0.206, 0.896, 0.574, 0.172, 0.051, -0.131);
    for (let j = 0; j < 10; j++) {
      const h = 0.12 + 0.203 * (0.5 + 0.5 * Math.sin(j * 2.35 + s * 0.63));
      b.block(
        j === 5 ? 'amber' : 'guide',
        0,
        s * (0.528 + j * 0.074),
        1.209 + h / 2,
        0.326,
        0.047,
        h,
        0.013,
      );
    }
    for (let j = 0; j < 5; j++)
      b.block('steel', brass, s * (0.594 + j * 0.117), 1.112, 0.483, 0.072, 0.036, 0.089);
  }
  b.rod('steel', graphite, 1.472, 1.32, 0.19, 0.082, 0.478);
  b.rod('steel', brass, 1.472, 1.634, 0.23, 0.157, 0.488, halfTurn);
  b.rod('amber', 0, 1.472, 1.634, 0.485, 0.122, 0.034, halfTurn);
  return b.finish();
}
function bunk(b: Fabricator, c: Paint) {
  b.block('steel', c.trim, 0, 0.19, 0, 3.05, 0.353, 1.698, 0.069);
  b.block('matte', c.shell, 0, 0.455, 0.06, 2.804, 0.202, 1.36, 0.09);
  b.block('matte', c.accent, 1.043, 0.613, 0.063, 0.572, 0.146, 1.303, 0.071);
  b.block('enamel', c.shell, 0, 1.42, -0.772, 3.068, 2.019, 0.156, 0.06);
  b.block('matte', c.trim, 0, 1.486, -0.655, 2.724, 1.635, 0.117, 0.05);
  for (let i = -3; i <= 3; i++)
    b.block('matte', c.trim, i * 0.38, 1.432, -0.548, 0.368, 1.413, 0.131, 0.061);
  b.block('enamel', c.shell, 0, 2.408, 0, 3.057, 0.207, 1.703, 0.084);
  b.block('lamp', 0, 0, 2.299, 0, 1.961, 0.022, 0.489);
  for (const s of sides) {
    b.block('enamel', c.shell, s * 1.456, 1.365, 0, 0.147, 2.157, 1.654, 0.045);
    b.block('steel', c.accent, s * 1.457, 1.349, 0.819, 0.142, 1.865, 0.042, 0.016);
    b.block('amber', 0, s * 1.11, 0.196, 0.855, 0.423, 0.058, 0.009);
    for (let j = 0; j < 4; j++)
      b.block('enamel', c.trim, s * 1.506, 1.09 + j * 0.22, 0.013, 0.067, 0.067, 1.24);
  }
  return b.finish();
}

function cache(b: Fabricator, c: Paint) {
  for (const s of sides) {
    b.block('steel', c.trim, s * 0.631, 0.374, 0, 1.172, 0.748, 1.394, 0.087);
    b.block('enamel', c.accent, s * 0.631, 0.786, 0, 1.172, 0.201, 1.395, 0.044);
    for (const t of sides)
      b.block('steel', graphite, s * 0.631 + t * 0.357, 0.439, 0, 0.081, 0.886, 1.432);
    b.block('steel', brass, s * 0.631, 0.513, 0.704, 0.345, 0.115, 0.045);
  }
  b.block('steel', rubber, 0, 1.033, 0.273, 1.363, 0.257, 0.508, 0.046);
  for (let i = -5; i <= 5; i++)
    b.block(i === 4 ? 'access' : 'lamp', 0, i * 0.101, 1.051, 0.534, 0.067, 0.064, 0.017);
  return b.finish();
}
function beacon(b: Fabricator, c: Paint) {
  b.rod('steel', graphite, 0, 0.552, 0, 0.735, 0.213);
  b.rod('steel', c.accent, 0, 1.356, 0, 0.262, 1.584);
  b.rod('steel', silver, 0, 3.019, 0, 0.096, 3.585);
  for (let i = 0; i < 4; i++) b.rod('steel', c.trim, 0, 1.008 + i * 0.298, 0, 0.272, 0.106);
  b.rod('amber', 0, 0, 4.869, 0, 0.127, 0.266);
  for (const s of sides) {
    b.rod('steel', brass, 0, 3.889 + s * 0.247, 0, 0.058, 1.719, 0, halfTurn);
    b.rod('guide', 0, s * 0.799, 3.889, 0, 0.047, 0.59);
  }
  const bowl = new SphereGeometry(1.043, 26, 8, 0, Math.PI * 2, 0, 1.11)
    .scale(1, 0.51, 1)
    .rotateX(-1.91);
  const inside = bowl.clone().scale(-1, 1, 1);
  const normals = inside.getAttribute('normal');
  for (let i = 0; i < normals.count; i++)
    normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i));
  b.add(bowl, 'enamel', c.shell, 0, 2.623, 0);
  b.add(inside, 'steel', silver, 0, 2.633, 0.026);
  b.add(new TorusGeometry(0.947, 0.039, 6, 40).rotateX(-0.339), 'steel', brass, 0, 2.542, -0.222);
  b.rod('steel', c.trim, 0, 2.61, 0.086, 0.064, 1.431, halfTurn - 0.339);
  b.rod('amber', 0, 0, 2.858, 0.811, 0.113, 0.109, halfTurn - 0.339);
  return b.finish();
}

export const kit: KitSpec = {
  id: '21',
  name: frontierName,
  variants: sites,
  plan,
  parts: ['Geodesic dome', 'Insulated link', 'Decon arch', 'Relay desk', 'Storm bunk', 'Shield'],
  views: {
    'Geodesic dome': [3, 4, 8],
    'Insulated link': [-2, 3, 9],
    'Decon arch': [-3, 1, 7],
    'Storm bunk': [-2, 1.5, 7],
    'Relay desk': [2, 2, 7],
    Shield: [4, 6, 8],
  },
  models(shop, p) {
    const ice = p.site?.masses.some((m) => m.id === 'skids') ?? false;
    const b = new Fabricator(shop),
      c = palette(shop, ice);
    return {
      'Heated deck': walkway(b, c),
      Foundation: foundation(b, c, ice),
      Habitat: chamber(b, c),
      'Geodesic dome': dome(b, c, ice),
      'Insulated link': link(b, c),
      Shield: shield(b, c, ice),
      'Decon arch': scanner(b, c),
      'Jet bank': jets(b),
      Shutter: shutter(b, c, ice),
      'Relay desk': desk(b, c),
      'Storm bunk': bunk(b, c),
      'Field cache': cache(b, c),
      Beacon: beacon(b, c),
    };
  },
};
