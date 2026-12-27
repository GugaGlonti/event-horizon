import { type CityLayout, generateCityLayout } from './cityLayout';
import { inMarina, marinaDistance, streetEnd } from './cityPlan';
import type { SettlementDefinition } from './environmentTypes';
import { surveyHeight } from './landSurvey';
import { smooth } from './surfaceNoise';
import {
  havenBankDistance,
  havenGrade,
  havenShoulder,
  havenSurface,
  urbanWater,
} from './urbanWater';

interface Cut {
  x: number;
  z: number;
  y: number;
  c: number;
  s: number;
  w: number;
  d: number;
  shoulder: number;
  grade: number;
  priority: number;
  pier: boolean;
  verge?: number;
}
const size = 96;
const key = (x: number, z: number) => Math.floor(x / size) * 1024 + Math.floor(z / size);
function compile(city: SettlementDefinition, layout: CityLayout) {
  const grid = new Map<number, Cut[]>();
  // Widen the verge for deeper cuts and higher fills. Upland streets already
  // near grade only need a narrow transition to undisturbed ground.
  function shoulder(x: number, y: number, z: number, lot: boolean) {
    const ground = surveyHeight(city, x, z);
    if (city.id === 'pelagos-regional-2')
      return Math.min(42, 4 + Math.abs(havenGrade(city, x, z, ground) - y) * 1.1);
    // Keep room for the corners of a rotated building, even at grade.
    return Math.min(lot ? 22 : 18, (lot ? 12 : 7) + Math.abs(ground - y) * 2.5);
  }
  const add = (cut: Cut) => {
    const { x, z, c, s, w, d } = cut;
    const shoulder = Math.max(cut.shoulder, cut.verge ?? 0);
    const r = Math.abs(c) * w + Math.abs(s) * d + shoulder,
      t = Math.abs(s) * w + Math.abs(c) * d + shoulder;
    for (let a = Math.floor((x - r) / size); a <= Math.floor((x + r) / size); a++)
      for (let b = Math.floor((z - t) / size); b <= Math.floor((z + t) / size); b++) {
        const k = a * 1024 + b;
        const row = grid.get(k);
        if (row) row.push(cut);
        else grid.set(k, [cut]);
      }
  };
  // Engineered districts use a broad transition. Individual cores below
  // still set final doorway, footway and carriageway levels.
  for (const p of city.survey?.design.projects ?? []) {
    if (p.stage > (city.growth?.stage ?? 4) || p.treatment === 'channel') continue;
    add({
      x: p.x,
      z: p.z,
      w: p.width / 2,
      d: p.depth / 2,
      y: -0.12,
      c: 1,
      s: 0,
      grade: 0,
      priority: 2,
      pier: false,
      shoulder: p.shoulder,
    });
  }
  for (const {
    center: [x, y, z],
    width,
    depth,
    yaw,
    kind,
    id,
  } of layout.foundations ?? []) {
    const port = kind !== 'lot',
      ice = city.id === 'rime-regional-0',
      haven = city.id === 'pelagos-regional-2';
    const major = id.endsWith('civic-landmark/0') || id.includes('/spaceport-');
    const footpath = id.startsWith('walk/');
    const raised = port || major || !ice || y > -12;
    add({
      x,
      z,
      y: y - (major ? 0 : 0.12),
      w: width / 2 + 1,
      d: depth / 2 + 1,
      c: Math.cos(yaw),
      s: Math.sin(yaw),
      shoulder: footpath ? 5 : port ? (haven ? 68 : 40) : shoulder(x, y, z, true),
      grade: 0,
      priority: footpath ? 0 : port ? 3 : 2,
      pier: !raised,
    });
  }
  for (const {
    center: [x, y, z],
    size: [l, , w],
    orientation: [, s, , h],
    grade = 0,
  } of layout.roads) {
    const upper = city.id === 'rime-regional-0' && z > 40 && y > -12;
    // Widen the catch slope where a road descends below the original
    // terrain. Ice cuts meet the gentler slopes of the glacier over a
    // longer run. Keep free spans clear of artificial embankments.
    const depth = surveyHeight(city, x, z) - y;
    const verge =
      city.id === 'rime-regional-0'
        ? Math.min(80, 32 + 5 * Math.max(0, depth))
        : Math.min(136, 40 + 2.4 * Math.max(0, depth));
    add({
      x,
      y: y - 0.18,
      z,
      c: 1 - 2 * s * s,
      s: 2 * s * h,
      w: l / 2 + 3,
      d: w / 2 + (city.id === 'pelagos-regional-2' ? 2 : 5),
      shoulder: upper ? 34 : shoulder(x, y, z, false),
      grade,
      priority: 1,
      verge,
      pier: !upper && city.id === 'rime-regional-0',
    });
  }
  // Earth abutment where the regional transport ribbon meets the local viaduct.
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    if (a === Math.PI / 2 && city.kind !== 'capital') continue;
    const c = Math.cos(a),
      s = Math.sin(a),
      distance = streetEnd(city, a);
    const x = c * distance,
      z = s * distance;
    let best = 0.1,
      landing: number | undefined;
    for (const road of layout.roads) {
      const [, sy, , cy] = road.orientation,
        dx = x - road.center[0],
        dz = z - road.center[2];
      const u = dx * (1 - 2 * sy * sy) - dz * 2 * sy * cy;
      const miss = Math.abs(dz * (1 - 2 * sy * sy) + dx * 2 * sy * cy);
      if (Math.abs(u) <= road.size[0] / 2 + 0.01 && miss < best) {
        best = miss;
        landing = road.center[1] - 0.18 + u * (road.grade ?? 0);
      }
    }
    if (landing === undefined) continue;
    add({
      x: c * distance,
      y: landing,
      z: s * distance,
      w: 60,
      d: 16,
      c,
      s: -s,
      grade: 0,
      priority: 2,
      pier: false,
      shoulder: 35,
    });
  }
  return grid;
}
const grids = new WeakMap<SettlementDefinition, Map<number, Cut[]>>();
function cells(city: SettlementDefinition, x: number, z: number) {
  let g = grids.get(city);
  if (!g) {
    g = compile(city, generateCityLayout(city));
    grids.set(city, g);
  }
  return g.get(key(x, z));
}
export function builtAt(city: SettlementDefinition, x: number, z: number, margin = 0) {
  const row = cells(city, x, z);
  if (row)
    for (const cut of row) {
      const u = x - cut.x,
        v = z - cut.z;
      if (
        Math.abs(u * cut.c - v * cut.s) < cut.w + margin &&
        Math.abs(v * cut.c + u * cut.s) < cut.d + margin
      )
        return true;
    }
  return false;
}
// Return undefined outside the works. This preserves even sub-millimetre natural
// relief on unbuilt land and keeps terrain-only hot paths free of allocations.
export function gradeAt(city: SettlementDefinition, x: number, z: number, natural: number) {
  if (urbanWater(city, x, z)) {
    const bed = havenSurface(city.survey, x, z) - 3;
    return x > 1160
      ? bed + smooth(Math.min(1, (x - 1160) / 102)) * (Math.min(natural, bed) - bed)
      : bed;
  }
  if (inMarina(city, x, z)) return -4;
  const row = cells(city, x, z);
  const haven = city.id === 'pelagos-regional-2';
  const ice = city.id === 'rime-regional-0';
  let influence = 0,
    sum = 0,
    mass = 0,
    verge = Infinity,
    ceiling = Infinity;
  if (row)
    for (const cut of row) {
      const u = x - cut.x,
        v = z - cut.z,
        along = u * cut.c - v * cut.s;
      const end = Math.abs(along) - cut.w,
        side = Math.abs(v * cut.c + u * cut.s) - cut.d,
        edge = Math.max(end, side);
      if (cut.verge && edge > 0 && edge < cut.verge) {
        const distance = end > 0 && side > 0 ? Math.sqrt(end * end + side * side) : edge;
        // Round the ends of the cutting and stop projecting the longitudinal
        // grade beyond the junction. Ease back to natural terrain at the rim.
        if (distance < cut.verge) {
          const road = cut.y + cut.grade * Math.max(-cut.w, Math.min(cut.w, along));
          const slope = haven ? 0.265 + 0.0019 * distance : (ice ? 0.1 : 0.185) + 0.0015 * distance;
          const bank = road + distance * slope;
          if (bank < natural) {
            const blend = smooth(Math.max(0, (2 * distance) / cut.verge - 1));
            verge = Math.min(verge, bank + (natural - bank) * blend);
          }
        }
      }
      if (edge >= cut.shoulder) continue;
      const y = cut.y + cut.grade * along;
      // A continuous abutment, even when the natural surface crosses the
      // structural threshold in the middle of a sloping span.
      const earth = cut.pier ? 1 - smooth(Math.min(1, Math.max(0, (y - natural - 12) / 12))) : 1;
      const weight = earth * (edge <= 0 ? 1 : 1 - smooth(edge / cut.shoulder));
      if (!weight) continue;
      const w = (weight ** 4 * (1 + cut.priority)) / (0.001 + 1 - weight);
      sum += w * y;
      mass += w;
      influence = Math.max(influence, weight);
      // Keep every overlapping core clear. Extend its grade as a continuous
      // side slope until the cut joins the blended shoulder.
      if (edge <= 0) ceiling = Math.min(ceiling, y);
      else ceiling = Math.min(ceiling, y + edge * (1 + edge / (cut.shoulder - edge)));
    }
  const bank = haven ? havenBankDistance(city, x, z) : marinaDistance(city, x, z);
  const extent = haven ? havenShoulder : 36;
  if (bank < extent) {
    const weight =
      (bank <= 5 ? 1 : 1 - smooth((bank - 5) / (extent - 5))) *
      (haven && x > 1080 ? 1 - smooth(Math.min(1, (x - 1080) / 152)) : 1);
    if (!weight && !mass) return;
    const lip = haven ? havenSurface(city.survey, x, z) + 1 : 0;
    sum += (lip * weight ** 4 * 4) / (0.001 + 1 - weight);
    influence = Math.max(influence, weight);
    mass += (weight ** 4 * 4) / (0.001 + 1 - weight);
    if (weight > 0)
      ceiling = Math.min(
        ceiling,
        lip + (Math.max(0, bank - 5) * extent) / (extent - bank) + 1 / weight - 1,
      );
  }
  // Only trim the hillside. Local formation and doorway levels take
  // precedence where a second street climbs above a lower cutting.
  if (haven) verge = Math.min(verge, havenGrade(city, x, z, natural, bank));
  if (verge < natural) {
    if (!mass) return verge;
    natural = verge;
  }
  if (!mass) return;
  return Math.min(ceiling, natural + (sum / mass - natural) * influence);
}
