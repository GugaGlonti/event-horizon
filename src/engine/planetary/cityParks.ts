import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { generateCityLayout } from './cityLayout';
import { surfaceDirection, tangentFrame } from './coordinates';
import type { SettlementDefinition } from './environmentTypes';
import { range } from './surfaceNoise';

const parkLayouts = new WeakMap<SettlementDefinition, ReturnType<typeof cityParks>>();
const parkFrames = new WeakMap<CelestialDefinition, ReturnType<typeof cityFrames>>();

function cityFrames(body: CelestialDefinition) {
  return (body.settlements ?? []).flatMap((city) => {
    if (city.kind === 'outpost') return [];
    const direction = surfaceDirection(city.latitude, city.longitude);
    return [{ city, direction, inverse: tangentFrame(direction).invert() }];
  });
}

/** Place green pockets in the leftover space of the same districts used by collision. */
export function cityParks(city: SettlementDefinition) {
  const { blocks, roads, collisionBoxes } = generateCityLayout(city);
  const parks = [];
  const limit = city.kind === 'capital' ? 24 : 10;
  for (const {
    center: [x, , z],
    districtId,
    size,
  } of blocks.filter((block) => block.garden)) {
    if (districtId === 'industry' || districtId === 'spaceport') continue;
    const radius = Math.max(12, Math.min(32, size * 0.08));
    const forbidden = radius + 14;
    if (z + forbidden > city.radius * 0.29 && Math.abs(x) < 315 + forbidden) continue;
    if (Math.hypot(x, z) < 94 + forbidden) continue;
    if (
      collisionBoxes.some(
        ({ center, size }) =>
          Math.hypot(x - center[0], z - center[2]) < forbidden + Math.hypot(size[0], size[2]) * 0.5,
      )
    )
      continue;
    if (
      roads.some(({ center, size, orientation }) => {
        const dx = x - center[0],
          dz = z - center[2],
          c = 1 - 2 * orientation[1] ** 2,
          s = 2 * orientation[1] * orientation[3];
        return (
          Math.abs(c * dx - s * dz) < forbidden + size[0] * 0.5 &&
          Math.abs(s * dx + c * dz) < forbidden + size[2] * 0.5
        );
      })
    )
      continue;
    parks.push({ x, z, radius });
    if (parks.length === limit) break;
  }
  return parks;
}

export function cityParkCover(body: CelestialDefinition, direction: Readonly<Vector3>) {
  if (!body.settlements?.length || (body.archetype !== 'temperate' && body.archetype !== 'oceanic'))
    return 0;
  let cities = parkFrames.get(body);
  if (!cities) {
    cities = cityFrames(body);
    parkFrames.set(body, cities);
  }
  for (const { city, direction: center, inverse } of cities) {
    let remaining = center.distanceToSquared(direction) * body.radius ** 2;
    if (remaining > city.radius ** 2) continue;
    let parks = parkLayouts.get(city);
    if (!parks) {
      parks = cityParks(city);
      parkLayouts.set(city, parks);
    }
    const offset = new Vector3()
      .subVectors(direction, center)
      .multiplyScalar(body.radius + city.elevation)
      .applyQuaternion(inverse);
    for (const { x, z, radius } of parks) {
      remaining = (x - offset.x) ** 2 + (z - offset.z) ** 2;
      if (remaining < radius ** 2) return 1 - range(0.62, 1, Math.sqrt(remaining) / radius);
    }
  }
  return 0;
}
