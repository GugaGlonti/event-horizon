import { benchZ, rimePortals, snowCat } from '@/engine/planetary/rimeStreet';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import type { Point, PortBatch } from '@/features/stations/terminalGeometry';
import { rimeHeights } from './rimeHeights';
import { rimeStores } from './rimeStores';
import type { UrbanKit } from './urbanKit';

const ivory = '#e9d8bd',
  brass = '#bd7846',
  coal = '#21222b',
  steel = '#4d505d',
  orange = '#da5823',
  snow = '#dfecff';
const warm = '#ffae48',
  ice = '#4ffaff';
const sides = [-1, 1] as const;
const tau = Math.PI * 2;
function disc(b: PortBatch, paint: string, x: number, y: number, z: number, r: number, n = 20) {
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      c = (tau * (i + 1)) / n;
    b.face(
      paint,
      [x, y, z],
      [x + r * Math.cos(a), y + r * Math.sin(a), z],
      [x + r * Math.cos(c), y + r * Math.sin(c), z],
    );
  }
}
function gauge(k: UrbanKit, x: number, y: number, r: number, angle: number) {
  const { m, light } = k;
  const z = rimePortals[0] + 0.435;
  disc(m, coal, x, y, z, r * 1.14, 32);
  disc(m, brass, x, y, z + 0.004, r * 1.051, 32);
  disc(light, '#e7b575', x, y, z + 0.01, r * 0.96, 32);
  for (let i = -12; i <= 12; i++) {
    const a = i * 0.202,
      t = i % 3 ? 0.803 : 0.674;
    const at = (d: number): Point => [x + Math.sin(a) * r * d, y + Math.cos(a) * r * d, z + 0.017];
    m.beam(coal, at(t), at(0.91), r * 0.046, 0.004);
  }
  m.beam(
    coal,
    [x - r * 0.44 * Math.cos(angle), y - r * 0.44 * Math.sin(angle), z + 0.025],
    [x + r * 0.86 * Math.cos(angle), y + r * 0.86 * Math.sin(angle), z + 0.025],
    r * 0.069,
    0.013,
  );
  disc(m, coal, x, y, z + 0.033, r * 0.11);
  disc(m, brass, x, y, z + 0.037, r * 0.053);
}

function barometer(k: UrbanKit) {
  const { m, light } = k;
  k.source('urbanBespoke/Weather instruments#portal');
  const x = 3.393;
  m.box(brass, x, 2.127, rimePortals[0] + 0.37, 0.984, 1.34, 0.092);
  m.box(coal, x, 2.127, rimePortals[0] + 0.403, 0.916, 1.272, 0.052);
  gauge(k, x, 2.34, 0.331, 0.73);
  for (const s of sides) {
    gauge(k, x + s * 0.205, 1.733, 0.145, s * 0.53);
    for (const y of [1.54, 2.708]) disc(m, brass, x + s * 0.407, y, rimePortals[0] + 0.455, 0.023);
  }
  m.box(brass, x, 1.094, rimePortals[0] + 0.374, 0.948, 0.665, 0.103);
  m.box(coal, x, 1.094, rimePortals[0] + 0.436, 0.903, 0.606, 0.051);
  k.sign('RIME', x, 1.22, rimePortals[0] + 0.468, 0.57, 0.142);
  k.sign('SURVEY', x, 0.988, rimePortals[0] + 0.468, 0.747, 0.135);
  for (const dx of [0.52, 0.594]) {
    m.drum(brass, x + dx, rimePortals[0] + 0.379, 0.11, 4.527, 0.036);
    for (const y of [0.57, 1.57, 2.57, 3.57])
      m.drum(coal, x + dx, rimePortals[0] + 0.379, y, y + 0.067, 0.052);
  }
  m.box(coal, x, 3.196, rimePortals[0] + 0.388, 0.22, 0.36, 0.19);
  m.drum(coal, x, rimePortals[0] + 0.513, 2.982, 3.426, 0.182, 0.182);
  light.drum('#ffda71', x, rimePortals[0] + 0.513, 3.028, 3.374, 0.188, 0.188);
  for (const y of [3.046, 3.32, 3.379])
    m.drum(brass, x, rimePortals[0] + 0.513, y, y + 0.021, 0.197, 0.197);
  for (const s of sides)
    m.box(brass, x + s * 0.114, 3.211, rimePortals[0] + 0.665, 0.017, 0.412, 0.016);
}

