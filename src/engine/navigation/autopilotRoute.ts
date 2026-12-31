import { MathUtils, Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { maximumTerrainHeight } from '@/engine/planetary/terrain';
import { AUTOPILOT_HANDLING } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import { stationExtent, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { routeStop } from './autopilotSpeed';
import { AUTOPILOT_MAX_POINTS, RouteTurn, roundedRoute } from './autopilotTurns';
import { PlanetaryArc } from './planetaryArc';

type RingBand = {
  normal: Vector3;
  inner: number;
  outer: number;
};

export type TrafficContact = {
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly radius: number;
};

export const PLAN_INTERVAL: number = AUTOPILOT_HANDLING.planInterval;
const DETOUR_AXES = [
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, -1, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
];

/** Test the radial extent of the segment while it is within the padded ring plane. */
function crossesRing(from: Vector3, delta: Vector3, ring: RingBand, padding: number) {
  const height = from.dot(ring.normal);
  const rise = delta.dot(ring.normal);
  const halfThickness = padding + 60;
  let start = 0;
  let end = 1;
  if (Math.abs(rise) < 0.001) {
    if (Math.abs(height) > halfThickness) return false;
  } else {
    const low = (-halfThickness - height) / rise;
    const high = (halfThickness - height) / rise;
    start = Math.max(start, Math.min(low, high));
    end = Math.min(end, Math.max(low, high));
    if (start > end) return false;
  }
  const radial = from.clone().addScaledVector(ring.normal, -height);
  const radialDelta = delta.clone().addScaledVector(ring.normal, -rise);
  const at = (u: number) => radial.clone().addScaledVector(radialDelta, u).lengthSq();
  const lengthSquared = radialDelta.lengthSq();
  const closest =
    lengthSquared > 0
      ? MathUtils.clamp(-radial.dot(radialDelta) / lengthSquared, start, end)
      : start;
  return (
    at(closest) <= (ring.outer + padding) ** 2 &&
    Math.max(at(start), at(end)) >= Math.max(0, ring.inner - padding) ** 2
  );
}

interface Blocker {
  center: Vector3;
  radius: number;
  name: string;
}

type Clear = (from: Vector3, to: Vector3) => boolean;

// Follow the short arc in the plane containing both endpoints. Lift the chords
// just enough to clear the shell, then remove every gate with a clear bypass.
function arc(start: Vector3, end: Vector3, blocker: Blocker, clear: Clear) {
  const { center, radius } = blocker;
  const from = start.clone().sub(center).normalize();
  const to = end.clone().sub(center).normalize();
  const cosine = MathUtils.clamp(from.dot(to), -1, 1);
  const angle = Math.acos(cosine);
  const tangent = to.clone().addScaledVector(from, -cosine);
  if (tangent.lengthSq() < 1e-8)
    tangent.crossVectors(
      from,
      Math.abs(from.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0),
    );
  tangent.normalize();
  const count = Math.max(1, Math.ceil(angle / (Math.PI / 7)));
  const step = angle / count;
  const altitude = (radius + 100) / Math.cos(step / 2);
  const gates: Vector3[] = [];
  for (let i = 0; i <= count; i++) {
    gates.push(
      center
        .clone()
        .addScaledVector(from, altitude * Math.cos(i * step))
        .addScaledVector(tangent, altitude * Math.sin(i * step)),
    );
  }
  let previous = start;
  const path: Vector3[] = [];
  for (let i = 0; i < gates.length; ) {
    if (clear(previous, end)) return path;
    let j = gates.length - 1;
    let candidate = gates[j];
    while (j >= i && candidate && !clear(previous, candidate)) candidate = gates[--j];
    if (j < i || !candidate) return null;
    previous = candidate;
    path.push(previous);
    i = j + 1;
  }
  return clear(previous, end) ? path : null;
}

function detour(start: Vector3, end: Vector3, blocker: Blocker, clear: Clear) {
  const course = end.clone().sub(start).normalize();
  let best = Infinity;
  let route: Vector3[] | null = null;
  for (const axis of DETOUR_AXES) {
    const side = axis.clone().addScaledVector(course, -axis.dot(course)).normalize();
    if (!side.lengthSq()) continue;
    for (const factor of [1.18, 1.65]) {
      const middle = blocker.center.clone().addScaledVector(side, blocker.radius * factor);
      const near = middle.clone().addScaledVector(course, -blocker.radius);
      const far = middle.clone().addScaledVector(course, blocker.radius);
      const shortcut = start.distanceTo(middle) + middle.distanceTo(end);
      if (shortcut < best && clear(start, middle) && clear(middle, end)) {
        best = shortcut;
        route = [middle];
      }
      const length = start.distanceTo(near) + near.distanceTo(far) + far.distanceTo(end);
      if (length < best && clear(start, near) && clear(near, far) && clear(far, end)) {
        best = length;
        route = [near, far];
      }
    }
  }
  return route;
}

export function planRoute(
  world: SystemRuntime,
  position: Vector3,
  velocity: Vector3,
  next: Vector3,
  radius: number,
  traffic: readonly TrafficContact[],
  existing: Vector3[],
  ship: FlightController,
  turn: RouteTurn | null,
  previousArc: PlanetaryArc | null,
) {
  const terrain = new PlanetaryEnvironment(world);
  const padding = radius + 24;
  const volumes = world.definition.bodies.flatMap((body) => {
    const center = world.positions.get(body.id);
    if (!center) return [];
    const physical = body.radius + maximumTerrainHeight(body);
    const velocity = world
      .bodyPositionAt(body, world.time + PLAN_INTERVAL, new Vector3())
      .sub(center)
      .divideScalar(PLAN_INTERVAL);
    const ring: RingBand | null = body.rings
      ? {
          normal: new Vector3(
            0,
            Math.cos(body.rings.tilt),
            Math.sin(body.rings.tilt),
          ).applyQuaternion(bodyRotation(body, world.time)),
          inner: body.radius * body.rings.inner,
          outer: body.radius * body.rings.outer,
        }
      : null;

    return [
      {
        center,
        velocity,
        radius: physical + padding,
        terrainId: body.terrain ? body.id : null,
        name: body.name,
        ring,
      },
    ];
  });
  for (const rock of world.definition.fixedAsteroids ?? [])
    volumes.push({
      center: new Vector3().fromArray(rock.position),
      velocity: new Vector3(),
      radius: rock.radius + padding,
      name: 'Asteroid',
      terrainId: null,
      ring: null,
    });

  const obstruction = (from: Vector3, to: Vector3, seconds = 0, extra = 0) => {
    const segment = new Vector3().subVectors(to, from);
    return volumes.find((volume) => {
      const offset = new Vector3().subVectors(from, volume.center);
      const relative = segment.clone().addScaledVector(volume.velocity, -seconds);

      if (volume.ring && crossesRing(offset, relative, volume.ring, padding + extra)) return true;
      if (volume.terrainId) {
        const low = offset.lengthSq() < volume.radius ** 2;
        const clearance = (low ? radius : padding) + extra;
        return !!terrain.forecastImpact(from, to, seconds, {
          bodyId: volume.terrainId,
          clearance,
          elapsed: 0,
        });
      }
      if (offset.lengthSq() < volume.radius ** 2 && offset.dot(relative) >= 0) return false;
      return (
        sweepSphere(
          offset.x,
          offset.y,
          offset.z,
          relative.x,
          relative.y,
          relative.z,
          volume.radius + extra,
        ) !== null
      );
    });
  };
  const stationBlocked = (from: Vector3, to: Vector3, seconds = 0, extra = 0) =>
    traceStation(world, from, to, radius + 12 + extra, seconds, 'start');
  const speed = velocity.length();
  const stoppingRange = routeStop(ship, speed);
  // Only the distance the ship would actually cover under braking is relevant
  // for a solid beyond the planned stop. Keep the longer crossing-traffic horizon.
  const stopTime = stoppingRange / Math.max(speed, 1);
  const horizon = Math.max(3, stopTime);
  const coasting = position.clone().addScaledVector(velocity, stopTime);
  const hazard = obstruction(position, coasting, stopTime);
  const brake = speed > 1 && Boolean(hazard || stationBlocked(position, coasting, stopTime));
  const nearby: Blocker[] = [];
  for (const ship of traffic) {
    const offset = position.clone().sub(ship.position);
    const travel = velocity.clone().sub(ship.velocity).multiplyScalar(horizon);
    // Adjacent launches can be only 90 m apart. Grow the margin with
    // closing speed, not the absolute speed of a formation.
    const closingSpeed = Math.max(
      0,
      -offset.dot(travel) / (Math.max(1, offset.length()) * horizon),
    );
    const clearance = radius + ship.radius + Math.min(45, 12 + closingSpeed * 0.12);
    if (
      offset.dot(travel) < 0 &&
      sweepSphere(offset.x, offset.y, offset.z, travel.x, travel.y, travel.z, clearance) !== null
    )
      return { reason: 'Traffic ahead / braking' };
    const relativeSpeedSquared = travel.lengthSq() / (horizon * horizon);
    const closest =
      relativeSpeedSquared > 0 ? -offset.dot(travel) / (horizon * relativeSpeedSquared) : 0;
    if (
      ship.velocity.lengthSq() < 25 &&
      offset.lengthSq() < (stoppingRange + Math.max(1500, speed * 5)) ** 2
    )
      nearby.push({
        center: ship.position.clone(),
        radius: clearance + Math.min(50, speed * 0.1),
        name: 'Traffic',
      });
    else if (
      closest > horizon &&
      closest < horizon + 5 &&
      offset.addScaledVector(travel, closest / horizon).length() < clearance
    )
      nearby.push({
        center: ship.position.clone().addScaledVector(ship.velocity, closest),
        radius: clearance + 50,
        name: 'Traffic',
      });
  }
  const trafficBlock = (from: Vector3, to: Vector3, extra = 0) =>
    nearby.find(({ center, radius }) => {
      const p = from.clone().sub(center),
        d = to.clone().sub(from);
      return p.dot(d) < 0 && sweepSphere(p.x, p.y, p.z, d.x, d.y, d.z, radius + extra) !== null;
    });
  const direct = (from: Vector3, to: Vector3, extra = 0) =>
    !obstruction(from, to, 0, extra) &&
    !stationBlocked(from, to, 0, extra) &&
    !trafficBlock(from, to, extra);
  // Once established on a planetary approach, keep the same descent profile
  // even when a straight chord first clears the horizon.
  const body = obstruction(position, next);
  const planet = previousArc
    ? volumes.find((volume) => volume.center === previousArc.center)
    : body;
  if (planet && planet.radius > 2000 && next.distanceTo(planet.center) < planet.radius + 30000) {
    for (const overhead of previousArc?.overhead ? [true] : [false, true]) {
      const curve = new PlanetaryArc(planet.center, overhead);
      if (curve.build(position, next, planet.radius, direct, ship, previousArc))
        return { path: [], points: curve.points, turn: null, arc: curve, brake };
    }
  }
  let path: Vector3[] | null = null;
  // Finish a turn already in progress if its remaining sweep is still clear.
  // Its control point is never a mandatory waypoint.
  if (turn && turn.progress(position) >= 0) {
    if (
      turn.progress(position) < 1 &&
      existing.slice(1).every((p, i) => direct(p, existing[i + 2] ?? next))
    ) {
      const curve = roundedRoute(position, existing, next, direct, turn);
      if (curve.turn === turn) return { path: existing, ...curve, brake };
    }
    existing = existing.slice(1);
    turn = null;
  }
  if (!body && !stationBlocked(position, next) && !trafficBlock(position, next)) {
    // When a shortcut opens before the bend, join it from the current
    // velocity instead of snapping the commanded heading to the new bearing.
    if (turn && speed > 30 && !brake) {
      const course = next.clone().sub(position);
      const along = velocity.dot(course) / (speed * Math.max(1, course.length()));
      const lead = Math.min(speed * 1.6, course.length() * 0.3);
      if (along > 0 && along < 0.999 && lead > 10) {
        const pivot = position.clone().addScaledVector(velocity, lead / speed);
        const join = new RouteTurn(position, pivot, next, lead);
        const points = join.sample(position, AUTOPILOT_MAX_POINTS - 2, direct);
        if (points && direct(join.exit, next))
          return { path: [pivot], points: [...points, next], turn: join, brake };
      }
    }
    return { path: [], points: [next], turn: null, brake };
  }
  for (let i = existing.length - 1; i >= 0; i--) {
    const pivot = existing[i];
    if (!pivot || !direct(position, pivot)) continue;
    const tail = existing.slice(i);
    if (tail.every((p, j) => direct(p, tail[j + 1] ?? next))) path = tail;
    break;
  }
  if (!path) {
    const hit = body ? null : stationBlocked(position, next);
    const station = hit && world.definition.stations?.find((item) => item.id === hit.stationId);
    const blocker =
      body ??
      (station
        ? {
            center: stationPose(world, station).position,
            radius: stationExtent(station) + padding,
            name: station.name,
          }
        : trafficBlock(position, next));
    if (!blocker) return { reason: 'Route obstructed / braking' };
    path = body && body.radius > 2000 ? arc(position, next, body, direct) : null;
    // Two horizons can obstruct the same leg, e.g. a site on the far side
    // of a moon seen from behind its planet. Join two bounded arcs in free space.
    for (const fraction of [0.5, 0.75, 0.25, 0.875, 0.125]) {
      if (path || !body) break;
      const middle = position.clone().lerp(next, fraction);
      const first = obstruction(position, middle),
        second = obstruction(middle, next);
      if (first && second && first !== second) {
        const left = arc(position, middle, first, direct);
        const right = arc(middle, next, second, direct);
        if (left && right) {
          path = [...left, middle, ...right];
          for (let i = path.length - 1; i >= 0; i--)
            if (direct(path[i - 1] ?? position, path[i + 1] ?? next)) path.splice(i, 1);
        }
      }
    }
    path ??= detour(position, next, blocker, direct);
    if (!path?.length) return { reason: `${blocker.name} blocks route / braking` };
  }
  return { path, ...roundedRoute(position, path, next, direct, turn), brake };
}
