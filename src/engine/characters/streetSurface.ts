import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { CityLayout } from '@/engine/planetary/cityLayout';
import { approachPaving, cityPaving, PAVING_STRIDE } from '@/engine/planetary/cityPaving';
import { inMarina } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { urbanWater } from '@/engine/planetary/urbanWater';
import type { Tread } from './deck';

type Plane = {
  x: number;
  y: number;
  z: number;
  ax: number;
  az: number;
  halfLength: number;
  halfWidth: number;
  grade: number;
  spansWater: boolean;
  curb: boolean;
  road?: boolean;
};
const maxGrade = Math.tan(Math.PI / 6);

function lotPaving(city: SettlementDefinition, layout: Pick<CityLayout, 'blocks'>) {
  const { vertices, indices } = cityPaving(city, layout.blocks);
  const lots = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = (indices[i] ?? 0) * PAVING_STRIDE,
      b = (indices[i + 1] ?? 0) * PAVING_STRIDE,
      c = (indices[i + 2] ?? 0) * PAVING_STRIDE;
    // Approach paving uses a negative lot span. Sample that rectangle with
    // the same curb transition as the roads below.
    if ((vertices[a + 5] ?? 0) < 0) continue;
    const x = vertices[a] ?? 0,
      z = vertices[a + 2] ?? 0;
    const u = (vertices[b] ?? 0) - x,
      v = (vertices[b + 2] ?? 0) - z;
    const w = (vertices[c] ?? 0) - x,
      t = (vertices[c + 2] ?? 0) - z;
    const height = vertices[a + 1] ?? 0,
      det = u * t - w * v;
    if (Math.abs(det) < 1e-8) continue;
    lots.push({ x, z, u, v, w, t, det, height });
  }
  return lots;
}

// Convert street (+X), public deck (-Z) and foundation axes to a common
// horizontal run. Origin heights refer to the top of each walking surface.
export function surveySurfaces(
  city: SettlementDefinition,
  layout: Pick<CityLayout, 'blocks' | 'roads' | 'foundations'>,
  urban?: UrbanPlan,
) {
  const lots = city.survey ? [] : lotPaving(city, layout);
  const roads = layout.roads.map((road, index) => {
    const axis = new Vector3(1, 0, 0).applyQuaternion(new Quaternion().fromArray(road.orientation));
    return { ...road, axis, index, grade: road.grade ?? 0 };
  });

  const planes: Plane[] = [];
  for (const {
    center: [x, y, z],
    size: [length, height, width],
    grade,
    axis,
    bridge,
  } of roads) {
    if (Math.abs(grade) > maxGrade) continue;
    planes.push({
      x,
      y: y + height / 2,
      z,
      ax: axis.x,
      az: axis.z,
      halfLength: length / 2,
      halfWidth: width / 2,
      grade,
      spansWater: !!bridge,
      curb: true,
      road: true,
    });
  }
  for (const {
    center: [x, y, z],
    yaw,
    width,
    depth,
    grade,
  } of urban?.decks ?? []) {
    planes.push({
      x,
      y,
      z,
      ax: -Math.sin(yaw),
      az: -Math.cos(yaw),
      halfLength: depth / 2,
      halfWidth: width / 2,
      grade,
      spansWater: true,
      curb: grade === 0,
    });
  }
  for (const {
    center: [x, y, z],
    yaw,
    width,
    depth,
    kind,
  } of layout.foundations ?? []) {
    planes.push({
      x,
      y,
      z,
      ax: Math.cos(yaw),
      az: -Math.sin(yaw),
      halfLength: width / 2,
      halfWidth: depth / 2,
      grade: 0,
      spansWater: kind === 'marine' || kind === 'public' || kind === 'port',
      curb: false,
    });
  }
  const apron = approachPaving(city, layout.foundations);
  if (apron)
    planes.push({
      x: 0,
      y: apron.height,
      z: apron.centerZ,
      ax: 0,
      az: 1,
      halfLength: apron.halfLength,
      halfWidth: apron.halfWidth,
      grade: 0,
      spansWater: !!city.survey,
      curb: true,
    });
  return { city, lots, roads, planes, apron, bridges: planes.filter((p) => p.spansWater) };
}