function arcade(k: UrbanKit, near: boolean) {
  const { m, light } = k;
  k.source('urban/Heat main#pipe');
  for (const [a, d] of [
    [-2.55, 9.3],
    [-21.08, -2.55],
  ] as const) {
    const z = (a + d) / 2,
      len = d - a;
    const lip = a < -4 ? -1.457 : 0.255;
    const width = lip + 4.275;
    m.box('#a04626', lip - width * 0.5, 4.635, z, width, 0.357, len);
    m.box(snow, lip - width * 0.5, 4.891, z, width + 0.051, 0.204, len + 0.05);
    m.box(steel, lip - 0.096, 4.498, z, 0.217, 0.254, len);
    light.box(warm, lip - 0.46, 4.439, z, 0.13, 0.06, len - 0.18);
    if (!near) continue;
    for (let j = 0; j < 2; j++) {
      const x = -3.51 + j * 0.362;
      const r = j === 0 ? 0.139 : 0.084;
      for (let i = 0; i < 10; i++) {
        const pt = (q: number, v: number): Point => [
          x + r * Math.cos(0.1 * tau * q),
          3.857 + r * Math.sin(0.1 * tau * q),
          v,
        ];
        m.face(i === 1 ? '#e9b873' : brass, pt(i, a), pt(i + 1, a), pt(i + 1, d), pt(i, d));
      }
      for (let t = a + 0.42; t < d; t += 1.36) m.box(coal, x, 3.857, t, 0.288, 0.301, 0.104);
    }
    for (let t = a + 0.36; t < d; t += 0.652) {
      m.box('#763420', lip - width * 0.5, 4.451, t, width - 0.283, 0.026, 0.025);
      const h = 0.077 + 0.302 * Math.abs(Math.sin(t * 18.6));
      m.drum('#c0d8ec', lip - 0.03, t, 4.354 - h, 4.354, 0.005, 0.056, 5);
    }
  }
  for (const [i, z] of rimePortals.entries()) {
    k.source(`urban/Insulated arch#${i}`);
    const full = i === 0;
    m.box(ivory, full ? 0 : -2.642, 4.552, z, full ? 8.21 : 2.687, 0.424, 0.56);
    for (const s of sides) {
      if (!full && s > 0) continue;
      const x = s * 3.411;
      const wide = full && s > 0;
      m.box(ivory, x, 1.841, z, wide ? 1.202 : 0.61, 3.72, 0.628);
      m.box('#ad9988', x, 0.364, z, wide ? 1.306 : 0.688, 0.761, 0.725);
      m.box(snow, x, 0.755, z, wide ? 1.322 : 0.702, 0.063, 0.732);
      const inner = wide ? 2.81 : 3.106;
      const radius = wide ? 0.816 : 1.518;
      const pt = (j: number, r: number, depth: number): Point => [
        s * (inner - radius + r * Math.cos((Math.PI * j) / 20)),
        4.354 - radius + r * Math.sin((Math.PI * j) / 20),
        z + depth,
      ];
      for (let q = 0; q < 10; q++) {
        const outer = radius + 0.43;
        for (const t of sides)
          m.face(
            q === 5 ? '#bcaa94' : ivory,
            pt(q, radius, 0.317 * t),
            pt(q + 1, radius, 0.317 * t),
            pt(q + 1, outer, 0.317 * t),
            pt(q, outer, 0.317 * t),
          );
        for (const r of [radius, outer])
          m.face(
            r === radius ? ivory : brass,
            pt(q, r, -0.317),
            pt(q + 1, r, -0.317),
            pt(q + 1, r, 0.317),
            pt(q, r, 0.317),
          );
      }
      if (!near || wide) continue;
      m.beam(coal, pt(3, radius - 0.026, 0), pt(7, radius - 0.026, 0), 0.141, 0.272);
      light.beam('#ffda73', pt(3.43, radius - 0.091, 0), pt(6.57, radius - 0.091, 0), 0.096, 0.228);
      for (const y of [0.84, 2.76]) m.box(brass, x, y, z, 0.638, 0.029, 0.658);
    }
  }
  if (near) barometer(k);
  k.source('urban/Brass pendant row#cloister');
  for (const z of [-3.88, -7.93, -11.99, -16.03, -19.2]) {
    const x = -2.51;
    m.drum(brass, x, z, 3.136, 4.5, 0.04, 0.04, 8);
    m.drum(coal, x, z, 2.964, 3.245, 0.294, 0.092, 10);
    light.drum('#ffcf7e', x, z, 2.701, 3.008, 0.204, 0.248, 12);
    m.drum(brass, x, z, 2.654, 2.71, 0.221, 0.208, 10);
    if (near) for (const d of sides) m.box(steel, x + d * 0.197, 2.819, z, 0.038, 0.291, 0.053);
  }
}

