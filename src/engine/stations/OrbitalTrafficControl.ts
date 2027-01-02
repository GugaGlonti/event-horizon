import type { CombatShip } from '@/engine/combat/combatTypes';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { sweepSphere } from '@/engine/physics/spheres';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import {
  advanceOrbitalTraffic,
  ORBITAL_TRAFFIC_RANGE,
  orbitalBoxes,
  orbitalGates,
  orbitalTraffic,
} from './orbitalTraffic';
import { stationPose, sweepLocalBox } from './stationGeometry';
import type { StationBox, StationDefinition } from './stationTypes';

export interface GateClock {
  stationId: string;
  delays: number[];
  held: number;
}

interface MovingBox {
  box: StationBox;
  velocity: Vector3;
  extent: number;
}

function movingBox(box: StationBox, velocity: Vector3): MovingBox {
  return { box, velocity, extent: 0.5 * Math.hypot(...box.size) };
}
// Include gate offsets, the approach lead-in and the largest hull at the
// boundary. The visible route can end outside the nominal traffic radius.
const sweepRange = ORBITAL_TRAFFIC_RANGE + 1500;

interface Hub extends GateClock {
  station: StationDefinition;
  adjusted: number[];
  pose: ReturnType<typeof stationPose>;
  inverse: Quaternion;
  poseTime: number;
  sampleTime: number;
  boxes: MovingBox[];
}

function updatePose(world: SystemRuntime, hub: Hub) {
  if (hub.poseTime === world.time) return;
  hub.pose = stationPose(world, hub.station);
  hub.inverse.copy(hub.pose.orientation).invert();
  hub.poseTime = world.time;
}

/** One timeline per system. Only lost seconds and holds cross the wire; the
 * ships and service equipment are analytical moving scenery, never combat AI. */
export class OrbitalTrafficControl {
  private readonly hubs = new Map<string, Hub>();
  private readonly world: SystemRuntime;
  private clock = 0;
  private readonly from = new Vector3();
  private readonly motion = new Vector3();
  private readonly local = new Vector3();
  private readonly delta = new Vector3();
  private readonly half = new Vector3();
  private readonly normal = new Vector3();
  private readonly inverse = new Quaternion();
  private readonly center = new Vector3();

  constructor(world: SystemRuntime) {
    this.world = world;
    for (const station of world.definition.stations ?? []) {
      const count = orbitalGates(station.id).length;
      if (!count) continue;
      const pose = stationPose(world, station);
      this.hubs.set(station.id, {
        station,
        stationId: station.id,
        delays: Array(count).fill(0),
        adjusted: Array(count).fill(0),
        held: 0,
        pose,
        poseTime: world.time,
        inverse: pose.orientation.clone().invert(),
        sampleTime: NaN,
        boxes: [],
      });
    }
  }

  heldMask(id: string) {
    return this.hubs.get(id)?.held ?? 0;
  }

  delays(id: string, time = this.clock): readonly number[] | undefined {
    const hub = this.hubs.get(id);
    if (!hub?.held || time === this.clock) return hub?.delays;
    // The render clock can interpolate behind or extrapolate beyond a
    // snapshot. A stopped ship must not gain ground between updates.
    for (const [i, delay] of hub.delays.entries())
      hub.adjusted[i] = hub.held & (1 << i) ? delay + (time - this.clock) : delay;
    return hub.adjusted;
  }

  snapshot() {
    let clocks: GateClock[] | undefined;
    for (const { stationId, delays, held } of this.hubs.values()) {
      if (!held && !delays.some(Boolean)) continue;
      clocks ??= [];
      clocks.push({ stationId, delays: [...delays], held });
    }
    return clocks;
  }

  synchronize(time: number, clocks?: readonly GateClock[]) {
    this.clock = time;
    for (const hub of this.hubs.values()) {
      const state = clocks?.find((c) => c.stationId === hub.stationId);
      hub.held = state?.held ?? 0;
      for (let i = 0; i < hub.delays.length; i++) hub.delays[i] = state?.delays[i] ?? 0;
      hub.sampleTime = NaN;
    }
  }

  step(dt: number, ships: ReadonlyMap<string, CombatShip>) {
    this.clock = this.world.time;
    for (const hub of this.hubs.values()) {
      updatePose(this.world, hub);
      hub.held = 0;
      for (const ship of ships.values()) {
        if (
          ship.health.destroyed ||
          ship.transferring ||
          ship.position.distanceToSquared(hub.pose.position) > sweepRange ** 2
        )
          continue;
        hub.boxes.length = 0;
        hub.held = advanceOrbitalTraffic(
          hub.stationId,
          this.clock,
          dt,
          hub.delays,
          (current, next) => {
            const before = orbitalBoxes(current);
            const after = orbitalBoxes(next);
            const hold = this.blocked(hub, before, after, dt, ships);
            for (const [index, box] of (hold ? before : after).entries()) {
              const prior = before[index];
              const velocity = new Vector3();
              if (!hold && prior && dt > 0)
                velocity
                  .fromArray(box.center)
                  .sub(this.center.fromArray(prior.center))
                  .divideScalar(dt);
              hub.boxes.push(movingBox(box, velocity));
            }
            return hold;
          },
        );
        hub.sampleTime = this.clock;
        break;
      }
    }
  }

