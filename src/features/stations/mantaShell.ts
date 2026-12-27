import { Float32BufferAttribute } from 'three';
import { mantaSection, mantaSpan, mantaSurface } from '@/engine/stations/solara';
import { component, type Point, PortBatch } from './terminalGeometry';

const chalk = '#ffefdf',
  pearl = '#e2cebd',
  vermilion = '#d63614',
  bronze = '#905b38',
  iron = '#332b2a';

// A continuous arc coordinate follows the curved mullions rather than a
// world-space projection. This also keeps cabin lights fixed in their bays.
export class CabinLights extends PortBatch {
  private coords: number[] = [];
  glazing(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    left: number,
    right: number,
    base: number,
    top: number,
  ) {
    this.face('#ffaf50', a, b, c, d);
    this.coords.push(left, base, right, base, right, top, left, top);
  }
  finish() {
    const g = this.build();
    while (this.coords.length < g.getAttribute('position').count * 2) this.coords.push(0, 0);
    g.setAttribute('pane', new Float32BufferAttribute(this.coords, 2));
    return g;
  }
}

// Spanwise strips run front to back over the shoulders, with a second
// surface wrapping down under the main arcade. Split at the hangar cheek.
export function mantaWing(m: PortBatch, l: CabinLights, s: number) {
  if (import.meta.env.DEV) component(`solaraExterior/Manta wing#${s > 0 ? 'east' : 'west'}`, m, l);
  const step = 5;
  let arc = 0;
  for (let i = 0; i < mantaSpan; i += step) {
    const outer = i >= 100;
    const a = i * s,
      b = (i + step) * s;
    const x = Math.min(a, b),
      y = Math.max(a, b);
    const p = mantaSection(x),
      q = mantaSection(y);
    const distance = Math.hypot(step, p.lead - q.lead, p.rim - q.rim) / 6;
    const strip = (color: string, u: Point, v: Point, w: Point, z: Point) =>
      m.face(color, u, v, w, z);
    const profile = (x: number, t: number, top: boolean): Point => {
      const r = mantaSurface(x, t, !outer);
      return [x, top ? r.top : r.bottom, r.z];
    };
    const ts = [0, 0.006, 0.02, 0.05, 0.1, 0.16, 0.22, 0.33, 0.46, 0.59, 0.72, 0.84, 0.93, 0.98, 1];
    for (let k = 1; k < ts.length; k++) {
      const u = ts[k - 1] ?? 0,
        v = ts[k] ?? 1;
      strip(
        chalk,
        profile(x, u, true),
        profile(y, u, true),
        profile(y, v, true),
        profile(x, v, true),
      );
      strip(
        k < 8 ? pearl : '#927b68',
        profile(x, v, false),
        profile(y, v, false),
        profile(y, u, false),
        profile(x, u, false),
      );
      if (i === 100) {
        const f = (t: number): Point => [a, mantaSurface(a, t, true).bottom, mantaSurface(a, t).z];
        const e = (t: number) => profile(a, t, false);
        if (s > 0) strip(pearl, e(u), f(u), f(v), e(v));
        else strip(pearl, e(v), f(v), f(u), e(u));
      }
    }
    strip(
      bronze,
      profile(x, 1, true),
      profile(y, 1, true),
      profile(y, 1, false),
      profile(x, 1, false),
    );
    const at = (x: number, d: number, z: number, low = false): Point => {
      const r = mantaSection(x);
      return [x, (low ? r.sash : r.rim) + d * r.tip, r.lead + z * r.tip];
    };
    const band = (color: string, d: number, e: number, z: number, w: number, low = false) =>
      strip(color, at(x, d, z, low), at(y, d, z, low), at(y, e, w, low), at(x, e, w, low));
    band(chalk, -1, 0, 1.3, 0);
    band(vermilion, -3.3, -1, 1.6, 1.3);
    band(chalk, -6, -3.3, 1.3, 1.6);
    band(bronze, -7, -6, -0.6, 1.3);
    band(iron, -8, -7, -0.85, -0.6);
    if (outer) {
      const rows = i < 280 ? 3 : 2;
      if (i === 280) arc = Math.round(arc);
      l.glazing(
        at(x, 2, -0.85, true),
        at(y, 2, -0.85, true),
        at(y, -8, -0.85),
        at(x, -8, -0.85),
        arc + (s > 0 ? 0 : distance),
        arc + (s > 0 ? distance : 0),
        0,
        rows,
      );
      arc += distance;
      band(iron, 0.7, 2, 0.4, -0.85, true);
      band(bronze, 0, 0.7, 0.4, 0.4, true);
      strip(
        chalk,
        profile(x, 0, false),
        profile(y, 0, false),
        at(y, 0, 0.4, true),
        at(x, 0, 0.4, true),
      );
    } else {
      strip(iron, profile(x, 0, false), profile(y, 0, false), at(y, -8, -0.85), at(x, -8, -0.85));
    }
  }

  // Flush fairing and a recessed scoop on each wingtip.
  const fairing = (i: number, j: number): Point => {
    const f = i / 10,
      g = j / 8;
    const x = s * (375 + 28 * f);
    const roof = mantaSurface(x, 0.21 + 0.52 * g);
    return [
      x,
      roof.top + 0.1 + Math.sin(f * Math.PI) ** 0.64 * Math.sin(g * Math.PI) ** 0.7 * 4,
      roof.z,
    ];
  };
  for (let i = 0; i < 10; i++) {
    const a = s > 0 ? i : i + 1,
      b = s > 0 ? i + 1 : i;
    for (let j = 0; j < 8; j++) {
      m.face(
        j === 0 ? iron : j === 1 ? bronze : pearl,
        fairing(a, j),
        fairing(b, j),
        fairing(b, j + 1),
        fairing(a, j + 1),
      );
    }
  }

  // Twin eyebrow skylights follow the roof camber around the centre spine.
  const light = (k: number, t: number): Point => {
    const f = k / 24;
    const x = s * (6 + 118 * f);
    const h = mantaSurface(x, 0.004 + t * 0.175 * (4 * f * (1 - f)) ** 0.81);
    return [x, h.top + 0.32, h.z];
  };
  for (let k = 0; k < 24; k++) {
    const a = s > 0 ? k : k + 1,
      b = s > 0 ? k + 1 : k;
    for (let j = 0; j < 5; j++) {
      const u = (j / 5) ** 1.8,
        v = ((j + 1) / 5) ** 1.8;
      l.glazing(
        light(a, u),
        light(b, u),
        light(b, v),
        light(a, v),
        a,
        b,
        3 * u ** 0.65,
        3 * v ** 0.65,
      );
    }
    for (const t of [0, 1]) m.beam(bronze, light(a, t), light(b, t), 0.84);
  }
}
