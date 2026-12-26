import { Quaternion, type QuaternionLike, Vector3, type VectorLike } from '@/engine/math/linear';
import {
  HYPERSPACE_MOTION,
  HYPERSPACE_TIMING,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import { departureObstruction, routeOrientation } from '@/engine/navigation/hyperspaceRoute';
import { AUTOPILOT_HANDLING, FLIGHT_CONFIG, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';

const segments = 32;
/** The same shortest quaternion turn drives the hull and the departure path.
 * Smoothstep peaks at 1.5 times the mean rate. Allow a short spool even in line. */
export function alignmentSeconds(
  orientation: QuaternionLike,
  direction: VectorLike,
  steeringRate = Math.min(FLIGHT_CONFIG.maxAngularSpeed[0], FLIGHT_CONFIG.maxAngularSpeed[1]) *
    SUBLIGHT_CONFIG.steeringScale,
) {
  const angle = routeOrientation(direction).angleTo(orientation);
  const seconds = (1.5 * angle) / (AUTOPILOT_HANDLING.steering * steeringRate);
  return Math.min(
    HYPERSPACE_TIMING.maxTurnSeconds,
    Math.hypot(HYPERSPACE_TIMING.minTurnSeconds, seconds),
  );
}

interface Leg {
  start: Vector3;
  velocity: Vector3;
  change: Vector3;
}

/** Integrate linearly varying velocity exactly. Adjacent arcs share a tangent. */
export class AlignmentPath {
  private readonly legs: Leg[] = [];
  readonly end = new Vector3();
  readonly entrySpeed: number;
  readonly entryDistance: number;
  private readonly step: number;
  private readonly duration: number;
  private readonly heading: Vector3;
  private readonly coast = new Vector3();

  constructor(
    start: VectorLike,
    orientation: QuaternionLike,
    velocity: VectorLike,
    direction: VectorLike,
    duration: number = HYPERSPACE_TIMING.turnSeconds,
    turnFraction = 1,
    straight = false,
  ) {
    this.duration = duration;
    const turnSeconds = duration * turnFraction;
    this.step = turnSeconds / segments;
    this.heading = new Vector3().copy(direction);
    const initial = new Vector3().copy(velocity);
    const speed = initial.length();
    this.entrySpeed = Math.max(480, speed + 180);
    const target = routeOrientation(direction);
    const turn = new Quaternion();
    const drift =
      speed > 0
        ? new Quaternion().setFromUnitVectors(
            new Vector3(0, 0, -1).applyQuaternion(orientation),
            initial.clone().normalize(),
          )
        : new Quaternion();
    const correction = new Quaternion();
    const next = new Vector3();
    this.end.copy(start);
    for (let i = 1; i <= segments; i++) {
      const p = i / segments;
      const weight = smoothRamp(0, 1, p);
      turn.slerpQuaternions(orientation, target, weight);
      correction.identity().slerp(drift, 1 - weight);
      next
        .set(0, 0, -1)
        .applyQuaternion(turn)
        .applyQuaternion(correction)
        .multiplyScalar(speed + (this.entrySpeed - speed) * weight);
      const change = next.clone().sub(initial);
      this.legs.push({ start: this.end.clone(), velocity: initial.clone(), change });
      this.end.addScaledVector(initial, this.step / 2).addScaledVector(next, this.step / 2);
      initial.copy(next);
    }
    this.coast.copy(this.end);
    this.end.addScaledVector(direction, (duration - turnSeconds) * this.entrySpeed);
    this.entryDistance =
      HYPERSPACE_MOTION.entryDistanceM - (straight ? this.end.distanceTo(start) : 0);
  }

  sample(progress: number, out: Vector3, velocity: Vector3) {
    const time = progress * this.duration;
    const index = Math.floor(time / this.step);
    const leg = this.legs[index];
    if (!leg) {
      velocity.copy(this.heading).multiplyScalar(this.entrySpeed);
      return out.copy(this.end).addScaledVector(velocity, time - this.duration);
    }
    const t = time - index * this.step;
    velocity.copy(leg.velocity).addScaledVector(leg.change, t / this.step);
    return out
      .copy(leg.start)
      .addScaledVector(leg.velocity, t)
      .addScaledVector(leg.change, (t * t) / (2 * this.step));
  }

  clear(world: SystemRuntime, seconds: number) {
    // Include the remaining coast and the full displaced entry sweep.
    if (
      departureObstruction(
        world,
        this.coast,
        this.heading,
        this.entryDistance + this.coast.distanceTo(this.end),
        seconds,
      )
    )
      return false;
    const chord = new Vector3();
    for (const leg of this.legs) {
      chord.copy(leg.velocity).addScaledVector(leg.change, 0.5).multiplyScalar(this.step);
      const distance = chord.length();
      // A quadratic deviates from its time-matched chord by at most |dv| * dt / 8.
      const padding = (leg.change.length() * this.step) / 8;
      if (departureObstruction(world, leg.start, chord.normalize(), distance, seconds, padding))
        return false;
    }
    return true;
  }
}

/** Called only after the straight launch lane from start has passed the full sweep. */
export function planAlignment(
  world: SystemRuntime,
  start: VectorLike,
  orientation: QuaternionLike,
  velocity: VectorLike,
  direction: VectorLike,
  seconds: number,
  duration: number = HYPERSPACE_TIMING.turnSeconds,
) {
  for (const scale of [1, 0.5, 0.125, 0.03125]) {
    const path = new AlignmentPath(start, orientation, velocity, direction, duration, scale);
    if (path.clear(world, seconds)) return path;
  }
  // At a boundary, shed unsafe transverse/inward velocity and stay on the approved ray.
  const forward = new Vector3().copy(direction);
  forward.multiplyScalar(Math.max(0, forward.dot(velocity)));
  return new AlignmentPath(
    start,
    routeOrientation(direction),
    forward,
    direction,
    duration,
    1,
    true,
  );
}
