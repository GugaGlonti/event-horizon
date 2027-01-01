import type { CombatShip } from '@/engine/combat/combatTypes';
import { portFits } from '@/engine/fleet/definitions';
import { MathUtils, Vector3 } from '@/engine/math/linear';
import { landingVelocity } from '@/engine/planetary/landing';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { DOCKING_CONFIG } from './config';
import { OrbitalTrafficControl } from './OrbitalTrafficControl';
import {
  berthSelectionDistance,
  dockingGuidancePoint,
  portPose,
  traceStation,
  withinDockingApproach,
} from './stationGeometry';
import type { PadLease, PadStatus, StationDefinition, StationService } from './stationTypes';

type PortPose = ReturnType<typeof portPose>;

function corridorSteps(station: StationDefinition, from: Vector3, to: Vector3) {
  return station.surfaceAnchor
    ? MathUtils.clamp(
        Math.ceil(from.distanceTo(to) / DOCKING_CONFIG.terrainSweepSegmentLength),
        1,
        DOCKING_CONFIG.maxTerrainSweepSegments,
      )
    : 1;
}

// Invert d = v² / (2a) + v / k. Leave room to ease into capture after hard braking.
function closingSpeed(distance: number) {
  const { approachAcceleration: a, speedPerMetre, requestMaxSpeed } = DOCKING_CONFIG;
  const blend = a / speedPerMetre;
  return Math.min(requestMaxSpeed, Math.sqrt(blend * blend + 2 * a * distance) - blend);
}

function localOffset(point: Vector3, pose: PortPose) {
  return point
    .clone()
    .sub(pose.position)
    .applyQuaternion(pose.orientation.clone().invert())
    .toArray();
}

/** One instance per authoritative system. Exclusive leases are released on destruction/removal. */
export class StationSimulation {
  readonly leases = new Map<string, PadLease>();
  readonly occupancy = new Map<string, string>();
  readonly world: SystemRuntime;
  readonly ships: ReadonlyMap<string, CombatShip>;
  readonly traffic: OrbitalTrafficControl;
  private readonly environment: PlanetaryEnvironment;
  constructor(world: SystemRuntime, ships: ReadonlyMap<string, CombatShip>) {
    this.world = world;
    this.ships = ships;
    this.traffic = new OrbitalTrafficControl(world);
    this.environment = new PlanetaryEnvironment(world);
  }
  facility(id: string | null | undefined): StationDefinition | undefined {
    return this.world.definition.stations?.find((station) => station.id === id);
  }
  state(id: string) {
    const lease = this.leases.get(id);
    const flight = this.ships.get(id)?.controller.surface.phase;
    const phase: PadStatus = !lease
      ? 'none'
      : (lease.approach ?? (flight && flight !== 'flying' ? flight : 'none'));
    return {
      phase,
      stationId: lease?.stationId ?? null,
      portId: lease?.portId ?? null,
      offset: lease?.offset ?? null,
    };
  }
  /** Preview the same fit and corridor checks as a request, without reserving a pad. */
  nearbySpot(id: string, stationId: string) {
    const option = this.checkRequest(id, stationId, undefined, true);
    return typeof option === 'string' ? null : option.port;
  }

