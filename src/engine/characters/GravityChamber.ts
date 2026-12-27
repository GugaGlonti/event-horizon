import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { ChamberAirlock } from './ChamberAirlock';
import { ChamberTether, reelLimits, tetherAnchor } from './ChamberTether';
import { type CharacterController, jumpGravity, type WalkingInput } from './CharacterController';
import type { DeckFrame } from './deck';

const up = new Vector3(0, 1, 0);
const longitudinal = new Vector3(0, 0, 1);
const zero = new Vector3();
// Reserve the wall rails, recessed hatch and overhead tether fixture. The
// practice field stops only motion into a boundary, so pilots can slide along it.
export const chamberLimits = {
  x: 5.85,
  z: 7.85,
  overhead: tetherAnchor.y - 0.4,
  releaseRadius: 2,
};

// A projected target, with no solid collider. Measure the centre of the
// pilot relative to the moving chamber, including the pilot's vertical speed.
export const practiceMark = {
  center: new Vector3(0, 1.55, -3.5),
  radius: 0.85,
  speed: 0.22,
  seconds: 1,
} as const;

export interface ChamberInput extends WalkingInput {
  vertical?: number;
  roll?: number;
  brake?: boolean;
  reel?: number;
}

export type Exercise = 'practice' | 'pulse';

// The chamber supplies a launch pulse and a separate training field. With
// both off the free body integrates in world space, even as the deck rotates.
export class GravityChamber {
  readonly airlock = new ChamberAirlock();
  readonly tether = new ChamberTether();
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly orientation = new Quaternion();
  readonly previous = new Quaternion();
  readonly local = new Quaternion();
  readonly localGravity = new Vector3();
  readonly artificialGravity = new Vector3(0, -jumpGravity, 0);
  readonly assist = new Vector3();
  private readonly inverse = new Quaternion();
  private readonly delta = new Quaternion();
  private readonly upright = new Quaternion();
  private readonly offset = new Vector3();
  private readonly floorVelocity = new Vector3();
  private readonly point = new Vector3();
  private readonly spin = new Vector3();
  private elapsed = 0;
  hold = 0;
  get targetDistance() {
    const { x, y, z } = this.walker.pose.position;
    const mark = practiceMark.center;
    return Math.hypot(x - mark.x, y + this.walker.body.height / 2 - mark.y, z - mark.z);
  }

  get roll() {
    return Math.atan2(
      2 * (this.local.x * this.local.y + this.local.w * this.local.z),
      1 - 2 * (this.local.x ** 2 + this.local.z ** 2),
    );
  }

  phase: 'Supported' | 'Lift' | 'Drift' | 'Descent' | 'Recapture' = 'Supported';
  exercise: Exercise = 'practice';
  message = 'Stand inside the blue ring to release';
  readonly walker: CharacterController;

  constructor(walker: CharacterController) {
    this.walker = walker;
  }

  checkHatch() {
    return this.airlock.testOuter();
  }

  toggleInner() {
    this.airlock.toggleInner(this.phase === 'Supported' && this.walker.grounded);
  }

  toggleTether() {
    if (this.tether.attached) {
      this.tether.detach();
      this.message = 'Tether released';
    } else if (this.phase === 'Supported' && (!this.walker.grounded || !this.inRing)) {
      this.message = 'Clip in from the blue ring';
    } else {
      this.message = this.tether.attach(this.walker)
        ? 'Harness clipped to overhead reel'
        : 'Beyond tether reach · move inward';
    }
  }

  private get inRing() {
    const { x, z } = this.walker.pose.position;
    return Math.hypot(x, z) <= chamberLimits.releaseRadius;
  }

  private get returning() {
    return this.phase === 'Recapture' || this.phase === 'Descent';
  }

  // Cut the field without a launch impulse, or ramp it back up in flight.
  // Switching either way leaves velocity and orientation untouched.
  toggleGravity(frame: DeckFrame) {
    if (this.phase === 'Supported') {
      this.release(frame, 'practice', false);
    } else if (this.returning || this.phase === 'Lift') {
      this.coast();
    } else {
      this.exercise = 'practice';
      this.phase = 'Descent';
      this.artificialGravity.set(0, 0, 0);
      this.message = 'Gravity rising';
    }
  }

  private coast() {
    this.phase = 'Drift';
    this.exercise = 'practice';
    this.artificialGravity.set(0, 0, 0);
    this.assist.set(0, 0, 0);
    this.message = 'Zero g · free drift';
  }

  toggle(frame: DeckFrame, exercise: Exercise = 'pulse') {
    if (this.phase === 'Supported') {
      this.release(frame, exercise, true);
    } else if (
      this.returning &&
      this.exercise === 'practice' &&
      this.walker.pose.position.y > 0.15
    ) {
      this.coast();
    } else {
      this.phase = 'Recapture';
      this.message = 'Recovery field active';
    }
  }