function heatedBench(k: UrbanKit, near: boolean) {
  const { m, light } = k;
  k.source('urban/Heated bench#bakery-seat');
  m.box(coal, -3.28, 0.219, benchZ, 0.635, 0.408, 2.622);
  light.box(warm, -2.942, 0.238, benchZ, 0.049, 0.204, 2.027);
  m.box('#bf4c29', -3.589, 0.748, benchZ, 0.128, 0.593, 2.67);
  for (let i = 0; i < 5; i++) {
    m.box(i % 2 ? '#b84724' : '#913819', -3.562 + i * 0.149, 0.493, benchZ, 0.143, 0.11, 2.583);
    if (near) m.box('#c15329', -3.513, 0.573 + i * 0.104, benchZ, 0.061, 0.092, 2.619);
  }
  if (near) {
    for (let i = -10; i <= 10; i++)
      m.box(coal, -2.909, 0.228, benchZ + i * 0.099, 0.018, 0.212, 0.013);
    m.box(snow, -3.555, 1.052, benchZ, 0.159, 0.05, 2.578);
  }
  for (const z of [benchZ - 1.361, benchZ + 1.361]) {
    m.box('#a59b8c', -3.283, 0.304, z, 0.808, 0.622, 0.139);
    m.box(ivory, -3.343, 0.65, z, 0.633, 0.124, 0.147);
    m.box(steel, -3.596, 0.727, z, 0.162, 0.641, 0.148);
  }
}

function crawler(k: UrbanKit, near: boolean) {
  k.source('urbanBespoke/Tracked utility crawler#T4');
  const { m, light, glass } = k;
  const { x, z, yaw } = snowCat,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  const at = (u: number, y: number, v: number): Point => [x + c * u + s * v, y, z - s * u + c * v];
  const part = (
    paint: string,
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    d: number,
    b = m,
  ) => b.yawBox(paint, at(u, y, v), w, h, d, yaw);
  part(steel, 0, 0.617, 0, 1.68, 0.514, 3.867);
  part(orange, 0, 1.01, 0, 2.19, 0.535, 3.859);
  part(orange, 0, 1.673, -0.394, 2.059, 0.911, 2.952);
  part(coal, 0, 1.762, -0.358, 2.09, 0.683, 2.824);
  part(orange, 0, 2.114, -0.372, 2.196, 0.148, 2.954);
  part(snow, 0, 2.212, -0.372, 2.106, 0.094, 2.806);
  part(brass, 0, 0.868, 1.963, 2.37, 0.157, 0.18);
  part(coal, 0, 1.112, 1.935, 1.23, 0.287, 0.05);
  for (const t of sides) {
    part(coal, t * 0.866, 0.426, -0.015, 0.681, 0.816, 4.068);
    part('#1e2c39', t * 0.485, 1.734, 1.093, 0.909, 0.554, 0.056);
    part('#89bcce', t * 0.485, 1.734, 1.126, 0.87, 0.504, 0.026, glass);
    part(orange, t * 0.843, 1.119, 1.973, 0.367, 0.313, 0.081);
    part('#ffeaac', t * 0.843, 1.14, 2.027, 0.239, 0.138, 0.052, light);
    part(orange, t * 1.103, 0.976, -0.028, 0.304, 0.144, 3.909);
    if (!near) continue;
    part(steel, t * 0.485, 1.581, 1.147, 0.598, 0.023, 0.031);
    part(snow, t * 0.485, 1.433, 1.133, 0.875, 0.046, 0.081);
    for (const v of [-1.699, -0.729, 0.238, 1.03])
      part(orange, t * 1.04, 1.78, v, 0.083, 0.684, 0.085);
    part('#7991a7', t * 1.051, 1.78, -0.302, 0.041, 0.593, 2.548, glass);
    part(snow, t * 1.157, 1.069, -0.143, 0.164, 0.054, 3.55);
    part(steel, t * 1.062, 1.294, 0.129, 0.054, 0.072, 0.227);
    for (let j = -2; j <= 2; j++) {
      const v = j * 0.734;
      const pt = (q: number, r: number, u: number) =>
        at(t * u, 0.426 + r * Math.cos((q * tau) / 12), v + r * Math.sin((q * tau) / 12));
      for (let q = 0; q < 12; q++) {
        m.face('#625e58', pt(q, 0.321, 1.215), pt(q + 1, 0.321, 1.215), at(t * 1.215, 0.426, v));
        m.face(brass, pt(q, 0.155, 1.22), pt(q + 1, 0.155, 1.22), at(t * 1.22, 0.426, v));
      }
    }
    for (let i = -10; i <= 10; i++)
      for (const y of [0.081, 0.788]) part(steel, t * 0.899, y, i * 0.191, 0.658, 0.063, 0.072);
  }
  if (near) {
    part(coal, 0, 2.277, -0.331, 1.07, 0.086, 0.297);
    part(warm, 0, 2.381, -0.331, 0.827, 0.119, 0.185, light);
    for (let i = -3; i <= 3; i++) part(steel, i * 0.153, 1.119, 1.973, 0.042, 0.244, 0.034);
  }
}

