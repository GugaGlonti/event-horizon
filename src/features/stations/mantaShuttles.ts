import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Point, PortBatch } from './terminalGeometry';

const ivory = '#ffebcf',
  brass = '#bd8048',
  bronze = '#71452c',
  ink = '#29212a',
  graphite = '#493d3a',
  champagne = '#e6b679',
  pearl = '#ffeac1',
  ice = '#9cf4ff';

// In metres. The narrower midsection leaves the bridge clear up to the lock.
export function shuttleSpec(local: boolean) {
  const width = local ? 13 : 16,
    length = local ? 32 : 40;
  return {
    width,
    length,
    beam: width * 0.414,
    lock: width * 0.32,
    paint: local ? '#a45629' : '#22585b',
    trim: local ? '#e59242' : '#62aaa3',
    drive: local ? [-2.25, 2.25] : [-3.72, 0, 3.72],
    radius: local ? 1.67 : 1.46,
  };
}

// A rolled section with straight landings between quarter circles. Reuse
// the same section for the pressure shell, apertures and docking seals.
function profile(m: PortBatch, project: (u: number, v: number, t: number) => Point, steps = 6) {
  let last: Point[] = [];
  return (t: number, w: number, h: number, r: number, paint: string, batch = m) => {
    const rim: Point[] = [];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j <= steps; j++) {
        const a = ((i + j / steps) * Math.PI) / 2;
        rim.push(
          project(
            (i === 0 || i === 3 ? w - r : r - w) + r * Math.cos(a),
            (i < 2 ? h - r : r - h) + r * Math.sin(a),
            t,
          ),
        );
      }
    }
    for (const [i, p] of last.entries()) {
      const k = (i + 1) % last.length,
        q = last[k],
        a = rim[k],
        b = rim[i];
      if (q && a && b) batch.face(paint, p, q, a, w === 0 ? undefined : b);
    }
    last = rim;
  };
}

function sidePanel(m: PortBatch, s: number, x: number, y: number, z: number) {
  return profile(m, (u, v, t) => [s * (x + t), y + v, z + u], 5);
}

