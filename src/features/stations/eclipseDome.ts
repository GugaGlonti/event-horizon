import { eclipseDeck, listeningDome, structuralPod } from '@/engine/stations/eclipse';
import { domeFittings } from '@/engine/stations/eclipseInterior';
import { folio, Joinery, lamp, plant, seat, shelf, sofa } from './eclipseFurniture';
import {
  amber,
  brass,
  bronze,
  dark,
  type EclipseBatch,
  gold,
  hot,
  iron,
  ivory,
  rust,
  shell,
  turn,
} from './eclipseParts';

const { x, radius, panes, passage, plotter } = listeningDome;
const sides = [-1, 1];
const mouth = radius * Math.cos(Math.PI / panes);

function neck(j: Joinery) {
  j.kit.source('Listening dome', 'pressure neck');
  const end = -structuralPod.end - x;
  const mid = (end + mouth) / 2,
    length = end - mouth;
  j.box('#836754', mid, -0.09, 0, length, 0.18, passage * 2);
  j.box(ivory, mid, 6.52, 0, length, 0.16, passage * 2);
  for (const d of sides) {
    j.box(ivory, mid, 3.2, d * (passage + 0.07), length, 6.48, 0.15);
    j.box(brass, mid, 0.86, d * (passage - 0.1), length, 0.16, 0.16);
    j.top(gold, mid, 0.018, d * (passage - 0.55), length, 0.076, j.light);
  }
  for (let i = 0; i <= 5; i++) {
    const u = mouth + (i * length) / 5;
    j.box(bronze, u, 6.25, 0, 0.32, 0.45, passage * 2);
    j.light.box(hot, ...j.at(u, 6, 0), 0.17, 0.076, 4.6);
    for (const d of sides) {
      j.box(brass, u, 3, d * (passage - 0.1), 0.32, 6.1, 0.24);
      j.light.box(amber, ...j.at(u, 2.4, d * (passage - 0.23)), 0.1, 2.15, 0.05);
    }
  }
  // A rolled pressure ring surrounds the open, level threshold. Its lower
  // half is recessed into the deck and never crosses the walking surface.
  for (const x of [mouth - 0.27, end + 0.21]) {
    for (let i = 0; i < 20; i++) {
      const a = ((i - 10) * Math.PI) / 20,
        b = ((i - 9) * Math.PI) / 20;
      const p = (angle: number, r: number, d: number) =>
        j.at(x + d, 2.52 + r * Math.cos(angle), r * Math.sin(angle));
      for (const [r, s, depth, c] of [
        [3.52, 3.69, 0.27, brass],
        [3.69, 3.85, 0.2, bronze],
        [3.85, 3.97, 0.16, gold],
      ] as const) {
        j.m.face(c, p(a, r, depth), p(b, r, depth), p(b, s, depth), p(a, s, depth));
        j.m.face(c, p(a, r, -depth), p(b, r, -depth), p(b, s, -depth), p(a, s, -depth));
      }
      j.m.face(iron, p(a, 3.52, -0.27), p(b, 3.52, -0.27), p(b, 3.52, 0.27), p(a, 3.52, 0.27));
      const edge = (angle: number) => j.at(x, 6.45, 3.92 * Math.sin(angle));
      j.m.face(dark, p(a, 3.93, 0), p(b, 3.93, 0), edge(b), edge(a));
    }
    for (const s of sides) j.box(brass, x, 1.26, s * 3.67, 0.54, 2.52, 0.31);
  }
  j.box(iron, mouth, 7.18, 0, 0.48, 1.52, 8);
  for (const d of sides) j.box(bronze, mouth, 3.24, d * 3.89, 0.46, 6.52, 0.52);
}
function cupola(j: Joinery) {
  j.kit.source('Listening dome', 'ribbed liner');
  const point = (a: number, r: number, h: number) => j.at(Math.cos(a) * r, h, Math.sin(a) * r);
  const liner = [
    [radius, 7.9],
    [23, 9.12],
    [19, 10.63],
    [13, 11.86],
    [7, 12.58],
    [0, 12.8],
  ] as const;
  for (let i = 0; i < panes * 2; i++) {
    const a = (turn * i) / (2 * panes),
      b = (turn * (i + 1)) / (2 * panes);
    const p = point;
    // The deck terminates in a flat chord across the neck opening.
    const entry = i === 0 || i === 2 * panes - 1;
    j.m.face(
      '#907966',
      j.at(0, 0, 0),
      p(a, i === 0 ? mouth : radius, 0),
      p(b, i === 2 * panes - 1 ? mouth : radius, 0),
    );
    if (!entry) {
      j.m.face(
        bronze,
        p(a, radius, 0),
        p(b, radius, 0),
        p(b, radius - 0.16, 0.38),
        p(a, radius - 0.16, 0.38),
      );
      j.light.face(
        amber,
        p(a, radius - 0.17, 0.34),
        p(b, radius - 0.17, 0.34),
        p(b, radius - 0.18, 0.4),
        p(a, radius - 0.18, 0.4),
      );
    }
    j.m.face(
      brass,
      p(a, radius, 7.9),
      p(b, radius, 7.9),
      p(b, radius - 0.19, 7.59),
      p(a, radius - 0.19, 7.59),
    );
    for (let l = 1; l < liner.length; l++) {
      const low = liner[l - 1],
        high = liner[l];
      if (!low || !high) continue;
      const [r, h] = low,
        [s, t] = high;
      j.m.face(ivory, p(a, r, h), p(b, r, h), p(b, s, t), p(a, s, t));
      if (i % 2 === 1) {
        for (const d of sides)
          j.m.face(
            d > 0 ? brass : bronze,
            p(a, r, h - 0.36),
            p(a + d * 0.012, r, h),
            p(a + d * 0.012, s, t),
            p(a, s, t - 0.36),
          );
      }
    }
  }
  j.drum(bronze, 0, 0, 11.47, 12.83, 2.83, 2.45, 32);
  j.drum(brass, 0, 0, 11.24, 11.56, 2.93, 2.93, 32);
  j.drum(hot, 0, 0, 11.13, 11.25, 2.59, 2.59, 32, j.light);
}