  private blocked(
    hub: Hub,
    before: readonly StationBox[],
    after: readonly StationBox[],
    dt: number,
    ships: ReadonlyMap<string, CombatShip>,
  ) {
    // Test the whole swept hull/bridge, including a stationary pilot inside
    // the next extension. Hold one lane without stopping the station clock.
    for (const ship of ships.values()) {
      if (ship.health.destroyed || ship.transferring) continue;
      this.from
        .subVectors(ship.position, hub.pose.position)
        .addScaledVector(hub.pose.velocity, dt)
        .applyQuaternion(hub.inverse);
      this.motion
        .subVectors(ship.velocity, hub.pose.velocity)
        .multiplyScalar(dt)
        .applyQuaternion(hub.inverse);
      for (const [i, box] of after.entries()) {
        const previous = before[i] ?? box;
        this.local.copy(this.from).sub(this.center.fromArray(previous.center));
        this.delta.copy(this.motion).add(this.center).sub(this.center.fromArray(box.center));
        if (this.contact(box, ship.radius + 2, true) !== null) return true;
      }
    }
    return false;
  }

  private contact(box: StationBox, radius: number, inside: boolean) {
    this.half.fromArray(box.size).multiplyScalar(0.5);
    if (box.orientation) this.inverse.fromArray(box.orientation).invert();
    else this.inverse.identity();
    return sweepLocalBox(
      this.local.applyQuaternion(this.inverse),
      this.delta.applyQuaternion(this.inverse),
      this.half,
      radius,
      this.normal,
      inside,
    );
  }

  // Hulls, weapons and predicted flight use the same station-relative sweep.
  // Cache the small set of moving parts for all participants in one step.
  trace(
    start: Readonly<Vector3>,
    end: Readonly<Vector3>,
    radius: number,
    dt = 0,
    time = this.world.time,
    inside = false,
  ) {
    let hit: { stationId: string; fraction: number; normal: Vector3; velocity: Vector3 } | null =
      null;
    for (const hub of this.hubs.values()) {
      updatePose(this.world, hub);
      const { pose } = hub;
      this.from
        .subVectors(start, pose.position)
        .addScaledVector(pose.velocity, dt + this.world.time - time);
      this.motion.subVectors(end, start).addScaledVector(pose.velocity, -dt);
      const { x, y, z } = this.from;
      if (
        sweepSphere(x, y, z, this.motion.x, this.motion.y, this.motion.z, sweepRange + radius) ===
        null
      )
        continue;
      this.from.applyQuaternion(hub.inverse);
      this.motion.applyQuaternion(hub.inverse);
      if (hub.sampleTime !== time) {
        hub.sampleTime = time;
        hub.boxes.length = 0;
        for (const v of orbitalTraffic(
          hub.stationId,
          time,
          this.delays(hub.stationId, time),
          hub.held,
        )) {
          const velocity = new Vector3().fromArray(v.velocity);
          for (const box of orbitalBoxes(v)) hub.boxes.push(movingBox(box, velocity));
        }
      }
      const padding = Math.sqrt(3) * radius + 1e-6;
      for (const { box, velocity, extent } of hub.boxes) {
        this.local
          .copy(this.from)
          .sub(this.center.fromArray(box.center))
          .addScaledVector(velocity, dt);
        this.delta.copy(this.motion).addScaledVector(velocity, -dt);
        // Bound both endpoints of the relative sweep against the expanded
        // box's circumsphere before rotating into each moving part's frame.
        const bound = extent + padding;
        if (
          Math.abs(this.local.x) > bound + Math.abs(this.delta.x) ||
          Math.abs(this.local.y) > bound + Math.abs(this.delta.y) ||
          Math.abs(this.local.z) > bound + Math.abs(this.delta.z)
        )
          continue;
        const fraction = this.contact(box, radius, inside);
        if (fraction === null || (hit && fraction >= hit.fraction)) continue;
        hit = {
          fraction,
          stationId: hub.stationId,
          normal: this.normal
            .clone()
            .applyQuaternion(this.inverse.invert())
            .applyQuaternion(pose.orientation),
          velocity: velocity.clone().applyQuaternion(pose.orientation).add(pose.velocity),
        };
      }
    }
    return hit;
  }
}