// The bridge sweeps back from a flat cluster of braking ports. Successive
// waterlines form the pearl bumper, curved windscreen and overhanging roof.
function bridge(m: PortBatch, l: PortBatch, local: boolean) {
  const { length, beam, paint } = shuttleSpec(local);
  const nose = -length / 2 + 0.18;
  const end = -length * 0.298;
  const line = (i: number, y: number, w: number, setback: number): Point => {
    const a = (Math.max(0, Math.min(1, (i - 1) / 14)) * Math.PI) / 2;
    const rx = w * 0.58,
      rz = local ? 3.14 : 4.22;
    const z = nose + setback;
    return [
      i === 0 ? 0 : w - rx + rx * Math.sin(a),
      y,
      i === 16 ? end : z + (1 - Math.cos(a)) * rz,
    ];
  };
  const top = local ? 4.16 : 3.98;
  for (const s of [-1, 1]) {
    let last: Point[] = [];
    function course(y: number, w: number, d: number, c: string, batch = m) {
      const path = Array.from({ length: 17 }, (_, i) => {
        const p = line(i, y, beam * w, d);
        p[0] *= s;
        return p;
      });
      for (let i = 0; i < 16; i++) {
        const a = last[i],
          b = last[i + 1],
          e = path[i],
          f = path[i + 1];
        if (a && b && e && f) batch.face(c, a, b, f, e);
      }
      last = path;
    }
    course(-3.85, 0, 1.96, graphite);
    course(-3.84, 0.64, 1.85, graphite);
    course(-3.7, 0.78, 1.38, paint);
    course(-3.39, 0.9, 0.91, paint);
    course(-3.23, 0.944, 0.76, brass);
    course(-3.06, 0.975, 0.63, bronze);
    course(-2.87, 0.998, 0.49, ivory);
    course(-2.32, 1.035, 0.2, ivory);
    course(-1.65, 1.05, 0.05, ivory);
    course(-0.71, 1.065, 0, ivory);
    course(-0.52, 1.07, 0, brass);
    course(-0.36, 1.065, 0.024, ink);
    course(-0.265, 1.065, 0.032, pearl, l);
    course(-0.08, 1.059, 0.063, ink);
    const rise = local ? 2.91 : 2.61;
    const pane = (u: number) =>
      [
        1.055 - 0.089 * u - 0.033 * u * u,
        0.081 + (local ? 0.69 : 1.12) * u * u + 0.26 * u,
      ] as const;
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      course(u * rise, ...pane(u), i === 0 ? '#281f25' : i === 7 ? '#32292c' : '#23333e');
    }
    for (const i of [1, 8, 15]) {
      const mullion = (u: number): Point => {
        const [w, d] = pane(u);
        const p = line(i, u * rise, beam * w, d);
        p[0] *= s;
        return p;
      };
      for (let j = 0; j < 4; j++) m.beam(bronze, mullion(j / 4), mullion((j + 1) / 4), 0.072);
    }
    const swept = local ? 0.95 : 1.38;
    course(rise + 0.04, 0.951, swept, bronze);
    course(rise + 0.125, 0.962, swept - 0.03, champagne);
    course(rise + 0.25, 0.957, swept, ivory);
    course(rise + 0.56, 0.923, swept + 0.21, ivory);
    course(top - 0.28, 0.856, swept + 0.63, ivory);
    course(top - 0.065, 0.743, swept + 1.12, ivory);
    course(top, 0.594, swept + 1.48, ivory);
    // End the crown in a fan on the centreline.
    for (const [i, p] of last.entries()) {
      const q = last[i + 1];
      if (q) m.face(ivory, p, q, [0, top, end]);
    }
    // Recessed docking lamps in the lower bow. Keep the projector face
    // tangent to the broadest part of the bumper.
    const inset = sidePanel(m, s, beam * 1.049, -1.69, end - 2.32);
    inset(-0.08, 1.14, 0.36, 0.33, bronze);
    inset(0.064, 1.03, 0.31, 0.3, brass);
    inset(0.07, 0.91, 0.217, 0.21, ink);
    inset(0.072, 0.73, 0.106, 0.1, graphite);
    inset(0.073, 0, 0, 0, pearl, l);
    const x = s * beam * 0.405;
    const socket = profile(m, (u, v, t) => [x + u, v - 1.03, nose - t], 4);
    socket(-0.24, 1.11, 0.61, 0.54, ink);
    socket(0.041, 1.01, 0.52, 0.49, brass);
    socket(0.06, 0.91, 0.44, 0.42, bronze);
    socket(0.061, 0, 0, 0, ink);
    for (const d of [-1, 1]) {
      const port = profile(m, (u, v, t) => [x + d * 0.43 + u, v - 1.03, nose - t], 4);
      port(0.071, 0.35, 0.32, 0.29, bronze);
      port(0.113, 0.25, 0.23, 0.22, champagne);
      port(0.114, 0, 0, 0, ice, l);
    }
  }
}

function airlock(m: PortBatch, l: PortBatch, local: boolean) {
  const { lock, paint } = shuttleSpec(local);
  const waist = profile(m, (x, y, z) => [x, y, z]);
  waist(-4.3, lock - 0.28, 3.85, 1.79, graphite);
  waist(4.3, lock - 0.28, 3.85, 1.79, bronze);
  for (const s of [-1, 1]) {
    const seal = sidePanel(m, s, lock, 0, 0);
    seal(-0.54, 2.97, 3.19, 2.54, graphite);
    seal(-0.32, 2.88, 3.09, 2.48, ivory);
    seal(-0.18, 2.75, 2.96, 2.41, ivory);
    seal(-0.1, 2.6, 2.81, 2.24, champagne);
    seal(-0.085, 2.42, 2.65, 2.08, ink);
    seal(-0.072, 2.33, 2.56, 2, pearl, l);
    seal(-0.04, 2.16, 2.39, 1.83, bronze);
    seal(-0.035, 0, 0, 0, ink);
    const doors = sidePanel(m, s, lock, 0, 0);
    doors(-0.037, 1.57, 2.03, 0.82, graphite);
    doors(0.005, 1.47, 1.94, 0.76, brass);
    doors(0.009, 0, 0, 0, ivory);
    m.box(bronze, s * (lock + 0.02), 0, 0, 0.045, 3.88, 0.065);
    for (const d of [-1, 1]) {
      const window = sidePanel(m, s, lock, 0.58, d * 0.59);
      window(0.026, 0.394, 0.69, 0.37, ink);
      window(0.055, 0.327, 0.61, 0.32, paint);
      window(0.057, 0, 0, 0, '#ffd991', l);
      m.box(brass, s * (lock + 0.033), -0.8, d * 0.28, 0.08, 0.42, 0.094);
    }
  }
}

