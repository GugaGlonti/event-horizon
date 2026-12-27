import { iceLabs, iceLinks } from '@/engine/planetary/rimeStreet';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import type { Point } from '@/features/stations/terminalGeometry';
import type { UrbanKit } from './urbanKit';

const steel = '#46536a',
  ice = '#dceaff',
  red = '#bf4928',
  stone = '#717687',
  warm = '#ffb251',
  slate = '#343648';
const tau = 2 * Math.PI;
function conservatory(k: UrbanKit, x: number, y: number, z: number, r: number, near: boolean) {
  // Each pane is inset inside its triangular frame. Stagger the horizontal
  // rings and share the polar vertex for an uninterrupted snow cap.
  const steps = near ? 12 : 9,
    levels = near ? 4 : 3;
  const pt = (i: number, j: number): Point => {
    const a = (tau * (j + 0.5 * (i % 2))) / steps,
      t = (Math.PI * 0.5 * i) / levels;
    return [
      x + r * Math.cos(t) * Math.cos(a),
      y + r * 0.811 * Math.sin(t),
      z + r * Math.cos(t) * Math.sin(a),
    ];
  };
  function pane(a: Point, b: Point, c: Point, color: string) {
    const f = 0.928;
    const inset = (p: Point): Point => [
      f * p[0] + ((1 - f) * (a[0] + b[0] + c[0])) / 3,
      f * p[1] + ((1 - f) * (a[1] + b[1] + c[1])) / 3,
      f * p[2] + ((1 - f) * (a[2] + b[2] + c[2])) / 3,
    ];
    const u = inset(a),
      v = inset(b),
      w = inset(c);
    k.light.face(color, u, v, w);
    k.m.face(steel, a, b, v, u);
    k.m.face(steel, b, c, w, v);
    k.m.face(steel, c, a, u, w);
  }
  for (let i = 0; i < levels; i++)
    for (let j = 0; j < steps; j++) {
      const j0 = i % 2 === 0 ? j : j + 1;
      pane(
        pt(i, j),
        pt(i + 1, j0),
        pt(i, j + 1),
        i === 0 ? warm : (j + i) % 2 ? '#85654f' : '#a98469',
      );
      if (i < levels - 1)
        pane(pt(i, j), pt(i + 1, j0 - 1), pt(i + 1, j0), i === 0 ? '#ed934b' : '#715647');
    }
  k.m.drum(ice, x, z, y + 0.776 * r, y + 0.831 * r, r * 0.18, r * 0.118, steps);
}

