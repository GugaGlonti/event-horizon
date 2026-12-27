import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { hasMarina, inMarina } from './cityPlan';
import { surfaceDirection, tangentFrame } from './coordinates';
import type { SurfacePointDefinition } from './planetTypes';
import { type RiverSample, riverAt } from './rivers';
import { range } from './surfaceNoise';
import { havenBankDistance, havenSurface, urbanWater } from './urbanWater';

type LakePoint = SurfacePointDefinition & { lake: NonNullable<SurfacePointDefinition['lake']> };

interface InlandLake {
  point: LakePoint;
  direction: Vector3;
  waterDot: number;
  terrainDot: number;
  longAxis: Vector3;
  shortAxis: Vector3;
  shorePhase: number;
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
      const east = new Vector3(-Math.sin(point.longitude), 0, Math.cos(point.longitude));
      const north = new Vector3().crossVectors(east, direction);
      const bearing = point.lake.bearing ?? 0;
      const longAxis = north
        .clone()
        .multiplyScalar(Math.cos(bearing))
        .addScaledVector(east, Math.sin(bearing));
      const shortAxis = new Vector3()
        .crossVectors(longAxis, direction)
        .multiplyScalar(1 / (point.lake.aspect ?? 1));
      const lake = {
        direction,
        point,
        waterDot: 1 - (lip / body.radius) ** 2 / 2,
        terrainDot: 1 - ((point.lake.radius * 1.7) / body.radius) ** 2 / 2,
        longAxis,
        shortAxis,
        shorePhase: ((body.terrain?.seed ?? 1) % 79) * 0.19,
      };
      const outlet = point.lake.outlet;
      if (!outlet) return lake;
      const forward = north
        .multiplyScalar(Math.cos(outlet.heading))
        .addScaledVector(east, Math.sin(outlet.heading));
      const right = new Vector3().crossVectors(forward, direction).normalize();
      return { ...lake, outlet: { ...outlet, forward, right, lip } };
    });
  lakesByBody.set(body, lakes);
  return lakes;
}

// A retained basin at the city datum. Compute the same tangent-plane coordinates
// as the planner, independent of body spin, GPU resolution and city residency.
function marinaFrame(body: CelestialDefinition) {
  return (body.settlements ?? [])
    .filter((city) => hasMarina(city) || city.id === 'pelagos-regional-2')
    .map((city) => {
      const up = surfaceDirection(city.latitude, city.longitude);
      const frame = tangentFrame(up);
      return {
        city,
        up,
        x: new Vector3(1, 0, 0).applyQuaternion(frame),
        z: new Vector3(0, 0, 1).applyQuaternion(frame),
      };
    });
}
const marinas = new WeakMap<CelestialDefinition, ReturnType<typeof marinaFrame>>();
function marinaFrames(body: CelestialDefinition) {
  let frame = marinas.get(body);
  if (frame === undefined) {
    frame = marinaFrame(body);
    marinas.set(body, frame);
  }
  return frame;
}

// Grasses bind the regraded coastal terraces. Leave the wet margin sandy,
// taper into native cover upslope and keep the open beach beyond the inlet.
export function havenPlanting(body: CelestialDefinition, direction: Readonly<Vector3>) {
  for (const { city, up, x, z } of marinaFrames(body)) {
    if (city.id !== 'pelagos-regional-2' || !city.survey) continue;
    const cos = up.dot(direction);
    if (cos < 1 - (city.radius / body.radius) ** 2) continue;
    const scale = (body.radius + city.elevation) / cos;
    const u = x.dot(direction) * scale,
      v = z.dot(direction) * scale;
    const shore = havenBankDistance(city, u, v);
    return range(3, 24, shore) * (1 - range(135, 275, shore)) * (1 - range(790, 1120, u));
  }
  return 0;
}

function marinaLevel(body: CelestialDefinition, direction: Readonly<Vector3>) {
  for (const entry of marinaFrames(body)) {
    const { city, up, x, z } = entry;
    const cosine = up.dot(direction);
    if (cosine < 1 - (city.radius / body.radius) ** 2) continue;
    const scale = (body.radius + city.elevation) / cosine;
    const u = x.dot(direction) * scale,
      v = z.dot(direction) * scale;
    if (inMarina(city, u, v)) return scale - body.radius + 0.15;
    if (urbanWater(city, u, v))
      return scale - body.radius + havenSurface(city.survey, u, v) / cosine;
  }
  return -Infinity;
}

export function waterLevel(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  river: RiverSample | null | undefined = riverAt(body, direction),
) {
  let level = Math.max(body.ocean?.level ?? -Infinity, marinaLevel(body, direction));
  for (const lake of inlandLakes(body))
    if (lake.direction.dot(direction) >= lake.waterDot)
      level = Math.max(level, lake.point.lake.level);
  if (river && river.distance < river.halfWidth) level = Math.max(level, river.level);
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
    const bed = basinFloor(
      depth,
      (lake.longAxis.dot(direction) * body.radius) / radius,
      (lake.shortAxis.dot(direction) * body.radius) / radius,
      lake.shorePhase,
    );
    const basin = level + bed;
    // A perched basin needs an apron below the moraine. Preserve the rim and
    // spillway while broadening the descent on the exposed valley side.
    const toe = 1 - range(0.92, 1.7, distance);
    const apron = Math.max(0, level - height) * toe * 0.43;
    height += apron;
    height += (basin - height) * (1 - range(1.02, 1.67, distance));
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

/** A scalloped glacial basin. The water material uses this profile for local bathymetry. */
export function basinFloor(depth: number, along: number, across: number, phase: number) {
  const azimuth = Math.atan2(across, along);
  const rim =
    1 +
    0.17 * Math.sin(azimuth * 3 + phase) +
    0.105 * Math.cos(azimuth * 5 - phase) +
    0.048 * Math.sin(azimuth * 8 + phase * 0.7);
  const bed = Math.hypot(along, across) / rim;
  return -depth * (1 - range(0.14, 0.89, bed)) + Math.min(depth, 64) * range(0.7, 1.12, bed);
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
