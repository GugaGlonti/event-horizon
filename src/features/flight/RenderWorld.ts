import type { Quaternion, Vector3 } from 'three';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { Vector3 as Point, Quaternion as Rotation } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { terrainHeight } from '@/engine/planetary/terrain';
import type { StationSimulation } from '@/engine/stations/StationSimulation';
import { portPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';

// All scene consumers share one analytical pose. Never rewind the simulation's
// runtime to draw an intermediate frame, even temporarily.
export class RenderWorld {
  environment: PlanetaryEnvironment;
  private previousTime: number;
  private readonly point = new Point();
  private readonly spin = new Rotation();
  private readonly local = new Rotation();

  constructor(source: SystemRuntime) {
    this.environment = new PlanetaryEnvironment(new SystemRuntime(source.definition, source.time));
    this.previousTime = source.time;
  }

  get world() {
    return this.environment.world;
  }

  reset(source: SystemRuntime) {
    if (source.definition !== this.world.definition) {
      this.environment = new PlanetaryEnvironment(
        new SystemRuntime(source.definition, source.time),
      );
    }
    this.previousTime = source.time;
    this.sample(source.time);
  }

  // Capture the same pair of endpoints as the solo ship, including zero-tick
  // frames and the last substep in a catch-up frame.
  beginStep(time: number) {
    this.previousTime = time;
  }

  interpolate(time: number, alpha: number) {
    this.sample(this.previousTime + (time - this.previousTime) * alpha);
  }

  sample(time: number) {
    if (this.world.time !== time) this.world.update(time);
  }

  // A parked ship has no independent motion to predict. Use its confirmed
  // support, including on remote ships whose free-flight poses are buffered.
  anchored(
    ship: CombatShip,
    stations: StationSimulation | null | undefined,
    position: Vector3,
    orientation: Quaternion,
  ) {
    const { surface } = ship.controller;
    if (surface.phase !== 'landed' && surface.phase !== 'landing') return false;
    const lease = stations?.leases.get(ship.id);
    if (stations && lease && !lease.approach) {
      const station = stations.facility(lease.stationId);
      const port = station?.ports.find((p) => p.id === lease.portId);
      if (!station || !port) return false;
      const pose = portPose(this.world, station, port);
      position.copy(pose.position);
      orientation.copy(pose.orientation);
      return true;
    }
    if (surface.phase !== 'landed' || !surface.anchor || !surface.orientation || !surface.bodyId)
      return false;
    const body = this.world.definition.bodies.find((b) => b.id === surface.bodyId);
    const center = this.world.positions.get(surface.bodyId);
    if (!body || !center) return false;
    bodyRotation(body, this.world.time, this.spin);
    const up = this.point.fromArray(surface.anchor);
    const radius = body.radius + terrainHeight(body, up) + ship.controller.landingClearanceMetres;
    position.copy(up.applyQuaternion(this.spin).multiplyScalar(radius).add(center));
    orientation.copy(this.spin.multiply(this.local.fromArray(surface.orientation)));
    return true;
  }
}
