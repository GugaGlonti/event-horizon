import { MARINA } from '@/engine/planetary/cityPlan';
import { solarRing } from '@/engine/planetary/heliosStreet';
import type { Point } from '@/features/stations/terminalGeometry';
import type { UrbanKit } from './urbanKit';

const ivory = '#fff0ce',
  teal = '#145260',
  bronze = '#cd7941',
  sun = '#ffce69',
  smoke = '#273743';
const tau = 2 * Math.PI;
export function solarObservatory(k: UrbanKit, near: boolean) {
  k.source('urbanLandmark/Solar observatory#solar');
  const { m, light } = k;
  const n = near ? 48 : 32;
  const { height, radius, tube, tilt } = solarRing;
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  function torus(a: number, b: number): Point {
    const x = (radius + tube * Math.cos(b)) * Math.cos(a),
      y = tube * Math.sin(b);
    return [x * c - y * s, height + x * s + y * c, (radius + tube * Math.cos(b)) * Math.sin(a)];
  }
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      t = ((i + 1) * tau) / n;
    for (let j = 0; j < 8; j++) {
      const b = (tau * j) / 8,
        d = (tau * (j + 1)) / 8;
      (j === 4 ? light : m).face(
        j === 4 ? sun : j < 2 ? '#ffbf6a' : bronze,
        torus(a, b),
        torus(a, d),
        torus(t, d),
        torus(t, b),
      );
    }
  }
  m.drum(bronze, 0, 0, 518, 640, 12, 0.9, n);
  m.drum(ivory, 0, 0, 510, 574, 12.9, 9, n);
  m.drum(ivory, 0, 0, 0, 22, 120, 119, n);
  m.drum(teal, 0, 0, 22, 55, 108, 109, n);
  m.drum(ivory, 0, 0, 55, 62, 120, 118, n);
  light.drum(sun, 0, 0, 53, 55, 114, 114, n);
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n;
    m.yawBox(ivory, [114 * Math.sin(a), 37, 114 * Math.cos(a)], 5, 38, 7, a);
  }
  const layers = [
    [61, 109],
    [98, 77],
    [152, 55],
    [220, 39],
    [300, 31],
    [430, 19],
    [520, 12],
  ] as const;
  let low = layers[0] as readonly [number, number];
  for (const [y, r] of layers.slice(1)) {
    const [base, w] = low;
    m.drum('#ae8060', 0, 0, base, y, w * 0.85, r * 0.85, n);
    for (let i = 0; i < 16; i++) {
      const at = (u: number, h: number, d: number): Point => [d * Math.sin(u), h, d * Math.cos(u)];
      const a = (i * tau) / 16;
      for (const dir of [-1, 1]) {
        const l = dir < 0 ? -0.14 : 0,
          v = dir < 0 ? 0 : 0.14;
        m.face(
          dir < 0 ? '#ead9b9' : ivory,
          at(a + l, base, w * (l === 0 ? 1 : 0.82)),
          at(a + v, base, w * (v === 0 ? 1 : 0.82)),
          at(a + v, y, r * (v === 0 ? 1 : 0.82)),
          at(a + l, y, r * (l === 0 ? 1 : 0.82)),
        );
      }
    }
    low = [y, r];
  }
  for (const [x, y, r] of [
    [41, 230, 37],
    [61, 330, 39],
    [56, 414, 38],
  ] as const) {
    m.box(ivory, x * 0.5, y - 6, 0, x, 14, 22);
    m.beam(bronze, [12, y - 37, 0], [x, y - 11, 0], 7, 8);
    m.drum(bronze, x, 0, y - 18, y - 5, r * 0.31, r, n);
    m.drum(teal, x, 0, y - 5, y + 9, r, r * 0.94, n);
    light.drum('#41bbce', x, 0, y - 3, y + 5, r, r * 0.984, n);
    light.drum('#ffe8ac', x, 0, y + 6.6, y + 7.86, r * 0.963, r * 0.956, n);
    m.drum(ivory, x, 0, y - 17, y - 13, r * 0.39, r * 0.59, n);
    m.drum(ivory, x, 0, y + 9, y + 13, r, r * 0.91, n);
    light.drum(sun, x, 0, y - 6, y - 4, r + 0.3, r + 0.3, n);
    for (let j = 0; j < (near ? 24 : 12); j++) {
      const a = (j * tau) / (near ? 24 : 12);
      m.yawBox(bronze, [x + Math.sin(a) * r * 0.97, y + 1, Math.cos(a) * r * 0.97], 1.2, 15, 3, a);
    }
  }
}

export function marina(k: UrbanKit, cityRadius: number, near: boolean) {
  const { m, light } = k;
  for (let i = 0; i < 6; i++) {
    const a = MARINA.start + 0.08 + i * 0.18;
    const at = (distance: number, side: number, y: number): Point => [
      Math.cos(a) * distance - Math.sin(a) * side,
      y,
      Math.sin(a) * distance + Math.cos(a) * side,
    ];
    const edge = cityRadius * MARINA.outer;
    k.source(`urban/Marina promenade#${i}`);
    const plank = (
      r: number,
      d: number,
      y: number,
      w: number,
      h: number,
      l: number,
      paint: string,
    ) => m.yawBox(paint, at(edge + r, d, y), l, h, w, -a);
    plank(-48, 0, 0.7, 112, 1.3, 8, bronze);
    plank(-48, 0, 1.37, 112, 0.14, 8, ivory);
    for (const d of [-22, -59, -93]) {
      plank(d, 0, 0.87, 4, 1.29, 74, ivory);
      for (const sign of [-1, 1]) {
        const v = sign * 22;
        plank(d - 7, v, 1.18, 10, 2.1, 21, teal);
        plank(d - 7, v, 2.65, 10.6, 1.21, 22.2, ivory);
        plank(d - 7, v, 4.27, 5.1, 2.36, 9.23, smoke);
        plank(d - 7, v, 5.51, 5.5, 0.4, 10.13, ivory);
        m.beam(bronze, at(edge + d - 7, v, 4), at(edge + d - 7, v, 25), 0.28);
        const sail = at(edge + d - 7, v, 24.5),
          foot = at(edge + d - 7, v, 6.41),
          tip = at(edge + d - 7, v + 8, 6.46);
        m.face(ivory, sail, foot, tip);
        m.face(ivory, tip, foot, sail);
        if (near) light.yawBox(sun, at(edge + d - 7, v, 5.07), 9.38, 0.22, 5.3, -a);
      }
    }
  }
}
