import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { TARGETING_CONFIG } from '@/engine/combat/config';
import { portFits, type ShipModelId } from '@/engine/fleet/definitions';
import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { AUTOPILOT_HANDLING } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput, type FlightInput } from '@/engine/simulation/flightTypes';
import { performGameplayAction } from '@/engine/simulation/shipActions';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import {
  berthSelectionDistance,
  portPose,
  traceStation,
  withinDockingApproach,
} from '@/engine/stations/stationGeometry';
import { stationForTarget } from '@/engine/stations/stationTypes';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { canStartLocalDescent, LandingApproach, PositionHold } from './autopilotArrival';
import { PLAN_INTERVAL, planRoute, type TrafficContact } from './autopilotRoute';
import {
  APPROACH_MARGIN,
  arcSeconds,
  FINAL_APPROACH,
  lateralSpeedLimit,
  routeSeconds,
  routeSpeed,
  routeStop,
  turnSpeed,
} from './autopilotSpeed';
import { CruiseSteering } from './autopilotSteering';
import type { RouteTurn } from './autopilotTurns';
import { navigationContacts } from './contacts';
import { HYPERSPACE_MOTION } from './HyperspaceController';
import { departureWaypoint } from './hyperspaceDeparture';
import {
  departureWindow,
  jumpBodyRadius,
  planDepartureDirection,
  travelDirection,
} from './hyperspaceRoute';
import type { PlanetaryArc } from './planetaryArc';

export { AUTOPILOT_MAX_POINTS } from './autopilotTurns';

const LOCAL_UP = new Vector3(0, 1, 0);
const LEVELING_START_ALTITUDE = 16_000;
const LANDING_APPROACH_HEIGHT = 100;
const DOCK_ALIGNMENT_START = 7200;
const ALIGNMENT_END = 400;

