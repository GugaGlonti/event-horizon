import { Quaternion, Vector3 } from '@/engine/math/linear';
import { settlementSpaceport } from '@/engine/planetary/cities';
import { GARDEN_STRIDE, gardenRows } from '@/engine/planetary/cityGardens';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { approachPaving, cityPaving, PAVING_STRIDE } from '@/engine/planetary/cityPaving';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { transitSolids } from '@/engine/planetary/urbanTransit';
import { urbanWater } from '@/engine/planetary/urbanWater';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { cityTransit } from './cityTransit';
import type { Tread } from './deck';
import { apronY } from './publicWing';
import { uprightBox, type WalkingFrame, type WalkingObstacle } from './walkingScenery';

// Pad-local walkway from the east edge of the public apron, past the wing,
// down to street level. Both the mesh and paw support use these slabs.
export const streetRamp: Tread = {
  x: 30,
  z: 57,
  width: 4,
  depth: 14,
  height: (apronY - 8) / 2,
  grade: (apronY + 8) / 14,
};
export const streetLink: Tread[] = [
  { x: 28.25, z: 26, width: 7.5, depth: 4, height: apronY, grade: 0 },
  { x: streetRamp.x, z: 39, width: 4, depth: 22, height: apronY, grade: 0 },
  streetRamp,
];

function survey(city: SettlementDefinition) {
  const layout = generateCityLayout(city);
  const rows = gardenRows(city, layout);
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
    lots.push({ x, z, u, v, w, t, det: u * t - w * v, height: vertices[a + 1] ?? 0 });
  }
  const roads = layout.roads.map((road, index) => {
    const axis = new Vector3(1, 0, 0).applyQuaternion(new Quaternion().fromArray(road.orientation));
    return { ...road, axis, index };
  });
  const urban = urbanPlan(city);
  const decks =
    urban?.decks.map((deck) => ({ ...deck, c: Math.cos(deck.yaw), s: Math.sin(deck.yaw) })) ?? [];
  const interiors = urban?.venues.map(({ center, size, yaw, name }) => ({
    center,
    size,
    name,
    c: Math.cos(yaw),
    s: Math.sin(yaw),
    // Venues face local +Z. Helios includes a three-metre open arcade
    // between its outer columns and the enclosed shop windows.
    front: size[2] / 2 - (urban.profile === 'helios' ? 3 : 0),
  }));
  const transit = transitSolids(city).filter((b) => b.center[1] - b.size[1] / 2 < 2);
  return { rows, roads, lots, urban, decks, transit, interiors };
}
const plans = new WeakMap<SettlementDefinition, ReturnType<typeof survey>>();