  private release(frame: DeckFrame, exercise: Exercise, pulse: boolean) {
    const c = this.walker;
    const p = c.pose;
    if (!this.airlock.sealed) {
      this.message = 'Close the inner door before release';
      return;
    }
    if (!c.grounded || !this.inRing || c.velocity.length() > 1.4) {
      this.message = 'Walk slowly inside the blue ring';
      return;
    }
    frame.resolve(p.position, c.velocity, this.position, this.velocity);
    this.local.setFromAxisAngle(up, p.yaw);
    this.previous.copy(this.local);
    this.orientation.copy(frame.orientation).multiply(this.local);
    this.spin.copy(frame.angularVelocity);
    c.releaseSupport();
    this.elapsed = this.hold = 0;
    if (!pulse) return this.coast();
    this.exercise = exercise;
    this.phase = 'Lift';
    this.message = 'Launch pulse';
  }

  private guide(input: ChamberInput, dt: number, frame: DeckFrame) {
    const { pose, velocity } = this.walker;
    if (input.brake) {
      // Match the rotating point under the pilot, not the frame origin.
      frame.resolve(pose.position, zero, this.point, this.floorVelocity);
      this.assist.subVectors(this.floorVelocity, this.velocity).multiplyScalar(7).clampLength(0, 4);
      return;
    }
    const vertical = input.vertical ?? 0;
    if (!input.forward && !input.right && !vertical) return;
    const sin = Math.sin(pose.orbit);
    const cos = Math.cos(pose.orbit);
    // Limit only the velocity added by the field. Releasing input must never
    // erase momentum to enforce a speed limit in the rotating frame.
    this.assist
      .set(
        input.right * cos - input.forward * sin,
        vertical,
        -input.forward * cos - input.right * sin,
      )
      .normalize()
      .multiplyScalar(1.8 * dt)
      .add(velocity)
      .clampLength(0, Math.max(2.4, velocity.length()))
      .sub(velocity)
      .divideScalar(dt)
      .applyQuaternion(frame.orientation);
  }