function snowRidge(k: UrbanKit, x: number, a: number, d: number, w: number, near: boolean) {
  const n = Math.ceil((d - a) / (near ? 0.234 : 0.858));
  const pt = (i: number, j: number): Point => {
    const z = a + ((d - a) * i) / n;
    const h = 0.397 + 0.128 * Math.cos(i * 0.523) + 0.098 * Math.cos(i * 1.433 + j * 2.83);
    return [
      x + w * (j * 0.25 - 0.5) + 0.063 * Math.sin(j + z * 2.41),
      h * (1 - (j - 2) ** 2 * 0.254) * Math.min(1, i * 0.48, (n - i) * 0.48),
      z,
    ];
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 4; j++)
      k.m.face(
        (i + j) % 3 === 0 ? '#cdddfe' : snow,
        pt(i, j),
        pt(i + 1, j),
        pt(i + 1, j + 1),
        pt(i, j + 1),
      );
}

function pavement(k: UrbanKit, near: boolean) {
  k.source('urban/Heated pavement#arcade');
  const { m, light } = k;
  m.box('#676774', -7, -0.216, -8, 6.4, 0.415, 11.46);
  m.box('#353947', 0, -0.214, -10, 7.6, 0.404, 40);
  m.box('#424652', 6.9, -0.203, -7.4, 6.2, 0.402, 32);
  if (near) {
    // All pavement trim lies flush with the support slab. Only the top faces are visible.
    const inset = (paint: string, x: number, y: number, z: number, w: number, d: number) => {
      const u = w / 2,
        v = d / 2;
      m.face(paint, [x - u, y, z - v], [x - u, y, z + v], [x + u, y, z + v], [x + u, y, z - v]);
    };
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 5; j++) {
        const x = j * 1.52 - 3.04,
          z = 9.375 - i * 1.25;
        inset((i + j) % 3 ? '#64616a' : '#686875', x, -0.0005, z, 1.507, 1.238);
        // Recesses with brass studs mark the removable heat plates.
        if (j > 0 && j < 4) {
          for (const t of sides) {
            const u = x + t * 0.684;
            inset('#343543', u, 0.0035, z - 0.551, 0.075, 0.075);
            inset('#ad9077', u, 0.0055, z - 0.551, 0.036, 0.036);
          }
          inset('#282c36', x, 0.0035, z + 0.619, 1.522, 0.017);
        }
        if (j === 0 && i % 2 === 0) {
          light.box('#ffb15e', -2.293, 0.007, z, 0.024, 0.013, 0.776);
          m.box(coal, -2.543, 0.003, z, 0.32, 0.012, 0.882);
          for (let v = -4; v <= 4; v++)
            m.box(steel, -2.543, 0.012, z + 0.09 * v, 0.281, 0.01, 0.021);
        }
      }
  }
  for (let i = -7; i < 24; i++) {
    const z = -i * 1.25;
    m.box(coal, 2.017, 0.002, z, 0.154, 0.012, 1.237);
    light.box(ice, 2.017, 0.011, z, 0.058, 0.009, 1.175);
  }
  k.source('urban/Ploughed snow#banks');
  snowRidge(k, 2.624, -10.65, 7.93, 1.01, near);
  snowRidge(k, 2.691, -25, -15.86, 0.951, near);
  snowRidge(k, -3.49, -2.62, benchZ - 1.31, 0.84, near);
  snowRidge(k, -3.49, benchZ + 1.322, 2.421, 0.851, near);
}

export function rimeDistrict(k: UrbanKit, city: UrbanKit, p: UrbanPlan, near: boolean) {
  pavement(k, near);
  rimeStores(k, near);
  arcade(k, near);
  heatedBench(k, near);
  crawler(k, near);
  rimeHeights(city, p, near);
}
