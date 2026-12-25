import { Quaternion, Vector3 } from '@/engine/math/linear';
import { HYPERSPACE_MOTION, HYPERSPACE_TIMING } from '@/engine/navigation/HyperspaceController';
import {
  departureObstruction,
  departureWindow,
  jumpBodyRadius,
  jumpStationBounds,
  planDepartureDirection,
  routeOrientation,
  travelDirection,
} from '@/engine/navigation/hyperspaceRoute';
import { traceStation } from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';

const WAYPOINT_CLEARANCE_MARGIN = 150;

/** Find the shortest clear local escape among bounded capsule-boundary candidates.
 * A launch point is outside every obstacle swept backwards along the departure lane.
 * Suggestions never steer or move the ship, and the actual launch is revalidated.
 */
export function findDepartureWaypoint(
  world: SystemRuntime,
  start: Readonly<Vector3>,
  direction: Readonly<Vector3>,
  distance: number,
  horizon = HYPERSPACE_TIMING.ALIGNMENT + HYPERSPACE_TIMING.ACCELERATING,
) {
  const volumes = world.definition.bodies.flatMap((body) => {
    const center = world.positions.get(body.id);
    return center
      ? [{ center, radius: jumpBodyRadius(world, body, horizon) + WAYPOINT_CLEARANCE_MARGIN }]
      : [];
  });
  for (const station of world.definition.stations ?? []) {
    const bounds = jumpStationBounds(world, station, horizon);
    volumes.push({ center: bounds.center, radius: bounds.radius + WAYPOINT_CLEARANCE_MARGIN });
  }
  const orientation = routeOrientation(direction);
  const right = new Vector3(1, 0, 0).applyQuaternion(orientation);
  const up = new Vector3(0, 1, 0).applyQuaternion(orientation);
  const closest = new Vector3();
  const outward = new Vector3();
  let best: Vector3 | null = null;
  let shortest = Infinity;
  for (let seed = 0; seed < 10; seed++) {
    const point = new Vector3().copy(start);
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const volume of volumes) {
        const along = Math.max(
          0,
          Math.min(distance, new Vector3().subVectors(volume.center, point).dot(direction)),
        );
        closest.copy(volume.center).addScaledVector(direction, -along);
        outward.subVectors(point, closest);
        if (outward.lengthSq() >= volume.radius ** 2) continue;
        if (seed === 1) outward.copy(direction).negate();
        else if (seed > 1) {
          outward
            .normalize()
            .addScaledVector(right, Math.cos((seed * Math.PI) / 4) * 0.6)
            .addScaledVector(up, Math.sin((seed * Math.PI) / 4) * 0.6);
        }
        if (outward.lengthSq() < 1e-9) outward.copy(direction).negate();
        point.copy(closest).addScaledVector(outward.normalize(), volume.radius + 1);
        moved = true;
      }
      if (!moved) break;
    }
    const length = point.distanceTo(start);
    if (length >= shortest || departureObstruction(world, point, direction, distance, horizon))
      continue;
    const delta = new Vector3().subVectors(point, start);
    const heading = delta.clone().normalize();
    const clear = volumes.every(({ center, radius }) => {
      const offset = new Vector3().subVectors(start, center);
      // A pilot already within the atmosphere can leave it continuously.
      if (offset.lengthSq() < radius ** 2) return offset.dot(delta) >= 0;
      const along = Math.max(0, Math.min(length, -offset.dot(heading)));
      return (
        closest.copy(start).addScaledVector(heading, along).distanceToSquared(center) >= radius ** 2
      );
    });
    if (!clear || traceStation(world, start, point, 20)) continue;
    shortest = length;
    best = point;
  }
  return best;
}

export function departureBearing(
  start: Readonly<Vector3>,
  orientation: Readonly<Quaternion>,
  waypoint: Readonly<Vector3>,
) {
  const local = new Vector3()
    .subVectors(waypoint, start)
    .normalize()
    .applyQuaternion(new Quaternion().copy(orientation).invert());
  let x = local.x / Math.max(0.12, -local.z);
  const y = -local.y / Math.max(0.12, -local.z);
  if (local.z > 0 && Math.abs(x) + Math.abs(y) < 0.001) x = 1;
  const edge = Math.max(1, Math.abs(x), Math.abs(y));
  return { bearingX: x / edge, bearingY: y / edge, behind: local.z > 0 };
}

/** Derive an escape point from catalogue data and the current ship position. */
export function departureWaypoint(
  world: SystemRuntime,
  start: Readonly<Vector3>,
  destination: StarSystemDefinition,
) {
  const direction = travelDirection(world.definition, destination);
  const horizon = departureWindow(world.definition, destination);
  const distance = HYPERSPACE_MOTION.entryDistanceM;
  const nearby = findDepartureWaypoint(world, start, direction, 0, horizon);
  if (nearby && planDepartureDirection(world, nearby, direction, distance, horizon)) return nearby;
  return findDepartureWaypoint(world, start, direction, distance, horizon);
}
