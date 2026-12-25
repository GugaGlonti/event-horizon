import { portFits, type ShipModelId } from '@/engine/fleet/definitions';
import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput, type FlightInput } from '@/engine/simulation/flightTypes';
import { safeSpeed, stoppingDistance } from '@/engine/simulation/sublightBraking';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { stationForTarget } from '@/engine/stations/stationTypes';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { PLAN_INTERVAL, planRoute, type TrafficContact } from './autopilotRoute';
import { APPROACH_MARGIN, cornerSpeed, FINAL_APPROACH, routeSeconds } from './autopilotSpeed';
import { navigationContacts } from './contacts';
import { HYPERSPACE_MOTION } from './HyperspaceController';
import { departureWaypoint } from './hyperspaceDeparture';
import {
  departureWindow,
  jumpBodyRadius,
  planDepartureDirection,
  travelDirection,
} from './hyperspaceRoute';

export { AUTOPILOT_MAX_POINTS } from './autopilotRoute';

export interface AutopilotRequest {
  readonly kind: 'contact' | 'departure';
  readonly id: string;
  readonly revision: number;
  readonly autoCruise?: boolean | undefined;
}

export const GUIDANCE_STAGES = [
  'Aligning',
  'Set throttle',
  'Accelerating',
  'Cruising',
  'Turning',
  'Braking',
  'Final approach',
  'Holding',
  'Launch clear',
  'Blocked',
] as const;
export interface AutopilotReadout {
  readonly revision: number;
  readonly phase: 'flying' | 'arrived' | 'blocked';
  readonly stage: (typeof GUIDANCE_STAGES)[number];
  readonly path: readonly Position3[];
  readonly reason: string | null;
  readonly seconds: number | null;
  readonly brakeIn: number | null;
  readonly port: string | null;
}

export function manualSteering(input: Readonly<FlightInput>) {
  return !!(input.pitch || input.yaw || input.roll || input.strafe || input.lift);
}

