import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import {
  transitSize as size,
  type TransitLine,
  transitPose,
} from '@/engine/planetary/urbanTransit';
import { carDepth } from '@/engine/stations/kits/transit';
import type { Fabricator } from '@/features/structures/fabrication';
import { transitChassis } from '@/features/structures/kits/transit';
import {
  bronze,
  enamel,
  livery,
  rubber,
  type Site,
  sides,
  slate,
  snow,
  transitShop,
} from './urbanTransitParts';

const half = size.width / 2,
  gap = size.door / 2;
const turn = Math.PI / 2;

// The glass and enamel panels share the same swept sections, with a much
// shallower front on the tram than on the long aerodynamic skyrail nose.
function cab(b: Fabricator, site: Site, sign: number) {
  const { paint, trim, roof } = livery(site);
  const taxi = site === 'haven',
    tram = site === 'rime';
  const nose = taxi ? 1.26 : tram ? 0.428 : 1.938;
  const back = 4.865;
  const width = half - 0.045;
  const r = taxi ? 0.9 : tram ? 0.54 : 0.83;
  const reach = (y: number) => {
    const pitch = taxi ? 0.23 : tram ? 0.066 : 0.89;
    return nose - Math.max(0, y - 0.986) * pitch - Math.max(0, 0.27 - y) * 0.34;
  };
  const arc = (angle: number, y: number, offset: number) => {
    const q = Math.min(1, Math.abs(angle));
    const x = Math.sign(angle) * (width - r + r * Math.sin(q * turn));
    return [x, y, sign * (back + Math.cos(q * turn) * (reach(y) + offset))] as const;
  };
  const stations = [-1, -0.8, -0.6, -0.4, -0.23, -0.196, 0, 0.196, 0.23, 0.4, 0.6, 0.8, 1];
  function band(y0: number, y1: number, c: number, glass = false, offset = 0) {
    const vertices: number[] = [],
      uv: number[] = [];
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1] ?? 0,
        d = stations[i] ?? 0;
      const a0 = arc(a, y0, offset),
        a1 = arc(a, y1, offset),
        d0 = arc(d, y0, offset),
        d1 = arc(d, y1, offset);
      vertices.push(...a0, ...d0, ...a1, ...a1, ...d0, ...d1);
      uv.push(0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    b.add(geo, glass ? 'glass' : 'enamel', c, 0, 0, 0);
  }
  function lid(y: number, color: number) {
    const points: number[] = [],
      uv: number[] = [];
    for (let i = 1; i < stations.length; i++) {
      points.push(
        0,
        y,
        back * sign,
        ...arc(stations[i - 1] ?? 0, y, 0),
        ...arc(stations[i] ?? 0, y, 0),
      );
      uv.push(0, 0, 0, 0, 0, 0);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(points, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    b.add(g, 'steel', color, 0, 0, 0);
  }
  const bottom = taxi ? -1.72 : -0.21;
  if (taxi) {
    band(bottom, -0.341, 0x943516);
    band(-0.341, 0.05, rubber);
  } else band(bottom, 0.05, rubber);
  lid(bottom, rubber);
  band(0.05, 0.198, trim);
  band(0.198, 0.806, paint);
  band(0.806, 0.864, bronze);
  band(0.864, 1.015, taxi ? paint : enamel);
  band(1.015, 1.082, rubber);
  band(1.082, 2.496, 0, true);
  band(2.496, 2.589, trim);
  band(2.589, 3.073, roof);
  lid(3.073, roof);
  lid(0.047, slate);
  for (const u of [-0.23, 0, 0.23]) {
    const [x, y, z] = arc(u, 1.781, 0.017);
    const a = arc(u, 1.078, 0)[2],
      d = arc(u, 2.505, 0)[2];
    b.block(
      'steel',
      trim,
      x,
      y,
      z,
      0.11,
      Math.hypot(d - a, 1.427),
      0.129,
      0.032,
      Math.atan2(d - a, 1.427),
    );
  }
  // Instrument shelf closes the front of the passenger deck.
  b.block('steel', trim, 0, 0.484, sign * 4.876, 4.527, 0.962, 0.204);
  b.block('steel', bronze, 0, 0.967, sign * 4.876, 4.57, 0.087, 0.237, 0.039);
  const z = sign * (back + reach(0.53));
  for (const x of tram ? [0] : [-1.28, 1.28]) {
    const radius = tram ? 0.352 : taxi ? 0.137 : 0.195;
    b.rod('steel', trim, x, 0.53, z, radius, 0.243, turn);
    b.rod('steel', bronze, x, 0.53, z + sign * 0.122, radius * 0.861, 0.086, turn);
    b.rod('lamp', 0, x, 0.53, z + sign * 0.173, radius * 0.701, 0.043, turn);
  }
  if (taxi) {
    b.rod('steel', trim, 0, 0.53, z, 0.23, 0.085, turn);
    b.rod('steel', bronze, 0, 0.53, z + sign * 0.049, 0.168, 0.061, turn);
    b.block('steel', enamel, 0, 0.53, z + sign * 0.083, 1.42, 0.057, 0.062, 0.024);
  }
  if (tram) {
    b.block('steel', trim, 0, 2.837, sign * 5.31, 1.908, 0.424, 0.216, 0.087);
    for (let i = -3; i <= 3; i++)
      b.block('amber', 0, i * 0.22, 2.836, sign * 5.435, 0.189, 0.209, 0.061);
  }
}

function body(b: Fabricator, site: Site) {
  const { paint, roof, seat, trim } = livery(site);
  const taxi = site === 'haven';
  const belt = taxi ? paint : enamel;
  for (const side of sides) {
    cab(b, site, side);
    for (const s of sides) {
      const from = side === 1 ? gap : 0,
        len = 4.887 - from;
      const x = side * 2.246,
        z = s * (from + len / 2);
      b.block('enamel', paint, x, 0.482, z, 0.206, 0.754, len);
      b.block('steel', trim, x, 0.076, z, 0.221, 0.152, len);
      b.block('steel', bronze, x, 0.827, z, 0.225, 0.057, len);
      b.block('enamel', belt, x, 0.936, z, 0.219, 0.164, len);
      b.block('steel', trim, x, 1.041, z, 0.233, 0.061, len);
      b.block('glass', 0, x, 1.808, z, 0.031, 1.487, len);
      b.block('steel', trim, x, 2.542, z, 0.221, 0.112, len);
      b.block('enamel', roof, x, 2.794, z, 0.233, 0.419, len);
      const count = side === 1 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const u = s * (from + (len * (i + 0.05)) / count);
        b.block('enamel', trim, x, 1.792, u, 0.167, 1.493, 0.114, 0.037);
        b.block('steel', bronze, x + 0.087 * side, 1.779, u, 0.018, 1.38, 0.035);
      }
      b.block('enamel', roof, x, 1.736, s * 4.782, 0.251, 2.065, 0.219, 0.061);
      b.block('lamp', 0, x - side * 0.123, 2.593, z, 0.034, 0.048, len - 0.115);
    }
    b.block('steel', trim, side * 1.214, 2.855, 0, 0.363, 0.19, 9.277, 0.074);
    b.block('lamp', 0, side * 1.214, 2.751, 0, 0.226, 0.044, 9.022);
    b.block('steel', bronze, side * 1.913, 3.126, 0, 0.143, 0.099, 9.148, 0.044);
    if (taxi) {
      b.block('enamel', rubber, side * 2.136, -0.192, 0, 0.455, 0.293, 9.781, 0.115);
      b.block('enamel', 0x943516, side * 2.094, -0.533, 0, 0.447, 0.441, 9.739, 0.132);
      b.block('steel', bronze, side * 2.333, -0.135, 0, 0.081, 0.072, 9.721);
    }
  }
  if (taxi) {
    b.block('enamel', 0x943516, 0, -0.952, 0, 4.619, 1.52, 9.748, 0.197);
    for (const s of sides) {
      b.block('steel', rubber, s * 2.311, -1.288, 0, 0.097, 0.18, 9.646, 0.037);
      b.block('steel', bronze, s * 2.315, -0.934, 0, 0.095, 0.044, 9.68);
      for (let i = -1; i <= 1; i++)
        b.rod('steel', rubber, s * 2.29, -0.935, i * 3.864, 0.111, 0.96);
    }
  }
  b.block('enamel', roof, 0, 3.004, 0, 4.745, 0.314, 9.872, 0.135);
  b.block('enamel', trim, 0, 3.149, 0, 1.784, 0.127, 6.884, 0.056);
  for (let i = -9; i <= 9; i++)
    b.block('steel', site === 'rime' ? snow : slate, 0, 3.225, i * 0.343, 1.515, 0.059, 0.204);
  // A full-length banquette on the fixed side of the car. The east side has
  // no seating or posts within the sliding doorway.
  const x = -half + size.benchDepth * 0.5 + 0.062;
  b.block('steel', trim, x, 0.224, 0, 0.546, 0.448, size.benchLength, 0.059);
  for (let i = -3; i <= 3; i++) {
    b.block('matte', seat, x, 0.457, i, 0.585, 0.143, 0.973, 0.064);
    b.block('matte', seat, x - 0.199, 0.755, i, 0.131, 0.606, 0.971, 0.062, 0, 0.124);
  }
  for (const s of sides) {
    b.rod('steel', bronze, x + 0.186, 1.421, s * 3.426, 0.034, 2.841);
    b.block('enamel', belt, x, 0.512, s * 3.484, 0.574, 0.604, 0.102, 0.045);
    b.block('guide', 0, 2.295, 0.014, s * 0.811, 0.134, 0.023, 1.52);
  }
  b.block('lamp', 0, x + 0.281, 0.121, 0, 0.023, 0.043, 6.711);
}

// One tapered ribbon of wash, broken up into foam crests. The quay lies on
// the +X side, so only the port-side crest can spread into the open channel.
function sternWake() {
  const vertices: number[] = [];
  for (let i = 0; i < 38; i++) {
    const t = i / 38,
      z = 17 * t;
    for (const s of sides) {
      const x = s * (1.576 + t * (s === 1 ? 0.36 : 3.85)) + 0.092 * Math.sin(i * 1.615);
      const w = (0.329 - 0.245 * t) * (0.75 + 0.23 * Math.cos(i * 1.6));
      vertices.push(
        x,
        0,
        z,
        x + w,
        0.009,
        z,
        x + 0.137 * Math.cos(i),
        0.008,
        z + 0.361 + 0.169 * Math.cos(i * 1.713),
        x + w,
        0.009,
        z,
        x + 0.137 * Math.cos(i),
        0.008,
        z + 0.361 + 0.169 * Math.cos(i * 1.713),
        x + 0.082 + w,
        0.007,
        z + 0.437 + 0.111 * Math.sin(i),
      );
      for (let j = 1; j <= 6; j++) {
        const q = x * (0.557 + 0.348 * Math.cos(i + j * 3.2)) + 0.239 * Math.sin(1.35 * i + j);
        const v = z + 0.263 * Math.sin(6.171 * i + j * 1.13);
        const r = (0.125 - 0.064 * t) * (0.95 + 0.4 * Math.cos(4 * j + i));
        vertices.push(q, 0, v, q + r, 0.006, v - 0.047, q + r * 0.578, 0.008, v + r * 1.879);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  return new Mesh(
    g,
    new MeshBasicMaterial({
      color: 0xb8f7ed,
      transparent: true,
      opacity: 0.64,
      side: DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
    }),
  );
}

export function transitFleet(line: TransitLine) {
  const { builder: b, bake, finish } = transitShop(line.site);
  const root = new Group();
  root.name = 'lab:transit';
  const chassis = transitChassis(b);
  chassis.scale.z = size.depth / carDepth;
  if (!line.ramp) chassis.scale.y = 0.48;
  body(b, line.site);
  const car = bake(chassis, b.finish());
  root.add(car);
  const { paint, trim } = livery(line.site);
  const doors = sides.map((s) => {
    b.block('enamel', paint, 2.362, 0.536, 0, 0.066, 0.974, gap - 0.021, 0.032);
    b.block('glass', 0, 2.362, 1.8, 0, 0.033, 1.58, gap - 0.031);
    b.block('enamel', trim, 2.362, 2.739, 0, 0.073, 0.372, gap - 0.021, 0.029);
    for (const edge of sides) {
      b.block('steel', trim, 2.36, 1.353, edge * 0.76, 0.077, 2.697, 0.076);
      b.block('amber', 0, 2.316, 1.826, edge * 0.76, 0.017, 1.437, 0.032);
    }
    if (s === 1) b.block('steel', rubber, 2.356, 1.445, -gap / 2, 0.081, 2.886, 0.026);
    const door = bake(b.finish());
    door.position.z = (s * gap) / 2;
    car.add(door);
    return door;
  });
  for (const s of sides) {
    b.block('enamel', trim, 0, 0.515, s * 0.801, 0.097, 0.94, 1.59, 0.035);
    b.block('steel', bronze, 0, 1.029, s * 0.801, 0.114, 0.096, 1.591, 0.037);
    b.block('amber', 0, 0, 0.881, s * 0.801, 0.129, 0.054, 1.55);
    for (let i = -2; i <= 2; i++)
      b.block('steel', paint, 0.052, 0.485, s * 0.801 + i * 0.223, 0.031, 0.433, 0.088, 0, 0.47);
  }
  b.block('steel', bronze, 0, 0.532, 0, 0.122, 1.047, 0.042);
  const platformGate = bake(b.finish());
  const gates = [platformGate, platformGate.clone()];
  for (const [i, gate] of gates.entries()) {
    gate.position.set(line.x + half + 0.086, line.y, i === 0 ? line.a : line.b);
    root.add(gate);
  }
  finish();
  const wake = line.site === 'haven' ? sternWake() : null;
  if (wake) root.add(wake);
  const state = transitPose(line, 0);
  const previous = transitPose(line, 0);
  function step(time: number) {
    transitPose(line, time, state);
    car.position.set(state.x, state.y, state.z);
    for (let i = 0; i < gates.length; i++) {
      const gate = gates[i],
        door = doors[i];
      // Telescoping panels retract into the header. Their lower edges track
      // the authoritative shutter even during a partial opening.
      if (gate) {
        const lift = state.stop === i ? state.open : 0;
        gate.position.y = line.y + size.shutterRise * lift;
        gate.scale.y = 1 - 0.812 * lift;
      }
      if (door) {
        door.position.y = size.shutterRise * state.open;
        door.scale.y = 1 - door.position.y / 2.925;
      }
    }
    if (wake) {
      const velocity = (state.z - transitPose(line, time - 0.05, previous).z) * 20;
      const speed = Math.min(1, Math.abs(velocity) / 12);
      wake.visible = speed > 0.02;
      wake.position.set(state.x, -0.961, state.z - Math.sign(velocity) * 5.29);
      wake.scale.z = -Math.sign(velocity) * speed;
      wake.material.opacity = speed * (0.58 + 0.065 * Math.sin(time * 8));
    }
  }
  step(0);
  return { root, car, gates, doors, step };
}
