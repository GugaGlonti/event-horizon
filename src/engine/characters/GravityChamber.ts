import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { CharacterController, WalkingInput } from './CharacterController';
import type { DeckFrame } from './deck';

const up = new Vector3(0, 1, 0);
export const thresholdSeal = {
  inner: 'closed',
  outer: 'closed',
  outsidePressure: 0,
  insidePressure: 101,
  tether: [0, 3.8, 0],
} as const;

// A pulse from the floor launches the subject, followed by unpowered drift.
// A separate recovery field brakes relative to the moving floor before contact.
export class GravityChamber {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly orientation = new Quaternion();
  readonly previous = new Quaternion();
  readonly local = new Quaternion();
  readonly localGravity = new Vector3();
  readonly artificialGravity = new Vector3(0, -2, 0);
  private readonly inverse = new Quaternion();
  private readonly delta = new Quaternion();
  private readonly offset = new Vector3();
  private readonly floorVelocity = new Vector3();
  private readonly point = new Vector3();
  private spin = 0;
  private elapsed = 0;
  phase: 'Supported' | 'Lift' | 'Drift' | 'Recapture' = 'Supported';
  message = 'E to release inside the blue ring';
  readonly walker: CharacterController;

  constructor(walker: CharacterController) {
    this.walker = walker;
  }

  checkHatch() {
    if (thresholdSeal.insidePressure - thresholdSeal.outsidePressure !== 0) {
      this.message = 'Interlock · vacuum outside · hatch sealed';
      return false;
    }
    return true;
  }

  toggle(frame: DeckFrame) {
    const c = this.walker;
    const p = c.pose;
    if (this.phase !== 'Supported') {
      this.phase = 'Recapture';
      this.message = 'Recovery field active';
      return;
    }
    if (!c.grounded || Math.hypot(p.position.x, p.position.z) > 2 || c.velocity.length() > 1.4) {
      this.message = 'Walk slowly inside the blue ring';
      return;
    }
    frame.resolve(p.position, c.velocity, this.position, this.velocity);
    this.local.setFromAxisAngle(up, p.yaw);
    this.orientation.copy(frame.orientation).multiply(this.local);
    this.spin = frame.angularVelocity.y;
    c.grounded = false;
    this.elapsed = 0;
    this.phase = 'Lift';
    this.message = 'E to restore gravity early';
  }

  step(input: WalkingInput, dt: number, frame: DeckFrame) {
    const c = this.walker,
      p = c.pose;
    if (this.phase === 'Supported') {
      c.step(input, dt);
      frame.resolve(p.position, c.velocity, this.position, this.velocity);
      this.local.setFromAxisAngle(up, p.yaw);
      this.orientation.copy(frame.orientation).multiply(this.local);
      return;
    }
    c.previous.interpolate(p, p, 0);
    this.previous.copy(this.local);
    p.time += dt;
    p.orbit += input.orbit * dt * 2.35;
    p.pitch = Math.max(-0.12, Math.min(1.05, p.pitch + input.pitch * dt * 1.35));
    p.speed = p.turn = 0;
    this.elapsed += dt;
    if (this.elapsed >= 2.85) this.phase = 'Recapture';
    else if (this.phase === 'Lift' && this.elapsed >= 0.5) this.phase = 'Drift';
    this.artificialGravity.set(0, this.phase === 'Lift' ? 1.18 : 0, 0);
    const recovering = this.phase === 'Recapture';
    if (recovering) {
      this.message = 'Recovery field active';
      frame.resolve(p.position, this.localGravity, this.point, this.floorVelocity);
      this.artificialGravity.subVectors(this.floorVelocity, this.velocity).multiplyScalar(5);
      this.artificialGravity.y = (-Math.min(0.8, 0.105 + p.position.y * 2) - this.velocity.y) * 10;
    }
    this.velocity
      .addScaledVector(this.localGravity, dt)
      .addScaledVector(this.artificialGravity, dt);
    this.position.addScaledVector(this.velocity, dt);
    this.orientation.multiply(this.delta.setFromAxisAngle(up, this.spin * dt)).normalize();
    this.inverse.copy(frame.orientation).invert();
    this.local.copy(this.inverse).multiply(this.orientation);
    this.offset.subVectors(this.position, frame.position);
    c.velocity
      .crossVectors(frame.angularVelocity, this.offset)
      .add(frame.velocity)
      .sub(this.velocity)
      .negate()
      .applyQuaternion(this.inverse);
    p.position.copy(this.offset).applyQuaternion(this.inverse);
    // Keep a full body envelope between drifting dogs and the sealed walls.
    for (const axis of ['x', 'z'] as const) {
      const bound = axis === 'x' ? 5.85 : 7.85;
      if (Math.abs(p.position[axis]) > bound) {
        p.position[axis] = Math.sign(p.position[axis]) * bound;
        c.velocity[axis] = 0;
        frame.resolve(p.position, c.velocity, this.position, this.velocity);
        this.phase = 'Recapture';
      }
    }
    if (p.position.y <= 0) {
      p.position.y = 0;
      const safe = recovering && c.velocity.length() < 0.19 && c.velocity.y <= 0 && c.canStand();
      if (safe) {
        this.phase = 'Supported';
        this.artificialGravity.set(0, -2, 0);
        this.message = 'Contact confirmed · deck gravity restored';
        c.grounded = true;
        c.velocity.set(0, 0, 0);
      } else {
        c.velocity.y = Math.max(0, c.velocity.y);
        this.phase = 'Recapture';
      }
      frame.resolve(p.position, c.velocity, this.position, this.velocity);
    }
  }
}
