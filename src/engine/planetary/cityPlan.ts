import type { Position3, Rotation4 } from '@/engine/world/worldTypes';
import type { SettlementDefinition } from './environmentTypes';
import { foundationRadius } from './foundations';
import { seededRandom } from './seededRandom';

export interface Street {
  district?: string;
  grade?: number;
  bridge?: boolean;
  stage?: number;
  center: Position3;
  size: Position3;
  orientation: Rotation4;
}
export interface CityBlock {
  id: string;
  districtId: string;
  center: Position3;
  size: number;
  inner: number;
  outer: number;
  start: number;
  end: number;
  garden: boolean;
  seed: number;
}

export const hasMarina = (city: SettlementDefinition) => city.id === 'pelagos-capital-0';
export const MARINA = { start: 1.99, end: 3.11, inner: 0.305, outer: 0.545 };

export function inMarina(city: SettlementDefinition, x: number, z: number) {
  if (!hasMarina(city) || x >= 0 || z <= 0) return false;
  const r = Math.hypot(x, z) / city.radius,
    a = Math.atan2(z, x);
  return a > MARINA.start && a < MARINA.end && r > MARINA.inner && r < MARINA.outer;
}

// A waterfront occupies part of the second and third belts. Keep the two
// adjoining quays concentric and let the other streets follow the settlement rim.
export function planRadius(city: SettlementDefinition, ring: number, a: number) {
  if (hasMarina(city) && (ring === 0.28 || ring === 0.57)) return ring * city.radius;
  const taper = ring === 0.85 ? 0.96 + 0.038 * Math.cos(a * 4 + (city.seed % 7)) : 1;
  return taper * ring * (city.radius * 0.28 + foundationRadius(city, a) * (0.72 / 0.92));
}
const belts = {
  capital: [0.105, 0.28, 0.42, 0.57, 0.73, 0.85],
  regional: [0.12, 0.34, 0.57, 0.815],
  outpost: [0.17, 0.49, 0.79],
} as const;
export function streetEnd(city: SettlementDefinition, angle: number) {
  const rings = belts[city.kind];
  const boulevard = planRadius(city, rings[rings.length - 1] ?? 0, angle);
  const edge = foundationRadius(city, angle) * 0.98;
  // Short stubs on compact foundations leave too little grade transition.
  return edge - boulevard < 32 ? boulevard : edge;
}
export function yawRotation(yaw: number): Rotation4 {
  return [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
}

export function cityPlan(city: SettlementDefinition) {
  const roads: Street[] = [],
    blocks: CityBlock[] = [];
  const r = city.radius,
    capital = city.kind === 'capital',
    small = city.kind === 'outpost';
  const rings = belts[city.kind];
  const districts = [
    ['civic', 'Civic', 0, 0],
    ['habitat', 'Habitat', -0.51, -0.08],
    ['industry', 'Industry', 0.59, 0.08],
    ['research', 'Research', 0.03, -0.64],
    ['spaceport', 'Spaceport', 0, 0.64],
  ] as const;
  const sectors = small ? 8 : 16;
  const sectorArc = (Math.PI * 2) / sectors;
  const width = small ? 6 : capital ? 24 : 15;
  function link(a: number, r1: number, b: number, r2: number, w: number) {
    const x = Math.cos(a) * r1,
      z = Math.sin(a) * r1,
      dx = Math.cos(b) * r2 - x,
      dz = Math.sin(b) * r2 - z;
    roads.push({
      center: [x + dx / 2, 0.18, z + dz / 2],
      size: [Math.hypot(dx, dz) + w * 0.24, 0.24, w],
      orientation: yawRotation(-Math.atan2(dz, dx)),
    });
  }
  for (const [belt, inner] of rings.entries()) {
    const outer = rings[belt + 1];
    const splits = capital ? ([1, 1, 2, 2, 3][belt] ?? 1) : 1;
    for (let sector = 0; sector < sectors; sector++) {
      const angle = sector * sectorArc;
      const basin = hasMarina(city) && sector >= 5 && sector < 8;
      if ((outer || small) && !(basin && inner === 0.42)) {
        const n = small ? 3 : 5;
        for (let i = 0; i < n; i++) {
          const a = angle + (i * sectorArc) / n,
            b = angle + ((i + 1) * sectorArc) / n;
          link(
            a,
            planRadius(city, inner, a),
            b,
            planRadius(city, inner, b),
            width * (belt % 2 === 1 ? 1.18 : 0.68),
          );
        }
      }
      if (!outer) {
        const from = planRadius(city, inner, angle),
          to = streetEnd(city, angle);
        if (sector % (sectors / 4) === 0 && to > from) link(angle, from, angle, to, width);
        continue;
      }
      if (!(basin && sector > 5 && (belt === 1 || belt === 2))) {
        link(
          angle,
          planRadius(city, inner, angle),
          angle,
          planRadius(city, outer, angle),
          sector % 2 ? width * 0.52 : width,
        );
      }
      if (basin && (belt === 1 || belt === 2)) continue;
      const seed = city.seed ^ ((1 + belt) * 9127 + sector * 113);
      const rng = seededRandom(seed);
      if (outer === 0.85 && sector % 4 !== 0 && seededRandom(seed ^ 971)() < 0.36) continue;
      let start = angle;
      for (let slice = 0; slice < splits; slice++) {
        const end =
          slice === splits - 1
            ? angle + sectorArc
            : angle + (sectorArc * (slice + 0.88 + 0.24 * rng())) / splits;
        if (slice)
          link(
            start,
            planRadius(city, inner, start),
            start,
            planRadius(city, outer, start),
            width * 0.44,
          );
        const mid = (start + end) * 0.5;
        const lo = planRadius(city, inner, mid),
          hi = planRadius(city, outer, mid);
        const radius = (lo + hi) * 0.5,
          x = radius * Math.cos(mid),
          z = radius * Math.sin(mid);
        const districtId = districts.reduce((best, d) => {
          const score = (c: typeof d) => Math.hypot(x / r - c[2], z / r - c[3]);
          return score(d) < score(best) ? d : best;
        })[0];
        const garden =
          !small &&
          districtId !== 'spaceport' &&
          districtId !== 'industry' &&
          (rng() < (outer > 0.8 ? 0.36 : 0.105) || (sector === 10 && slice === 0 && belt === 1));
        blocks.push({
          seed: seed + slice * 151,
          id: `b${belt}-s${sector}-p${slice}`,
          districtId,
          center: [x, 0, z],
          size: Math.min(hi - lo, radius * (end - start)),
          inner,
          outer,
          start,
          end,
          garden,
        });
        start = end;
      }
    }
  }
  // Longitudinal avenues keep clear of the port. Extend only to the adjoining
  // district and cross the salt-water cut on the surveyed bridge centrelines.
  const way = (x: number, z: number, u: number, v: number, w: number) => {
    link(Math.atan2(z, x), Math.hypot(x, z), Math.atan2(v, u), Math.hypot(u, v), w);
  };
  if (city.id === 'pelagos-regional-2') {
    for (const side of [-1, 1]) {
      for (const x of [190, 427, 710]) way(side * x, -116, side * x, 116, 7.5);
      for (const z of [-18, 18]) way(side * 90, z, side * 820, z, 9);
    }
    way(-151, r * 0.64 - 330, -151, r * 0.64 + 114, 6);
  } else if (city.id === 'rime-regional-0') {
    // A sheltered pedestrian spine runs parallel to the tram.
    way(-201, r * 0.64 - 324, -201, r * 0.64 + 94, 7.5);
    way(0, r * 0.64 - 146, 0, r * 0.64 - 435, 12);
  } else if (hasMarina(city)) {
    for (const s of [-1, 1]) {
      way(s * 47, 164, s * 47, r * 0.64 - 182, 21);
      way(s * 47, r * 0.64 - 182, s * 122, r * 0.64 - 143, 20);
    }
  }
  return {
    roads,
    blocks,
    districts: districts.map(([id, name, x, z]) => ({
      id,
      name,
      center: [r * x, 0, r * z] as Position3,
    })),
  };
}

export function marinaDistance(city: SettlementDefinition, x: number, z: number) {
  if (!hasMarina(city)) return Infinity;
  const radius = Math.hypot(x, z),
    a = Math.atan2(z, x);
  const inner = MARINA.inner * city.radius,
    outer = MARINA.outer * city.radius;
  if (a < MARINA.start || a > MARINA.end) {
    let d = Infinity;
    for (const angle of [MARINA.start, MARINA.end]) {
      const c = Math.cos(angle),
        s = Math.sin(angle),
        r = Math.max(inner, Math.min(outer, x * c + z * s));
      d = Math.min(d, Math.hypot(x - r * c, z - r * s));
    }
    return d;
  }
  return Math.max(inner - radius, radius - outer);
}