/** Short, bounded route planning. The controller still owns acceleration, fuel and collisions. */
export class Autopilot {
  private request: AutopilotRequest | null = null;
  private world: SystemRuntime | null = null;
  private anchor: Vector3 | null = null;
  private goal: Vector3 | null = null;
  private brake = false;
  private preview: Vector3 | null = null;
  private port: string | null = null;
  private detour: Vector3[] = [];
  private readonly goalVelocity = new Vector3();
  private readonly arrivalUp = new Vector3();
  private berthAttitude: Quaternion | null = null;
  private path: Position3[] = [];
  private readonly position = new Vector3();
  private readonly velocity = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly direction = new Vector3();
  private readonly local = new Vector3();
  private readonly desired = new Vector3();
  private readonly outgoing = new Vector3();
  private readonly controls = createFlightInput();
  private phase: AutopilotReadout['phase'] = 'flying';
  private stage: AutopilotReadout['stage'] = 'Aligning';
  private reason: string | null = null;
  private seconds: number | null = null;
  private brakeIn: number | null = null;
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
      stage: this.stage,
      path: this.path,
      reason: this.reason,
      seconds: this.seconds,
      brakeIn: this.brakeIn,
      port: this.port,
    };
  }

  clear() {
    this.request = null;
    this.world = null;
    this.path = [];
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
    occupancy?: ReadonlyMap<string, string>,
    model?: ShipModelId,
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
      this.stage = 'Aligning';
      this.reason = null;
      this.port = null;
      this.arrivalUp.set(0, 0, 0);
      this.berthAttitude = null;
      this.anchor = lockedWaypoint ? new Vector3().copy(lockedWaypoint) : null;
      this.goal = null;
      this.detour = [];
      this.path = [];
      this.goalVelocity.set(0, 0, 0);
      this.plannedAt = -Infinity;
    }
    Object.assign(this.controls, input);
    this.controls.guidedVelocity = this.desired.set(0, 0, 0);
    if (ship.flightLocked || ship.surface.phase !== 'flying' || ship.fuelFraction <= 0)
      return this.block(ship.fuelFraction <= 0 ? 'Fuel depleted' : 'Ship unavailable');
    if (this.phase === 'blocked') return this.block(this.reason ?? 'Route blocked');
    if (this.phase === 'arrived') return null;

    const departure = request.kind === 'departure';
    const planning = this.needsPlan(world);
    if (planning) {
      if (departure) {
        const system = systems.find((s) => s.id === request.id);
        if (!system || system.id === world.definition.id)
          return this.block('Destination unavailable');
        // Explicit engagement authorizes this departure. A manual lock never starts a jump.
        const clear = (point: Vector3) =>
          planDepartureDirection(
            world,
            point,
            travelDirection(world.definition, system),
            HYPERSPACE_MOTION.entryDistanceM,
            departureWindow(world.definition, system),
          );
        if (clear(this.position)) {
          this.phase = 'arrived';
          this.stage = 'Launch clear';
          this.seconds = null;
          this.brakeIn = null;
          this.path = [];
          return null;
        }
        if (!this.anchor || !clear(this.anchor))
          this.anchor = departureWaypoint(world, this.position, system);
        this.goal = this.anchor;
      } else {
        this.goal = this.destination(world, request.id, radius, occupancy, model);
      }
      if (!this.goal) return this.block(this.reason ?? 'Destination unavailable');
      const route = planRoute(
        world,
        this.position,
        this.velocity,
        this.goal,
        radius,
        traffic,
        this.detour,
        ship.brakingScale,
      );
      if ('reason' in route) return this.block(route.reason);
      this.detour = route.path;
      this.brake = route.brake;
      this.preview = route.preview;
      this.plannedAt = world.time;
      this.path = [...this.detour, this.goal].map((p) => p.toArray());
    }
    if (!this.goal) return null;
    return this.follow(ship, input, this.goal, departure, starting, planning, world.time);
  }

  private follow(
    ship: FlightController,
    input: Readonly<FlightInput>,
    goal: Vector3,
    departure: boolean,
    starting: boolean,
    planning: boolean,
    time: number,
  ) {
    const autoCruise = this.request?.autoCruise;
    if (
      starting &&
      autoCruise &&
      !ship.throttleSetting &&
      !input.throttleAdjust &&
      !input.brake &&
      input.throttlePreset === null
    )
      this.controls.throttlePreset = 'max';
    const cruise =
      this.controls.throttlePreset === 'max'
        ? SUBLIGHT_CONFIG.maxSpeed
        : this.controls.throttlePreset === 'min' || input.brake
          ? 0
          : (input.throttleAdjust === null && !autoCruise ? input.throttle : ship.throttleSetting) *
            SUBLIGHT_CONFIG.maxSpeed;
    if (autoCruise && input.throttleAdjust === null) this.controls.throttleAdjust = 0;

    const via = this.detour[0];
    const final = !via && !departure;
    this.direction.subVectors(via ?? goal, this.position);
    if (final) this.direction.addScaledVector(this.goalVelocity, time - this.plannedAt);
    const distance = this.direction.length();
    const relative = final ? this.velocity.distanceTo(this.goalVelocity) : ship.speed;
    const holding =
      final && (this.stage === 'Holding' ? distance < 18 : distance < 7 && relative < 4);
    const approach = final && distance <= FINAL_APPROACH;
    const speed = ship.speed;
    let exit = 0;
    if (via) {
      const after = this.detour[1] ?? goal;
      this.outgoing.subVectors(after, via);
      const length = this.outgoing.length();
      const cosine = this.direction.dot(this.outgoing) / Math.max(1, distance * length);
      exit = cornerSpeed(cosine, Math.min(length, Math.max(distance, 100)), ship);
      if (this.preview) {
        const lead = Math.max(40, speed * 1.6);
        const t = MathUtils.clamp(1 - distance / lead, 0, 1);
        this.direction.lerp(
          this.local.subVectors(this.preview, this.position),
          t * t * (3 - 2 * t),
        );
      }
    }

    const angle = this.steer(ship, distance, holding);
    const envelope =
      departure && !via ? cruise : safeSpeed(distance * APPROACH_MARGIN, ship.brakingScale, exit);
    const alignment = MathUtils.clamp(1 - angle / (Math.PI / 2), 0, 1);
    const turnLimit = Math.min(
      cruise,
      Math.sqrt(
        (2 * SUBLIGHT_CONFIG.turnAcceleration * ship.brakingScale * distance) /
          Math.max(0.01, angle),
      ),
    );
    const closing = this.brake
      ? 0
      : holding
        ? distance * 0.6
        : Math.min(
            envelope,
            turnLimit * alignment * alignment,
            approach ? distance * 0.42 : Infinity,
          );
    this.desired.copy(this.direction).multiplyScalar(closing);
    if (!this.brake && final && (holding || cruise > 0)) {
      this.desired.add(this.goalVelocity);
      // Do not enter boost just because an orbiting destination is receding.
      this.desired.clampLength(
        0,
        Math.max(cruise, this.goalVelocity.length() + closing * (approach ? 1 : 0)),
      );
    }
    if (holding) this.controls.throttlePreset = 'min';
    // Leave the pilot a safe throttle if they take over during the final descent.
    else if (
      approach &&
      (input.throttleAdjust ?? 0) >= 0 &&
      cruise > envelope &&
      envelope < SUBLIGHT_CONFIG.maxSpeed
    ) {
      this.controls.throttleAdjust = null;
      this.controls.throttlePreset = null;
      this.controls.throttle = envelope / SUBLIGHT_CONFIG.maxSpeed;
    }
    if (this.brake) this.stage = 'Braking';
    else if (holding) this.stage = 'Holding';
    else if (!cruise) this.stage = 'Set throttle';
    else if (approach) this.stage = 'Final approach';
    else if (angle > 0.6 && speed < 20) this.stage = 'Aligning';
    else if (relative > closing + 12) this.stage = 'Braking';
    else if (angle > 0.1 || (via && distance < speed * 2)) this.stage = 'Turning';
    else this.stage = speed + 12 < closing ? 'Accelerating' : 'Cruising';
    this.brakeIn =
      departure || holding || !cruise
        ? null
        : Math.max(
            0,
            distance -
              Math.max(
                0,
                stoppingDistance(cruise, ship.brakingScale) -
                  stoppingDistance(exit, ship.brakingScale),
              ) /
                APPROACH_MARGIN,
          );
    if (holding || !cruise) this.seconds = null;
    else if (planning || this.seconds === null)
      this.seconds = routeSeconds(
        this.position,
        [...this.detour, goal],
        ship,
        cruise,
        departure,
        angle,
      );
    return this.controls;
  }

  private steer(ship: FlightController, distance: number, holding: boolean) {
    this.direction.normalize();
    this.local.copy(this.direction).applyQuaternion(this.inverse.copy(this.orientation).invert());
    const angle = distance > 3 ? Math.acos(MathUtils.clamp(-this.local.z, -1, 1)) : 0;
    if (holding && this.berthAttitude) {
      const error = this.inverse.multiply(this.berthAttitude);
      const sign = error.w < 0 ? -1 : 1;
      this.controls.pitch = MathUtils.clamp(error.x * sign * 2, -1, 1);
      this.controls.yaw = MathUtils.clamp(-error.y * sign * 2, -1, 1);
      this.controls.roll = MathUtils.clamp(-error.z * sign * 2, -1, 1);
    } else if (holding && this.arrivalUp.lengthSq() > 0) {
      // Level over a surface without imposing a compass heading.
      const up = this.local.copy(this.arrivalUp).applyQuaternion(this.inverse);
      this.controls.pitch = MathUtils.clamp(up.z, -1, 1);
      this.controls.roll = MathUtils.clamp(Math.atan2(up.x, up.y), -1, 1);
    } else if (!holding && distance > 3) {
      const gain = Math.min(2, 1.8 / ship.steeringRate);
      this.controls.yaw = MathUtils.clamp(Math.atan2(this.local.x, -this.local.z) * gain, -1, 1);
      this.controls.pitch = MathUtils.clamp(
        Math.atan2(this.local.y, Math.hypot(this.local.x, this.local.z)) * gain,
        -1,
        1,
      );
    }
    return angle;
  }

  private block(reason: string) {
    this.phase = 'blocked';
    this.stage = 'Blocked';
    this.reason = reason;
    this.goal = null;
    this.detour = [];
    this.path = [];
    this.seconds = null;
    this.brakeIn = null;
    this.controls.throttlePreset = 'min';
    return this.controls;
  }

  private destination(
    world: SystemRuntime,
    id: string,
    radius: number,
    occupancy?: ReadonlyMap<string, string>,
    model?: ShipModelId,
  ) {
    const contact = navigationContacts(world.definition).find((c) => c.id === id);
    const position = world.positions.get(id);
    if (!contact || !position) return null;
    const station = stationForTarget(world.definition.stations, id);
    if (station) {
      const options = station.ports
        .filter(
          (port) =>
            !occupancy?.has(`${station.id}/${port.id}`) &&
            (!model || portFits(model, port.kind, port.clearance)),
        )
        .map((port) => {
          const pose = portPose(world, station, port);
          if (station.surfaceAnchor) {
            const parent = world.definition.bodies.find((b) => b.id === station.parentId);
            const center = parent && world.positions.get(parent.id);
            if (parent && center) {
              const up = pose.approach.clone().sub(center).normalize();
              const local = up.clone().applyQuaternion(bodyRotation(parent, world.time).invert());
              const floor = parent.radius + surfaceHeight(parent, local) + 140;
              pose.approach.addScaledVector(
                up,
                Math.max(0, floor - pose.approach.distanceTo(center)),
              );
            }
          }
          const range = pose.approach.distanceTo(this.position);
          const blocked = traceStation(world, this.position, pose.approach, radius + 12);
          return {
            port,
            pose,
            cost: range + (blocked ? 2000 : 0) - (this.port === port.name ? 100 : 0),
          };
        })
        .sort((a, b) => a.cost - b.cost);
      const berth = options[0];
      if (!berth) {
        this.reason = 'No compatible free berth';
        return null;
      }
      this.port = berth.port.name;
      this.berthAttitude = berth.pose.orientation;
      const { pose } = berth;
      this.goalVelocity
        .crossVectors(pose.angularVelocity, pose.approach.clone().sub(pose.position))
        .add(pose.velocity);
      return pose.approach;
    }
    const body = world.definition.bodies.find(
      (b) => b.id === (contact.surface ? contact.parentId : id),
    );
    const center = body && world.positions.get(body.id);
    if (!body || !center) return null;
    const rotation = bodyRotation(body, world.time);
    if (!this.anchor) {
      const radial = (contact.surface ? position : this.position).clone().sub(center);
      const range = radial.length();
      radial.normalize();
      if (!radial.lengthSq()) radial.set(0, 1, 0);
      if (body.landable || contact.surface) {
        radial.applyQuaternion(rotation.clone().invert());
        const ground = body.radius + surfaceHeight(body, radial);
        let height = contact.kind === 'landing-zone' ? 100 : contact.surface ? 350 : 600;
        const up = radial.clone().applyQuaternion(rotation);
        if (contact.surface && this.position.distanceTo(position) < height)
          height = MathUtils.clamp(this.position.distanceTo(center) - ground, 60, height);
        const top = center.clone().addScaledVector(up, ground + 1500);
        const base = center.clone().addScaledVector(up, ground + height);
        const structure = traceStation(world, top, base, radius + 24);
        if (structure) height = 1500 - (1500 - height) * structure.fraction + 100;
        this.anchor = radial.multiplyScalar(
          contact.surface
            ? ground + height
            : Math.max(ground + 60, Math.min(range, ground + height)),
        );
      } else {
        this.anchor = radial.multiplyScalar(
          Math.max(body.radius + 100, Math.min(range, jumpBodyRadius(world, body, 0) + 1000)),
        );
      }
    }
    const offset = this.anchor.clone();
    this.goalVelocity
      .copy(world.bodyPositionAt(body, world.time + 0.05, new Vector3()))
      .sub(center)
      .divideScalar(0.05);
    if (body.landable || contact.surface) {
      offset.applyQuaternion(rotation);
      this.arrivalUp.copy(offset).normalize();
      const spin = new Vector3(0, body.rotation.speed, 0).applyQuaternion(rotation);
      this.goalVelocity.add(new Vector3().crossVectors(spin, offset));
    }
    return offset.add(center);
  }
}