function alignmentWeight(metres: number, start: number) {
  const t = MathUtils.clamp((start - metres) / (start - ALIGNMENT_END), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface AutopilotRequest {
  readonly kind: 'contact' | 'departure' | 'ship';
  readonly hold?: boolean | undefined;
  readonly id: string;
  readonly revision: number;
}

export const GUIDANCE_STAGES = [
  'Taking off',
  'Waiting for clearance',
  'Waiting for berth',
  'Waiting for traffic',
  'Position hold',
  'Landing',
  'Landed',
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
  private hold: PositionHold | null = null;
  private cruiseLimit = 0;
  private adjustingCruise = false;

  get continuousCruise() {
    return this.adjustingCruise || this.request?.hold || this.stage === 'Landing'
      ? undefined
      : this.cruiseLimit;
  }
  private descent: LandingApproach | null = null;
  private landOnArrival = false;
  private retryAt = 0;
  private waiting: 'Waiting for berth' | 'Waiting for traffic' | null = null;
  private readonly released = createFlightInput();
  private portId: string | null = null;
  private arc: PlanetaryArc | null = null;
  private turn: RouteTurn | null = null;
  private port: string | null = null;
  private detour: Vector3[] = [];
  private readonly goalVelocity = new Vector3();
  private readonly horizon = new SurfaceSample();
  private surfaceRadius = 0;
  private readonly levelError = new Quaternion();
  private berth: ReturnType<typeof portPose> | null = null;
  private path: Position3[] = [];
  private readonly position = new Vector3();
  private readonly velocity = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly direction = new Vector3();
  private readonly local = new Vector3();
  private readonly desired = new Vector3();
  private readonly outgoing = new Vector3();
  private readonly preview = new Vector3();
  private readonly steering = new CruiseSteering();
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

  get guidanceStage() {
    return this.request ? this.stage : null;
  }

  get landing() {
    return !!this.request && this.stage === 'Landing';
  }

  get followingArc() {
    return !!this.arc && this.path.length > 1;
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
    this.arc = null;
    this.path = [];
  }

  /** Offline and room authority share the procedure checks. Prediction only flies. */
  guideShip(
    request: AutopilotRequest,
    world: SystemRuntime,
    systems: readonly StarSystemDefinition[],
    simulation: CombatSimulation,
    pilot: CombatShip,
    input: Readonly<FlightInput>,
    predict = false,
    waypoint?: Readonly<{ x: number; y: number; z: number }>,
  ) {
    const traffic =
      !pilot.controller.flightLocked &&
      pilot.controller.surface.phase === 'flying' &&
      !request.hold &&
      (this.needsPlan(world) || this.request?.revision !== request.revision)
        ? [...simulation.ships.values()].filter(
            (other) => other !== pilot && !other.health.destroyed && !other.transferring,
          )
        : undefined;
    return this.guide(
      request,
      world,
      systems,
      pilot.controller,
      input,
      pilot.radius,
      traffic,
      waypoint,
      simulation.stations?.occupancy,
      pilot.config.fit?.model,
      { simulation, pilot, predict },
    );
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
    context?: { simulation: CombatSimulation; pilot: CombatShip; predict: boolean },
  ) {
    const { simulation, pilot, predict } = context ?? {};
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
      if (!predict && pilot && simulation) {
        const operations = simulation.stations;
        const active = operations?.leases.get(pilot.id) ?? operations?.missed.get(pilot.id);
        const destination =
          request.kind === 'contact' && stationForTarget(world.definition.stations, request.id);
        if (active && (request.hold || !destination || active.stationId !== destination.id))
          operations?.cancel(pilot.id);
      }
      const resuming =
        this.request?.hold &&
        this.request.id === request.id &&
        this.request.kind === request.kind &&
        !request.hold;
      const sameRoute =
        this.world === world &&
        this.request?.id === request.id &&
        this.request.kind === request.kind;
      if (!sameRoute || (!resuming && !request.hold)) {
        const selected = ship.throttleSetting * ship.throttleSpeed;
        this.cruiseLimit = selected >= 1 ? selected : ship.travelMaxSpeed;
      }
      this.adjustingCruise = false;
      this.steering.reset();
      this.request = request;
      this.world = world;
      this.phase = 'flying';
      this.stage = 'Aligning';
      this.reason = null;
      this.seconds = null;
      this.brakeIn = null;
      this.retryAt = 0;
      this.hold = null;
      this.descent = null;
      this.landOnArrival = false;
      this.waiting = null;
      this.portId = null;
      this.port = null;
      this.horizon.body = null;
      this.horizon.up.set(0, 0, 0);
      this.horizon.altitude = Infinity;
      this.berth = null;
      this.anchor = lockedWaypoint ? new Vector3().copy(lockedWaypoint) : null;
      this.goal = null;
      this.detour = [];
      this.arc = null;
      this.turn = null;
      this.path = [];
      this.goalVelocity.set(0, 0, 0);
      this.plannedAt = -Infinity;
    }
    Object.assign(this.controls, input);
    this.controls.guidedVelocity = this.desired.set(0, 0, 0);
    if (this.phase === 'blocked') return this.block(this.reason ?? 'Route blocked');
    if (this.phase === 'arrived') return this.released;
    if (ship.fuelFraction <= 0) return this.block('Fuel depleted');
    const lease = pilot && simulation?.stations?.leases.get(pilot.id);
    const landed = ship.surface.phase === 'landed';
    const onTarget = !lease && request.kind === 'contact' && ship.surface.bodyId === request.id;
    if (
      ship.surface.phase === 'landing' ||
      (landed && (onTarget || (!starting && this.stage === 'Landing')))
    ) {
      this.stage = landed ? 'Landed' : 'Landing';
      if (landed) this.phase = 'arrived';
      return this.released;
    }
    if (landed) {
      if (!simulation || !pilot || request.hold) return this.block('Ship unavailable');
      const valid =
        request.kind === 'contact'
          ? world.positions.has(request.id)
          : request.kind === 'departure' &&
            systems.some((s) => s.id === request.id && s.id !== world.definition.id);
      if (!valid) return this.block('Destination unavailable');
      if (lease && stationForTarget(world.definition.stations, request.id)?.id === lease.stationId)
        return this.block('Already landed here');
      if (!predict && world.time >= this.retryAt) {
        this.reason = performGameplayAction(simulation, pilot.id, {
          kind: 'takeoff',
        });
        this.retryAt = world.time + 1;
      }
      this.stage = this.reason ? 'Waiting for clearance' : 'Taking off';
      return this.released;
    }
    if (ship.surface.phase === 'taking-off') {
      this.stage = 'Taking off';
      return this.released;
    }
    if (lease || (pilot && simulation?.stations?.missed.has(pilot.id))) {
      this.stage = 'Landing';
      const station = simulation?.stations?.facility(lease?.stationId);
      this.port = station?.ports.find((p) => p.id === lease?.portId)?.name ?? null;
      this.path = [];
      this.seconds = null;
      return this.released;
    }
    if (ship.flightLocked) return this.block('Ship unavailable');
    // If descent became unsafe, track the rotating ground until the pilot retargets.
    if (request.hold || (this.descent && this.hold)) {
      this.plannedAt = world.time;
      return this.holdPosition(request.hold ? 'Position hold' : 'Holding', world, ship);
    }
    const planning = this.needsPlan(world);
    if (request.kind === 'contact') {
      // Descent needs the current terrain normal and ground velocity every tick.
      // During cruise, refresh the terrain radius only at the planning cadence.
      if (planning || this.descent) {
        const field =
          ship.environment ?? simulation?.environment ?? new PlanetaryEnvironment(world);
        field.sample(this.position, this.horizon);
        if (this.horizon.body)
          this.surfaceRadius =
            this.position.distanceTo(this.horizon.center) - this.horizon.altitude;
      } else if (this.horizon.body) {
        const center = world.positions.get(this.horizon.body.id);
        if (center) {
          const radial = this.horizon.up.subVectors(this.position, center);
          this.horizon.altitude = radial.length() - this.surfaceRadius;
          radial.normalize();
        }
      }
      // A low hover can already be inside the cruise planner's terrain clearance.
      if (
        starting &&
        this.horizon.body?.landable &&
        this.horizon.body.id === request.id &&
        this.horizon.altitude <= LANDING_APPROACH_HEIGHT &&
        (this.velocity.distanceTo(this.horizon.velocity) <=
          ship.planetaryConfig.landingGroundSpeed ||
          canStartLocalDescent(this.horizon, ship, this.velocity))
      )
        this.descent = new LandingApproach();
    }
    if (this.descent) {
      if (planning) {
        this.goal = this.destination(world, request.id, radius);
        this.plannedAt = world.time;
        if (this.goal) this.path = [this.goal.toArray()];
      }
      if (!this.goal) return this.block('Destination unavailable');
      const problem = this.descent.descend(
        world,
        this.horizon,
        ship,
        request.id,
        this.position,
        this.orientation,
        this.direction
          .copy(this.goal)
          .addScaledVector(this.goalVelocity, world.time - this.plannedAt),
        this.desired,
        traffic,
        radius,
      );
      if (problem) {
        this.reason = problem;
        this.path = [];
        return this.holdPosition('Holding', world, ship);
      }
      this.stage = 'Landing';
      this.controls.throttlePreset = 'min';
      this.steer(ship, 0, true);
      return this.controls;
    }

    const departure = request.kind === 'departure';
    if (planning) {
      this.reason = null;
      this.waiting = null;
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
      } else if (request.kind === 'ship') {
        const target = simulation?.ships.get(request.id);
        const range = pilot?.config.sensorRange ?? TARGETING_CONFIG.range;
        if (
          !target ||
          target === pilot ||
          target.transferring ||
          target.health.destroyed ||
          target.position.distanceToSquared(this.position) > range ** 2
        )
          return this.block('Ship outside sensor range');
        this.goalVelocity.copy(target.velocity);
        const offset = this.local.subVectors(this.position, target.position);
        if (!offset.lengthSq()) offset.set(0, 0, 1);
        this.goal = target.position
          .clone()
          .addScaledVector(offset.normalize(), Math.max(150, radius + target.radius + 75));
      } else {
        this.goal = this.destination(world, request.id, radius, occupancy, model);
      }
      if (this.waiting) {
        this.path = [];
        this.port = null;
        this.seconds = null;
        this.brakeIn = null;
        this.plannedAt = world.time;
      } else {
        if (!this.goal) return this.block(this.reason ?? 'Destination unavailable');
        // Hand off to the same checked entrance plan used by a hand-flown clearance.
        if (
          this.portId &&
          this.berth &&
          simulation &&
          pilot &&
          !predict &&
          world.time >= this.retryAt
        ) {
          const { approach: position, velocity } = this.berth;
          const range = this.position.distanceTo(position);
          const relative = this.velocity.distanceTo(velocity);
          const stopping =
            (relative * relative) /
            (2 * Math.min(DOCKING_CONFIG.approachAcceleration, ship.turnAcceleration(relative)));
          const station = stationForTarget(world.definition.stations, request.id);
          if (
            station &&
            range <= DOCKING_CONFIG.requestRange &&
            withinDockingApproach(this.berth, this.position) &&
            relative < DOCKING_CONFIG.requestMaxSpeed &&
            stopping <= Math.max(range, DOCKING_CONFIG.autoCaptureRange)
          ) {
            this.reason = performGameplayAction(simulation, pilot.id, {
              kind: 'request-pad',
              stationId: station.id,
              portId: this.portId,
            });
            this.retryAt = world.time + 1;
            if (this.reason) simulation.stations?.withdraw(pilot, station, this.portId);
            if (!this.reason || simulation.stations?.missed.has(pilot.id)) {
              this.stage = 'Landing';
              this.path = [];
              this.seconds = null;
              return this.released;
            }
          }
        }
        const route = planRoute(
          world,
          this.position,
          this.velocity,
          this.goal,
          radius,
          traffic,
          this.detour,
          ship,
          this.turn,
          this.arc,
        );
        if ('reason' in route) {
          if (!simulation || !route.reason.startsWith('Traffic')) return this.block(route.reason);
          this.waiting = 'Waiting for traffic';
          this.reason = route.reason;
          this.path = [];
          this.seconds = null;
          this.brakeIn = null;
          this.plannedAt = world.time;
        } else {
          this.detour = route.path;
          this.brake = route.brake;
          this.turn = route.turn;
          this.arc = route.arc ?? null;
          this.plannedAt = world.time;
          this.path = route.points.map((p) => p.toArray());
        }
      }
    }
    if (this.waiting) return this.holdPosition(this.waiting, world, ship);
    this.hold = null;
    if (!this.goal) return null;
    const controls = this.follow(ship, input, this.goal, departure, planning, world.time);
    if (this.stage === 'Holding' && this.landOnArrival) {
      this.descent = new LandingApproach();
      this.stage = 'Landing';
    }
    if (this.stage === 'Holding' && this.portId && simulation && pilot && !predict)
      this.stage = 'Waiting for clearance';
    return controls;
  }

  private holdPosition(
    stage: 'Position hold' | 'Holding' | 'Waiting for berth' | 'Waiting for traffic',
    world: SystemRuntime,
    ship: FlightController,
  ) {
    if (!this.hold) {
      this.hold = new PositionHold();
    }
    this.stage = stage;
    this.controls.throttlePreset = 'min';
    this.hold.guide(world, ship, this.position, this.velocity, this.desired, this.horizon.up);
    if (stage === 'Position hold' || stage === 'Holding') this.steer(ship, 0, true);
    return this.controls;
  }

  // The planner owns the route. W/S change its ceiling by flying the actual
  // drive until release, never by queuing thrust beyond a corner or a stop.
  private adjustCruise(ship: FlightController, input: Readonly<FlightInput>) {
    if (input.brake || input.throttlePreset === 'min') {
      this.cruiseLimit = 0;
      this.adjustingCruise = false;
    } else if (input.throttleAdjust) {
      this.adjustingCruise = true;
      return input.throttleAdjust > 0 ? ship.travelMaxSpeed : 0;
    } else if (this.adjustingCruise) {
      this.cruiseLimit = ship.speed < 0.1 ? 0 : Math.min(ship.speed, ship.travelMaxSpeed);
      this.adjustingCruise = false;
    }
    this.cruiseLimit = Math.min(this.cruiseLimit, ship.travelMaxSpeed);
    return this.cruiseLimit;
  }

  private follow(
    ship: FlightController,
    input: Readonly<FlightInput>,
    goal: Vector3,
    departure: boolean,
    planning: boolean,
    time: number,
  ) {
    let cruise = this.adjustCruise(ship, input);

    const via = this.detour[0];
    const arc = this.arc;
    const final = !via && !departure;
    this.direction.subVectors(via ?? goal, this.position);
    const elapsed = time - this.plannedAt;
    if (final && !arc) this.direction.addScaledVector(this.goalVelocity, elapsed);
    const distance = arc ? Math.max(0, arc.length - ship.speed * elapsed) : this.direction.length();
    const relative = final ? this.velocity.distanceTo(this.goalVelocity) : ship.speed;
    const holding =
      final && (this.stage === 'Holding' ? distance < 18 : distance < 7 && relative < 4);
    const approach = final && distance <= FINAL_APPROACH;
    const speed = ship.speed;
    let exit = 0;
    let brakingRange = distance;
    if (arc) {
      arc.steer(speed * elapsed, speed, this.direction);
      cruise = Math.min(cruise, arc.speedLimit);
      // Reach orbital speed at the tangent. Only the straight part
      // of the approach is available to slow down before the bend.
      if (!arc.straightDistance) cruise = Math.min(cruise, ship.orbitalSpeed);
      if (arc.straightDistance && cruise > ship.orbitalSpeed) {
        brakingRange = Math.max(0, arc.straightDistance - speed * elapsed);
        exit = ship.orbitalSpeed;
      }
    } else if (via && this.turn) {
      const turn = this.turn;
      brakingRange = turn.progress(this.position) < 0 ? this.position.distanceTo(turn.entry) : 0;
      exit = Math.min(
        turnSpeed(turn.radius, ship),
        routeSpeed(ship, turn.exit.distanceTo(this.detour[1] ?? goal) * APPROACH_MARGIN),
      );
      turn.steer(this.position, speed, this.direction, this.outgoing);
    }

    // Anticipate curvature with the hull only. The drive still tracks the current
    // tangent, including the lateral correction through a tight detour.
    const lead = speed * AUTOPILOT_HANDLING.anticipationSeconds;
    this.preview.copy(this.direction).normalize();
    if (!this.brake && arc) arc.steer(speed * elapsed + lead, speed, this.preview);
    else if (!this.brake && via && this.turn) this.turn.preview(this.position, lead, this.preview);
    const angle = this.steer(ship, distance, holding, final, this.horizon.altitude);
    const envelope =
      departure && !via ? cruise : routeSpeed(ship, brakingRange * APPROACH_MARGIN, exit);
    const alignment = arc
      ? Math.max(0, Math.cos(angle))
      : MathUtils.clamp(1 - angle / (Math.PI / 2), 0, 1) ** 2;
    const turnLimit = Math.min(
      cruise,
      lateralSpeedLimit((2 * distance) / Math.max(0.01, angle), ship),
    );
    const closing = this.brake
      ? 0
      : holding
        ? distance * 0.6
        : Math.min(
            envelope,
            turnLimit * alignment,
            final && this.request?.kind === 'ship'
              ? distance * 0.2
              : approach
                ? distance * 0.42
                : Infinity,
          );
    this.desired.copy(this.direction).multiplyScalar(closing);
    if (!this.brake && final && (holding || cruise > 0)) {
      this.desired.add(this.goalVelocity);
      // Matching a receding contact must never select a higher speed than the pilot did.
      const match = this.goalVelocity.length() + (approach ? closing : 0);
      this.desired.clampLength(0, Math.max(cruise, Math.min(ship.orbitalSpeed, match)));
    }
    if (holding && this.request?.kind !== 'ship') this.controls.throttlePreset = 'min';
    if (this.brake) this.stage = 'Braking';
    else if (holding) this.stage = 'Holding';
    else if (!cruise) this.stage = speed > 1 ? 'Braking' : 'Set throttle';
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
            brakingRange -
              Math.max(0, routeStop(ship, cruise) - routeStop(ship, exit)) / APPROACH_MARGIN,
          );
    if (holding || !cruise) this.seconds = null;
    else if (planning || this.seconds === null)
      this.seconds = arc
        ? arcSeconds(distance, ship, cruise, angle, arc.straightDistance)
        : routeSeconds(this.position, [...this.detour, goal], ship, cruise, departure, angle);
    return this.controls;
  }

  private steer(
    ship: FlightController,
    distance: number,
    holding: boolean,
    final = true,
    altitude = 0,
  ) {
    this.direction.normalize();
    this.local.copy(this.direction).applyQuaternion(this.inverse.copy(this.orientation).invert());
    const angle = distance > 3 ? Math.acos(MathUtils.clamp(-this.local.z, -1, 1)) : 0;
    const gain = Math.min(2, 1.8 / ship.steeringRate);
    if (!holding && distance > 3) {
      this.local.lerp(this.preview.applyQuaternion(this.inverse), 0.5).normalize();
      this.controls.yaw = MathUtils.clamp(Math.atan2(this.local.x, -this.local.z) * gain, -1, 1);
      this.controls.pitch = MathUtils.clamp(
        Math.atan2(this.local.y, Math.hypot(this.local.x, this.local.z)) * gain,
        -1,
        1,
      );
    }
    // A berth progressively takes over from the local horizon on the final leg.
    // Never use altitude to advance a docking turn or to shorten the braking leg.
    const dock = final && this.berth ? alignmentWeight(distance, DOCK_ALIGNMENT_START) : 0;
    const level = this.horizon.up.lengthSq()
      ? Math.max(0, alignmentWeight(altitude, LEVELING_START_ALTITUDE) - dock)
      : 0;
    if (this.arc && !holding) {
      // Bank toward the horizontal turn, then progressively level for descent.
      const up = this.outgoing
        .subVectors(this.position, this.arc.center)
        .normalize()
        .applyQuaternion(this.inverse);
      const bank = this.arc.bank(ship.speed);
      if (!this.brake) this.steering.planetTurn(this.controls, this.local, up, bank, gain);
      else this.controls.roll = MathUtils.clamp(Math.atan2(up.x, up.y) * 1.2, -1, 1);
      this.controls.roll *= 1 - level - dock;
    } else if (!holding) {
      this.controls.roll =
        this.steering.spaceRoll(this.orientation, this.inverse, this.controls.yaw) *
        (1 - level - dock);
    }

    const course = 1 - dock - level;
    // Keep steering toward the route along the horizon. A vertical descent
    // has no useful compass heading, so fade out its yaw demand.
    const vertical = this.direction.dot(this.horizon.up);
    const horizontal = Math.sqrt(Math.max(0, 1 - vertical * vertical));
    const heading = course + level * horizontal;
    if (this.arc && !holding && level && horizontal > 0.001) {
      // A banked launch must steer along the horizon, not yaw toward the climb.
      const up = this.outgoing;
      const right = up.y * this.local.x - up.x * this.local.y;
      const forward = -this.local.z + vertical * up.z;
      const yaw = MathUtils.clamp((Math.atan2(right, forward) * 1.8) / ship.steeringRate, -1, 1);
      this.controls.yaw += (yaw - this.controls.yaw) * level;
    }
    if (!holding) this.steering.apply(this.controls, this.world?.time ?? 0, this.brake);
    else this.steering.reset();
    this.controls.pitch *= course;
    this.controls.yaw *= heading;
    if (level) {
      const up = this.local.copy(this.horizon.up).applyQuaternion(this.inverse);
      this.align(ship, this.levelError.setFromUnitVectors(LOCAL_UP, up), level);
    }
    if (dock && this.berth) this.align(ship, this.inverse.multiply(this.berth.orientation), dock);
    return angle * heading;
  }

  private align(ship: FlightController, error: Quaternion, weight: number) {
    const magnitude = Math.hypot(error.x, error.y, error.z);
    const strength = Math.min(
      2,
      DOCKING_CONFIG.maxTurnRate / (ship.steeringRate * Math.max(0.001, magnitude)),
    );
    const scale = (error.w < 0 ? -1 : 1) * strength * weight;
    this.controls.pitch += error.x * scale;
    this.controls.yaw -= error.y * scale;
    this.controls.roll -= error.z * scale;
  }

  private block(reason: string) {
    this.desired.set(0, 0, 0);
    this.phase = 'blocked';
    this.stage = 'Blocked';
    this.reason = reason;
    this.goal = null;
    this.arc = null;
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
            (!model || portFits(model, port.clearance)),
        )
        .map((port) => {
          const pose = portPose(world, station, port);
          const entry = pose.approach.clone();
          if (station.surfaceAnchor) {
            const parent = world.definition.bodies.find((b) => b.id === station.parentId);
            const center = parent && world.positions.get(parent.id);
            if (parent && center) {
              const up = entry.clone().sub(center).normalize();
              const local = up.clone().applyQuaternion(bodyRotation(parent, world.time).invert());
              const floor = parent.radius + surfaceHeight(parent, local) + 140;
              entry.addScaledVector(up, Math.max(0, floor - entry.distanceTo(center)));
            }
          }
          const range = berthSelectionDistance(station, pose, this.position, entry);
          // A checked bend around the deck already accounts for the obstruction.
          // Don't change berths just because a neighbouring lane opens first.
          const following = (this.turn || this.arc) && port.id === this.portId;
          const blocked = !following && traceStation(world, this.position, entry, radius + 12);
          return {
            port,
            pose,
            entry,
            cost: range + (blocked ? 2000 : 0) - (this.port === port.name ? 100 : 0),
          };
        })
        .sort((a, b) => a.cost - b.cost);
      const berth = options[0];
      if (!berth) {
        this.waiting = station.ports.some((port) => !model || portFits(model, port.clearance))
          ? 'Waiting for berth'
          : null;
        this.reason = this.waiting ? 'No compatible free berth' : 'No compatible berth';
        return null;
      }
      if (this.portId !== berth.port.id) {
        this.arc = null;
        this.turn = null;
        this.detour = [];
      }
      this.portId = berth.port.id;
      this.port = berth.port.name;
      this.berth = berth.pose;
      const { pose, entry } = berth;
      this.goalVelocity
        .crossVectors(pose.angularVelocity, entry.clone().sub(pose.position))
        .add(pose.velocity);
      return entry;
    }
    const body = world.definition.bodies.find(
      (b) => b.id === (contact.surface ? contact.parentId : id),
    );
    const center = body && world.positions.get(body.id);
    if (!body || !center) return null;
    this.landOnArrival = !!contact.landable;
    const rotation = bodyRotation(body, world.time);
    if (!this.anchor) {
      const radial = (contact.surface ? position : this.position).clone().sub(center);
      const range = radial.length();
      radial.normalize();
      if (!radial.lengthSq()) radial.set(0, 1, 0);
      if (body.landable || contact.surface) {
        radial.applyQuaternion(rotation.clone().invert());
        const ground = body.radius + surfaceHeight(body, radial);
        let height = this.landOnArrival ? LANDING_APPROACH_HEIGHT : 350;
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
      const spin = new Vector3(0, body.rotation.speed, 0).applyQuaternion(rotation);
      this.goalVelocity.add(new Vector3().crossVectors(spin, offset));
    }
    return offset.add(center);
  }
}
