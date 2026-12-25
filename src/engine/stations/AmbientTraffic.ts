import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { CombatShip } from '@/engine/combat/combatTypes';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import { deriveShip, factoryFit } from '@/engine/fleet/shipFit';
import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { PLANETARY_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { maximumTerrainHeight } from '@/engine/planetary/terrain';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { stationPose } from './stationGeometry';
import type { StationDefinition } from './stationTypes';

interface TrafficSlot {
  ship: CombatShip;
  station: StationDefinition;
  waypoint: number;
  route: readonly Vector3[];
  age: number;
}

const TRAFFIC_RANGE = 12000;
const DEPARTURE_RANGE = TRAFFIC_RANGE - 250;
const WAYPOINT_RANGE = 200;
const MAX_ROUTE_SECONDS = 420;
const MAX_ACTIVE_COURIERS = 3;
const DESTROYED_COURIER_COOLDOWN_SECONDS = 120;
const COURIER_MAX_SPEED = 95;
const courierConfigs = [
  deriveShip(factoryFit('mule')),
  deriveShip(factoryFit('gantry')),
  deriveShip(factoryFit('nomad')),
] as const;
const ARRIVAL_HEADING = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);

function courierRoute(clearance: number, lane: number): readonly [Vector3, ...Vector3[]] {
  const altitude = clearance + lane * 250;
  const rear = -2200 - lane * 450;
  const departureAltitude = altitude + 550;
  return [
    new Vector3(-4200, altitude + 350, rear - 500),
    new Vector3(-2600, altitude, rear),
    new Vector3(2400, altitude, rear),
    new Vector3(
      Math.sqrt(DEPARTURE_RANGE ** 2 - departureAltitude ** 2 - (rear - 1000) ** 2),
      departureAltitude,
      rear - 1000,
    ),
  ];
}

/** Three friendly NPCs at the nearest inhabited spaceport. Shared commands and collisions, no teleport flight. */
export class AmbientTraffic {
  private readonly slots = new Map<string, TrafficSlot>();
  private readonly cooldowns = new Map<string, number>();
  private readonly point = new Vector3();
  private readonly local = new Vector3();
  private readonly inverse = new Quaternion();
  readonly world: SystemRuntime;
  readonly simulation: CombatSimulation;
  readonly limit: number;
  constructor(world: SystemRuntime, simulation: CombatSimulation, limit = MAX_ACTIVE_COURIERS) {
    this.world = world;
    this.simulation = simulation;
    this.limit = MathUtils.clamp(Math.floor(limit), 0, MAX_ACTIVE_COURIERS);
  }
  clear() {
    for (const id of this.slots.keys()) this.remove(id);
    this.cooldowns.clear();
  }
  private remove(id: string) {
    this.simulation.stations?.remove(id);
    this.simulation.ships.delete(id);
    this.slots.delete(id);
  }
  update(dt: number, observers: readonly Readonly<Vector3>[]) {
    for (const [id, remaining] of this.cooldowns) {
      if (remaining <= dt) this.cooldowns.delete(id);
      else this.cooldowns.set(id, remaining - dt);
    }
    let nearest: StationDefinition | undefined,
      distance = TRAFFIC_RANGE;
    for (const station of this.world.definition.stations ?? []) {
      if (station.type !== 'surface') continue;
      const pose = stationPose(this.world, station);
      for (const observer of observers) {
        const range = observer.distanceTo(pose.position);
        if (range < distance) {
          nearest = station;
          distance = range;
        }
      }
    }
    for (const [id, slot] of this.slots) {
      if (slot.ship.health.destroyed) this.cooldowns.set(id, DESTROYED_COURIER_COOLDOWN_SECONDS);
      if (slot.station !== nearest || slot.ship.health.destroyed || !this.simulation.ships.has(id))
        this.remove(id);
    }
    if (!nearest) return;
    const pose = stationPose(this.world, nearest);
    for (let lane = 0; lane < Math.min(this.limit, nearest.ports.length); lane++) {
      const id = `traffic-${nearest.id}-${lane}`;
      if (
        this.slots.has(id) ||
        this.cooldowns.has(id) ||
        this.simulation.ships.size >= COMBAT_ENTITY_LIMITS.ships
      )
        continue;
      const body = this.world.definition.bodies.find((body) => body.id === nearest.parentId);
      const clearance = body
        ? Math.max(950, maximumTerrainHeight(body) - (nearest.surfaceAnchor?.elevation ?? 0) + 360)
        : 950;
      if (clearance > TRAFFIC_RANGE / 2) continue;
      const route = courierRoute(clearance, lane);
      this.point.copy(route[0]).applyQuaternion(pose.orientation).add(pose.position);
      if (
        observers.some((p) => p.distanceTo(this.point) < 1800) ||
        [...this.simulation.ships.values()].some((s) => s.position.distanceTo(this.point) < 150)
      )
        continue;
      const courier = courierConfigs[lane % courierConfigs.length] ?? courierConfigs[0];
      const ship = new CombatShip(id, 'player', {
        ...courier,
        name: `Surface courier ${lane + 1}`,
        flight: { ...FLIGHT_CONFIG, maxSpeed: COURIER_MAX_SPEED },
        planetary: PLANETARY_FLIGHT_CONFIG,
      });
      ship.controller.relocate(this.point, pose.orientation.clone().multiply(ARRIVAL_HEADING));
      ship.controller.resolveMotion(
        this.point,
        new Vector3()
          .crossVectors(pose.angularVelocity, this.point.clone().sub(pose.position))
          .add(pose.velocity),
      );
      ship.sync();
      ship.previous.copy(ship.position);
      ship.previousOrientation.copy(ship.orientation);
      this.simulation.ships.set(id, ship);
      this.slots.set(id, { ship, station: nearest, waypoint: 1, route, age: 0 });
    }
    for (const [id, slot] of this.slots) {
      const { ship, route } = slot;
      slot.age += dt;
      const target = route[slot.waypoint];
      if (
        !target ||
        slot.age > MAX_ROUTE_SECONDS ||
        ship.position.distanceTo(pose.position) > TRAFFIC_RANGE
      ) {
        this.cooldowns.set(id, 20);
        this.remove(id);
        continue;
      }
      this.point.copy(target).applyQuaternion(pose.orientation).add(pose.position);
      if (ship.position.distanceTo(this.point) < WAYPOINT_RANGE) {
        slot.waypoint++;
        continue;
      }
      this.inverse.copy(ship.orientation).invert();
      this.local.subVectors(this.point, ship.position).applyQuaternion(this.inverse);
      const input = ship.command.flight;
      input.yaw = MathUtils.clamp(Math.atan2(this.local.x, -this.local.z) * 2, -1, 1);
      input.pitch = MathUtils.clamp(
        Math.atan2(this.local.y, Math.hypot(this.local.x, this.local.z)) * 2,
        -1,
        1,
      );
      input.throttle = this.local.z < 0 ? 0.9 : 0.1;
      input.brake = false;
      input.roll = 0;
      input.strafe = 0;
      input.lift = 0;
      ship.command.fire = false;
      // Yield to another craft ahead without directing either craft into a building or pad.
      for (const other of this.simulation.ships.values()) {
        if (
          other === ship ||
          other.health.destroyed ||
          other.position.distanceTo(ship.position) > 180
        )
          continue;
        this.local.subVectors(other.position, ship.position).applyQuaternion(this.inverse);
        if (this.local.z < 0 && Math.abs(this.local.x) < 70) {
          input.brake = true;
          input.throttle = 0;
          break;
        }
      }
    }
  }
}
