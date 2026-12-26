import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { FLIGHT_RESPONSE } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import { traceStation } from '@/engine/stations/stationGeometry';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { TrafficContact } from './autopilotRoute';

/** Brake first, then fix the stopping point in the nearest body's frame. */
export class PositionHold {
  private readonly sample = new SurfaceSample();
  private readonly rotation = new Quaternion();
  private readonly offset = new Vector3();
  private readonly error = new Vector3();
  private body: CelestialDefinition | null = null;
  private anchored = false;
  private rotating = false;

  guide(
    world: SystemRuntime,
    ship: FlightController,
    position: Vector3,
    velocity: Vector3,
    desired: Vector3,
    up: Vector3,
  ) {
    const sample = ship.environment?.sample(position, this.sample);
    if (!this.anchored) {
      this.body = sample?.body ?? null;
      this.rotating =
        !!sample?.body?.landable && sample.altitude < SURFACE_FLIGHT_CONFIG.liftMaxAltitude;
    }
    const center = this.body && world.positions.get(this.body.id);
    if (this.body && center) {
      if (this.rotating && sample) desired.copy(sample.velocity);
      else
        world
          .bodyPositionAt(this.body, world.time + 0.05, desired)
          .sub(center)
          .divideScalar(0.05);
    }
    if (!this.anchored && velocity.distanceTo(desired) < 2) {
      this.anchored = true;
      this.offset.copy(position);
      if (center) this.offset.sub(center);
      if (this.rotating && sample)
        this.offset.applyQuaternion(this.rotation.copy(sample.rotation).invert());
    }
    if (this.anchored) {
      this.error.copy(this.offset);
      if (this.rotating && this.body) {
        this.error.applyQuaternion(bodyRotation(this.body, world.time, this.rotation));
        up.copy(this.error).normalize();
      }
      if (center) this.error.add(center);
      desired.addScaledVector(this.error.sub(position).clampLength(0, 40), 0.5);
    }
    if (sample)
      desired.addScaledVector(
        sample.acceleration,
        -(1 - ship.planetaryConfig.gravityCompensation) * FLIGHT_RESPONSE.sublightVelocity,
      );
  }
}

/** The controller alone resolves terrain contact and accepts or rejects touchdown. */
export class LandingApproach {
  private readonly sample = new SurfaceSample();
  private readonly tangent = new Vector3();
  private readonly up = new Vector3();
  private readonly foot = new Vector3();

  descend(
    ship: FlightController,
    zone: string,
    position: Vector3,
    orientation: Quaternion,
    goal: Vector3,
    desired: Vector3,
    traffic: readonly TrafficContact[],
    radius: number,
  ) {
    const field = ship.environment;
    const sample = field?.sample(position, this.sample);
    if (
      !field ||
      !sample?.body?.landable ||
      sample.liquid ||
      sample.zoneId !== zone ||
      sample.up.dot(sample.normal) < SURFACE_FLIGHT_CONFIG.minLandingSlopeAlignment
    )
      return 'Unsafe landing surface';
    const height = Math.max(0, sample.altitude - ship.landingClearanceMetres);
    this.foot.copy(position).addScaledVector(sample.up, -height);
    if (
      traceStation(field.world, position, this.foot, radius) ||
      !ship.landingClearance ||
      traffic.some((other) => other.position.distanceTo(this.foot) < radius + other.radius + 12)
    )
      return 'Landing area obstructed';
    this.tangent.subVectors(goal, position);
    this.tangent.addScaledVector(sample.up, -this.tangent.dot(sample.up));
    desired.copy(sample.velocity).addScaledVector(this.tangent, 0.5);
    this.up.set(0, 1, 0).applyQuaternion(orientation);
    const level = this.up.dot(sample.normal) > 0.99;
    const centered = this.tangent.lengthSq() < 9;
    // Allow drive response and residual gravity to settle well before contact.
    const sink =
      level && centered
        ? MathUtils.clamp(height * 0.28, ship.planetaryConfig.touchdownDescentSpeed * 0.6, 18)
        : 0;
    desired
      .addScaledVector(sample.up, -sink)
      .addScaledVector(
        sample.acceleration,
        -(1 - ship.planetaryConfig.gravityCompensation) * FLIGHT_RESPONSE.sublightVelocity,
      );
    return null;
  }
}
