import {
  antennaNotesStand,
  type RimeRoom,
  roomBack,
  roomFixtures,
  roomFront,
  rimeRooms as rooms,
} from '@/engine/stations/rimeRooms';
import type { RimeBuilder } from './rimeBuilder';

const teak = 0x66392b;
const sides = [-1, 1];
function glazing(b: RimeBuilder, x: number, z: number, w: number, low: number, high: number) {
  const h = high - low,
    y = (low + high) / 2,
    n = Math.ceil(w / 2.8);
  b.box('glass', x, y, z, w, h, 0.03);
  for (const a of [low, high]) b.box('brass', x, a, z, w, 0.085, 0.23);
  for (let i = 0; i <= n; i++) b.box('petrol', x - w / 2 + (w * i) / n, y, z, 0.105, h, 0.19);
}

function room(b: RimeBuilder, { x, width, opening, title, id }: RimeRoom) {
  const z = roomFront,
    back = roomBack,
    depth = z - back,
    mid = (z + back) / 2;
  const privateBay = id === 'quarters' || id === 'refuge';
  const trim = id === 'refuge' || id === 'repair' ? 'orange' : id === 'quarters' ? teak : 'petrol';
  const terrace = id === 'terrace';
  b.box('ivory', x - width / 2, 2.12, mid, 0.2, 4.24, depth);
  b.box('ivory', x, 4.34, mid, width, 0.2, depth);
  if (terrace) {
    glazing(b, x, back, width, 0.43, 4.12);
    b.box('petrol', x, 0.216, back, width, 0.432, 0.2);
    b.box('steel', x, 4.18, back, width, 0.12, 0.2);
    for (let i = 1; i < 9; i++) {
      const u = x - width / 2 + (width * i) / 9;
      b.rod('brass', u, 0.746, back + 0.149, 0.036, 0.618, 8);
      b.box('steel', u, 0.436, back + 0.07, 0.096, 0.073, 0.245);
    }
    b.line('brass', [x - width / 2, 1.05, back + 0.15], [x + width / 2, 1.05, back + 0.15], 0.05);
  } else {
    b.box('ivory', x, 2.12, back, width, 4.24, 0.2);
    b.box(trim, x, 1.43, back + 0.11, width - 0.2, 0.72, 0.035);
    b.box('amber', x, 3.98, back + 0.1, width - 0.2, 0.049, 0.12);
  }
  for (const s of sides) {
    const u = x + (s * (width + opening)) / 4,
      w = (width - opening) / 2,
      j = x + s * (opening / 2 + 0.24);
    if (privateBay) {
      b.box('ivory', u, 1.4, z, w, 2.8, 0.26);
      b.box(trim, u, 1.48, z + 0.13, w - 1.6, 1.94, 0.09, 0.04);
      for (let i = -5; i <= 5; i++) b.box('brass', u + i * 0.38, 1.47, z + 0.19, 0.062, 1.7, 0.062);
      if (id === 'refuge') {
        for (let i = -3; i <= 3; i++)
          b.box('rubber', u, 1.47 + i * 0.17, z + 0.24, 3.6, 0.083, 0.05);
      }
    } else {
      const sill = terrace ? 0.38 : 0.94;
      glazing(b, u, z, w, sill, 2.8);
      b.box('ivory', u, sill / 2, z, w, sill, 0.32);
      b.box(trim, u, sill - 0.08, z, w, 0.14, 0.42);
    }
    b.box('steel', u, 0.124, z, w, 0.248, 0.42);
    b.box('amber', u, 0.176, z + 0.216, w - 1.32, 0.035, 0.024);
    b.box(trim, j, 1.42, z, 0.48, 2.84, 0.49, 0.055);
    b.box('brass', j - s * 0.158, 1.41, z + 0.252, 0.049, 2.82, 0.034);
    b.box('white', j, 2.09, z + 0.256, 0.067, 0.892, 0.04);
    b.box('black', j, 1.24, z + 0.29, 0.214, 0.36, 0.106, 0.022);
    b.box('cyan', j, 1.32, z + 0.347, 0.167, 0.056, 0.021);
    const wall = x + s * (width / 2 - 0.117);
    b.box('petrol', wall, 0.138, mid, 0.057, 0.276, depth - 0.326);
    b.box('brass', wall, 2.77, mid, 0.053, 0.08, depth - 0.324);
    for (let i = -1; i <= 1; i++) {
      b.box('steel', wall, 2.144, mid + i * 2.519, 0.09, 1.065, 0.233, 0.044);
      b.box('amber', wall - s * 0.051, 2.144, mid + i * 2.519, 0.04, 0.822, 0.111);
    }
    b.box('steel', x + s * width * 0.247, 4.18, mid, 3.42, 0.12, 1.18);
    b.box('white', x + s * width * 0.247, 4.1, mid, 3.24, 0.054, 1);
  }
  // The head rail and recessed footplate track the true walking opening.
  b.box('steel', x, 0.009, z, opening, 0.012, 0.59);
  b.box('brass', x, 0.019, z + 0.191, opening, 0.009, 0.05);
  b.box('brass', x, 0.019, z - 0.191, opening, 0.009, 0.05);
  b.box('ivory', x, 3.52, z, width, 1.44, 0.32);
  b.box(trim, x, 4.23, z, width, 0.35, 0.53);
  b.box('amber', x, 4.224, z + 0.274, width - 0.16, 0.062, 0.025);
  b.box('brass', x, 3.431, z + 0.2, 5.86, 0.939, 0.21, 0.095);
  b.box('petrol', x, 3.431, z + 0.302, 5.74, 0.841, 0.069, 0.032);
  b.text(title, x, 3.431, z + 0.343, 5.09, 0.57);
  b.box('amber', x, 2.807, z, opening - 0.08, 0.041, 0.218);
  for (const s of sides) {
    const u = x + s * (width / 2 - 0.34);
    b.box('petrol', u, 2.185, z, 0.678, 4.37, 0.535, 0.061);
    b.box('brass', u, 2.18, z + 0.272, 0.057, 4.36, 0.021);
    b.box('steel', u, 0.32, z, 0.696, 0.64, 0.553);
    if (id === 'infirmary') {
      b.box('petrol', u - s * 1.52, 3.446, z + 0.18, 0.946, 0.965, 0.126, 0.055);
      b.box('cyan', u - s * 1.52, 3.446, z + 0.249, 0.212, 0.705, 0.03);
      b.box('cyan', u - s * 1.52, 3.446, z + 0.25, 0.705, 0.212, 0.03);
    }
  }
}

