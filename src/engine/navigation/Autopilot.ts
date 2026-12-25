import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { maximumTerrainHeight } from '@/engine/planetary/terrain';
import type { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput, type FlightInput } from '@/engine/simulation/flightTypes';
import {
  portPose,
  stationExtent,
  stationPose,
  traceStation,
} from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { navigationContacts } from './contacts';
import { HYPERSPACE_MOTION } from './HyperspaceController';
import { departureWaypoint } from './hyperspaceDeparture';
import {
  departureWindow,
  jumpBodyRadius,
  planDepartureDirection,
  travelDirection,
} from './hyperspaceRoute';

export interface AutopilotRequest {
  readonly kind: 'contact' | 'departure';
  readonly id: string;
  readonly revision: number;
}

export interface AutopilotReadout {
  readonly revision: number;
  readonly phase: 'flying' | 'arrived' | 'blocked';
  readonly path: readonly Position3[];
  readonly reason: string | null;
}

type RingBand = {
  normal: Vector3;
  inner: number;
  outer: number;
};

type TrafficContact = {
  readonly position: Readonly<Vector3>;
  readonly velocity: Readonly<Vector3>;
  readonly radius: number;
};

export const AUTOPILOT_MAX_POINTS = 3;
const PLAN_INTERVAL = 0.2;
const ARRIVAL_RANGE = 24;
const MANEUVER_LOOKAHEAD = 3;
const DETOUR_AXES = [
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, -1, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
];

export function manualSteering(input: Readonly<FlightInput>) {
  return !!(input.pitch || input.yaw || input.roll || input.strafe || input.lift);
}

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

/** Short, bounded route planning. The controller still owns acceleration, fuel and collisions. */
export class Autopilot {
  private request: AutopilotRequest | null = null;
  private world: SystemRuntime | null = null;
  private anchor: Vector3 | null = null;
  private goal: Vector3 | null = null;
  private detour: Vector3[] = [];
  private readonly goalVelocity = new Vector3();
  private readonly previousContactPosition = new Vector3();
  private path: Position3[] = [];
  private readonly position = new Vector3();
  private readonly velocity = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly direction = new Vector3();
  private readonly local = new Vector3();
  private readonly controls = createFlightInput();
  private phase: AutopilotReadout['phase'] = 'flying';
  private reason: string | null = null;
  private plannedAt = -Infinity;

  needsPlan(world: SystemRuntime) {
    return (
      this.world !== world ||
      (this.phase === 'flying' && world.time - this.plannedAt >= PLAN_INTERVAL)
    );
  }

  get plannedPath(): readonly Position3[] {
    return this.path;
  }

  get readout(): AutopilotReadout | null {
    if (!this.request) return null;
    return {
      revision: this.request.revision,
      phase: this.phase,
      path: this.path,
      reason: this.reason,
    };
  }

  clear() {
    this.request = null;
    this.world = null;
  }

  guide(
    request: AutopilotRequest | null,
    world: SystemRuntime,
    systems: readonly StarSystemDefinition[],
    ship: FlightController,
    input: Readonly<FlightInput>,
    radius: number,
    traffic: readonly TrafficContact[] = [],
    lockedWaypoint?: Readonly<{ x: number; y: number; z: number }>,
  ) {
    if (!request || manualSteering(input) || ship.flightMode !== 'travel') {
      this.clear();
      return null;
    }
    ship.copyTransform(this.position, this.orientation);
    ship.copyVelocity(this.velocity);
    const starting =
      this.world !== world ||
      this.request?.revision !== request.revision ||
      this.request.id !== request.id ||
      this.request.kind !== request.kind;
    if (starting) {
      this.request = request;
      this.world = world;
      this.phase = 'flying';
      this.reason = null;
      this.anchor = lockedWaypoint ? new Vector3().copy(lockedWaypoint) : null;
      this.goal = null;
      this.detour = [];
      this.path = [];
      this.goalVelocity.set(0, 0, 0);
      this.plannedAt = -Infinity;
    }
    if (ship.flightLocked || ship.surface.phase !== 'flying' || ship.fuelFraction <= 0) {
      this.block(ship.fuelFraction <= 0 ? 'Fuel depleted' : 'Ship unavailable');
      this.phase = 'blocked';
      return null;
    }
    if (this.phase !== 'flying') return null;
    if (this.needsPlan(world)) {
      this.plan(world, systems, request, radius, traffic);
      this.path = this.goal ? [...this.detour, this.goal].map((point) => point.toArray()) : [];
    }
    if (!this.goal) return null;

    const via = this.detour[0];
    const waypoint = via ?? this.goal;
    this.direction.subVectors(waypoint, this.position);
    if (!via) this.direction.addScaledVector(this.goalVelocity, world.time - this.plannedAt);
    const distance = this.direction.length();
    const capture = Math.max(ARRIVAL_RANGE, this.velocity.length() * 0.12);
    if (!via && distance <= capture && this.arrivalClear(world, systems, request)) {
      this.phase = 'arrived';
      return null;
    }
    if (!via)
      this.direction.addScaledVector(
        this.goalVelocity,
        Math.min(3, distance / Math.max(1, ship.speed)),
      );
    this.local.copy(this.direction).applyQuaternion(this.inverse.copy(this.orientation).invert());
    Object.assign(this.controls, input);
    this.controls.yaw = MathUtils.clamp(Math.atan2(this.local.x, -this.local.z) * 2, -1, 1);
    this.controls.pitch = MathUtils.clamp(
      Math.atan2(this.local.y, Math.hypot(this.local.x, this.local.z)) * 2,
      -1,
      1,
    );
    return this.controls;
  }