function terrace(
  k: UrbanKit,
  x: number,
  z: number,
  r: number,
  h: number,
  i: number,
  near: boolean,
) {
  const { m, light } = k;
  const dome = [1, 3, 5, 8, 10, 12, 16, 18].includes(i),
    boiler = [0, 7, 9, 14, 17].includes(i);
  k.source(
    'urban/' +
      (dome ? 'Research dome' : boiler ? 'Geothermal plant' : 'Hillside laboratory') +
      '#hill-' +
      i,
  );
  const n = near ? 14 : 10;
  // Irregular frost skirts hide the straight meeting of rock and engineered
  // foundation. Keep broad windblown patches below the 30 cm street surface.
  const skirt = (a: number, t: number): Point => {
    const f = (a * tau) / n;
    const radius =
      r *
      (t === 0
        ? 0.85
        : t === 1
          ? 1.207 + 0.084 * Math.sin(7 * f + i)
          : 1.88 + 0.261 * Math.sin(3 * f + i));
    return [
      x + radius * Math.cos(f),
      t === 0 ? h * 0.492 + 1.174 * Math.cos(4 * f + i) : t === 1 ? 0.147 : 0.136 + 0.002 * i,
      z + radius * Math.sin(f),
    ];
  };
  for (let a = 0; a < n; a++) {
    m.face(a % 2 ? '#f5f8ff' : ice, skirt(a, 0), skirt(a + 1, 0), skirt(a + 1, 1), skirt(a, 1));
    m.face(
      a % 2 ? '#d3e2f5' : '#deebfb',
      skirt(a, 1),
      skirt(a + 1, 1),
      skirt(a + 1, 2),
      skirt(a, 2),
    );
    const q = (tau * a) / n;
    m.yawBox(
      steel,
      [x + 0.808 * r * Math.sin(q), h + 4, z + 0.808 * r * Math.cos(q)],
      0.62,
      4.21,
      0.892,
      q,
    );
  }

  m.drum(stone, x, z, -0.62, h * 0.68, r, r * 0.936, n);
  m.drum(ice, x, z, h * 0.67, h + 0.4, r * 0.958, r * 0.874, n);
  m.drum(slate, x, z, h, h + 2.56, r * 0.849, r * 0.817, n);
  light.drum('#dc883d', x, z, h + 2.53, h + 5.73, r * 0.814, r * 0.805, n);
  m.drum(steel, x, z, h + 5.644, h + 6.92, r * 0.847, r * 0.849, n);
  m.drum(ice, x, z, h + 6.921, h + 7.82, r * 0.849, r * 0.793, n);
  if (near) {
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) * tau) / n;
      m.yawBox(
        steel,
        [x + 0.8 * r * Math.sin(a), h + 4, z + 0.8 * r * Math.cos(a)],
        0.882,
        4.611,
        1.411,
        a,
      );
    }
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6;
      m.yawBox(
        ice,
        [x + 0.95 * r * Math.sin(a), h * 0.232, z + 0.95 * r * Math.cos(a)],
        r * 0.339,
        h * 0.521,
        r * 0.085,
        a,
      );
    }
  }
  if (dome) {
    conservatory(k, x, h + 7.568, z, r * 0.723, near);
  } else if (boiler) {
    for (const s of [-1, 1]) {
      const at = x + s * r * 0.291;
      const top = h + 1.26 * r + (s === 1 ? 2 : 0);
      m.drum(slate, at, z, h + 7, top, r * 0.198, r * 0.124, n);
      m.drum(red, at, z, top - 5.06, top - 1.6, r * 0.149, r * 0.153, n);
      light.drum(warm, at, z, top - 1.59, top - 0.69, r * 0.16, r * 0.16, n);
      m.drum(steel, at, z, top - 0.67, top + 0.17, r * 0.176, r * 0.164, n);
      if (near)
        for (const d of [-1, 1]) {
          m.drum('#9c6650', at + d * 1.25, z + r * 0.181, h + 7.61, top - 6, 0.613, 0.613, 6);
          m.drum(ice, at + d * 1.25, z + r * 0.181, top - 6, top - 5.414, 0.724, 0.724, 6);
        }
    }
  } else {
    const w = r * 1.158;
    m.box(red, x, h + 11.23, z, w, 8.48, w * 0.844);
    m.box(ice, x, h + 15.523, z, w + 0.655, 0.844, w * 0.844 + 0.651);
    for (const s of [-1, 1]) {
      const pz = z + s * w * 0.429;
      light.box('#ffb15c', x, h + 12.235, pz, w * 0.861, 3.686, 0.334);
      if (near)
        for (let q = -3; q <= 3; q++)
          m.box(steel, x + q * w * 0.115, h + 12.171, pz, 0.411, 3.9, 0.867);
      m.box(steel, x, h + 15.034, pz, w, 0.412, 1.05);
    }
    m.drum(steel, x, z, h + 15.71, h + 17.81, 3.054, 3.054, 8);
  }
}

// A warm enclosed bridge crosses above each valley, clear of the street
// beneath it. The flight box and the visible tube share the same centre.
export function rimeHeights(k: UrbanKit, p: UrbanPlan, near: boolean) {
  const { m, light } = k;
  k.source('urban/Windblown snow#public-square');
  // The regional roads, tram platform and heated pedestrian slabs remain
  // above the shallow snow apron. A broken edge avoids a regular border.
  for (let i = -11; i < 11; i++) {
    const x = i * 35,
      d = 553 + 28 * Math.sin(i * 0.68);
    m.box(i % 2 ? '#cbdbee' : '#cedef1', x, 0.085, p.pad - 182, 35, 0.071, d);
  }
  for (const [i, [x, z, r, h]] of iceLabs.entries()) terrace(k, x, z + p.pad, r, h, i, near);
  for (const [i, j] of iceLinks) {
    const [u, v, , h] = iceLabs[i],
      [a, b, , t] = iceLabs[j];
    const y = Math.max(h, t) + 3.6;
    const d = Math.hypot(u - a, v - b),
      angle = Math.atan2(v - b, a - u);
    const cx = (u + a) / 2,
      cz = p.pad + (v + b) / 2;
    k.source(`urban/Heated bridge#link-${i}-${j}`);
    m.yawBox(steel, [cx, y - 1.992, cz], d, 1.476, 6.51, angle);
    light.yawBox('#df9049', [cx, y + 0.283, cz], d, 3.143, 5.966, angle);
    m.yawBox(steel, [cx, y + 1.81, cz], d, 0.608, 6.538, angle);
    m.yawBox(ice, [cx, y + 2.313, cz], d, 0.44, 6.484, angle);
    const steps = Math.ceil(d / (near ? 4.897 : 11.54));
    for (let l = 1; l < steps; l++) {
      const q = l / steps;
      m.yawBox(
        steel,
        [u + (a - u) * q, y + 0.19, p.pad + v + (b - v) * q],
        0.449,
        4.821,
        6.838,
        angle,
      );
    }
  }
}
