import type { CityLayout } from '@/engine/planetary/cityLayout';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { advanceBlend } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export class DistrictResidency {
  readonly weights = new Map<string, number>();

  update(wanted: readonly string[], delta: number) {
    const target = new Set(wanted);
    for (const [id, weight] of this.weights) {
      const next = advanceBlend(weight, target.has(id) ? 1 : 0, delta, 0.48);
      if (next === 0 && !target.has(id)) this.weights.delete(id);
      else this.weights.set(id, next);
    }
    let admitted = 0;
    for (const id of wanted) {
      if (this.weights.size === 16 || admitted === 3) break;
      if (this.weights.has(id)) continue;
      this.weights.set(id, 0);
      admitted++;
    }
    return [...this.weights.keys()];
  }
}

/** Rank occupied addresses by the closest frontage, including vertical
 * separation on a slope. Vacant surveyed lots never consume a detail slot. */
export function occupiedDistricts(
  layout: Pick<CityLayout, 'buildings'>,
  pilot: { x: number; y: number; z: number },
) {
  const nearest = new Map<string, number>();
  for (const b of layout.buildings) {
    if (b.landmark || b.blockId.startsWith('spaceport-')) continue;
    const [x, y, z] = b.center,
      [w, h, d] = b.size;
    const dx = x - pilot.x,
      dz = z - pilot.z,
      s = b.orientation?.[1] ?? 0,
      c = b.orientation?.[3] ?? 1;
    const u = (1 - 2 * s * s) * dx - 2 * c * s * dz,
      v = 2 * c * s * dx + (1 - 2 * s * s) * dz;
    const distance =
      Math.max(0, Math.abs(u) - w * 0.5) ** 2 +
      Math.max(0, Math.abs(v) - d * 0.5) ** 2 +
      Math.max(0, Math.abs(pilot.y - y) - h * 0.5) ** 2;
    if (distance < (nearest.get(b.blockId) ?? 1800 ** 2)) nearest.set(b.blockId, distance);
  }
  return [...nearest]
    .sort((a, b) => a[1] - b[1])
    .slice(0, 16)
    .map(([id]) => id);
}

/** On ocean worlds the sea gives a guaranteed blocker. Add both horizon
 * distances and a margin for the furthest edge and highest ambient courier.
 * An occluded neighbour keeps its orbital data but no detail batches. */
export function cityInRange(
  city: SettlementDefinition,
  body: CelestialDefinition,
  distance: number,
  eyeRadius: number,
  active: boolean,
) {
  if (distance > (active ? 114000 : 106000)) return false;
  if (!body.ocean || distance < 18000) return true;
  const sea = body.radius + body.ocean.level;
  const top = body.radius + city.elevation + 1350;
  const tangent = (r: number) => Math.sqrt(Math.max(0, (r - sea) * (r + sea)));
  return (
    distance < tangent(eyeRadius) + tangent(top) + 2 * city.radius + 1350 + (active ? 4000 : 0)
  );
}
