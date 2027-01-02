import { MathUtils, type Quaternion, Vector3 } from '@/engine/math/linear';
import type { CharacterController } from './CharacterController';
import { supportAt, treadHeight } from './deck';

// Two beats to unfold the wings, whole cruise beats, then two braking beats.
// Feet leave after the crouch and meet the deck before the recovery pose.
export const ravenTiming = { Takeoff: 1.04, Fly: 0.37, Land: 1.18 } as const;
const { Takeoff: launch, Fly: beat, Land: flare } = ravenTiming;
const lift = launch * 0.2,
  settle = flare * 0.22;
const smooth = (x: number) => {
  const t = MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

export class BirdFlight {
  phase: 'Grounded' | 'Takeoff' | 'Fly' | 'Land' = 'Grounded';
  private progress = 0;
  airShots = 0;
  private elapsed = 0;
  private retry = 0;
  private descent = 0;
  private length = 0;
  private bow = 0;
  private heading = 0;
  private dropping = false;
  private readonly origin = new Vector3();
  private readonly forward = new Vector3();
  private readonly point = new Vector3();
  private readonly from = new Vector3();
  private readonly delta = new Vector3();
  private readonly walker: CharacterController;
  private readonly clear: (from: Vector3, delta: Vector3) => boolean;
  constructor(walker: CharacterController, clear: (from: Vector3, delta: Vector3) => boolean) {
    this.walker = walker;
    this.clear = clear;
  }
  get active() {
    return this.phase !== 'Grounded';
  }
  // Match the stroke rate at both seams. Takeoff and landing each contain
  // two strokes. The crouch and foot recovery occupy the slower ends.
  get clipProgress() {
    const t = this.progress;
    if (this.phase === 'Takeoff') return t + (launch / (2 * beat) - 1) * t * t * (t - 1);
    if (this.phase === 'Land') return t + (flare / (2 * beat) - 1) * t * (1 - t) * (1 - t);
    return t;
  }
  get attackTime() {
    return this.phase === 'Fly' ? this.descent - this.elapsed : 0;
  }
  reframe(rotation: Quaternion, offset: Vector3) {
    if (!this.active) return;
    this.origin.applyQuaternion(rotation).add(offset);
    this.forward.applyQuaternion(rotation);
    this.forward.y = 0;
    this.forward.normalize();
    this.heading = Math.atan2(-this.forward.x, -this.forward.z);
  }
  tryLaunch(target: Vector3, side: number) {
    const { pose, grounded } = this.walker;
    if (!grounded || pose.time < this.retry) return;
    this.forward.subVectors(target, pose.position);
    this.forward.y = 0;
    const distance = this.forward.length();
    if (distance < 9) return;
    this.forward.normalize();
    this.heading = Math.atan2(-this.forward.x, -this.forward.z);
    if (Math.cos(this.heading - pose.yaw) < 0.98) return;
    this.retry = pose.time + 0.8;
    this.origin.copy(pose.position);
    this.length = Math.min(18, distance - 4.8);
    this.descent = launch + beat * MathUtils.clamp(Math.round(this.length / 1.95), 5, 10);
    for (const sign of [side, -side, 0]) {
      this.bow = sign * this.length * 0.082;
      if (!this.safeRoute()) continue;
      this.elapsed = this.progress = 0;
      this.phase = 'Takeoff';
      this.walker.releaseSupport();
      return;
    }
  }
  // Integrate a ramp up to cruise speed and back to rest. The lateral
  // curve has zero slope at each end, so the feet don't pivot on touchdown.
  private sample(time: number) {
    const end = this.descent + flare - settle;
    const t = MathUtils.clamp(time, lift, end);
    const ramp = launch - lift;
    const brake = end - this.descent;
    const travel =
      (t < launch ? (t - lift) ** 2 / (2 * ramp) : t - lift - ramp / 2) -
      Math.max(0, t - this.descent) ** 2 / (2 * brake);
    const u = travel / (end - lift - (ramp + brake) / 2);
    const lateral = this.bow * Math.sin(Math.PI * u) ** 2;
    const height =
      (3.4 - 1.15 * smooth((u - 0.32) / 0.62)) *
      smooth((t - lift) / 1.44) *
      smooth((end - t) / 1.38);
    this.point.copy(this.origin).addScaledVector(this.forward, this.length * u);
    this.point.x -= this.forward.z * lateral;
    this.point.z += this.forward.x * lateral;
    this.point.y += height;
    return u;
  }
  private ground(x: number, z: number) {
    const floor = supportAt(this.walker.deck, x, z, this.origin.y);
    return floor ? treadHeight(floor, z, x) : NaN;
  }
  // Sweep the unfolded span along the arc, including through the flare.
  // Reserve supported ground beneath the pass for an interrupted landing.
  private safeRoute() {
    this.from.copy(this.origin);
    this.from.y += 1;
    const duration = this.descent + flare;
    const n = Math.ceil(duration * 12);
    for (let i = 1; i <= n; i++) {
      this.sample((duration * i) / n);
      const { x, z } = this.point;
      if (!(Math.abs(this.ground(x, z) - this.origin.y) < 0.07)) return false;
      this.point.y += 1;
      if (!this.clear(this.from, this.delta.subVectors(this.point, this.from))) return false;
      this.from.copy(this.point);
    }
    return this.walker.canLand(this.point.x, this.point.z, this.heading, this.origin.y);
  }
  step(dt: number, bearing: number, pitch: number, attack: boolean, down = false) {
    const { pose, previous, velocity } = this.walker;
    const p = pose.position;
    previous.interpolate(pose, pose, 0);
    pose.time += dt;
    this.elapsed += dt;
    const t = this.elapsed;
    const u = this.sample(t);
    const curve = 2 * Math.PI * u;
    const turn = this.heading - Math.atan(((Math.PI * this.bow) / this.length) * Math.sin(curve));
    const yaw = pose.yaw + wrap(turn - pose.yaw) * Math.min(1, dt * 12);
    this.from.copy(p);
    this.from.y += 1;
    this.delta.subVectors(this.point, p);
    const floor = this.ground(this.point.x, this.point.z);
    if (
      !this.dropping &&
      (down || !(Math.abs(floor - this.origin.y) < 0.07) || !this.clear(this.from, this.delta))
    ) {
      this.dropping = true;
      if (this.phase !== 'Land') this.progress = 0;
    }
    if (this.dropping) {
      this.phase = 'Land';
      pose.jumpSpeed = Math.min(0, pose.jumpSpeed) - pose.gravity * dt;
      pose.airborneHeight = Math.max(0, pose.airborneHeight + pose.jumpSpeed * dt);
      p.y = previous.position.y - previous.airborneHeight + pose.airborneHeight;
      this.progress = Math.min(0.8, this.progress + dt * 1.6);
      pose.bank *= Math.exp(-dt * 6);
      pose.incline *= Math.exp(-dt * 6);
      pose.speed = 0;
      velocity.set(0, pose.jumpSpeed, 0);
    } else {
      this.phase = t < launch ? 'Takeoff' : t < this.descent ? 'Fly' : 'Land';
      this.progress =
        t < launch
          ? t / launch
          : t < this.descent
            ? ((t - launch) / beat) % 1
            : Math.min(1, (t - this.descent) / flare);
      const liftY = Math.max(0, this.point.y - this.origin.y);
      const airborne = smooth(liftY / 0.55);
      p.copy(this.point);
      p.y += (floor - this.origin.y) * (1 - airborne);
      pose.airborneHeight = Math.max(0, p.y - floor);
      pose.yaw = yaw;
      pose.bank = (-this.bow / this.length) * 2.6 * Math.cos(curve) * airborne;
      pose.jumpSpeed = (p.y - previous.position.y) / dt;
      pose.incline =
        0.042 * pose.jumpSpeed * airborne +
        0.18 * Math.sin(Math.PI * smooth((t - this.descent) / 0.94));
      velocity.subVectors(p, previous.position).multiplyScalar(1 / dt);
      pose.speed = Math.hypot(velocity.x, velocity.z);
    }
    pose.aiming = attack && !this.dropping;
    pose.orbit =
      pose.yaw + (pose.aiming ? MathUtils.clamp(wrap(bearing - pose.yaw), -0.7, 0.7) : 0);
    pose.pitch = MathUtils.clamp(pitch, -0.6, 0.92);
    if (this.dropping ? !pose.airborneHeight : t >= this.descent + flare) {
      this.walker.land();
      this.phase = 'Grounded';
      this.dropping = false;
      this.progress = 0;
      this.retry = pose.time + 4;
    }
  }
}