  private checkRequest(id: string, stationId: string, portId?: string, local = false) {
    const ship = this.ships.get(id),
      station = this.facility(stationId);
    if (
      !ship ||
      ship.health.destroyed ||
      ship.transferring ||
      ship.controller.surface.phase !== 'flying'
    )
      return 'Ship is unavailable for landing.';
    if (this.leases.has(id)) return 'Cancel the existing clearance first.';
    if (!station) return 'Unknown station.';
    const available = station.ports.filter(
      (p) => (!portId || p.id === portId) && !this.occupancy.has(`${station.id}/${p.id}`),
    );
    if (!available.length) return 'Landing pad occupied.';
    const model = ship.config.fit?.model;
    const compatible = model
      ? available.filter((port) => portFits(model, port.clearance))
      : available;
    if (!compatible.length) return 'This spacecraft does not fit the free berths.';
    const nearby = compatible
      .map((port) => ({ port, pose: portPose(this.world, station, port) }))
      .filter(
        ({ pose }) =>
          ship.position.distanceTo(pose.approach) <= DOCKING_CONFIG.requestRange &&
          (!local || withinDockingApproach(pose, ship.position)),
      );
    if (!nearby.length)
      return `Approach within ${DOCKING_CONFIG.requestRange / 1000} km to request landing.`;
    const withinSpeed = nearby.filter(
      ({ pose }) => ship.velocity.distanceTo(pose.velocity) < DOCKING_CONFIG.requestMaxSpeed,
    );
    if (!withinSpeed.length)
      return `Slow below ${DOCKING_CONFIG.requestMaxSpeed} m/s before engaging automatic landing.`;
    const berth = withinSpeed
      .map(({ port, pose }) => ({
        port,
        pose,
        // On a manual approach, prefer the spot under the ship or its entrance.
        // Overlapping lanes can otherwise point to a different pad in the same hangar.
        distance: local
          ? Math.min(
              ship.position.distanceTo(pose.overhead),
              ship.position.distanceTo(pose.approach),
            )
          : berthSelectionDistance(station, pose, ship.position),
      }))
      .sort((a, b) => a.distance - b.distance)
      .find(({ pose }) => {
        for (const other of this.ships.values()) {
          if (
            other !== ship &&
            !other.health.destroyed &&
            other.position.distanceTo(pose.position) < DOCKING_CONFIG.berthClearance
          )
            return false;
        }
        // A clear line to the clamps from beneath or beside the deck is not
        // a landing corridor. Always reserve room for the descent from above.
        if (!this.clearance(id, pose.overhead, pose.position)) return false;
        return (
          this.directPath(id, station, pose, ship.position) ||
          (this.clearance(id, ship.position, pose.approach) &&
            this.clearance(
              id,
              pose.approach,
              pose.overhead,
              corridorSteps(station, pose.approach, pose.overhead),
            ))
        );
      });
    if (!berth) return 'Landing approach obstructed. Retry when the corridor is clear.';
    return { ship, station, port: berth.port };
  }

  request(id: string, stationId: string, portId?: string): string | null {
    const option = this.checkRequest(id, stationId, portId);
    if (typeof option === 'string') return option;
    const { ship, station, port } = option;
    this.occupancy.set(`${station.id}/${port.id}`, id);
    this.leases.set(id, {
      approach: 'requested',
      elapsed: 0,
      offset: null,
      stationId: station.id,
      portId: port.id,
    });
    ship.controller.travelMode = 'normal';
    return null;
  }
  /** Restore a locally available berth from authoritative storage metadata. */
  restorePadLanding(id: string, stationId: string, portId?: string) {
    const ship = this.ships.get(id);
    const station = this.facility(stationId);
    if (!ship || !station || ship.health.destroyed || this.leases.has(id)) return false;
    const model = ship.config.fit?.model;
    for (const port of station.ports) {
      if (portId && port.id !== portId) continue;
      const key = `${stationId}/${port.id}`;
      if (this.occupancy.has(key) || (model && !portFits(model, port.clearance))) continue;
      const pose = portPose(this.world, station, port);
      if (!this.clearance(id, pose.position, pose.position)) continue;
      this.occupancy.set(key, id);
      this.leases.set(id, { approach: null, elapsed: 0, offset: null, stationId, portId: port.id });
      ship.controller.releaseSurface();
      ship.controller.surface.phase = 'landed';
      ship.controller.lockPose(pose.position, pose.orientation, pose.velocity);
      ship.sync();
      ship.previous.copy(ship.position);
      ship.previousOrientation.copy(ship.orientation);
      return true;
    }
    return false;
  }

  private ownsPad(id: string, state: { stationId: string | null; portId: string | null }) {
    return this.occupancy.get(`${state.stationId}/${state.portId}`) === id;
  }

