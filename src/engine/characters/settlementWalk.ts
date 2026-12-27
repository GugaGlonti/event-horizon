import { Quaternion, Vector3 } from '@/engine/math/linear';
import { settlementSpaceport } from '@/engine/planetary/cities';
import { GARDEN_STRIDE, gardenRows } from '@/engine/planetary/cityGardens';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { transitSolids } from '@/engine/planetary/urbanTransit';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { cityTransit } from './cityTransit';
import type { Tread } from './deck';
import { apronY } from './publicWing';
import { streetSurface, surveySurfaces } from './streetSurface';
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

function survey(city: SettlementDefinition, body: CelestialDefinition) {
  const layout = generateCityLayout(city);
  const rows = gardenRows(city, layout, body);
  const urban = urbanPlan(city);
  const surfaces = surveySurfaces(city, layout, urban);
  const foundations = layout.foundations ?? [];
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
  return { rows, surfaces, urban, transit, interiors, foundations };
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
      plan = survey(city, body);
      plans.set(city, plan);
    }
    const { support, crossable } = streetSurface(plan.surfaces, origin, local, reach);
    const boxes = (station ?? settlementSpaceport(body, city)).boxes;
    const p = new Vector3();
    const rows = plan.rows;
    const { urban, transit: track, foundations } = plan;
    const normal = new Vector3(0, 1, 0).applyQuaternion(inverse);
    function collectSolids(reach: number, obstacles: WalkingObstacle[], residents = false) {
      for (const box of boxes) {
        // Flight envelopes enclose whole buildings. Walkers use the walls,
        // doorways and roof clearances from the shared detailed plan below.
        if (box.urbanId && !box.urbanId.startsWith('pier/')) continue;
        const [x, y, z] = box.center,
          [w, h, d] = box.size;
        const base = y - h / 2;
        if (Math.hypot(x - origin.x, z - origin.z) > reach + Math.hypot(w, d) * 0.5) continue;
        const rotation = inverse.clone();
        if (box.orientation) rotation.multiply(new Quaternion().fromArray(box.orientation));
        // Project from the base so a tower's height cannot move its street footprint.
        const point = new Vector3(x, base, z).sub(origin).applyQuaternion(inverse);
        point.y += h / 2;
        obstacles.push(
          uprightBox(
            box.buildingId ?? box.urbanId ?? `${city.id}/apron`,
            point,
            new Vector3(w / 2, h / 2, d / 2),
            rotation,
          ),
        );
      }
      // A retaining wall blocks walking into the excavated side. Leave the
      // top step clear for paws approaching along the adjacent sloped walk.
      for (const {
        id,
        center: [x, y, z],
        width,
        depth,
        yaw,
        bottom,
      } of foundations) {
        const height = y - bottom - 0.15;
        if (
          height <= 0 ||
          Math.hypot(x - origin.x, z - origin.z) > reach + Math.hypot(width, depth) / 2
        )
          continue;
        const point = new Vector3(x, y, z).sub(origin).applyQuaternion(inverse);
        // Walls use upright proxies. The centre of a long slab can sit
        // metres above the far end in a rotated tangent patch. Keep the
        // cap below the lowest projected top in this patch's footprint.
        const tilt = reach * Math.hypot(normal.x, normal.z);
        point.y = (y - origin.y - tilt) / normal.y - 0.15 - height / 2;
        const turn = yaw / 2;
        const rotation = inverse
          .clone()
          .multiply(new Quaternion(0, Math.sin(turn), 0, Math.cos(turn)));
        obstacles.push(
          uprightBox(
            `${city.id}/foundation/${id}`,
            point,
            new Vector3(width / 2, height / 2, depth / 2),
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
        p.set(rows[i] ?? 0, rows[i + 5] ?? 0, rows[i + 1] ?? 0).sub(origin);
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
        roads: plan.surfaces.roads,
        urban,
        port: foundations.find((f) => f.kind === 'port'),
        crossable,
        collectSolids,
        apron: plan.surfaces.apron,
        pads: station?.ports ?? [],
      },
      support,
    };
  }
}