  private rotate(input: ChamberInput, dt: number, frame: DeckFrame) {
    const p = this.walker.pose;
    const rate = this.spin.length();
    if (rate > 0) {
      this.delta.setFromAxisAngle(this.offset.copy(this.spin).divideScalar(rate), rate * dt);
      this.orientation.copy(this.delta.multiply(this.orientation)).normalize();
    }
    this.local.copy(this.inverse).multiply(this.orientation);
    if (this.phase === 'Drift' && this.exercise === 'practice') {
      if (!input.brake && (input.forward || input.right)) {
        const angle = p.orbit - Math.atan2(input.right, input.forward) - p.yaw;
        const turn = MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -3 * dt, 3 * dt);
        this.local.copy(this.delta.setFromAxisAngle(up, turn).multiply(this.local));
        p.yaw += turn;
      }
      // Roll about the long axis only with room to clear the deck and ceiling.
      if (!input.brake && input.roll && p.position.y >= this.rollMargin) {
        this.local.multiply(this.delta.setFromAxisAngle(longitudinal, input.roll * dt * 1.8));
      }
    }
    this.upright.setFromAxisAngle(up, p.yaw);
    if (this.returning || (this.phase === 'Drift' && input.brake && this.exercise === 'practice')) {
      this.local.slerp(this.upright, 1 - Math.exp(-7 * dt));
      if (this.local.angleTo(this.upright) < 0.001) this.local.copy(this.upright);
    }
    this.orientation.copy(frame.orientation).multiply(this.local).normalize();
  }

  private get ceiling() {
    return chamberLimits.overhead - this.walker.body.height - this.rollMargin;
  }

  private get rollMargin() {
    return 0.28 * this.walker.body.scale;
  }

  private confine(frame: DeckFrame, reel: number, dt: number) {
    const c = this.walker;
    const p = c.pose.position;
    // The chamber is convex and axis aligned in this frame. Intersect the
    // endpoint with each half-space and remove only outward relative speed.
    const tilted = this.local.angleTo(this.upright) > 0.001;
    const margin = tilted ? this.rollMargin : 0;
    for (const axis of ['x', 'y', 'z'] as const) {
      const min = axis === 'y' ? margin : -chamberLimits[axis];
      const max = axis === 'y' ? this.ceiling : chamberLimits[axis];
      if (p[axis] >= min && p[axis] <= max) continue;
      const normal = p[axis] < min ? 1 : -1;
      p[axis] = normal > 0 ? min : max;
      if (
        axis === 'y' &&
        p.y === 0 &&
        this.returning &&
        (!this.tether.attached || this.tether.distance(c) <= reelLimits.max) &&
        !tilted &&
        c.velocity.length() < 0.19 &&
        c.velocity.y <= 0 &&
        c.canStand()
      ) {
        this.phase = 'Supported';
        this.tether.detach();
        this.assist.set(0, 0, 0);
        this.artificialGravity.set(0, -jumpGravity, 0);
        this.message = 'Contact confirmed · deck gravity restored';
        c.grounded = true;
        c.velocity.set(0, 0, 0);
        break;
      }
      if (normal * c.velocity[axis] < 0) c.velocity[axis] = 0;
      c.normal[axis] = normal;
      c.contacts++;
      c.blocked = 'solid';
    }
    const caught = this.tether.constrain(c, this.ceiling, reel, this.returning, dt);
    if (caught || c.contacts || c.grounded)
      frame.resolve(p, c.velocity, this.position, this.velocity);
  }

  step(input: ChamberInput, dt: number, frame: DeckFrame) {
    const c = this.walker,
      p = c.pose;
    if (dt <= 0) return;
    const sealed = this.airlock.sealed;
    this.airlock.step(dt, p.position.x, p.position.z);
    if (!sealed && this.airlock.sealed) this.message = 'Inner sealed · release inside blue ring';
    if (this.phase === 'Supported') {
      c.step(input, dt);
      if (this.tether.attached && !this.inRing) {
        this.tether.detach();
        this.message = 'Left the ring · tether stowed';
      }
      frame.resolve(p.position, c.velocity, this.position, this.velocity);
      this.local.setFromAxisAngle(up, p.yaw);
      this.orientation.copy(frame.orientation).multiply(this.local);
      return;
    }
    c.previous.interpolate(p, p, 0);
    this.previous.copy(this.local);
    c.normal.set(0, 0, 0);
    c.blocked = 'clear';
    c.contacts = 0;
    p.time += dt;
    if (input.recenter) {
      p.orbit += Math.atan2(Math.sin(p.yaw - p.orbit), Math.cos(p.yaw - p.orbit));
      p.pitch = 0.235;
    }
    p.orbit += input.orbit * dt * 2.35;
    p.pitch = MathUtils.clamp(p.pitch + input.pitch * dt * 1.35, -0.75, 1.05);
    p.speed = p.turn = p.landing = 0;
    if (this.returning && p.pitch < -0.12) p.pitch = Math.min(-0.12, p.pitch + 3 * dt);
    this.elapsed += dt;
    if (this.exercise === 'pulse' && this.elapsed >= 2.85) this.phase = 'Recapture';
    else if (this.phase === 'Lift' && this.elapsed >= 0.5) {
      this.phase = 'Drift';
      this.message =
        this.exercise === 'pulse'
          ? 'Unpowered drift · automatic return'
          : 'Release controls to coast';
    }
    this.assist.set(0, 0, 0);
    if (this.phase === 'Descent') {
      // Ramp to deck gravity over 1.2 s. A separate arrest field limits
      // approach speed near the floor. Cutting gravity preserves the fall.
      this.artificialGravity.y = Math.max(
        -jumpGravity,
        this.artificialGravity.y - (jumpGravity * dt) / 1.2,
      );
      const safe = Math.min(1.8, 0.12 + 2.5 * p.position.y);
      const predicted = this.velocity.y + this.artificialGravity.y * dt;
      this.assist.y = MathUtils.clamp((-safe - predicted) / dt, 0, 16);
      if (this.artificialGravity.y === -jumpGravity)
        this.message = 'Deck gravity · braking for contact';
      if (p.position.y < 0.5) {
        frame.resolve(p.position, zero, this.point, this.floorVelocity);
        this.assist.x = (this.floorVelocity.x - this.velocity.x) * 6;
        this.assist.z = (this.floorVelocity.z - this.velocity.z) * 6;
      }
    } else if (this.phase === 'Recapture') {
      this.message = 'Recovery field active';
      frame.resolve(p.position, zero, this.point, this.floorVelocity);
      this.artificialGravity.subVectors(this.floorVelocity, this.velocity).multiplyScalar(5);
      this.artificialGravity.y = (-Math.min(0.8, 0.105 + p.position.y * 2) - this.velocity.y) * 10;
    } else {
      this.artificialGravity.set(0, this.phase === 'Lift' ? 1.18 : 0, 0);
      if (this.phase === 'Drift' && this.exercise === 'practice') this.guide(input, dt, frame);
    }
    this.velocity
      .addScaledVector(this.localGravity, dt)
      .addScaledVector(this.artificialGravity, dt)
      .addScaledVector(this.assist, dt);
    this.position.addScaledVector(this.velocity, dt);
    this.inverse.copy(frame.orientation).invert();
    this.rotate(input, dt, frame);
    this.offset.subVectors(this.position, frame.position);
    c.velocity
      .crossVectors(frame.angularVelocity, this.offset)
      .add(frame.velocity)
      .sub(this.velocity)
      .negate()
      .applyQuaternion(this.inverse);
    p.position.copy(this.offset).applyQuaternion(this.inverse);
    this.confine(frame, this.phase === 'Drift' ? (input.reel ?? 0) : 0, dt);
    if (this.exercise === 'practice' && this.hold < practiceMark.seconds) {
      const steady =
        this.phase === 'Drift' &&
        this.targetDistance <= practiceMark.radius &&
        c.velocity.length() <= practiceMark.speed;
      this.hold = steady ? Math.min(practiceMark.seconds, this.hold + dt) : 0;
    }
  }
}