  private arrivalClear(
    world: SystemRuntime,
    systems: readonly StarSystemDefinition[],
    request: AutopilotRequest,
  ) {
    if (request.kind === 'contact') return true;
    const destination = systems.find((system) => system.id === request.id);
    return (
      !!destination &&
      planDepartureDirection(
        world,
        this.position,
        travelDirection(world.definition, destination),
        HYPERSPACE_MOTION.entryDistanceM,
        departureWindow(world.definition, destination),
      ) !== null
    );
  }

  private block(reason: string) {
    this.phase = 'blocked';
    this.reason = reason;
    this.goal = null;
    this.detour = [];
    this.path = [];
  }

  private plan(
    world: SystemRuntime,
    systems: readonly StarSystemDefinition[],
    request: AutopilotRequest,
    radius: number,
    traffic: readonly TrafficContact[],
  ) {
    const next = this.destination(world, systems, request);
    const elapsed = world.time - this.plannedAt;
    this.plannedAt = world.time;
    if (!next) return this.block('Destination unavailable');
    const center = request.kind === 'contact' ? world.positions.get(request.id) : null;
    if (center) {
      if (this.goal && Number.isFinite(elapsed))
        this.goalVelocity.subVectors(center, this.previousContactPosition).divideScalar(elapsed);
      this.previousContactPosition.copy(center);
    }
    this.goal = next;

    const padding = radius + 50;
    const volumes = world.definition.bodies.flatMap((body) => {
      const center = world.positions.get(body.id);
      if (!center) return [];
      const physical = Math.max(
        body.radius + maximumTerrainHeight(body),
        body.radius * (body.rings?.outer ?? 1),
      );
      const envelope = jumpBodyRadius(world, body, 0);
      const safeRadius =
        next.distanceToSquared(center) <= (envelope + padding) ** 2 ? physical : envelope;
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
      const solid = body.radius + maximumTerrainHeight(body) + padding;
      return [
        {
          center,
          velocity,
          radius: safeRadius + padding,
          name: body.name,
          ring,
          solid,
        },
      ];
    });
    for (const rock of world.definition.fixedAsteroids ?? [])
      volumes.push({
        center: new Vector3().fromArray(rock.position),
        velocity: new Vector3(),
        radius: rock.radius + padding,
        name: 'Asteroid',
        ring: null,
        solid: rock.radius + padding,
      });

    const obstruction = (from: Vector3, to: Vector3, seconds = 0) => {
      const segment = new Vector3().subVectors(to, from);
      return volumes.find((volume) => {
        const offset = new Vector3().subVectors(from, volume.center);
        const relative = segment.clone().addScaledVector(volume.velocity, -seconds);
        const startsInside = offset.lengthSq() < volume.radius ** 2;
        if (volume.ring && startsInside && crossesRing(offset, relative, volume.ring, padding))
          return true;
        const clearance = volume.ring && startsInside ? volume.solid : volume.radius;
        // Allow a ship already inside a conservative shell to leave it heading outwards.
        if (offset.lengthSq() < clearance ** 2 && offset.dot(relative) >= 0) return false;
        return (
          sweepSphere(
            offset.x,
            offset.y,
            offset.z,
            relative.x,
            relative.y,
            relative.z,
            clearance,
          ) !== null
        );
      });
    };
    const stationBlocked = (from: Vector3, to: Vector3, seconds = 0) =>
      traceStation(world, from, to, radius + 12, seconds, 'start');
    const speed = this.velocity.length();
    const coasting = this.position.clone().addScaledVector(this.velocity, MANEUVER_LOOKAHEAD);
    const hazard = obstruction(this.position, coasting, MANEUVER_LOOKAHEAD);
    if (speed > 1 && (hazard || stationBlocked(this.position, coasting, MANEUVER_LOOKAHEAD)))
      return this.block(`${hazard?.name ?? 'Facility'} ahead / reduce throttle`);
    for (const ship of traffic) {
      const offset = new Vector3().subVectors(this.position, ship.position);
      const travel = new Vector3()
        .subVectors(this.velocity, ship.velocity)
        .multiplyScalar(MANEUVER_LOOKAHEAD);
      if (
        sweepSphere(
          offset.x,
          offset.y,
          offset.z,
          travel.x,
          travel.y,
          travel.z,
          radius + ship.radius + 45,
        ) !== null
      )
        return this.block('Traffic ahead / reduce throttle');
    }

    const direct = (from: Vector3, to: Vector3) =>
      !obstruction(from, to) && !stationBlocked(from, to);
    if (direct(this.position, next)) {
      this.detour = [];
      return;
    }
    const first = this.detour[0];
    const second = this.detour[1];
    if (
      second &&
      first &&
      this.position.distanceToSquared(first) < Math.max(70, speed * 0.9) ** 2 &&
      direct(this.position, second)
    )
      this.detour.shift();
    const [remaining, following] = this.detour;
    if (
      remaining &&
      direct(this.position, remaining) &&
      (following
        ? direct(remaining, following) && direct(following, next)
        : direct(remaining, next))
    )
      return;

    const body = obstruction(this.position, next);
    const hit = body ? null : stationBlocked(this.position, next);
    const station = hit && world.definition.stations?.find((item) => item.id === hit.stationId);
    const blocker =
      body ??
      (station && {
        center: stationPose(world, station).position,
        radius: stationExtent(station) + padding,
        name: station.name,
      });
    if (!blocker) return this.block('Route obstructed');
    const course = new Vector3().subVectors(next, this.position).normalize();
    let best = Infinity;
    let detour: Vector3[] = [];
    for (const axis of DETOUR_AXES) {
      const side = axis.clone().addScaledVector(course, -axis.dot(course)).normalize();
      if (!side.lengthSq()) continue;
      const middle = blocker.center.clone().addScaledVector(side, blocker.radius * 1.65);
      const near = middle.clone().addScaledVector(course, -blocker.radius * 1.15);
      const far = middle.clone().addScaledVector(course, blocker.radius * 1.15);
      const length = this.position.distanceTo(near) + near.distanceTo(far) + far.distanceTo(next);
      if (length < best && direct(this.position, near) && direct(near, far) && direct(far, next)) {
        best = length;
        detour = [near, far];
      }
      const shortcut = this.position.distanceTo(middle) + middle.distanceTo(next);
      if (shortcut < best && direct(this.position, middle) && direct(middle, next)) {
        best = shortcut;
        detour = [middle];
      }
    }
    if (!detour.length) return this.block(`${blocker.name} blocks the route`);
    this.detour = detour;
  }

