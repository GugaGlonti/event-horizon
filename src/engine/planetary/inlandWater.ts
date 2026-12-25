import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection } from './coordinates';
import type { SurfacePointDefinition } from './planetTypes';
import { range, surfaceNoise } from './surfaceNoise';

type LakePoint = SurfacePointDefinition & { lake: NonNullable<SurfacePointDefinition['lake']> };

interface InlandLake {
  point: LakePoint;
  direction: Vector3;
  waterDot: number;
  terrainDot: number;
  outlet?: {
    forward: Vector3;
    right: Vector3;
    lip: number;
    width: number;
    run: number;
    drop: number;
  };
}

const lakesByBody = new WeakMap<CelestialDefinition, readonly InlandLake[]>();

export function inlandLakes(body: CelestialDefinition) {
  const cached = lakesByBody.get(body);
  if (cached) return cached;
  const lakes = (body.pointsOfInterest ?? [])
    .filter((point): point is LakePoint => Boolean(point.lake))
    .map((point): InlandLake => {
      const direction = surfaceDirection(point.latitude, point.longitude);
      const lip = point.lake.radius * 1.15;
      const lake = {
        direction,
        point,
        waterDot: 1 - (lip / body.radius) ** 2 / 2,
        terrainDot: 1 - ((point.lake.radius * 1.7) / body.radius) ** 2 / 2,
      };
      const outlet = point.lake.outlet;
      if (!outlet) return lake;
      const east = new Vector3(-Math.sin(point.longitude), 0, Math.cos(point.longitude));
      const north = new Vector3().crossVectors(east, direction);
      const forward = north
        .multiplyScalar(Math.cos(outlet.heading))
        .addScaledVector(east, Math.sin(outlet.heading));
      const right = new Vector3().crossVectors(forward, direction).normalize();
      return { ...lake, outlet: { ...outlet, forward, right, lip } };
    });
  lakesByBody.set(body, lakes);
  return lakes;
}

export function waterLevel(body: CelestialDefinition, direction: Readonly<Vector3>) {
  let level = body.ocean?.level ?? -Infinity;
  for (const lake of inlandLakes(body))
    if (lake.direction.dot(direction) >= lake.waterDot)
      level = Math.max(level, lake.point.lake.level);
  return level;
}

export function shapeInlandBasins(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  elevation: number,
) {
  let height = elevation;
  for (const lake of inlandLakes(body)) {
    const dot = lake.direction.dot(direction);
    if (dot <= lake.terrainDot) continue;
    const { level, radius, depth } = lake.point.lake;
    const distance = (Math.sqrt(Math.max(0, 2 - 2 * dot)) * body.radius) / radius;
    const scale = body.radius / (radius * 0.21);
    const irregularity =
      surfaceNoise(
        direction.x * scale,
        direction.y * scale,
        direction.z * scale,
        (body.terrain?.seed ?? 1) + 4109,
      ) - 0.5;
    const bed = distance + irregularity * 0.24;
    const basin =
      level - depth * (1 - range(0.16, 0.88, bed)) + Math.min(depth, 64) * range(0.72, 1.08, bed);
    height += (basin - height) * (1 - range(1.09, 1.7, distance));
    const outlet = lake.outlet;
    if (outlet) {
      const downstream = outlet.forward.dot(direction) * body.radius - outlet.lip;
      const across = Math.abs(outlet.right.dot(direction)) * body.radius;
      const channel =
        (1 - range(outlet.width * 0.56, outlet.width * 1.3, across)) *
        range(-radius * 0.32, -radius * 0.13, downstream) *
        (1 - range(outlet.run * 0.95, outlet.run * 1.65, downstream));
      height += (outletBed(level, outlet, downstream) - height) * channel;
    }
  }
  return height;
}

export function outletBed(
  level: number,
  outlet: { run: number; drop: number },
  downstream: number,
) {
  return (
    level - 2 * (1 - range(-8, 0, downstream)) - outlet.drop * range(0, outlet.run, downstream)
  );
}