// Work in the same tangent frame as the city worker. Only retain nearby
// triangles, street spans and solid parts for the life of this walking patch.
export function settlementWalk(
  body: CelestialDefinition,
  frame: WalkingFrame,
  reach: number,
  obstacles: WalkingObstacle[],
  world?: SystemRuntime,
) {
  for (const city of body.settlements ?? []) {
    const up = surfaceDirection(city.latitude, city.longitude);
    if (frame.up.distanceTo(up) * body.radius > city.radius * 1.1 + reach) continue;
    const spin = tangentFrame(up);
    const center = up.multiplyScalar(body.radius + city.elevation);
    const origin = frame.center.clone().sub(center).applyQuaternion(spin.clone().invert());
    const local = spin.clone().invert().multiply(frame.rotation);
    const inverse = local.clone().invert();
    const station = world?.definition.stations?.find((s) => s.id === `${city.id}-spaceport`);
    let plan = plans.get(city);
    if (!plan) {
      plan = survey(city);
      plans.set(city, plan);
    }
    const apron = approachPaving(city);
    const boxes = (station ?? settlementSpaceport(body, city)).boxes;
    const p = new Vector3();
    const rows = plan.rows;
    const { urban, transit: track, decks: spans } = plan;
    function collectSolids(reach: number, obstacles: WalkingObstacle[], residents = false) {
      for (const box of boxes) {
        // Flight envelopes enclose whole buildings. Walkers use the walls,
        // doorways and roof clearances from the shared detailed plan below.
        if (box.urbanId) continue;
        const [x, y, z] = box.center,
          [w, h, d] = box.size;
        const base = y - h / 2;
        if (base > 9 || Math.hypot(x - origin.x, z - origin.z) > reach + Math.hypot(w, d) * 0.5)
          continue;
        const rotation = inverse.clone();
        if (box.orientation) rotation.multiply(new Quaternion().fromArray(box.orientation));
        // Project from the base so a tower's height cannot move its street footprint.
        const point = new Vector3(x, base, z).sub(origin).applyQuaternion(inverse);
        point.y += h / 2;
        obstacles.push(
          uprightBox(
            box.buildingId ?? `${city.id}/apron`,
            point,
            new Vector3(w / 2, h / 2, d / 2),
            rotation,
          ),
        );
      }
      for (const parts of [urban?.solids, residents ? track : undefined]) {
        if (!parts) continue;
        for (const part of parts) {
          const [x, y, z] = part.center,
            [w, h, d] = part.size;
          if (
            Math.abs(x - origin.x) > reach + (w + d) / 2 ||
            Math.abs(z - origin.z) > reach + (w + d) / 2
          )
            continue;
          const point = new Vector3(x, y, z).sub(origin).applyQuaternion(inverse);
          const turn = part.yaw / 2;
          const rotation = inverse
            .clone()
            .multiply(new Quaternion(0, Math.sin(turn), 0, Math.cos(turn)));
          obstacles.push(uprightBox(part.id, point, new Vector3(w / 2, h / 2, d / 2), rotation));
        }
      }
      for (let i = 0; i < rows.length; i += GARDEN_STRIDE) {
        const size = rows[i + 2] ?? 0;
        p.set(rows[i] ?? 0, 0, rows[i + 1] ?? 0).sub(origin);
        if (p.lengthSq() > (reach + size * 0.1) ** 2) continue;
        const point = p.clone().applyQuaternion(inverse);
        point.y += size * 0.3;
        obstacles.push(
          uprightBox(
            `${city.id}/tree/${i / GARDEN_STRIDE}`,
            point,
            new Vector3(size * 0.065, size * 0.32, size * 0.065),
            inverse,
          ),
        );
      }
    }
    collectSolids(reach, obstacles);
    const lots = plan.lots.filter(
      ({ x, z, u, v, w, t }) =>
        x + Math.min(0, u, w) <= origin.x + reach &&
        x + Math.max(0, u, w) >= origin.x - reach &&
        z + Math.min(0, v, t) <= origin.z + reach &&
        z + Math.max(0, v, t) >= origin.z - reach,
    );
    const roads = plan.roads.filter(
      ({ center: [x, , z], size: [w, , d] }) =>
        Math.hypot(x - origin.x, z - origin.z) <= reach + Math.hypot(w, d) * 0.5 + 1,
    );
    const decks = plan.decks.filter(
      ({ center: [x, , z], width, depth }) =>
        Math.hypot(x - origin.x, z - origin.z) <= reach + Math.hypot(width, depth) / 2 + 1,
    );
    const vertical = new Vector3(0, 1, 0).applyQuaternion(local);
    const interiors = plan.interiors;

    return {
      name: city.name,
      transit: cityTransit(city, origin, inverse, obstacles, world?.time ?? 0),
      venueAt(position: Vector3) {
        if (!interiors) return;
        p.copy(position).applyQuaternion(local).add(origin);
        for (const { center, size, c, s, front, name } of interiors) {
          const x = p.x - center[0],
            z = p.z - center[2];
          const depth = x * s + z * c;
          if (
            Math.abs(x * c - z * s) < size[0] / 2 &&
            depth < front &&
            depth > -size[2] / 2 &&
            Math.abs(p.y - center[1]) <= size[1] / 2 + 0.02
          )
            return name;
        }
      },
      // Keep street schedules in fixed city coordinates across walking patch changes.
      streets: {
        city,
        origin,
        inverse,
        roads: plan.roads,
        urban,
        crossable(x: number, z: number, y: number) {
          if (!urbanWater(city, x, z)) return true;
          return spans.some(({ center, width, depth, grade, c, s }) => {
            const dx = x - center[0],
              dz = z - center[2],
              v = dx * s + dz * c;
            return (
              Math.abs(dx * c - dz * s) <= width / 2 &&
              Math.abs(v) <= depth / 2 &&
              Math.abs(y - center[1] + grade * v) < 0.15
            );
          });
        },
        collectSolids,
        apron,
        pads: station?.ports ?? [],
      },
      support(floor: Tread, dry: boolean, referenceY?: number) {
        const { x, z, height: y } = floor;
        p.set(x, y, z).applyQuaternion(local).add(origin);
        // Intersect this patch's vertical with the authored plane, including
        // its yaw and slope. This keeps ramp seams fixed across grid changes.
        let deckY = -Infinity,
          curb = -Infinity;
        const water = urban && urbanWater(city, p.x, p.z);
        for (const { center, width, depth, grade, c, s } of decks) {
          const dx = p.x - center[0],
            dz = p.z - center[2];
          const rise =
            (center[1] - p.y - grade * (dx * s + dz * c)) /
            (vertical.y + grade * (vertical.x * s + vertical.z * c));
          const u = dx + rise * vertical.x,
            v = dz + rise * vertical.z;
          const edge = Math.max(
            Math.abs(u * c - v * s) - width / 2,
            Math.abs(u * s + v * c) - depth / 2,
          );
          if (edge > 1e-6) {
            if (!water && dry && grade === 0 && center[1] <= 0.6 && edge < 1.5)
              curb = Math.max(curb, y + rise - edge * 0.4);
            continue;
          }
          const height = y + rise;
          if (height <= deckY || (referenceY !== undefined && height > referenceY + 0.18)) continue;
          deckY = height;
          floor.grade = grade;
        }
        // Only a surveyed deck can carry feet across an open canal. Never
        // turn the terrain or underlying road into an invisible water floor.
        if (deckY !== -Infinity) {
          floor.height = deckY;
          return floor;
        }
        if (!dry || water) return;
        let top = p.y;
        for (const lot of lots) {
          const dx = p.x - lot.x,
            dz = p.z - lot.z;
          const a = (dx * lot.t - dz * lot.w) / lot.det,
            b = (dz * lot.u - dx * lot.v) / lot.det;
          if (a >= 0 && b >= 0 && a + b <= 1) top = Math.max(top, lot.height);
        }
        // Ease the low curb over one stride at each edge, including intersections.
        for (const road of roads) {
          const dx = p.x - road.center[0],
            dz = p.z - road.center[2],
            a = road.axis;
          const edge = Math.max(
            0,
            Math.abs(dx * a.x + dz * a.z) - road.size[0] / 2,
            Math.abs(dz * a.x - dx * a.z) - road.size[2] / 2,
          );
          top = Math.max(top, road.center[1] + road.size[1] / 2 - edge * 0.4);
        }
        if (apron) {
          const edge = Math.max(
            0,
            Math.abs(p.x) - apron.halfWidth,
            Math.abs(p.z - apron.centerZ) - apron.halfLength,
          );
          top = Math.max(top, apron.height - edge * 0.4);
        }
        floor.height = Math.max(curb, y + (top - p.y) / vertical.y);
        return floor;
      },
    };
  }
}