  private destination(
    world: SystemRuntime,
    systems: readonly StarSystemDefinition[],
    request: AutopilotRequest,
  ): Vector3 | null {
    if (request.kind === 'departure') {
      const system = systems.find((candidate) => candidate.id === request.id);
      if (!system || system === world.definition) return null;
      this.anchor ??= departureWaypoint(world, this.position, system);
      return this.anchor;
    }
    const clearance = this.velocity.length() * (MANEUVER_LOOKAHEAD + 1);
    const contact = navigationContacts(world.definition).find(
      (candidate) => candidate.id === request.id,
    );
    const position = world.positions.get(request.id);
    if (!contact || !position) return null;
    const body = world.definition.bodies.find((candidate) => candidate.id === contact.id);
    if (body) {
      if (!this.anchor) {
        this.anchor = new Vector3().subVectors(this.position, position).normalize();
        if (!this.anchor.lengthSq()) this.anchor.set(0, 1, 0);
      }
      return position
        .clone()
        .addScaledVector(this.anchor, jumpBodyRadius(world, body, 0) + 1_000 + clearance);
    }
    const station = world.definition.stations?.find((candidate) => candidate.id === contact.id);
    const port = station?.ports[0];
    const goal = station && port ? portPose(world, station, port).approach : position.clone();
    if (contact.surface) {
      const parent = world.definition.bodies.find((candidate) => candidate.id === contact.parentId);
      const center = parent && world.positions.get(parent.id);
      if (parent && center) {
        goal.sub(center);
        const floor = parent.radius + maximumTerrainHeight(parent) + 250 + clearance;
        goal.normalize().multiplyScalar(Math.max(floor, goal.length() + (station ? 75 : 500)));
        goal.add(center);
      }
    }
    if (station && !contact.surface && clearance > 200) {
      const outward = new Vector3()
        .subVectors(goal, stationPose(world, station).position)
        .normalize();
      goal.addScaledVector(outward, clearance);
    }
    return goal;
  }
}