function crate(b: RimeBuilder, x: number, y: number, z: number, w: number, h: number, d: number) {
  b.box('petrol', x, y, z, w - 0.088, h - 0.065, d - 0.066);
  for (const s of sides) {
    b.box('orange', x + s * w * 0.343, y, z, 0.135, h, d);
    b.box('steel', x, y + s * (h / 2 - 0.072), z, w, 0.134, d + 0.01);
    b.box('ivory', x, y, z + s * (d / 2 - 0.022), 0.333, 0.192, 0.042);
    b.box('black', x, y + 0.016, z + s * (d / 2 + 0.005), 0.241, 0.057, 0.024);
  }
}
function furnish(
  b: RimeBuilder,
  { item, x, z, width: w, depth: d, rearFacing }: (typeof roomFixtures)[number],
) {
  switch (item) {
    case 'rack':
      for (const s of sides)
        for (const t of sides) b.box('steel', x + s * 2.03, 1.77, z + t * 0.91, 0.15, 3.54, 0.14);
      for (let j = 0; j < 3; j++) {
        const y = 0.142 + j * 1.12;
        b.box('orange', x, y, z, w, 0.146, d);
        for (let i = -1; i <= 1; i++) crate(b, x + 1.26 * i, y + 0.527, z, 1.18, 0.846, 1.588);
      }
      break;
    case 'cargo':
      b.box('steel', x, 0.076, z, w, 0.152, d);
      for (const s of sides)
        for (const y of [0.624, 1.507]) crate(b, x + s * 0.699, y, z, 1.343, 0.85, d - 0.03);
      break;
    case 'turbine':
      b.box('steel', x, 0.269, z, w, 0.538, d, 0.076);
      for (const s of sides) {
        b.box('orange', x + s * 0.92, 0.741, z, 0.388, 0.573, 1.313, 0.078);
        b.box('amber', x + s * 0.914, 0.316, z + 0.894, 0.425, 0.092, 0.03);
      }
      b.line('petrol', [x, 1.33, z - 0.86], [x, 1.33, z + 0.726], 0.85, 24);
      for (const r of [-0.61, 0.3, 0.654])
        b.line('brass', [x, 1.33, z + r], [x, 1.33, z + r + 0.109], 0.87, 24);
      for (let i = 0; i < 14; i++) {
        const a = (i * Math.PI) / 7;
        b.line(
          'steel',
          [x, 1.33, z + 0.8],
          [x + Math.cos(a) * 0.783, 1.33 + Math.sin(a) * 0.783, z + 0.79],
          0.063,
        );
      }
      b.line('orange', [x, 1.33, z + 0.72], [x, 1.33, z + 0.887], 0.245, 14);
      break;
    case 'bunk':
      b.box('petrol', x, 1.21, z - 0.52, w, 2.42, 0.115);
      for (const s of sides) b.box('ivory', x + s * 1.324, 1.21, z, 0.181, 2.42, d, 0.077);
      for (const y of [0.186, 1.313]) {
        b.box('steel', x, y, z, w, 0.178, d);
        b.box('snow', x, y + 0.178, z, 2.419, 0.202, 1.066, 0.089);
        b.box('ivory', x - 0.889, y + 0.344, z, 0.546, 0.214, 0.859, 0.088);
        b.box('quilt', x + 0.408, y + 0.227, z, 1.46, 0.216, 1.11, 0.066);
        b.box('amber', x - 0.924, y + 0.803, z - 0.426, 0.425, 0.089, 0.056);
      }
      break;
    case 'exam':
      b.box('steel', x, 0.396, z, 1.463, 0.792, 0.708, 0.07);
      b.box('ivory', x, 0.811, z, w, 0.281, d, 0.079);
      b.box(0x418485, x, 0.969, z, 2.385, 0.198, 0.904, 0.078);
      b.box('snow', x - 0.785, 1.102, z, 0.613, 0.213, 0.793, 0.089);
      b.rod('brass', x + 0.132, 1.191, z - 0.482, 0.045, 0.737, 8);
      b.box('petrol', x + 0.132, 1.378, z - 0.445, 0.657, 0.396, 0.13, 0.04);
      for (let i = 0; i < 8; i++)
        b.box(
          'cyan',
          x - 0.128 + i * 0.073,
          1.38,
          z - 0.376,
          0.034,
          i === 4 ? 0.242 : 0.088,
          0.016,
        );
      break;
    case 'cabinet':
      b.box('petrol', x, 1.19, z, w, 2.38, d, 0.066);
      for (let i = -1; i <= 1; i++) {
        const u = x + i * 0.841;
        b.box('ivory', u, 1.214, z + 0.362, 0.801, 2.179, 0.122, 0.056);
        b.box('brass', u + 0.263, 1.143, z + 0.45, 0.077, 0.326, 0.065);
        for (let j = 0; j < 3; j++)
          b.box('steel', u, 1.839 + j * 0.081, z + 0.432, 0.446, 0.034, 0.028);
      }
      break;
    case 'settee': {
      const direction = rearFacing ? -1 : 1;
      b.box(teak, x, 0.203, z, w, 0.406, d, 0.079);
      b.box('brass', x, 0.263, z + direction * 0.52, w - 0.053, 0.053, 0.025);
      for (let i = -1; i <= 1; i++) {
        b.box('orange', x + i * 1.013, 0.475, z + direction * 0.089, 0.994, 0.221, 0.817, 0.083);
        b.box('quilt', x + i * 1.013, 0.738, z - direction * 0.321, 0.995, 0.582, 0.34, 0.112);
      }
      for (const s of sides) b.box(teak, x + s * 1.54, 0.466, z, 0.128, 0.471, d, 0.056);
      break;
    }
    case 'plant':
      b.rod('ivory', x, 0.366, z, 0.328, 0.732, 12, 0.471);
      b.ring('brass', x, 0.727, z, 0.442, 0.033, 14);
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4,
          r = i * 0.026;
        b.line(
          i % 2 ? 0x4a734e : 0x295a49,
          [x, 0.681, z],
          [x + r * Math.cos(a), 1.81 - r * 1.74, z + r * Math.sin(a)],
          0.074,
          5,
        );
      }
      break;
    case 'scope':
      b.rod('petrol', x, 0.118, z, 0.439, 0.236, 16, 0.298);
      b.rod('brass', x, 0.725, z, 0.121, 1.187, 12);
      b.ball('steel', x, 1.297, z, 0.272, 0.256, 0.256);
      for (const s of sides) {
        const u = x + s * 0.163;
        b.line('orange', [u, 1.468, z - 0.368], [u, 1.536, z + 0.347], 0.158, 12);
        b.line('rubber', [u, 1.54, z + 0.347], [u, 1.55, z + 0.439], 0.119, 12);
        b.line('cyan', [u, 1.45, z - 0.385], [u, 1.46, z - 0.365], 0.111, 12);
      }
      break;
    case 'desk':
    case 'bench':
    case 'table':
      b.box('petrol', x, 0.447, z, w - 0.21, 0.894, d - 0.08, 0.081);
      b.box('brass', x, 0.824, z, w - 0.13, 0.051, d);
      b.box('ivory', x, 0.946, z, w, 0.142, d, 0.06);
      for (const s of sides)
        for (let i = 0; i < 3; i++)
          b.box(
            'steel',
            x + s * w * 0.265,
            0.246 + 0.22 * i,
            z + d / 2 - 0.029,
            w * 0.374,
            0.04,
            0.067,
          );
      if (item === 'table') {
        for (let i = -3; i <= 3; i++) {
          b.rod('steel', x + i * 0.331, 1.054, z, 0.15, 0.075, 10);
          b.rod(i % 2 ? 'cyan' : 'snow', x + i * 0.331, 1.24, z, 0.121, 0.4, 8);
        }
      } else if (item === 'bench') {
        b.box('steel', x, 1.6, z - 0.421, w, 1.197, 0.115);
        b.box('amber', x, 2.175, z - 0.268, w - 0.167, 0.05, 0.22);
        for (let i = -5; i <= 5; i++) {
          b.rod('brass', x + i * 0.268, 1.66, z - 0.317, 0.037, 0.521, 7);
          b.rod(i % 2 ? 'orange' : 'rubber', x + i * 0.268, 1.455, z - 0.317, 0.061, 0.274, 7);
        }
        crate(b, x - 0.889, 1.211, z + 0.083, 0.859, 0.367, 0.527);
      } else {
        b.box('petrol', x, 1.293, z - 0.216, 1.564, 0.529, 0.172, 0.07);
        for (let i = -6; i <= 6; i++)
          b.box('cyan', x + i * 0.104, 1.298, z - 0.124, 0.062, 0.177 + 0.128 * Math.cos(i), 0.027);
        b.box('steel', x, 1.032, z + 0.21, 1.112, 0.045, 0.329);
      }
  }
}

