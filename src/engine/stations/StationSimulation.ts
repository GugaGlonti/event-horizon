import type { CombatShip } from '@/engine/combat/combatTypes';
import { portFits } from '@/engine/fleet/definitions';
import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { DOCKING_CONFIG } from './config';
import { portPose, traceStation } from './stationGeometry';
import {
  createDockingState,
  type DockingState,
  type StationDefinition,
  type StationService,
} from './stationTypes';

function corridorSteps(station: StationDefinition, pose: ReturnType<typeof portPose>) {
  return station.surfaceAnchor
    ? MathUtils.clamp(
        Math.ceil(
          pose.position.distanceTo(pose.approach) / DOCKING_CONFIG.terrainSweepSegmentLength,
        ),
        1,
        DOCKING_CONFIG.maxTerrainSweepSegments,
      )
    : 1;
}

/** One instance per authoritative system. Exclusive leases are released on destruction/removal. */
export class StationSimulation {
  readonly states = new Map<string, DockingState>();
  readonly occupancy = new Map<string, string>();
  readonly world: SystemRuntime;
  readonly ships: ReadonlyMap<string, CombatShip>;
  private readonly environment: PlanetaryEnvironment;
  constructor(world: SystemRuntime, ships: ReadonlyMap<string, CombatShip>) {
    this.world = world;
    this.ships = ships;
    this.environment = new PlanetaryEnvironment(world);
  }
  state(id: string) {
    return this.states.get(id) ?? createDockingState();
  }
  request(id: string, stationId: string, portId?: string): string | null {
    const ship = this.ships.get(id),
      station = this.world.definition.stations?.find((s) => s.id === stationId);
    if (
      !ship ||
      ship.health.destroyed ||
      ship.transferring ||
      ship.controller.surface.phase !== 'flying'
    )
      return 'Ship is unavailable for docking.';
    if (this.state(id).phase !== 'undocked') return 'Cancel the existing clearance first.';
    if (!station) return 'Unknown station.';
    const available = station.ports.filter(
      (p) => (!portId || p.id === portId) && !this.occupancy.has(`${station.id}/${p.id}`),
    );
    if (!available.length) return 'Docking port occupied.';
    const model = ship.config.fit?.model;
    const compatible = model
      ? available.filter((port) => portFits(model, port.kind, port.clearance))
      : available;
    if (!compatible.length) return 'This spacecraft does not fit the free berths.';
    const nearby = compatible
      .map((port) => ({ port, pose: portPose(this.world, station, port) }))
      .filter(({ pose }) => ship.position.distanceTo(pose.approach) <= DOCKING_CONFIG.requestRange);
    if (!nearby.length)
      return `Approach within ${DOCKING_CONFIG.requestRange / 1000} km to request docking.`;
    const withinSpeed = nearby.filter(
      ({ pose }) => ship.velocity.distanceTo(pose.velocity) < DOCKING_CONFIG.requestMaxSpeed,
    );
    if (!withinSpeed.length)
      return `Slow below ${DOCKING_CONFIG.requestMaxSpeed} m/s before engaging automatic docking.`;
    const berth = withinSpeed
      .sort(
        (a, b) =>
          ship.position.distanceToSquared(a.pose.approach) -
          ship.position.distanceToSquared(b.pose.approach),
      )
      .find(({ pose }) => {
        for (const other of this.ships.values()) {
          if (
            other !== ship &&
            !other.health.destroyed &&
            other.position.distanceTo(pose.position) < DOCKING_CONFIG.berthClearance
          )
            return false;
        }
        // Check both legs before granting a lease. An unreserved berth can still
        // have a ship in the throat or an obstructed final descent.
        return (
          this.clearance(id, ship.position, pose.approach) &&
          this.clearance(id, pose.approach, pose.position, corridorSteps(station, pose))
        );
      });
    if (!berth) return 'Docking approach obstructed. Retry when the corridor is clear.';
    const { port } = berth;
    this.occupancy.set(`${station.id}/${port.id}`, id);
    this.states.set(id, {
      ...createDockingState(),
      phase: 'requested',
      stationId: station.id,
      portId: port.id,
    });
    ship.controller.travelMode = 'normal';
    return null;
  }
  /** Restore a locally available berth from authoritative storage metadata. */
  restoreDocked(id: string, stationId: string) {
    const ship = this.ships.get(id);
    const station = this.world.definition.stations?.find((entry) => entry.id === stationId);
    if (!ship || !station || ship.health.destroyed || this.state(id).phase !== 'undocked')
      return false;
    const model = ship.config.fit?.model;
    for (const port of station.ports) {
      const key = `${stationId}/${port.id}`;
      if (this.occupancy.has(key) || (model && !portFits(model, port.kind, port.clearance)))
        continue;
      const pose = portPose(this.world, station, port);
      if (!this.clearance(id, pose.position, pose.position)) continue;
      this.occupancy.set(key, id);
      this.states.set(id, { ...createDockingState(), phase: 'docked', stationId, portId: port.id });
      ship.controller.lockPose(pose.position, pose.orientation, pose.velocity);
      ship.sync();
      ship.previous.copy(ship.position);
      ship.previousOrientation.copy(ship.orientation);
      return true;
    }
    return false;
  }

