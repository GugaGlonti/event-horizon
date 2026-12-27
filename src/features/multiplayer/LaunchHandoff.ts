import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { ShipState } from '@/engine/network/protocol';
import { MAX_SUPPORT_GAP } from '@/engine/network/SnapshotBuffer';
import { LaunchCurve } from '@/engine/planetary/landing';
import { DOCKING_CONFIG } from '@/engine/stations/config';

const corridor = {
  seconds: DOCKING_CONFIG.departureSeconds,
  endSpeed: DOCKING_CONFIG.departureSpeed,
};

// The first free-flight sample can be several inputs ahead of the visible launch.
// Carry the last visible trajectory through release, then give the normal pose
// full weight. Both endpoints keep moving throughout the blend.
export class LaunchHandoff {
  private readonly origin = new Vector3();
  private readonly velocity = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly projected = new Vector3();
  private readonly axis = new Vector3();
  private readonly curve = new LaunchCurve();
  private lastSample = -1;
  private lastTimer = -1;
  private held = false;
  private time = 0;

  capture(
    time: number,
    latest: number,
    position: Vector3,
    orientation: Quaternion,
    sample: ShipState,
  ) {
    this.velocity.fromArray(sample.flight.velocity);
    const { start, timer, phase } = sample.docking;
    const dt = Math.min(MAX_SUPPORT_GAP, time - latest);
    if (phase === 'undocking' && start && dt >= 0) {
      if (latest !== this.lastSample) {
        this.held = timer === this.lastTimer;
        this.lastTimer = timer;
        this.lastSample = latest;
      }
      const length = this.axis.fromArray(start).length();
      if (!this.held && length > 0) {
        // SnapshotBuffer already advanced the entire velocity linearly. Replace
        // only its launch component, leaving the support's motion intact.
        this.axis.normalize().applyQuaternion(orientation);
        this.curve.sample(timer, length, corridor);
        const { distance, speed } = this.curve;
        this.curve.sample(timer + dt, length, corridor);
        const coast = Math.max(0, timer + dt - corridor.seconds);
        position.addScaledVector(
          this.axis,
          this.curve.distance + coast * this.curve.speed - distance - dt * speed,
        );
        this.velocity.addScaledVector(this.axis, this.curve.speed - speed);
      }
    }
    this.time = time;
    this.origin.copy(position);
    this.orientation.copy(orientation);
  }

  blend(time: number, position: Vector3, orientation: Quaternion) {
    const age = time - this.time;
    if (age < 0 || age >= 0.6) return false;
    this.projected.copy(this.origin).addScaledVector(this.velocity, age);
    if (this.projected.distanceToSquared(position) > 250 ** 2) return false;
    const t = age / 0.6;
    const weight = t * t * (3 - 2 * t);
    position.lerpVectors(this.projected, position, weight);
    orientation.slerpQuaternions(this.orientation, orientation, weight);
    return true;
  }
}