  cancel(id: string) {
    const lease = this.leases.get(id);
    if (lease && !lease.approach) return false;
    this.remove(id);
    return true;
  }
  /** Only the approach can be cancelled. Keep the pad until takeoff clears the corridor. */
  cancelOnInput(id: string, input: Readonly<FlightInput>) {
    if (
      this.leases.has(id) &&
      (input.throttle ||
        input.throttleAdjust ||
        (input.throttlePreset !== null && this.ships.get(id)?.controller.flightMode === 'travel') ||
        input.brake ||
        input.reverse ||
        input.boost ||
        input.pitch ||
        input.yaw ||
        input.roll ||
        input.strafe ||
        input.lift)
    )
      this.cancel(id);
  }
  remove(id: string) {
    const state = this.leases.get(id);
    if (!state) return;
    if (this.ownsPad(id, state)) this.occupancy.delete(`${state.stationId}/${state.portId}`);
    this.leases.delete(id);
    const ship = this.ships.get(id);
    if (ship) {
      if (!state.approach) ship.controller.releaseSurface();
      ship.controller.flightLocked = false;
    }
  }
  private directPath(id: string, station: StationDefinition, pose: PortPose, from: Vector3) {
    // The marker is a way around obstacles. Never require a ship inside the lane to backtrack.
    return (
      withinDockingApproach(pose, from) &&
      from.clone().sub(pose.position).dot(pose.up) >= 0 &&
      this.clearance(id, from, pose.overhead, corridorSteps(station, from, pose.overhead))
    );
  }
  private clearance(id: string, from: Readonly<Vector3>, to: Readonly<Vector3>, terrainSteps = 1) {
    const ship = this.ships.get(id);
    if (!ship) return false;
    const radius = ship.radius + DOCKING_CONFIG.hullClearance;
    if (
      traceStation(this.world, from, to, radius) ||
      this.traffic.trace(from, to, radius, 0, this.world.time, true)
    )
      return false;
    // A long sweep starting at a pad can exhaust conservative terrain advancement on small moons.
    // Bound the departure preflight to short sweeps, each with the same collision margin.
    let start = from;
    for (let step = 1; step <= terrainSteps; step++) {
      const end =
        step === terrainSteps ? to : new Vector3().copy(from).lerp(to, step / terrainSteps);
      if (this.environment.trace(start, end, radius) !== null) return false;
      start = end;
    }
    return ![...this.ships.values()].some((other) => {
      if (other.id === id || other.health.destroyed) return false;
      const delta = new Vector3().subVectors(to, from),
        length = delta.lengthSq();
      const t = length
        ? Math.max(
            0,
            Math.min(1, new Vector3().subVectors(other.position, from).dot(delta) / length),
          )
        : 0;
      return (
        new Vector3().copy(from).addScaledVector(delta, t).distanceTo(other.position) <
        other.radius + DOCKING_CONFIG.otherShipClearance
      );
    });
  }
  assist(id: string): string | null {
    const state = this.leases.get(id),
      ship = this.ships.get(id);
    const station = this.facility(state?.stationId),
      port = station?.ports.find((p) => p.id === state?.portId);
    if (
      !state ||
      !ship ||
      !station ||
      !port ||
      (state.approach !== 'approaching' && state.approach !== 'aligning') ||
      !this.ownsPad(id, state)
    )
      return 'Request landing clearance first.';
    const pose = portPose(this.world, station, port);
    if (ship.position.distanceTo(pose.position) > DOCKING_CONFIG.captureRange)
      return `Final descent requires range below ${DOCKING_CONFIG.captureRange} m.`;
    if (ship.velocity.clone().sub(pose.velocity).length() > DOCKING_CONFIG.captureMaxSpeed)
      return `Final descent requires speed below ${DOCKING_CONFIG.captureMaxSpeed} m/s.`;
    if (ship.orientation.angleTo(pose.orientation) > DOCKING_CONFIG.captureMaxAngle) {
      const degrees = Math.round(DOCKING_CONFIG.captureMaxAngle * MathUtils.RAD2DEG);
      return `Align the ship within ${degrees} degrees of the berth.`;
    }
    const offset = localOffset(ship.position, pose);
    const [x, height, z] = offset;
    if (
      height <= 0 ||
      Math.hypot(x, z) > height * 0.25 ||
      ship.velocity.clone().sub(pose.velocity).dot(pose.up) > 0.01
    )
      return 'Descend from directly above the landing platform.';
    if (!this.clearance(id, ship.position, pose.position)) return 'Final landing path obstructed.';
    state.approach = 'final';
    state.offset = offset;
    ship.controller.flightLocked = true;
    ship.command.fire = false;
    ship.railgunCharge = 0;
    return null;
  }
  takeoff(id: string): string | null {
    const state = this.leases.get(id),
      ship = this.ships.get(id);
    const station = this.facility(state?.stationId),
      port = station?.ports.find((p) => p.id === state?.portId);
    if (
      !state ||
      !ship ||
      !station ||
      !port ||
      ship.controller.surface.phase !== 'landed' ||
      state.approach ||
      !this.ownsPad(id, state)
    )
      return 'Ship must be landed on a reserved pad.';
    const pose = portPose(this.world, station, port);
    // Lift off a pad vertically. Back out of an orbital berth just past the hull,
    // leaving room to turn toward the next destination.
    const exit = pose.position.clone();
    if (station.surfaceAnchor) {
      exit.add(new Vector3(0, DOCKING_CONFIG.padLift, 0).applyQuaternion(pose.orientation));
    } else {
      const hull = traceStation(
        this.world,
        pose.exit,
        pose.position,
        DOCKING_CONFIG.departureClearance,
        0,
        'end',
        { stationId: station.id },
      );
      const length = pose.exit.distanceTo(pose.position);
      const distance = Math.max(
        DOCKING_CONFIG.departureClearance,
        length * (1 - (hull?.fraction ?? 1)),
      );
      exit.addScaledVector(
        pose.exit.clone().sub(pose.position).normalize(),
        Math.min(distance, length),
      );
    }
    const terrainSteps = corridorSteps(station, pose.position, exit);
    if (!this.clearance(id, pose.position, exit, terrainSteps))
      return 'Takeoff corridor obstructed.';
    state.offset = localOffset(exit, pose);
    ship.controller.requestTakeoff();
    return null;
  }
  service(id: string, service: StationService): string | null {
    const state = this.state(id),
      ship = this.ships.get(id),
      station = this.facility(state.stationId);
    if (
      !ship ||
      ship.health.destroyed ||
      ship.transferring ||
      state.phase !== 'landed' ||
      !this.ownsPad(id, state) ||
      !station?.services.includes(service)
    )
      return 'Service requires a live ship landed on a reserved pad.';
    if (service === 'repair') ship.health.hull = ship.config.defense.hull;
    if (service === 'shields') ship.health.shields = ship.config.defense.shields;
    if (service === 'fuel') ship.controller.refuel();
    return null;
  }
  step(dt: number) {
    this.traffic.step(dt, this.ships);
    const config = DOCKING_CONFIG;
    for (const [id, state] of this.leases) {
      const ship = this.ships.get(id),
        station = this.facility(state.stationId),
        port = station?.ports.find((p) => p.id === state.portId);
      if (!ship || ship.health.destroyed || ship.transferring || !station || !port) {
        this.remove(id);
        continue;
      }
      const pose = portPose(this.world, station, port);
      if (!this.ownsPad(id, state)) {
        this.remove(id);
        continue;
      }
      if (state.approach === 'final') {
        this.descend(ship, state, pose, dt);
        continue;
      }
      if (state.approach) {
        state.elapsed += dt;
        if (
          state.elapsed > config.approachTimeout ||
          ship.position.distanceTo(pose.approach) > config.approachAbortRange
        ) {
          this.remove(id);
          continue;
        }
        const checkPath =
          state.approach === 'requested' ||
          Math.floor(state.elapsed * 10) !== Math.floor((state.elapsed - dt) * 10);
        if (state.approach === 'requested') state.approach = 'approaching';
        if (
          state.approach === 'approaching' &&
          checkPath &&
          this.directPath(id, station, pose, ship.position)
        )
          state.approach = 'aligning';
        const target = dockingGuidancePoint(pose, state.approach, ship.position);
        const delta = target.clone().sub(ship.position);
        const distance = delta.length();
        // Keep the incoming velocity through both handoffs. Sideways motion consumes
        // some of the acceleration budget, so slow down before a tight turn.
        const relative = ship.velocity.clone().sub(pose.velocity);
        const closing = distance > 0 ? Math.max(0, relative.dot(delta) / distance) : 0;
        const drift = Math.max(0, relative.lengthSq() - closing * closing);
        const speed = closingSpeed(
          Math.max(0, distance - drift / (2 * config.approachAcceleration)),
        );
        const desired = delta.multiplyScalar(distance > 0 ? speed / distance : 0);
        const change = desired.sub(relative);
        const acceleration = config.approachAcceleration * dt;
        if (change.length() > acceleration) change.normalize().multiplyScalar(acceleration);
        relative.add(change);
        const velocity = relative.clone().add(pose.velocity);
        const point = ship.position.clone().addScaledVector(velocity, dt);
        if (!this.clearance(id, ship.position, point)) {
          this.cancel(id);
          continue;
        }
        ship.controller.lockPose(
          point,
          ship.orientation
            .clone()
            .slerp(
              pose.orientation,
              Math.min(
                1 - Math.exp(-config.orientationResponseRate * dt),
                (config.maxTurnRate * dt) /
                  Math.max(0.001, ship.orientation.angleTo(pose.orientation)),
              ),
            ),
          velocity,
          relative.length() / config.requestMaxSpeed,
        );
        ship.command.fire = false;
        ship.railgunCharge = 0;
        ship.sync();
        if (
          state.approach === 'aligning' &&
          ship.position.distanceTo(pose.position) < config.autoCaptureRange
        )
          this.assist(id);
      } else {
        const controller = ship.controller;
        controller.lockPose(pose.position, pose.orientation, pose.velocity);
        const exit =
          state.offset && new Vector3().fromArray(state.offset).applyQuaternion(pose.orientation);
        controller.advanceLanding(
          dt,
          exit ? exit.clone().normalize() : pose.up,
          exit
            ? {
                length: exit.length(),
                seconds: config.departureSeconds,
                endSpeed: config.departureSpeed,
                angularVelocity: pose.angularVelocity,
                clear: (next) => this.clearance(id, ship.position, next),
              }
            : undefined,
        );
        if (controller.surface.phase === 'flying') this.remove(id);
      }
      ship.sync();
    }
  }