function cabin(m: PortBatch, l: PortBatch, local: boolean) {
  const { length, beam, lock, paint, trim } = shuttleSpec(local);
  airlock(m, l, local);
  for (const d of [-1, 1]) {
    const span = 0.31 * length;
    const jacket = profile(m, (x, y, z) => [x, y + 0.1, d * z], 9);
    jacket(3.018, lock - 0.46, 3.45, 1.63, ink);
    jacket(3.09, lock + 0.09, 3.91, 1.86, brass);
    jacket(3.18, beam - 0.52, 4.07, 1.81, ivory);
    jacket(3.38, beam - 0.16, 4.28, 1.86, ivory);
    jacket(3.72, beam, 4.39, 1.99, ivory);
    jacket(span - 0.68, beam, 4.39, 1.99, ivory);
    jacket(span - 0.56, beam, 4.39, 1.99, brass);
    jacket(span - 0.29, beam - 0.08, 4.32, 1.9, paint);
    jacket(span, beam - 0.36, 4.05, 1.75, bronze);
    jacket(span, 0, 0, 0, bronze);
    const z = (d * (span + 3.12)) / 2,
      half = (span - 4.47) / 2;
    for (const s of [-1, 1]) {
      // Bronze return around a continuous run of softly lit observation glass.
      const band = sidePanel(m, s, beam, -0.47, z);
      band(-0.09, half + 0.32, 1.39, 1.24, paint);
      band(0.086, half + 0.21, 1.25, 1.14, paint);
      band(0.144, half + 0.12, 1.12, 1.03, champagne);
      band(0.15, half, 1, 0.95, bronze);
      band(0.151, half - 0.16, 0.83, 0.8, ink);
      band(0.152, half - 0.2, 0.78, 0.75, '#ad6237', l);
      band(0.153, half - 0.25, 0.71, 0.67, '#ffc471', l);
      band(0.154, half - 0.32, 0.63, 0.61, '#ffe7aa', l);
      band(0.155, 0, 0, 0, '#ffb25d', l);
      const panes = local ? 4 : 6;
      for (let i = 1; i < panes; i++) {
        const at = z + (i / panes - 0.5) * (2 * half - 0.48);
        m.box(bronze, s * (beam + 0.165), -0.47, at, 0.073, 1.6, 0.074);
      }
      m.box(brass, s * (beam + 0.175), -0.92, z, 0.048, 0.066, 2 * half - 0.6);
      const sill = sidePanel(m, s, beam, -2.015, z);
      sill(0, half + 0.18, 0.089, 0.085, trim);
      sill(0.039, 0, 0, 0, trim);
      if (d > 0) {
        for (let i = 0; i < 5; i++) {
          const vent = sidePanel(m, s, beam, 1.59, 4.41 + i * 0.285);
          vent(0.016, 0.076, 0.342, 0.074, bronze);
          vent(0.019, 0, 0, 0, graphite);
        }
      }
      const x = s * beam * 0.412;
      m.box(bronze, x, 4.473, z, 1.39, 0.097, half * 1.72);
      for (let i = 0; i < 10; i++)
        m.box(champagne, x, 4.54, z + half * (i - 4.5) * 0.167, 1.16, 0.057, 0.086);
    }
  }
  m.drum(ink, 0, 0, 3.78, 4.04, 2.54, 2.35);
  m.drum(brass, 0, 0, 4.04, 4.25, 2.35, 2.26);
  m.drum(paint, 0, 0, 4.25, 4.37, 2.26, 2.05);
  m.drum(ivory, 0, 0, 4.37, 4.49, 1.88, 1.62);
}

