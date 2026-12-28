import {
  arrivals,
  eclipseDeck,
  eclipseFlangeX,
  eclipseRoom,
  eclipseShield,
  orreryEndX,
  structuralPod,
} from '@/engine/stations/eclipse';
import {
  amber,
  brass,
  bronze,
  type EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
  shell,
  turn,
} from './eclipseParts';
import {
  bayHalf,
  orreryBays,
  sideWindows,
  structuralBays,
  structuralInterior,
} from './eclipseWindows';
import type { Point } from './terminalGeometry';

const { mastX: X, mastZ: Z, roomZ } = eclipseDeck;
const Y = eclipseShield.y;
const floor = eclipseRoom[1];
const skin = '#cfbea4';

// Cut the access bays out of the pressure hull itself. The bridge and
// arrivals sleeves pass through these openings, including their collars.
function barrel(k: EclipseBatch, pod: boolean) {
  const { m } = k;
  const z = pod ? eclipseRoom[2] : Z;
  const at = (x: number): Point => [X + x, Y, z];
  const r = pod ? 8.15 : 14;
  const end = pod ? 19.7 : 43;
  const cap = pod ? orreryEndX(end, true) : eclipseFlangeX - X;
  k.source(pod ? 'Orrery pod' : 'Structural tube', 'hull');
  const ring = (a: number, b: number, r0: number, r1: number, c: string) =>
    shell(m, c, at(a), at(b), r0, r1, 40);
  const banks = pod ? orreryBays : structuralBays;
  const entrances = [...banks, ...arrivals.gates].sort((a, b) => a - b);
  const p = (x: number, a: number): Point => [X + x, Y + r * Math.cos(a), z + r * Math.sin(a)];
  for (let i = 0; i < 40; i++) {
    const a = (turn * i) / 40,
      b = (turn * (i + 1)) / 40;
    const h = Math.cos((a + b) / 2),
      s = Math.sin((a + b) / 2);
    const skinStrip = (start: number, finish: number) => {
      let left = start;
      // Split only the facets spanning the windows, keeping the curved
      // skin above and below each row continuous.
      if (h < 0 && h * r > -4) {
        for (const centre of !pod && s < 0 ? entrances : banks) {
          if (centre < start || centre > finish) continue;
          const half = arrivals.gates.some((g) => g === centre) ? arrivals.halfDoor : bayHalf;
          m.face(skin, p(left, a), p(left, b), p(centre - half, b), p(centre - half, a));
          left = centre + half;
        }
      }
      m.face(skin, p(left, a), p(left, b), p(finish, b), p(finish, a));
    };
    skinStrip(cap, -5);
    skinStrip(5, end);
    const passage = (pod ? s < 0 : s > 0) && r * h > -6.2 && r * h < 2.4;
    if (!passage) skinStrip(-5, 5);
  }
  for (const x of pod ? [-34, -22, -7, 7, 16] : [-40, -7, 7, 39]) {
    ring(x - 1, x + 1, r + 0.34, r + 0.34, bronze);
    ring(x - 1.3, x - 1, r, r + 0.34, iron);
    ring(x + 1, x + 1.3, r + 0.34, r, iron);
    ring(x - 0.53, x + 0.53, r + 0.42, r + 0.42, pod ? brass : iron);
    ring(x - 0.26, x - 0.11, r + 0.46, r + 0.46, gold);
  }
  sideWindows(k, pod, r);
  for (const d of [-1, 1]) {
    const pipe = (x: number): Point => [X + x, Y + r * 0.8, z + d * r * 0.62];
    shell(m, brass, pipe(cap), pipe(end), 0.31, 0.31, 10, pod);
    if (!pod) {
      // Terminate both surface runs at the shoulders of the two joints.
      for (const [x, sign] of [
        [cap, 1],
        [end, -1],
      ] as const) {
        shell(m, iron, pipe(x - sign * 0.12), pipe(x + sign * 1.08), 0.61, 0.61, 6, true);
        shell(m, gold, pipe(x + sign * 0.8), pipe(x + sign * 1.46), 0.64, 0.3, 6);
      }
    }
  }
  if (pod) {
    for (const aft of [false, true]) {
      const x = (u: number) => orreryEndX(u, aft);
      ring(x(17), x(20), r + 0.12, r + 0.12, brass);
      ring(x(19.9), x(19.92), 8.2, 6.1, iron);
      ring(x(20), x(20.12), r + 0.12, 7.17, bronze);
      ring(x(20.12), x(19.65), 7.17, 7.16, brass);
    }
  } else {
    shell(m, iron, at(end), at(end + 3), r, 10, 40, true);
    ring(end - 0.5, end + 0.5, r + 0.14, r + 0.14, brass);
  }
}

function bridge(k: EclipseBatch) {
  const { m, light, glass } = k;
  const at = (z: number): Point => [X, floor + 1.92, Z + z];
  k.source('Transfer bridge', 'gallery');
  const start = structuralPod.side,
    end = roomZ - 5.8;
  const length = end - start,
    mid = Z + (start + end) / 2;
  m.box('#463b34', X, floor - 0.09, mid, 5.6, 0.18, length);
  for (const d of [-1, 1]) {
    m.box(brass, X + d * 2.35, floor + 0.008, mid, 0.089, 0.016, length);
    m.box(iron, X + d * 2.68, floor + 0.26, mid, 0.18, 0.52, length);
    light.box(amber, X + d * 2.57, floor + 0.27, mid, 0.05, 0.083, length);
    m.box(bronze, X + d * 2.62, floor + 1.02, mid, 0.13, 0.12, length);
  }
  const point = (a: number, z: number, r = 3.65): Point => [
    X + r * Math.sin(a),
    floor + 1.92 + r * Math.cos(a),
    Z + z,
  ];
  for (let i = 0; i < 32; i++) {
    const a = (i * turn) / 32,
      b = ((i + 1) * turn) / 32;
    const window = Math.abs(Math.cos((a + b) / 2)) < 0.4;
    (window ? glass : m).face(
      window ? '#8fbdc8' : ivory,
      point(a, start),
      point(b, start),
      point(b, end),
      point(a, end),
    );
  }
  for (let i = 0; i < 8; i++) {
    const z = start + 0.3 + i * 4.6;
    shell(m, iron, at(z - 0.16), at(z + 0.16), 3.49, 3.49, 28);
    shell(m, brass, at(z - 0.18), at(z + 0.18), 3.76, 3.76, 28);
    for (const d of [-1, 1]) {
      m.box(bronze, X + d * 2.79, floor + 1.93, Z + z, 0.18, 4, 0.34);
      light.box(amber, X + d * 2.68, floor + 2.42, Z + z, 0.07, 1.37, 0.19);
    }
    light.box(hot, X, floor + 4.57, Z + z, 2.2, 0.09, 0.22);
  }
  for (const z of [13, roomZ - 8]) {
    shell(m, bronze, at(z - 1.65), at(z + 1.65), 5.65, 5.65, 32);
    for (const d of [-1, 1]) {
      shell(m, ivory, at(z + 1.65 * d), at(z + 1.66 * d), 5.65, 3.64, 32);
      shell(m, brass, at(z + 1.67 * d), at(z + 1.82 * d), 3.77, 3.77, 32);
    }
  }
}

export function eclipseTubes(k: EclipseBatch) {
  barrel(k, false);
  barrel(k, true);
  structuralInterior(k);
  bridge(k);
}