  /** Follow the same centred, level descent as an unprepared site, in the pad frame. */
  private descend(ship: CombatShip, lease: PadLease, pose: PortPose, dt: number) {
    if (!lease.offset) {
      this.cancel(ship.id);
      return;
    }
    const offset = new Vector3().fromArray(lease.offset).applyQuaternion(pose.orientation);
    const height = offset.dot(pose.up);
    const tangent = offset.clone().negate().addScaledVector(pose.up, height);
    const controller = ship.controller;
    const orientation = ship.orientation
      .clone()
      .slerp(
        pose.orientation,
        Math.min(
          1,
          (dt * DOCKING_CONFIG.maxTurnRate) /
            Math.max(0.001, ship.orientation.angleTo(pose.orientation)),
        ),
      );
    const alignment = new Vector3(0, 1, 0).applyQuaternion(orientation).dot(pose.up);
    const desired = landingVelocity(
      new Vector3(),
      tangent,
      pose.up,
      height,
      alignment > 0.99,
      controller.planetaryConfig,
    );
    // Keep the approach velocity continuous across the handoff to final descent.
    // Work in the moving pad frame, including the rotation at the ship's offset.
    const incoming = new Vector3()
      .crossVectors(pose.angularVelocity, offset)
      .add(pose.velocity)
      .sub(ship.velocity)
      .negate();
    // A very low handoff with sideways drift needs room to turn back toward
    // the centre. Allow braking over half the remaining height in that case.
    const acceleration = MathUtils.clamp(
      incoming.lengthSq() / height,
      DOCKING_CONFIG.finalAcceleration,
      DOCKING_CONFIG.approachAcceleration,
    );
    const relative = incoming.add(desired.sub(incoming).clampLength(0, acceleration * dt));
    const vertical = relative.dot(pose.up);
    const contact = height + vertical * dt <= 0;
    if (contact) offset.set(0, 0, 0);
    else offset.addScaledVector(relative, dt);
    const point = pose.position.clone().add(offset);
    if (!this.clearance(ship.id, ship.position, point)) {
      this.cancel(ship.id);
      return;
    }
    if (contact) {
      const drift = relative.clone().addScaledVector(pose.up, -vertical).length();
      if (!controller.touchDown(null, vertical, drift, alignment)) {
        this.cancel(ship.id);
        return;
      }
      lease.approach = null;
      lease.offset = null;
      controller.lockPose(point, pose.orientation, pose.velocity);
    } else {
      lease.offset = localOffset(point, pose);
      const velocity = new Vector3()
        .crossVectors(pose.angularVelocity, offset)
        .add(pose.velocity)
        .add(relative);
      controller.lockPose(point, orientation, velocity);
    }
    ship.sync();
  }
}