  cancel(id: string) {
    const state = this.states.get(id),
      ship = this.ships.get(id);
    if (state?.phase === 'docked' || state?.phase === 'undocking') return false;
    if (state?.stationId && state.portId)
      this.occupancy.delete(`${state.stationId}/${state.portId}`);
    this.states.delete(id);
    if (ship) ship.controller.flightLocked = false;
    return true;
  }
  /** Movement overrides the approach; secured berths and the undocking corridor retain their lease. */
  cancelOnInput(id: string, input: Readonly<FlightInput>) {
    if (
      this.states.has(id) &&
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
    const state = this.states.get(id);
    if (state?.stationId && state.portId)
      this.occupancy.delete(`${state.stationId}/${state.portId}`);
    this.states.delete(id);
    const ship = this.ships.get(id);
    if (ship) ship.controller.flightLocked = false;
  }
  private clearance(id: string, from: Readonly<Vector3>, to: Readonly<Vector3>, terrainSteps = 1) {
    const ship = this.ships.get(id);
    if (!ship) return false;
    const radius = ship.radius + DOCKING_CONFIG.hullClearance;
    if (traceStation(this.world, from, to, radius)) return false;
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
    const state = this.states.get(id),
      ship = this.ships.get(id);
    const station = this.world.definition.stations?.find((s) => s.id === state?.stationId),
      port = station?.ports.find((p) => p.id === state?.portId);
    if (!state || !ship || !station || !port || !['approaching', 'aligning'].includes(state.phase))
      return 'Request docking clearance first.';
    const pose = portPose(this.world, station, port);
    if (ship.position.distanceTo(pose.position) > DOCKING_CONFIG.captureRange)
      return `Final capture requires range below ${DOCKING_CONFIG.captureRange} m.`;
    if (ship.velocity.clone().sub(pose.velocity).length() > DOCKING_CONFIG.captureMaxSpeed)
      return `Final capture requires speed below ${DOCKING_CONFIG.captureMaxSpeed} m/s.`;
    if (ship.orientation.angleTo(pose.orientation) > DOCKING_CONFIG.captureMaxAngle) {
      const degrees = Math.round(DOCKING_CONFIG.captureMaxAngle * MathUtils.RAD2DEG);
      return `Align the ship within ${degrees} degrees of the berth.`;
    }
    if (!this.clearance(id, ship.position, pose.position)) return 'Final docking path obstructed.';
    state.phase = 'docking';
    state.timer = 0;
    state.start = ship.position.toArray();
    state.orientation = ship.orientation.toArray();
    ship.controller.flightLocked = true;
    ship.command.fire = false;
    ship.railgunCharge = 0;
    return null;
  }
  undock(id: string): string | null {
    const state = this.states.get(id),
      ship = this.ships.get(id);
    const station = this.world.definition.stations?.find((s) => s.id === state?.stationId),
      port = station?.ports.find((p) => p.id === state?.portId);
    if (!state || !ship || !station || !port || state.phase !== 'docked')
      return 'Ship must be docked.';
    const pose = portPose(this.world, station, port);
    const exit = pose.approach.clone();
    const terrainSteps = corridorSteps(station, pose);
    if (!this.clearance(id, pose.position, exit, terrainSteps))
      return 'Undocking corridor obstructed.';
    state.phase = 'undocking';
    state.timer = 0;
    state.start = pose.position.toArray();
    state.orientation = ship.orientation.toArray();
    return null;
  }
  service(id: string, service: StationService): string | null {
    const state = this.state(id),
      ship = this.ships.get(id),
      station = this.world.definition.stations?.find((s) => s.id === state.stationId);
    if (
      !ship ||
      ship.health.destroyed ||
      state.phase !== 'docked' ||
      !station?.services.includes(service)
    )
      return 'Service requires a docked live ship.';
    if (service === 'repair') ship.health.hull = ship.config.defense.hull;
    if (service === 'shields') ship.health.shields = ship.config.defense.shields;
    if (service === 'fuel') ship.controller.refuel();
    return null;
  }
  step(dt: number) {
    const config = DOCKING_CONFIG;
    for (const [id, state] of this.states) {
      const ship = this.ships.get(id),
        station = this.world.definition.stations?.find((s) => s.id === state.stationId),
        port = station?.ports.find((p) => p.id === state.portId);
      if (!ship || ship.health.destroyed || ship.transferring || !station || !port) {
        this.remove(id);
        continue;
      }
      const pose = portPose(this.world, station, port);
      state.timer += dt;
      if (['requested', 'approaching', 'aligning'].includes(state.phase)) {
        if (
          state.timer > config.approachTimeout ||
          ship.position.distanceTo(pose.approach) > config.approachAbortRange
        ) {
          this.remove(id);
          continue;
        }
        if (state.phase === 'requested') state.phase = 'approaching';
        const relative = ship.velocity.clone().sub(pose.velocity);
        if (
          state.phase === 'approaching' &&
          ship.position.distanceTo(pose.approach) < config.alignmentRange &&
          relative.length() < config.alignmentEntrySpeed
        )
          state.phase = 'aligning';
        const target = state.phase === 'aligning' ? pose.position : pose.approach;
        const delta = target.clone().sub(ship.position);
        const distance = delta.length();
        const speed = Math.min(
          state.phase === 'aligning' ? config.alignmentMaxSpeed : config.approachMaxSpeed,
          distance * config.speedPerMetre,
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
            .slerp(pose.orientation, 1 - Math.exp(-config.orientationResponseRate * dt)),
          velocity,
          relative.length() / config.approachMaxSpeed,
        );
        ship.command.fire = false;
        ship.railgunCharge = 0;
        ship.sync();
        if (state.phase === 'aligning' && distance < config.autoCaptureRange) this.assist(id);
      } else if (state.phase === 'docking') {
        const t = Math.min(1, state.timer / config.captureSeconds),
          smooth = t * t * (3 - 2 * t);
        const point = new Vector3()
          .fromArray(state.start ?? pose.position.toArray())
          .lerp(pose.position, smooth);
        if (!this.clearance(id, ship.position, point)) {
          this.cancel(id);
          continue;
        }
        ship.controller.lockPose(
          point,
          new Quaternion()
            .fromArray(state.orientation ?? pose.orientation.toArray())
            .slerp(pose.orientation, smooth),
          new Vector3()
            .subVectors(
              pose.position,
              new Vector3().fromArray(state.start ?? pose.position.toArray()),
            )
            .multiplyScalar((6 / config.captureSeconds) * t * (1 - t))
            .addScaledVector(pose.velocity, smooth),
        );
        if (t === 1) {
          state.phase = 'docked';
          state.timer = 0;
        }
      } else if (state.phase === 'docked')
        ship.controller.lockPose(pose.position, pose.orientation, pose.velocity);
      else if (state.phase === 'undocking') {
        const t = Math.min(1, state.timer / config.undockSeconds),
          point = pose.position.clone().lerp(pose.approach, t * t * (3 - 2 * t));
        if (!this.clearance(id, ship.position, point)) {
          state.timer = Math.max(0, state.timer - dt);
          ship.controller.lockPose(ship.position, pose.orientation, pose.velocity);
          continue;
        }
        ship.controller.lockPose(
          point,
          pose.orientation,
          new Vector3()
            .subVectors(pose.approach, pose.position)
            .multiplyScalar((6 / config.undockSeconds) * t * (1 - t))
            .add(pose.velocity),
        );
        if (t === 1) {
          this.remove(id);
          ship.controller.resolveMotion(
            point,
            new Vector3(0, 0, config.departureSpeed)
              .applyQuaternion(pose.orientation)
              .add(pose.velocity),
          );
        }
      }
      ship.sync();
    }
  }
}