function supplyYard(b: RimeBuilder) {
  b.box('steel', 100, -0.153, -76, 20, 0.296, 36);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 9; j++) {
      const x = 92 + i * 4,
        z = -60 - j * 4;
      b.box((i + j) % 2 ? 0x37434d : 0x394550, x, -0.002, z, 3.98, 0.01, 3.98);
    }
  for (const s of sides) {
    b.box('orange', 100, 0.012, -74 + s * 2.22, 19.74, 0.01, 0.116);
    for (let i = 0; i < 9; i++)
      b.box('ivory', 92 + i * 2, 0.011, -74 + s * 1.987, 0.856, 0.01, 0.087);
  }
  // Separate pedestrian traffic from the rovers without blocking the view.
  for (let i = 0; i < 13; i++) {
    const z = -94 + i * 3;
    b.box('petrol', 109.992, 0.593, z, 0.166, 1.186, 0.166);
    b.box('orange', 109.992, 0.76, z, 0.174, 0.512, 0.174);
    b.box('amber', 109.992, 1.177, z, 0.143, 0.075, 0.143);
  }
  for (const y of [0.515, 1.064]) b.line('brass', [109.994, y, -94], [109.994, y, -58], 0.061);
  b.box('steel', 109.989, 0.111, -76, 0.18, 0.222, 36);
  for (const [x, z, title] of [
    [99.2, -92.31, 'DRIVE SERVICE'],
    [101.1, -68.37, 'FREIGHT  /  04'],
  ] as const) {
    const turn = z === -68.37 ? Math.PI : 0;
    b.box('steel', x, 3.955, z, 6.17, 0.933, 0.163, 0.068);
    b.box('brass', x, 3.956, z, 5.99, 0.819, 0.179);
    b.box('petrol', x, 3.957, z, 5.91, 0.735, 0.202);
    b.text(title, x, 3.956, z + 0.113 * Math.cos(turn), 5.24, 0.526, turn);
    for (const s of sides) {
      b.box('orange', x + s * 1.476, 2.117, z, 0.153, 4.234, 0.153);
      b.box('amber', x + s * 2.8, 3.956, z, 0.067, 0.4, 0.21);
    }
  }
}
export function rimeRooms(b: RimeBuilder) {
  if (b.far) return;
  for (const bay of rooms) {
    if (import.meta.env.DEV) b.source(`rimeRooms/Room shell#${bay.id}`);
    room(b, bay);
  }
  b.box('ivory', 81, 2.12, (roomFront + roomBack) / 2, 0.2, 4.24, roomFront - roomBack);
  for (const item of roomFixtures) {
    if (import.meta.env.DEV) b.source(`rimeRooms/${item.item}#${item.x},${item.z}`);
    furnish(b, item);
  }
  if (import.meta.env.DEV) b.source('rimeRooms/Antenna service notes');
  const { x, z, width, height, depth } = antennaNotesStand;
  crate(b, x, height / 2, z, width, height, depth);
  b.box('ivory', x, height + 0.014, z, 0.29, 0.028, 0.36, 0.006);
  for (const dz of [-0.08, 0, 0.08]) b.box('petrol', x, height + 0.03, z + dz, 0.21, 0.004, 0.012);
  if (import.meta.env.DEV) b.source('rimeRooms/Supply yard');
  supplyYard(b);
}
