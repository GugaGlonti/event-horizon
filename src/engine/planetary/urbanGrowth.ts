import type { Position3 } from '@/engine/world/worldTypes';
import { buildingCollisionBoxes } from './buildingTemplates';
import type { CityBuilding, CityLayout } from './cityLayout';
import { marinaDistance, yawRotation } from './cityPlan';
import { cityRoutes } from './cityRoutes';
import type { SettlementDefinition } from './environmentTypes';
import { defaultGrowth, type GrowthOptions } from './growthNetwork';
import { landSample, surveyHeight } from './landSurvey';
import { seededRandom } from './seededRandom';
import { urbanPlan } from './urbanPlan';
import { havenBankDistance, havenGrade } from './urbanWater';

export { defaultGrowth, type GrowthOptions };
export interface Foundation {
  id: string;
  kind: 'lot' | 'port' | 'public' | 'thermal' | 'marine';
  center: Position3;
  width: number;
  depth: number;
  yaw: number;
  bottom: number;
  stage: number;
}

interface Lot {
  x: number;
  z: number;
  y: number;
  yaw: number;
  size: number;
  district: string;
  priority: number;
  stage: number;
  frontage: number;
}

function foundation(
  city: SettlementDefinition,
  id: string,
  kind: Foundation['kind'],
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  yaw: number,
  stage: number,
): Foundation {
  let bottom = y - 2;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const u of [-width / 2, 0, width / 2])
    for (const v of [-depth / 2, 0, depth / 2])
      bottom = Math.min(bottom, surveyHeight(city, x + c * u + s * v, z - s * u + c * v) - 2);
  return { id, kind, center: [x, y, z], width, depth, yaw, bottom, stage };
}
function shore(city: SettlementDefinition, x: number, z: number) {
  return Math.min(marinaDistance(city, x, z), havenBankDistance(city, x, z));
}
export function grow(city: SettlementDefinition, ledger: CityLayout): CityLayout {
  const plan = urbanPlan(city);
  if (!city.survey || !plan) return ledger;
  const { pad, profile } = plan,
    helios = profile === 'helios',
    haven = profile === 'haven',
    ice = profile === 'rime';
  const options = city.growth ?? defaultGrowth;
  const net = cityRoutes(city, plan, options);
  const foundations: Foundation[] = [];
  const build = (
    id: string,
    kind: Foundation['kind'],
    x: number,
    z: number,
    w: number,
    d: number,
    yaw = 0,
  ) => {
    foundations.push(foundation(city, id, kind, x, 0, z, w, d, yaw, 1));
  };
  build('port', 'port', 0, pad - 35, helios ? 370 : haven ? 272 : 332, helios ? 346 : 310);
  if (helios) {
    build('freight', 'public', 253, pad - 45, 154, 186);
    build('tower', 'public', -212, pad - 75, 72, 100);
    build('express', 'public', 0, pad - 295, 542, 114);
    build('civic-steps', 'public', -237, pad - 152, 137, 261);
    build('flower-market', 'public', -298, pad + 36, 104, 224, -0.19);
  }
  if (!haven)
    build(
      'concourse',
      'public',
      plan.street[0] - Math.sin(plan.yaw) * 24,
      plan.street[2] - Math.cos(plan.yaw) * 24,
      helios ? 55 : 32,
      helios ? 118 : 102,
      plan.yaw,
    );
  build(
    'arrival',
    'public',
    plan.line.x + (plan.line.ramp ? 24 : 7),
    pad + 96,
    plan.line.ramp ? 53 : 12,
    28,
  );
  build(
    'depart',
    'public',
    plan.line.x + (plan.line.ramp ? 24 : 7),
    pad - 318,
    plan.line.ramp ? 53 : 12,
    28,
  );
  if (!haven) build('way', 'public', plan.line.x, pad - 111, 9, 425);
  for (const d of plan.decks) {
    if (d.id.startsWith('arch-') || d.id === 'quay-stop' || d.id === 'west-wharf') continue;
    build(`deck/${d.id}`, 'public', d.center[0], d.center[2], d.width + 1, d.depth + 1, d.yaw);
  }
  if (ice)
    for (const item of plan.flight) {
      if (item.id.startsWith('ice-lab-'))
        build(
          item.id,
          'thermal',
          item.center[0],
          item.center[2],
          item.size[0] + 3,
          item.size[2] + 3,
          item.yaw,
        );
    }
  if (haven) {
    build('waterfront', 'marine', -239, pad - 74, 108, 376);
    build('quay', 'marine', -225, pad + 100, 47, 105);
    build('pier', 'marine', -201, pad + 119, 36, 9);
  }
  const rand = seededRandom(city.seed ^ 0x92486);
  const candidates: Lot[] = [];
  const climate = city.survey;
  const direction = options.direction;
  const axes = net.links.map(({ a, b, width }) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = Math.hypot(dx, dz);
    return {
      x: a[0],
      z: a[1],
      c: dx / l,
      s: dz / l,
      l,
      w: width / 2,
      y: a[2],
      rise: (b[2] - a[2]) / l,
    };
  });
  // Allocate frontages on both sides. A full clearance audit precedes assignment
  // of persistent identities, so growth stages can't renumber an existing home.
  function clear(x: number, z: number, r: number, level: number) {
    if (
      Math.hypot(x, z) > city.radius * 1.08 ||
      Math.abs(z) < r + 27 ||
      (Math.abs(x) < 160 + r && Math.abs(z) < 165 + r)
    )
      return false;
    if (z > pad - (ice ? 290 : 325) - r && Math.abs(x) < (ice ? 221 : helios ? 355 : 192) + r)
      return false;
    if (z > pad - 112 - r && Math.abs(x) < 315 + r) return false;
    if (ice && z > pad - 550 - r && Math.abs(x) < 205 + r) return false;
    if (ice && z > pad - 530 - r && x < -405 + r && x > -845 - r && z < pad - 188 + r) return false;
    if (helios && z > 0 && Math.abs(x + z * 0.18) < r + 28) return false;
    if (shore(city, x, z) < r + 5) return false;
    for (const a of axes) {
      const dx = x - a.x,
        dz = z - a.z;
      const u = Math.max(0, Math.min(a.l, dx * a.c + dz * a.s));
      // Reserve the retaining face and its toe where the next street is
      // lower. A setback based only on plan distance can undercut corners.
      const rise = level - a.y - u * a.rise;
      const toe = rise > 3 ? (haven ? Math.max(9, rise * 2.8) : 9) : 1;
      if ((dx - u * a.c) ** 2 + (dz - u * a.s) ** 2 < (a.w + r + toe) ** 2) return false;
    }
    return true;
  }
  for (const [i, link] of net.links.entries()) {
    const axis = axes[i];
    if (!axis) continue;
    const { a, b, width, district, stage } = link;
    const urbanity = district === 'civic' || district === 'industry';
    const target = helios ? (urbanity ? 65 : 53) : ice ? 40 : 32;
    const count = Math.max(1, Math.floor(axis.l / target));
    for (let j = 0; j < count; j++)
      for (const side of [-1, 1])
        for (let row = 0; row < 2; row++) {
          const size = target * (0.65 + rand() * 0.28),
            r = size * 0.72 + 3;
          const f = (j + 0.43 + rand() * 0.14) / count;
          const setback = side * (r + width / 2 + 3 + row * target * 1.15);
          const x = a[0] + axis.c * axis.l * f - axis.s * setback,
            z = a[1] + axis.s * axis.l * f + axis.c * setback;
          const y = a[2] + (b[2] - a[2]) * f;
          if (!clear(x, z, r, y)) continue;
          const land = landSample(city, x, z);
          const cut = Math.abs(y - (haven ? havenGrade(city, x, z, land.h) : land.h));
          if (land.water || land.slope > 0.32 || cut > (haven ? 6 : ice ? 19 : 42)) continue;
          const preference =
            direction === 'east'
              ? x
              : direction === 'west'
                ? -x
                : direction === 'north'
                  ? -z
                  : direction === 'south'
                    ? z
                    : 0;
          const coast = city.purpose === 'research' ? Math.min(1, shore(city, x, z) / 240) : 0;
          const vicinity = helios ? Math.min(1.7, Math.hypot(x, z - 120) / 1100) : 0;
          const upper = ice && y >= -22 && z > 0;
          const waterfront = haven && x < -300 && z > pad + 60;
          const cost =
            vicinity -
            (upper ? 2.45 : waterfront ? 1.8 : 0) +
            land.slope * (3 + climate.hazard) +
            land.vegetation * 0.46 +
            land.rock * 0.4 +
            coast +
            Math.min(2, cut / 38) +
            row * 0.81 +
            stage * 0.22 -
            (urbanity ? climate.development * 0.45 : 0) -
            (preference * 2) / city.radius +
            rand() * 1.25;
          candidates.push({
            x,
            y,
            z,
            size,
            yaw: -Math.atan2(axis.s, axis.c) + (side > 0 ? Math.PI : 0),
            stage,
            district,
            priority: cost,
            frontage: Math.abs(setback) - width / 2,
          });
        }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  const occupied: { x: number; z: number; r: number }[] = [];
  const buildings: CityBuilding[] = [];
  function place(
    b: CityBuilding,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    yaw: number,
    stage: number,
  ) {
    occupied.push({ x, z, r: Math.hypot(w, d) * 0.5 + 3 });
    if (stage > options.stage) return;
    buildings.push({
      ...b,
      center: [x, y + h / 2, z],
      size: [w, h, d],
      orientation: yawRotation(yaw),
    });
    foundations.push(
      foundation(
        city,
        b.id,
        'lot',
        x,
        y,
        z,
        b.landmark ? (helios ? 320 : 134) : w + 5,
        b.landmark ? (helios ? 320 : 134) : d + 5,
        yaw,
        stage,
      ),
    );
  }
  const reserved = ledger.buildings.filter((b) => b.landmark || b.blockId.startsWith('spaceport-'));
  for (const b of reserved) {
    const [x, , z] = b.center,
      [w, h, d] = b.size;
    place(b, x, 0, z, w, d, h, 0, 1);
  }
  const anchored = new Set(reserved);
  if (haven)
    for (const b of ledger.buildings) {
      const lot = Number(b.id.split('/').at(-1));
      if (lot < 30) continue;
      const [x, , z] = b.center,
        angle = b.orientation ?? [0, 0, 0, 1];
      if (shore(city, x, z) < 25 || occupied.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 19))
        continue;
      anchored.add(b);
      place(b, x, 0.31, z, 30, 28, b.size[1], 2 * Math.atan2(angle[1], angle[3]), 2);
    }
  const ordered = ledger.buildings.filter((b) => !anchored.has(b));
  const era = (b: CityBuilding) =>
    b.use === 'power'
      ? 1
      : b.use === 'commerce' || b.use === 'housing'
        ? 2
        : b.use === 'industry'
          ? 3
          : 4;
  ordered.sort((a, b) => era(a) - era(b));
  const random = seededRandom(city.seed ^ 6719);
  for (const b of ordered) {
    let selected: Lot | undefined;
    for (const district of [b.districtId, 'any']) {
      selected = candidates.find((v) => {
        if (b.use === 'power' && v.stage > 1) return false;
        if (district !== 'any' && v.district !== district) return false;
        const r = v.size * 0.71 + 3;
        return !occupied.some((o) => (o.x - v.x) ** 2 + (o.z - v.z) ** 2 < (o.r + r) ** 2);
      });
      if (selected) break;
    }
    if (!selected) throw Error(`Missing frontage ${b.id}`);
    const { x, z, y, yaw, size, frontage } = selected;
    const h = helios
      ? Math.min(b.size[1], size * (b.districtId === 'civic' ? 5.4 : 3.6))
      : ice
        ? Math.min(y > -40 ? 46 : 78, Math.min(b.size[1], size * 1.9))
        : b.size[1];
    const age =
      b.use === 'power'
        ? 1
        : Math.max(selected.stage, era(b) === 2 ? (random() < 0.63 ? 2 : 4) : era(b));
    const accept = random() < options.density || age === 1;
    const depth = size * (0.71 + 0.28 * random());
    place(b, x, y + 0.31, z, size, depth, h, yaw, accept ? age : 5);
    if (accept && age <= options.stage) {
      // A short public landing joins the raised doorstep to the nearest footway.
      // Back lots share the front row's forecourt, without a path through its walls.
      const start = (depth + 5) / 2,
        run = frontage - start;
      const d = start + run / 2,
        s = Math.sin(yaw),
        c = Math.cos(yaw);
      if (run > 0 && run < size && shore(city, x + d * s, z + d * c) > run / 2 + 2) {
        foundations.push(
          foundation(
            city,
            `walk/${b.id}`,
            'lot',
            x + d * s,
            y + 0.31,
            z + d * c,
            4.2,
            run + 0.25,
            yaw,
            age,
          ),
        );
      }
    }
  }
  const blocks = ledger.blocks.map((b) => {
    const rows = buildings.filter((v) => v.blockId === b.id);
    const first = rows[0];
    if (!first) return b;
    return { ...b, center: first.center, size: Math.max(...first.size) };
  });
  const collisionBoxes = buildings.flatMap((b) => buildingCollisionBoxes(b));
  return {
    ...ledger,
    version: 2,
    foundations,
    blocks,
    roads: net.roads,
    buildings,
    collisionBoxes,
  };
}
