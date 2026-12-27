import { Vector3 } from '@/engine/math/linear';
import type { CityLayout } from '@/engine/planetary/cityLayout';
import { inMarina, planRadius } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { seededRandom } from '@/engine/planetary/seededRandom';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection, tangentFrame } from './coordinates';
import { gradeAt } from './earthworks';
import { surveyHeight } from './landSurvey';
import { terrainHeight } from './terrain';
import { urbanWater } from './urbanWater';

// Tangent X, Z, scale, yaw, foliage tint, ground Y. The last field is shared with walking.
export const GARDEN_STRIDE = 6;
type GardenLayout = Pick<CityLayout, 'blocks' | 'buildings' | 'roads'>;

function surveyedAvenues(
  city: SettlementDefinition,
  layout: GardenLayout,
  body?: CelestialDefinition,
) {
  // Glacial Rime has no outdoor avenue trees. Keep its walking plan clear, too.
  if (city.id === 'rime-regional-0') return new Float32Array();
  const random = seededRandom(city.seed ^ 4091);
  const values: number[] = [];
  const q = tangentFrame(surfaceDirection(city.latitude, city.longitude));
  const radial = new Vector3();
  // Survey heights decide whether to plant. At each accepted tree, resolve
  // the exact height at fixed tangent X/Z, including curvature and grading.
  function root(x: number, z: number, y: number) {
    if (!body) return y;
    const r = body.radius + city.elevation;
    for (let i = 0; i < 3; i++) {
      radial.set(x, r + y, z);
      const cosine = (r + y) / radial.length();
      radial.normalize().applyQuaternion(q);
      const height = (body.radius + terrainHeight(body, radial)) * cosine - r;
      if (Math.abs(y - height) < 0.25) return height;
      y = height;
    }
    // A cut edge can alternate between two levels. Skip unstable roots.
    return undefined;
  }
  const streets = layout.roads.map(
    ({
      center: [x, y, z],
      grade = 0,
      bridge,
      size: [length, , width],
      orientation: [, s, , c],
    }) => ({
      x,
      y,
      z,
      grade,
      bridge,
      length,
      width,
      dx: 1 - 2 * s * s,
      dz: -2 * s * c,
    }),
  );
  const lots = layout.buildings.map(({ center: [x, , z], size: [w, , d] }) => ({
    x,
    z,
    r: 0.5 * Math.hypot(w, d),
  }));
  function clear(x: number, z: number, r: number) {
    // Leave the terminal, landing lanes, transit and pedestrian quarter unobstructed.
    if (z > 0.64 * city.radius - 390 - r && x > -395 - r && x < 309 + r) {
      // Allow trees on the outer edge of the dry, retained west promenade.
      // Keep every trunk behind the wharf rail and away from the tram.
      if (city.id !== 'pelagos-regional-2' || x > -242 - r || z > city.radius * 0.64 + 139 - r)
        return false;
    }
    if (urbanWater(city, x, z) || inMarina(city, x, z)) return false;
    for (const lot of lots) {
      if ((x - lot.x) ** 2 + (z - lot.z) ** 2 < (lot.r + r) ** 2) return false;
    }
    for (const s of streets) {
      const u = x - s.x,
        v = z - s.z;
      if (
        Math.abs(u * s.dx + v * s.dz) < s.length / 2 + r &&
        Math.abs(v * s.dx - u * s.dz) < s.width / 2 + r
      )
        return false;
    }
    for (let i = 0; i < values.length; i += GARDEN_STRIDE) {
      if (
        (x - (values[i] ?? 0)) ** 2 + (z - (values[i + 1] ?? 0)) ** 2 <
        (r + (values[i + 2] ?? 0) * 0.31) ** 2
      )
        return false;
    }
    return true;
  }
  // Sample both verges. Visit the entire network before adding a second
  // tree to a segment, so the fixed budget cannot leave one suburb bare.
  for (let pass = 0; pass < 6; pass++) {
    for (const s of streets) {
      const count = Math.min(3, Math.max(1, Math.floor(s.length / 29)));
      if ((s.bridge && !(city.id === 'pelagos-regional-2' && city.survey)) || pass >= 2 * count)
        continue;
      const along = ((Math.floor(pass / 2) + 0.4 + 0.2 * random()) / count - 0.5) * s.length;
      const side = (pass % 2 ? 1 : -1) * (s.width * 0.5 + 8 + random() * 5);
      const x = s.x + s.dx * along - s.dz * side,
        z = s.z + s.dz * along + s.dx * side;
      const size = 10 + random() * 10;
      const ground = surveyHeight(city, x, z);
      const y = gradeAt(city, x, z, ground) ?? ground;
      if (y <= (city.survey?.sea ?? -Infinity) || Math.abs(y - (s.y + s.grade * along - 0.18)) > 4)
        continue;
      if (!clear(x, z, size * 0.36)) continue;
      const yaw = random() * 2 * Math.PI,
        tint = Math.floor(random() * 5);
      const measured = root(Math.fround(x), Math.fround(z), y);
      if (measured === undefined) continue;
      values.push(x, z, size, yaw, tint, measured);
      if (values.length >= 640 * GARDEN_STRIDE) return new Float32Array(values);
    }
  }
  return new Float32Array(values);
}

// Avenue trees shared by street rendering and walking collision. Keep these out of the surveyed landing spine.
// Grouped crowns read as continuous landscaping before scenery cells stream.
export function gardenRows(
  city: SettlementDefinition,
  layout: GardenLayout,
  body?: CelestialDefinition,
) {
  const values: number[] = [];
  if (city.kind === 'outpost') return new Float32Array();
  if (city.survey) return surveyedAvenues(city, layout, body);
  const random = seededRandom(city.seed ^ 4091);
  function plant(a: number, r: number, size: number, tint: number) {
    const x = r * Math.cos(a),
      z = r * Math.sin(a);
    if (urbanWater(city, x, z) || (city.id === 'pelagos-regional-2' && Math.abs(z) < 32)) return;
    if (z > 0.29 * city.radius && Math.abs(x) < 308) return;
    if (
      layout.buildings.some(
        ({ center, size: [w, , d] }) =>
          (x - center[0]) ** 2 + (z - center[2]) ** 2 < (0.5 * Math.hypot(w, d) + size * 0.46) ** 2,
      )
    )
      return;
    if (values.length < GARDEN_STRIDE * 640) values.push(x, z, size, random() * 6.28, tint, 0.43);
  }
  for (const block of layout.blocks) {
    const { garden, start, end, inner, outer, districtId } = block;
    if (districtId === 'industry' || districtId === 'spaceport') continue;
    const count = garden ? 22 : 4;
    for (let i = 0; i < count; i++) {
      const a = start + (0.09 + 0.82 * (garden ? random() : i / count)) * (end - start);
      const lo = planRadius(city, inner, a),
        hi = planRadius(city, outer, a);
      const r = garden ? lo + (0.11 + 0.78 * random()) * (hi - lo) : hi - 27;
      plant(a, r, (garden ? 20 : 14) + random() * 12, Math.floor(random() * 4));
    }
  }
  return new Float32Array(values);
}
