import type { Street } from './cityPlan';
import { gradeAt } from './earthworks';
import type { SettlementDefinition } from './environmentTypes';
import { surveyHeight } from './landSurvey';
import type { Foundation } from './urbanGrowth';

// Mechanical support dimensions, in the same tangent frame as the street layout.
// Accessories (foot, trim, brackets) stay within the renderer.
interface Pier {
  key: string;
  x: number;
  z: number;
  top: number;
  bottom: number;
  width: number;
  c: number;
  s: number;
  reach: number;
}
function ground(city: SettlementDefinition, x: number, z: number) {
  const h = surveyHeight(city, x, z);
  return gradeAt(city, x, z, h) ?? h;
}

export function foundationSupport(city: SettlementDefinition, f: Foundation) {
  const {
    id,
    center: [x, y, z],
    width: w,
    depth: d,
    bottom,
    yaw,
  } = f;
  const clearance = Math.max(0.36, y - bottom);
  const raised = clearance > 15;
  const slab = raised ? Math.min(8.5, Math.max(1.8, Math.min(w, d) * 0.164)) : clearance;
  const piers: Pier[] = [];
  if (raised) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const nx = Math.ceil(w / 80),
      nz = Math.ceil(d / 80);
    const width = Math.min((w / nx) * 0.25, (d / nz) * 0.25, Math.max(2.7, clearance * 0.058));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const u = w * ((i + 0.5) / nx - 0.5),
          v = d * ((j + 0.5) / nz - 0.5);
        const px = x + c * u + s * v,
          pz = z - s * u + c * v;
        const base = ground(city, px, pz) - 3,
          top = y - slab + 0.11;
        if (top - base < 9) continue;
        piers.push({
          key: `${id}/${i}-${j}`,
          x: px,
          z: pz,
          top,
          bottom: base,
          width,
          c: w >= d ? c : s,
          s: w >= d ? s : -c,
          reach: Math.max(w / nx, d / nz) * 0.34,
        });
      }
  }
  return { raised, slab, piers };
}

export function roadSupport(city: SettlementDefinition, road: Street, index: number) {
  const {
    center: [x, y, z],
    size: [l, h, w],
    grade = 0,
    orientation: [, sy, , cy],
  } = road;
  const c = 1 - 2 * sy * sy,
    s = 2 * sy * cy;
  const top = y + h * 0.5,
    clear = top - ground(city, x, z);
  const slab = Math.min(3.32, Math.max(0.63, clear * 0.11));
  const piers: Pier[] = [],
    fills: { key: string; x: number; y: number; z: number; length: number; rise: number }[] = [];
  const n = Math.ceil(l / 120);
  for (let j = 0; j < n; j++) {
    const u = l * ((j + 0.5) / n - 0.5),
      px = x + c * u,
      pz = z - s * u;
    const base = ground(city, px, pz),
      soffit = top + grade * u - slab;
    const rise = soffit - base;
    if (rise < 0.1) continue;
    if (rise < 9) {
      if (!road.bridge)
        fills.push({
          key: `${index}/${j}`,
          x: px,
          y: soffit - (rise + 1.5) * 0.5 + 0.05,
          z: pz,
          length: l / n,
          rise: rise + 1.5,
        });
    } else
      piers.push({
        key: `span/${index}/${j}`,
        x: px,
        z: pz,
        top: soffit + 0.1,
        bottom: base - 3,
        width: Math.min(w * 0.75, Math.max(3.52, rise * 0.058)),
        c,
        s,
        reach: (l / n) * 0.32,
      });
  }
  return { top, clear, slab, piers, fills };
}

// Classify the full carriageway, including the two ends of the run and both
// kerbs. The survey's preliminary bridge flag predates the final abutments.
export function exposedSpan(city: SettlementDefinition, road: Street) {
  const {
    center: [x, y, z],
    size: [l, h, w],
    grade = 0,
    orientation: [, sy, , cy],
  } = road;
  const c = 1 - 2 * sy * sy,
    s = 2 * sy * cy,
    steps = Math.ceil(l / 3);
  for (let i = 0; i <= steps; i++) {
    const u = l * (i / steps - 0.5);
    for (let side = -1; side <= 1; side++) {
      const v = (side * w) / 2;
      if (y + h * 0.5 + grade * u - ground(city, x + c * u + s * v, z - s * u + c * v) > 7)
        return true;
    }
  }
  return false;
}