export function streetSurface(
  plan: ReturnType<typeof surveySurfaces>,
  origin: Vector3,
  local: Quaternion,
  reach: number,
) {
  const lots = plan.lots.filter(
    ({ x, z, u, v, w, t }) =>
      x + Math.min(0, u, w) <= origin.x + reach &&
      x + Math.max(0, u, w) >= origin.x - reach &&
      z + Math.min(0, v, t) <= origin.z + reach &&
      z + Math.max(0, v, t) >= origin.z - reach,
  );

  const planes = plan.planes.filter(({ x, z, ax, az, halfLength, halfWidth }) => {
    const u = x - origin.x,
      v = z - origin.z;
    return (
      Math.abs(u * ax + v * az) <= reach + halfLength + 1.5 &&
      Math.abs(v * ax - u * az) <= reach + halfWidth + 1.5
    );
  });
  const p = new Vector3();
  const vertical = new Vector3(0, 1, 0).applyQuaternion(local);
  const overWater = (x: number, z: number) =>
    urbanWater(plan.city, x, z) || inMarina(plan.city, x, z);
  return {
    // A resident's passing strip can extend beyond this walking patch.
    crossable(x: number, z: number, y: number) {
      if (!overWater(x, z)) return true;
      for (const bridge of plan.bridges) {
        const u = x - bridge.x,
          v = z - bridge.z;
        const along = u * bridge.ax + v * bridge.az;
        if (
          Math.abs(along) <= bridge.halfLength &&
          Math.abs(u * bridge.az - v * bridge.ax) <= bridge.halfWidth &&
          Math.abs(y - bridge.y - bridge.grade * along) < 0.15
        )
          return true;
      }
      return false;
    },
    support(floor: Tread, dry: boolean, gentle: boolean, referenceY?: number) {
      const { x, z, height: y } = floor;
      p.set(x, y, z).applyQuaternion(local).add(origin);
      const water = !dry || overWater(p.x, p.z);
      const terrain = !water && gentle;
      // Keep the previous paw's level where streets cross above one another.
      // Actual step and body clearance are still checked by CharacterController.
      const ceiling = referenceY === undefined ? Infinity : referenceY + 0.2;
      let deckY = -Infinity;
      let curb = -Infinity;
      let roadY = -Infinity,
        weight = 0,
        roadGrade = 0;
      for (const plane of planes) {
        if (water && !plane.spansWater) continue;
        const { ax, az, grade } = plane;
        const dx = p.x - plane.x,
          dz = p.z - plane.z;
        // Intersect this patch's vertical with the sloped city plane, then
        // check the footprint at the intersection, not at the raw terrain.
        const rise =
          (plane.y - p.y + grade * (dx * ax + dz * az)) /
          (vertical.y - grade * (vertical.x * ax + vertical.z * az));
        const height = y + rise;
        if (height <= deckY) continue;
        const u = dx + rise * vertical.x,
          v = dz + rise * vertical.z;
        const edge = Math.max(
          Math.abs(u * ax + v * az) - plane.halfLength,
          Math.abs(v * ax - u * az) - plane.halfWidth,
        );
        if (edge > 1e-6) {
          // Ease low curbs over one stride. Never extend a bridge or high
          // retaining wall into empty air, water or a steep bank.
          if (plane.curb && edge < 1.5 && height - edge * 0.4 <= ceiling)
            curb = Math.max(curb, height - edge * 0.4);
          continue;
        }
        if (height > ceiling) continue;
        if (plane.road) {
          // Ribbon ends overlap by several metres. Blend adjoining grades
          // inside that overlap, leaving vertically separated routes apart.
          const w = Math.min(2, -edge + 0.001);
          if (height > roadY + 0.75) {
            roadY = height;
            roadGrade = grade;
            weight = w;
          } else if (Math.abs(height - roadY) <= 0.75) {
            weight += w;
            roadY += ((height - roadY) * w) / weight;
            roadGrade += ((grade - roadGrade) * w) / weight;
          }
          continue;
        }
        deckY = height;
        floor.grade = grade;
      }
      if (terrain) {
        for (const lot of lots) {
          const x0 = p.x - lot.x,
            z0 = p.z - lot.z;
          const rise = (lot.height - p.y) / vertical.y;
          if (y + rise <= deckY || y + rise > ceiling) continue;
          const dx = x0 + rise * vertical.x,
            dz = z0 + rise * vertical.z;
          const a = (dx * lot.t - dz * lot.w) / lot.det,
            b = (dz * lot.u - dx * lot.v) / lot.det;
          if (a >= 0 && b >= 0 && a + b <= 1) deckY = y + rise;
        }
      }
      if (roadY > deckY) {
        deckY = roadY;
        floor.grade = roadGrade;
      }
      // The one-metre terrain triangles can straddle two different cuts
      // near an abutment. Use the surveyed paving through that transition,
      // while excluding genuinely buried portions of the network.
      if (terrain && y > deckY + 0.6) deckY = y;
      if (deckY === -Infinity) return;
      // Measure the curb against the approached surface, including an
      // elevated platform whose underlying valley can be far below.
      if (curb > deckY && curb - deckY <= 0.6) deckY = curb;
      floor.height = deckY;
      return floor;
    },
  };
}