function receiver(j: Joinery) {
  j.kit.source('Listening dome', 'receiver');
  for (let i = -2; i <= 2; i++) {
    const u = j.offset(0, 8.5, -i * 0.267).offset(0, -9.6);
    u.box(iron, 0, 0.54, 0, 2.58, 1.07, 1.15);
    u.box(ivory, 0, 1.12, 0.27, 2.71, 0.16, 1.87);
    u.box(ivory, 0, 1.79, -0.36, 2.81, 1.18, 0.85);
    u.front(bronze, 0, 1.8, 0.08, 2.32, 1);
    for (const d of sides) {
      u.front(gold, d * 1.22, 1.8, 0.082, 0.046, 0.98);
      u.front(dark, d, 0.53, 0.59, 0.44, 0.74);
      for (let l = 0; l < 5; l++) u.front(iron, d, 0.29 + l * 0.1, 0.6, 0.36, 0.049);
    }
    if (i === 2) {
      for (let l = 0; l < 3; l++) {
        const cable = (t: number) =>
          u.at(
            -0.88 + l * 0.62 + 0.41 * t,
            1.27 - 0.95 * Math.sin(Math.PI * t),
            1.23 + 0.24 * Math.sin(Math.PI * t),
          );
        for (let n = 0; n < 8; n++)
          u.m.beam(l === 1 ? rust : bronze, cable(n / 8), cable((n + 1) / 8), 0.047);
        for (const dx of [0, 0.41])
          u.box(brass, -0.88 + l * 0.62 + dx, 1.24, 1.13, 0.1, 0.11, 0.28);
      }
    }
    if (Math.abs(i) < 2) {
      u.front('#482009', 0, 1.8, 0.1, 2.16, 0.87, u.light);
      for (let l = 0; l < 60; l++) {
        const t = l / 59;
        const y = (s: number) =>
          1.78 +
          (i
            ? 0.25 * Math.sin(16 * s)
            : (0.54 * Math.sin(s * 115) ** 8) / (1 + Math.abs(s - 0.5) * 12) - 0.11);
        const p = (s: number, h: number) => u.at(1.95 * (s - 0.5), y(s) + h, 0.11);
        u.light.face(amber, p(t, 0), p(t, 0.033), p(t + 1 / 59, 0.033), p(t + 1 / 59, 0));
      }
    } else {
      for (let l = 0; l < 8; l++)
        for (const y of [1.53, 1.91]) {
          u.front(dark, l * 0.27 - 0.94, y, 0.1, 0.19, 0.21);
          u.front(l % 3 ? amber : rust, l * 0.27 - 0.94, y + 0.11, 0.11, 0.095, 0.05, u.light);
        }
    }
    for (let l = 0; l < 7; l++)
      u.top(l % 3 ? dark : rust, l * 0.22 + 0.055, 1.21, 0.48, 0.14, 0.22);
    if (Math.abs(i) === 1) {
      seat(u.offset(0, 2.06, Math.PI));
      // Over-ear cans resting on each side of the tuning bank.
      for (let l = 0; l < 10; l++) {
        const at = (n: number, r: number) =>
          u.at(-0.49 + r * Math.cos(n * 0.314), 1.26, 0.79 - r * Math.sin(n * 0.314));
        u.m.face(dark, at(l, 0.42), at(l, 0.34), at(l + 1, 0.34), at(l + 1, 0.42));
      }
      for (const d of sides) u.drum(dark, -0.49 + d * 0.35, 0.79, 1.21, 1.38, 0.156);
    }
  }
}
function binocular(j: Joinery) {
  j.drum(brass, 0, 0, 0, 0.16, 0.78, 0.67);
  j.drum(iron, 0, 0, 0.16, 1.79, 0.24, 0.14);
  j.box(brass, 0, 1.75, 0, 0.96, 0.22, 0.26);
  for (const d of sides) {
    const axis = (z: number) => j.at(0.35 * d, 1.79 - z * 0.23, z);
    shell(j.m, brass, axis(-0.74), axis(0.54), 0.32, 0.21, 12, true);
    shell(j.m, dark, axis(0.52), axis(0.69), 0.17, 0.2, 10, true);
    shell(j.m, '#286077', axis(-0.75), axis(-0.77), 0.25, 0.25, 10, true);
  }
}
export function listeningRoom(k: EclipseBatch) {
  const j = new Joinery(k, x, -eclipseDeck.roomZ);
  neck(j);
  cupola(j);
  k.source('Listening dome', 'signal plotter');
  j.drum(brass, 0, 0, 0, 0.15, plotter, plotter, 40);
  j.drum(iron, 0, 0, 0.15, 1.04, plotter - 0.17, plotter - 0.17, 40);
  j.drum(brass, 0, 0, 1.04, 1.22, plotter, plotter, 40);
  j.drum('#26545b', 0, 0, 1.22, 1.238, plotter - 0.27, plotter - 0.27, 40);
  for (let i = 0; i < 20; i++) {
    const u = j.offset(0, 0, (turn * i) / 20);
    u.box(bronze, 0, 0.6, plotter - 0.15, 0.14, 0.89, 0.15);
    for (const y of [0.26, 0.92]) u.front(gold, 0, y, plotter - 0.06, 0.055, 0.055);
    const v = j.offset(0, 0, (turn * (i + 0.5)) / 20);
    if (i % 2) {
      v.front(dark, 0, 0.59, plotter - 0.17, 0.79, 0.59);
      for (let n = 0; n < 6; n++) v.front(brass, 0, 0.38 + n * 0.084, plotter - 0.16, 0.73, 0.034);
    } else {
      const p = (r: number) => v.at(0, 0.6, r);
      shell(v.m, brass, p(plotter - 0.22), p(plotter - 0.098), 0.237, 0.225, 10, true);
      shell(v.m, bronze, p(plotter - 0.098), p(plotter - 0.083), 0.163, 0.162, 10, true);
    }
    v.top(gold, 0, 1.228, plotter - 0.15, 0.048, 0.134);
  }
  for (const f of domeFittings) {
    const u = j.offset(f.x - x, f.z);
    k.source('Listening dome', f.kind);
    switch (f.kind) {
      case 'windowSeat':
        sofa(u.offset(0, 0, Math.PI));
        break;
      case 'viewer':
        binocular(u.offset(0, 0, 1.29));
        break;
      case 'receiver':
        receiver(u);
        break;
      case 'lamp':
        lamp(u, 0, f.height);
        break;
      case 'plant':
        plant(u, 0, f.width);
        break;
      case 'tapes':
        shelf(u.offset(0, 0, -Math.PI / 2), f.depth, f.height);
        break;
      case 'readingTable':
        u.drum(brass, 0, 0, 0, 0.12, 0.59, 0.47);
        u.drum(bronze, 0, 0, 0.12, 0.94, 0.13);
        u.drum('#b87844', 0, 0, 0.94, 1.04, 1.05, 1.05, 18);
        folio(u.offset(-0.14, 0.1, 0.22), 1.04);
        u.drum(ivory, 0.57, -0.17, 1.04, 1.38, 0.16);
        u.drum(bronze, 0.57, -0.17, 1.38, 1.39, 0.125);
    }
  }
}
