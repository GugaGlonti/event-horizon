import type { CombatShip } from '@/engine/combat/combatTypes';
import { portFits } from '@/engine/fleet/definitions';
import { MathUtils, Vector3 } from '@/engine/math/linear';
import { planRoute } from '@/engine/navigation/autopilotRoute';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import {
  approachCommand,
  approachPoint,
  corridor,
  legHorizon,
  padOffset,
  padPoint,
  precisionInput,
  relativeMotion,
} from './approach';
import { DOCKING_CONFIG } from './config';
import { OrbitalTrafficControl } from './OrbitalTrafficControl';
import {
  berthSelectionDistance,
  portPose,
  traceStation,
  withinDockingApproach,
} from './stationGeometry';
import type {
  MissedApproach,
  PadLease,
  PadStatus,
  StationDefinition,
  StationService,
} from './stationTypes';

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

/** One instance per authoritative system. Exclusive leases are released on destruction/removal. */
export class StationSimulation {
  readonly missed = new Map<string, MissedApproach>();
  readonly leases = new Map<string, PadLease>();
  readonly occupancy = new Map<string, string>();
  readonly world: SystemRuntime;
  readonly ships: ReadonlyMap<string, CombatShip>;
  readonly traffic: OrbitalTrafficControl;
  private readonly environment: PlanetaryEnvironment;
  private readonly padAir = new SurfaceSample();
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
    if (!ship.controller.fuelFraction) return 'Fuel depleted.';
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
      ({ pose }) => relativeMotion(ship, pose).relative.length() < DOCKING_CONFIG.requestMaxSpeed,
    );
    if (!withinSpeed.length)
      return `Slow below ${DOCKING_CONFIG.requestMaxSpeed} m/s to request clearance.`;
    let turns: NonNullable<PadLease['turns']> = [];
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
        const established = corridor(pose, ship.position).inside;
        if (established)
          return this.clearance(
            id,
            ship.position,
            pose.overhead,
            corridorSteps(station, ship.position, pose.overhead),
          );
        if (
          !this.clearance(
            id,
            pose.approach,
            pose.overhead,
            corridorSteps(station, pose.approach, pose.overhead),
          )
        )
          return false;
        if (
          this.clearance(
            id,
            ship.position,
            pose.approach,
            corridorSteps(station, ship.position, pose.approach),
          )
        )
          return true;
        // A blocked lane is never bypassed. Use the cruise planner only outside the gate.
        const radius = ship.radius + DOCKING_CONFIG.hullClearance;
        if (
          !traceStation(this.world, ship.position, pose.approach, radius) &&
          this.environment.trace(ship.position, pose.approach, radius) === null
        )
          return false;
        // A surface ridge may need a short climb before the gate. Sweep both
        // segments in the same frame and keep the published entrance mandatory.
        if (station.surfaceAnchor) {
          for (const lift of [60, 160, 360]) {
            const crest = ship.position
              .clone()
              .lerp(pose.approach, 0.4)
              .addScaledVector(pose.up, lift);
            if (
              this.clearance(
                id,
                ship.position,
                crest,
                corridorSteps(station, ship.position, crest),
              ) &&
              this.clearance(id, crest, pose.approach, corridorSteps(station, crest, pose.approach))
            ) {
              turns = [padOffset(crest, pose)];
              return true;
            }
          }
        }
        const route = planRoute(
          this.world,
          ship.position,
          ship.velocity,
          pose.approach,
          ship.radius,
          [...this.ships.values()].filter((other) => other !== ship && !other.health.destroyed),
          [],
          ship.controller,
          null,
          null,
        );
        if ('reason' in route || !route.path.length || route.path.length > 8) return false;
        let from = ship.position;
        for (const point of [...route.path, pose.approach]) {
          if (!this.clearance(id, from, point, corridorSteps(station, from, point))) return false;
          from = point;
        }
        turns = route.path.map((point) => padOffset(point, pose));
        return true;
      });
    if (!berth) return 'Landing approach obstructed. Retry when the corridor is clear.';
    return { ship, station, port: berth.port, turns };
  }

  request(id: string, stationId: string, portId?: string, manual = false): string | null {
    const option = this.checkRequest(id, stationId, portId);
    if (typeof option === 'string') return option;
    const { ship, station, port, turns } = option;
    this.missed.delete(id);
    this.occupancy.set(`${station.id}/${port.id}`, id);
    this.leases.set(id, {
      approach: 'requested',
      ...(manual && { manual: true }),
      ...(turns.length && { turns }),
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
      (this.leases.has(id) || this.missed.has(id)) &&
      !this.leases.get(id)?.manual &&
      !this.missed.get(id)?.manual &&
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
    const missed = this.missed.get(id);
    if (missed) {
      this.missed.delete(id);
      const controller = this.ships.get(id)?.controller;
      if (controller && !missed.manual) controller.flightLocked = false;
    }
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
  /** Sample alongside the collision sweep, independently of the slower HUD snapshot. */
  forecastSeconds(ship: CombatShip) {
    const lease = this.leases.get(ship.id);
    if (!lease?.approach) return this.missed.has(ship.id) ? Infinity : undefined;
    const station = this.facility(lease.stationId);
    const port = station?.ports.find((p) => p.id === lease.portId);
    if (!station || !port) return;
    const pose = portPose(this.world, station, port);
    const final = lease.approach === 'final';
    return legHorizon(approachCommand(ship, pose, approachPoint(pose, lease), final), final);
  }

  manualControls(ship: CombatShip, input: Readonly<FlightInput>) {
    const lease = this.leases.get(ship.id);
    const missed = this.missed.get(ship.id);
    const state = lease ?? missed;
    if (!state?.manual || (lease && !lease.approach)) return null;
    const station = this.facility(state.stationId);
    const port = station?.ports.find((p) => p.id === state.portId);
    if (!station || !port) return null;
    const pose = portPose(this.world, station, port);
    const target = lease ? approachPoint(pose, lease) : missed?.exit && padPoint(pose, missed.exit);
    return target ? precisionInput(ship, pose, target, lease?.approach === 'final', input) : null;
  }

  withdraw(ship: CombatShip, station: StationDefinition, portId: string) {
    const port = station.ports.find((candidate) => candidate.id === portId);
    if (!port || this.leases.has(ship.id) || this.missed.has(ship.id)) return;
    this.abort(ship, { portId }, station, portPose(this.world, station, port));
  }

  private abort(
    ship: CombatShip,
    lease: Pick<PadLease, 'portId' | 'manual'>,
    station: StationDefinition,
    pose: PortPose,
  ) {
    this.remove(ship.id);
    this.missed.set(ship.id, {
      stationId: station.id,
      portId: lease.portId,
      manual: !!lease.manual,
      elapsed: 0,
      exit: this.escape(ship, station, pose),
    });
  }

  private escape(ship: CombatShip, station: StationDefinition, pose: PortPose) {
    const { lane, height, radial } = corridor(pose, ship.position);
    const candidates = station.surfaceAnchor
      ? [
          ship.position.clone().addScaledVector(pose.up, Math.max(100, 300 - height)),
          pose.approach.clone().addScaledVector(pose.up, 120),
        ]
      : [
          ...(height < DOCKING_CONFIG.overheadHeight - 5 && radial < 5 ? [pose.overhead] : []),
          pose.approach.clone().addScaledVector(lane, 120),
          ship.position.clone().addScaledVector(lane, 80),
        ];
    const exit = candidates.find(
      (point) =>
        point.distanceTo(ship.position) > 5 &&
        this.clearance(ship.id, ship.position, point, corridorSteps(station, ship.position, point)),
    );
    return exit ? padOffset(exit, pose) : null;
  }

  private recover(dt: number) {
    for (const [id, missed] of this.missed) {
      const ship = this.ships.get(id);
      const station = this.facility(missed.stationId);
      const port = station?.ports.find((p) => p.id === missed.portId);
      if (
        !ship ||
        !station ||
        !port ||
        ship.health.destroyed ||
        ship.transferring ||
        ship.controller.surface.phase !== 'flying'
      ) {
        this.remove(id);
        continue;
      }
      const pose = portPose(this.world, station, port);
      if (ship.position.distanceTo(pose.approach) > DOCKING_CONFIG.approachAbortRange) {
        this.remove(id);
        continue;
      }
      missed.elapsed += dt;
      const retry = Math.floor(missed.elapsed) !== Math.floor(missed.elapsed - dt);
      if (!missed.exit && retry) missed.exit = this.escape(ship, station, pose);
      if (!missed.exit || !ship.controller.fuelFraction) {
        ship.controller.flightLocked = false;
        continue;
      }
      const target = padPoint(pose, missed.exit);
      const cmd = approachCommand(ship, pose, target, false);
      const arrived = cmd.distance <= 3 && cmd.relative.length() <= 3;
      if (
        !this.clearance(id, ship.position, target, corridorSteps(station, ship.position, target))
      ) {
        missed.exit = null;
        ship.controller.flightLocked = false;
        continue;
      }
      if (arrived && !station.surfaceAnchor && target.distanceTo(pose.overhead) < 1) {
        missed.exit = this.escape(ship, station, pose);
        continue;
      }
      if (missed.manual) continue;
      if (arrived && retry && missed.elapsed >= 2 && !this.request(id, station.id)) continue;
      if (!this.fly(ship, station, pose, cmd, dt)) {
        missed.exit = null;
        ship.controller.flightLocked = false;
      }
    }
  }

  private fly(
    ship: CombatShip,
    station: StationDefinition,
    pose: PortPose,
    command: ReturnType<typeof approachCommand>,
    dt: number,
  ) {
    const { relative, frame, desired, acceleration, turnRate, alignment } = command;
    relative.add(desired.sub(relative).clampLength(0, acceleration * dt));
    const velocity = relative.clone().add(frame);
    if (station.surfaceAnchor) this.applyPadAir(ship, velocity, dt);
    const point = ship.position.clone().addScaledVector(velocity, dt);
    if (!this.clearance(ship.id, ship.position, point)) return false;
    ship.controller.lockPose(
      point,
      ship.orientation
        .clone()
        .slerp(
          pose.orientation,
          Math.min(
            1 - Math.exp(-DOCKING_CONFIG.orientationResponseRate * dt),
            (turnRate * dt) / Math.max(0.001, alignment),
          ),
        ),
      velocity,
      relative.length() / DOCKING_CONFIG.requestMaxSpeed,
    );
    ship.command.fire = false;
    ship.railgunCharge = 0;
    ship.sync();
    return true;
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
  /** Change only the input owner. A manual final may have moved since capture. */
  transferControl(id: string, request: { stationId: string; portId: string; manual: boolean }) {
    const lease = this.leases.get(id);
    const ship = this.ships.get(id);
    const station = this.facility(request.stationId);
    const port = station?.ports.find((candidate) => candidate.id === request.portId);
    if (
      !station ||
      !port ||
      !ship ||
      !lease?.approach ||
      !this.ownsPad(id, lease) ||
      lease.stationId !== request.stationId ||
      lease.portId !== request.portId ||
      ship.controller.surface.phase !== 'flying' ||
      !!lease.manual === request.manual
    )
      return 'Approach control unavailable.';
    if (request.manual) lease.manual = true;
    else {
      delete lease.manual;
      if (lease.approach === 'final')
        lease.offset = padOffset(ship.position, portPose(this.world, station, port));
    }
    ship.controller.flightLocked = !request.manual;
    ship.command.fire = false;
    ship.railgunCharge = 0;
    return null;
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
      state.approach !== 'aligning' ||
      !this.ownsPad(id, state)
    )
      return 'Request landing clearance first.';
    const pose = portPose(this.world, station, port);
    if (ship.position.distanceTo(pose.position) > DOCKING_CONFIG.captureRange)
      return `Final descent requires range below ${DOCKING_CONFIG.captureRange} m.`;
    if (relativeMotion(ship, pose).relative.length() > DOCKING_CONFIG.captureMaxSpeed)
      return `Final descent requires speed below ${DOCKING_CONFIG.captureMaxSpeed} m/s.`;
    if (ship.orientation.angleTo(pose.orientation) > DOCKING_CONFIG.captureMaxAngle) {
      const degrees = Math.round(DOCKING_CONFIG.captureMaxAngle * MathUtils.RAD2DEG);
      return `Align the ship within ${degrees} degrees of the berth.`;
    }
    const offset = padOffset(ship.position, pose);
    const [x, height, z] = offset;
    if (
      height <= 0 ||
      Math.hypot(x, z) > Math.min(1.5, height * 0.25) ||
      ship.velocity.clone().sub(pose.velocity).dot(pose.up) > 0.01
    )
      return 'Descend from directly above the landing platform.';
    if (!this.clearance(id, ship.position, pose.position)) return 'Final landing path obstructed.';
    state.approach = 'final';
    state.offset = offset;
    ship.controller.flightLocked = !state.manual;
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
    state.offset = padOffset(exit, pose);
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
    this.recover(dt);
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
        if (state.approach) this.abort(ship, state, station, pose);
        else this.remove(id);
        continue;
      }
      if (state.approach) {
        state.elapsed += dt;
        if (
          ship.controller.surface.phase !== 'flying' ||
          ship.position.distanceTo(pose.approach) > config.approachAbortRange
        ) {
          this.remove(id);
          continue;
        }
        if (state.elapsed > config.approachTimeout || !ship.controller.fuelFraction) {
          this.abort(ship, state, station, pose);
          continue;
        }
        const checkPath =
          state.approach === 'requested' ||
          Math.floor(state.elapsed * 10) !== Math.floor((state.elapsed - dt) * 10);
        if (state.approach === 'requested') state.approach = 'approaching';
        const lane = corridor(pose, ship.position);
        if (state.approach === 'approaching') {
          if (state.turns?.length && approachPoint(pose, state).distanceTo(ship.position) < 5)
            state.turns.shift();
          if (!state.turns?.length && lane.inside) state.approach = 'aligning';
        }
        // Accept an established short final before commanding a climb back to the overhead.
        if (
          state.approach === 'aligning' &&
          lane.radial < 1.5 &&
          lane.height <= config.overheadHeight + 1 &&
          lane.height > 0
        )
          this.assist(id);
        const final = state.approach === 'final';
        const target = approachPoint(pose, state);
        const offCourse = final
          ? lane.radial > 4 ||
            lane.height > config.captureRange + 3 ||
            (state.manual &&
              (ship.orientation.angleTo(pose.orientation) > config.captureMaxAngle * 2 ||
                (lane.height < 3 &&
                  relativeMotion(ship, pose).sink >
                    ship.controller.planetaryConfig.landingVerticalSpeed)))
          : state.approach === 'aligning' &&
            (lane.along < -15 ||
              Math.abs(lane.lateral) > 30 ||
              ((lane.radial > 4 || lane.height > config.captureRange) &&
                Math.abs(lane.vertical) > 40));
        if (
          offCourse ||
          (checkPath &&
            (!this.clearance(
              id,
              ship.position,
              target,
              corridorSteps(station, ship.position, target),
            ) ||
              !this.clearance(id, pose.overhead, pose.position) ||
              (state.approach === 'approaching' &&
                !this.clearance(
                  id,
                  pose.approach,
                  pose.overhead,
                  corridorSteps(station, pose.approach, pose.overhead),
                ))))
        ) {
          this.abort(ship, state, station, pose);
          continue;
        }
        if (final) {
          if (!state.manual) this.descend(ship, state, pose, station, dt);
          else if (lane.height <= 0.05) {
            const motion = relativeMotion(ship, pose);
            const angle = ship.orientation.angleTo(pose.orientation);
            if (
              lane.height < -0.5 ||
              motion.sink < 0 ||
              lane.radial > 1 ||
              angle > config.captureMaxAngle ||
              !this.clearance(id, ship.position, pose.position) ||
              !ship.controller.touchDown(null, -motion.sink, motion.drift, Math.cos(angle))
            ) {
              this.abort(ship, state, station, pose);
              continue;
            }
            state.approach = null;
            state.offset = null;
            delete state.manual;
            ship.controller.lockPose(pose.position, pose.orientation, pose.velocity);
            ship.sync();
          }
          continue;
        }
        if (
          !state.manual &&
          !this.fly(ship, station, pose, approachCommand(ship, pose, target, false), dt)
        ) {
          this.abort(ship, state, station, pose);
          continue;
        }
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

  private applyPadAir(ship: CombatShip, velocity: Vector3, dt: number) {
    this.environment.sample(ship.position, this.padAir);
    ship.controller.applySurfaceDrag(velocity, this.padAir, dt);
  }

  /** Follow the same centred, level descent as an unprepared site, in the pad frame. */
  private descend(
    ship: CombatShip,
    lease: PadLease,
    pose: PortPose,
    station: StationDefinition,
    dt: number,
  ) {
    if (!lease.offset) {
      this.abort(ship, lease, station, pose);
      return;
    }
    const offset = new Vector3().fromArray(lease.offset).applyQuaternion(pose.orientation);
    const height = offset.dot(pose.up);
    const command = approachCommand(ship, pose, pose.position, true);
    const controller = ship.controller;
    const orientation = ship.orientation
      .clone()
      .slerp(
        pose.orientation,
        Math.min(
          1,
          (dt * command.turnRate) / Math.max(0.001, ship.orientation.angleTo(pose.orientation)),
        ),
      );
    const alignment = new Vector3(0, 1, 0).applyQuaternion(orientation).dot(pose.up);
    const { desired, relative: incoming, frame: frameVelocity } = command;
    // A very low handoff with sideways drift needs room to turn back toward
    // the centre. Allow braking over half the remaining height in that case.
    const acceleration = MathUtils.clamp(
      incoming.lengthSq() / height,
      DOCKING_CONFIG.finalAcceleration,
      command.acceleration,
    );
    const change = desired.sub(incoming);
    if (station.surfaceAnchor) {
      // Correct wind drift with the lateral jets independently of the gentle flare.
      const vertical = change.dot(pose.up);
      change
        .addScaledVector(pose.up, -vertical)
        .clampLength(0, command.acceleration * dt)
        .addScaledVector(pose.up, MathUtils.clamp(vertical, -acceleration * dt, acceleration * dt));
    }
    const relative = incoming.add(
      change.clampLength(0, (station.surfaceAnchor ? command.acceleration : acceleration) * dt),
    );
    if (station.surfaceAnchor) {
      this.applyPadAir(ship, relative.add(frameVelocity), dt);
      relative.sub(frameVelocity);
    }
    const vertical = relative.dot(pose.up);
    const contact = height + vertical * dt <= 0;
    if (contact) offset.set(0, 0, 0);
    else offset.addScaledVector(relative, dt);
    const point = pose.position.clone().add(offset);
    if (!this.clearance(ship.id, ship.position, point)) {
      this.abort(ship, lease, station, pose);
      return;
    }
    if (contact) {
      const drift = relative.clone().addScaledVector(pose.up, -vertical).length();
      if (command.distance > 1 || !controller.touchDown(null, vertical, drift, alignment)) {
        this.abort(ship, lease, station, pose);
        return;
      }
      lease.approach = null;
      lease.offset = null;
      controller.lockPose(point, pose.orientation, pose.velocity);
    } else {
      lease.offset = padOffset(point, pose);
      const velocity = new Vector3()
        .crossVectors(pose.angularVelocity, offset)
        .add(pose.velocity)
        .add(relative);
      controller.lockPose(point, orientation, velocity);
    }
    ship.sync();
  }
}
