import { Quaternion, Vector3 } from '@/engine/math/linear';
import { descentSpeedLimit } from '@/engine/planetary/approach';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { landingVelocity } from '@/engine/planetary/landing';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { CONTINUOUS_DRIVE, FLIGHT_RESPONSE } from '@/engine/simulation/config';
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
        -(1 - ship.planetaryConfig.gravityCompensation) * CONTINUOUS_DRIVE.response,
      );
  }
}

/** Allow the jets to brake a slow pass. Tighten the entry speed as the gear nears the ground. */
export function canStartLocalDescent(
  sample: SurfaceSample,
  ship: FlightController,
  velocity: Readonly<Vector3>,
) {
  const height = sample.altitude - ship.terrainClearance(sample.normal);
  if (height > SURFACE_FLIGHT_CONFIG.landingAssistClearance) return false;
  const speed = Math.min(
    SURFACE_FLIGHT_CONFIG.landingAssistSpeed,
    Math.max(
      ship.planetaryConfig.landingGroundSpeed,
      descentSpeedLimit(height, ship.planetaryConfig),
    ),
  );
  return velocity.distanceTo(sample.velocity) <= speed;
}

/** The controller alone resolves terrain contact and accepts or rejects touchdown. */
export class LandingApproach {
  private readonly tangent = new Vector3();
  private readonly up = new Vector3();
  private readonly foot = new Vector3();

  /** Check the intended footprint before offering or flying a local descent. */
  clearance(
    world: SystemRuntime,
    sample: SurfaceSample,
    ship: FlightController,
    position: Vector3,
    traffic: readonly TrafficContact[],
    radius: number,
  ) {
    if (
      !sample.body?.landable ||
      sample.liquid ||
      sample.up.dot(sample.normal) < SURFACE_FLIGHT_CONFIG.minLandingSlopeAlignment
    )
      return 'Unsafe landing surface';
    const height = Math.max(0, sample.altitude - ship.terrainClearance(sample.normal));
    this.foot.copy(position).addScaledVector(sample.up, -height);
    if (
      traceStation(world, position, this.foot, radius) ||
      !ship.landingClearance ||
      traffic.some((other) => other.position.distanceTo(this.foot) < radius + other.radius + 12)
    )
      return 'Landing area obstructed';
    return height;
  }

  descend(
    world: SystemRuntime,
    sample: SurfaceSample,
    ship: FlightController,
    targetId: string,
    position: Vector3,
    orientation: Quaternion,
    goal: Vector3,
    desired: Vector3,
    traffic: readonly TrafficContact[],
    radius: number,
  ) {
    if (sample.body?.id !== targetId && sample.zoneId !== targetId) return 'Unsafe landing surface';
    const height = this.clearance(world, sample, ship, position, traffic, radius);
    if (typeof height === 'string') return height;
    this.tangent.subVectors(goal, position);
    this.tangent.addScaledVector(sample.up, -this.tangent.dot(sample.up));
    this.up.set(0, 1, 0).applyQuaternion(orientation);
    // Guidance levels to the horizon. On sloped ground also check the contact normal.
    const level =
      this.up.dot(sample.up) > 0.99 &&
      this.up.dot(sample.normal) >= SURFACE_FLIGHT_CONFIG.minLandingAlignment;
    // As the ship matches rotating ground, gravity acts across its velocity.
    // Compensate with the faster steering response to avoid hovering in the flare.
    landingVelocity(
      desired,
      this.tangent,
      sample.up,
      height,
      level,
      ship.planetaryConfig,
      FLIGHT_RESPONSE.translation,
    )
      .add(sample.velocity)
      .addScaledVector(
        sample.acceleration,
        -(1 - ship.planetaryConfig.gravityCompensation) * FLIGHT_RESPONSE.translation,
      );
    return null;
  }
}