function drives(m: PortBatch, l: PortBatch, local: boolean) {
  const { length, width, beam, drive, radius, paint } = shuttleSpec(local);
  const tail = length * 0.5;
  const ring = profile(m, (x, y, z) => [x, y + 0.16, z], 10);
  ring(length * 0.294, beam - 0.28, 3.98, 2, ink);
  ring(length * 0.312, beam, 4.23, 2.1, bronze);
  ring(length * 0.329, width * 0.451, 4.53, 2.58, ivory);
  ring(length * 0.341, width * 0.465, 4.63, 2.84, brass);
  ring(length * 0.359, width * 0.469, 4.65, 2.88, paint);
  ring(tail - 2.11, width * 0.469, 4.65, 2.88, ivory);
  ring(tail - 1.6, width * 0.463, 4.57, 2.86, ivory);
  ring(tail - 1.15, width * 0.45, 4.39, 2.72, ivory);
  ring(tail - 0.88, width * 0.435, 4.18, 2.68, brass);
  ring(tail - 0.74, width * 0.42, 4, 2.6, ivory);
  ring(tail - 0.74, width * 0.405, 3.81, 2.56, bronze);
  ring(tail - 0.76, width * 0.396, 3.68, 2.52, pearl, l);
  ring(tail - 0.79, 0, 0, 0, ink);
  for (const s of [-1, 1]) {
    const x = width * 0.469;
    const mid = (tail - 2.11 + length * 0.359) / 2;
    for (let i = -2; i <= 2; i++) {
      const vent = sidePanel(m, s, x, 0.62, mid + i * 0.353);
      vent(-0.08, 0.136, 0.739, 0.135, bronze);
      vent(0.052, 0.109, 0.68, 0.108, brass);
      vent(0.053, 0, 0, 0, ink);
    }
    const nav = sidePanel(m, s, x, -1, mid);
    nav(-0.06, 1.32, 0.37, 0.36, paint);
    nav(0.095, 1.13, 0.24, 0.23, bronze);
    nav(0.096, 0.96, 0.134, 0.13, ink);
    nav(0.098, 0, 0, 0, s < 0 ? '#ff9335' : '#84efc9', l);
    const y = s * 2.52 + 0.17;
    m.box(graphite, 0, y, tail - 0.76, width * 0.51, 0.75, 0.19);
    for (let i = -6; i <= 6; i++)
      m.box(bronze, i * width * 0.037, y, tail - 0.64, width * 0.014, 0.63, 0.089);
    for (const d of [-1, 1]) l.box('#ffb655', d * width * 0.278, y, tail - 0.68, 0.18, 0.58, 0.12);
  }
  // The coils repeat the rolled hangar lip around a recessed, luminous core.
  for (const x of drive) {
    const coil = profile(m, (u, v, t) => [x + radius * u, radius * v, tail + t], 8);
    coil(-0.83, 1.22, 1.22, 0.91, ink);
    coil(-0.27, 1.18, 1.18, 0.92, bronze);
    coil(-0.16, 1.1, 1.1, 0.89, brass);
    coil(-0.14, 1.02, 1.02, 0.86, champagne);
    coil(-0.19, 0.97, 0.97, 0.8, bronze);
    coil(-0.38, 0.85, 0.85, 0.71, ink);
    coil(-0.43, 0.77, 0.77, 0.68, ice, l);
    coil(-0.53, 0.61, 0.61, 0.55, graphite);
    coil(-0.55, 0.48, 0.48, 0.47, '#57b7de', l);
    coil(-0.56, 0, 0, 0, ice, l);
  }
}

export function passengerParts(local: boolean) {
  const m = new PortBatch(),
    l = new PortBatch();
  const { width, length, beam, paint } = shuttleSpec(local);
  bridge(m, l, local);
  cabin(m, l, local);
  drives(m, l, local);
  for (const d of [-1, 1]) {
    const z = d * length * 0.307;
    for (const s of [-1, 1]) {
      const pod = sidePanel(m, s, beam, 0, z);
      pod(-0.86, 0.98, 2.64, 0.96, bronze);
      pod(0.18, 0.84, 2.32, 0.83, ivory);
      pod(0.61, 0.71, 2.12, 0.7, ivory);
      pod(0.76, 0.6, 1.93, 0.59, champagne);
      pod(0.78, 0, 0, 0, paint);
      for (const y of [-0.61, 0.61]) {
        const thruster = sidePanel(m, s, beam, y, z);
        thruster(0.765, 0.48, 0.48, 0.47, ink);
        thruster(0.94, 0.405, 0.405, 0.4, brass);
        thruster(0.96, 0.28, 0.28, 0.275, ink);
        thruster(0.88, 0.16, 0.16, 0.155, graphite);
        thruster(0.88, 0, 0, 0, ice, l);
      }
      m.drum(ink, s * 1.52, d * length * 0.235, -4.32, -3.3, 0.81, 1.05);
      m.drum(brass, s * 1.52, d * length * 0.235, -4.44, -4.3, 0.67, 0.81);
      m.drum(graphite, s * 1.52, d * length * 0.235, -4.54, -4.44, 0.55, 0.67);
    }
  }
  // Average the rolled skin in metres, before the fleet applies its nonuniform scale.
  const shell = m.build();
  const body = toCreasedNormals(shell, Math.PI / 5),
    lamps = l.build();
  shell.dispose();
  for (const g of [body, lamps]) g.scale(1 / width, 1 / 12, 1 / length);
  return { body, lamps };
}
