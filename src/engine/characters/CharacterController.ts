import { MathUtils, type Quaternion, Vector3 } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import { type Deck, supportAt, treadHeight } from './deck';
import type { WeaponAction } from './groundArsenal';
import { suits } from './surfacePilot';

export interface WalkingInput {
  autoReload?: boolean | undefined;
  triggerHeld?: boolean | undefined;
  steady?: boolean | undefined;
  weapon?: WeaponAction | undefined;
  leftShoulder?: boolean | undefined;
  forward: number;
  right: number;
  run: boolean;
  jump: boolean;
  orbit: number;
  pitch: number;
  recenter: boolean;
  aim?: boolean | undefined;
  // Radians since the last input sample, independent of fixed tick duration.
  lookYaw?: number | undefined;
  lookPitch?: number | undefined;
}

export const neutralWalk: WalkingInput = {
  forward: 0,
  right: 0,
  run: false,
  jump: false,
  orbit: 0,
  pitch: 0,
  recenter: false,
  aim: false,
  lookYaw: 0,
  lookPitch: 0,
};

// Dimensions are collision tuning, independent of animated skin bounds.
// Overlapping capsules cover the haunches, barrel, shoulders, skull and muzzle.
export function canine(scale: number, head: number, height: number) {
  function volume(forward: number, radius: number, bottom: number, top: number) {
    return {
      forward,
      radius,
      y: (bottom + top) / 2,
      half: Math.max(0, (top - bottom) / 2 - radius),
    };
  }
  return {
    scale,
    step: 0.13 * scale,
    height,
    capsules: [
      volume(-0.2 * scale, 0.158 * scale, 0.09 * scale, 0.59 * scale),
      volume(0, 0.18 * scale, 0.13 * scale, 0.62 * scale),
      volume(0.19 * scale, 0.165 * scale, 0.09 * scale, 0.62 * scale),
      volume(0.32 * scale, head, 0.399 * scale, height),
      volume(0.32 * scale + head, head * 0.55, 0.465 * scale, 0.69 * scale),
    ],
  };
}

// The smaller fitted pilot uses the same proportions and a separate collision volume.
export const compactPilot = canine(0.82, 0.19 * 0.82, 0.84 * 0.82);
export const dogs = {
  'crew-pilot': canine(1, 0.19, 0.84),
  'crew-pip': canine(0.62, 0.146, 0.6),
  'crew-socket': canine(0.82, 0.166, 0.71),
};
type Body = (typeof dogs)[keyof typeof dogs] & {
  /** Half length and half width of the support prints, in metres. */
  prints?: { fore: number; side: number };
};
// Metres per complete cycle of the unit-scale Blender rig. The walk touches
// down on four beats and the gallop has separate hind and fore support phases.
export const walkSpeed = 0.96;
export const runSpeed = 4.2;
export const walkStride = 0.54;
export const runStride = 1.44;
export const runWeight = (speed: number) => MathUtils.clamp((speed - 1) / 2.4, 0, 1);

export const jumpGravity = 9.81;
export const jumpImpulse = (scale: number) => Math.sqrt(2 * jumpGravity * 0.545 * scale);
const maxGrade = Math.tan(30 * MathUtils.DEG2RAD);
const defaultPitch = 0.235;
const contactBudget = 4;
// Greater than the muzzle arc's 0.14 mm chord error at the maximum 120 Hz turn.
const skin = 0.00025;

export class WalkingPose {
  readonly position = new Vector3();
  yaw = 0;
  orbit = 0;
  aiming = false;
  strideRight = 0;
  strideForward = 1;
  pitch = defaultPitch;
  incline = 0;
  bank = 0;
  speed = 0;
  turn = 0;
  travel = 0;
  crouch = 0;
  // Minimum world elevation for the carried barrel over the next tread.
  barrelFloor = -Math.PI / 2;
  // Height above local support and vertical motion relative to the deck.
  airborneHeight = 0;
  jumpSpeed = 0;
  gravity = jumpGravity;
  landing = 0;
  time = 0;

  interpolate(a: WalkingPose, b: WalkingPose, t: number) {
    this.position.lerpVectors(a.position, b.position, t);
    // Headings stay unwrapped across the PI seam.
    this.yaw = a.yaw + (b.yaw - a.yaw) * t;
    this.aiming = b.aiming;
    this.barrelFloor = a.barrelFloor + (b.barrelFloor - a.barrelFloor) * t;
    this.crouch = a.crouch + (b.crouch - a.crouch) * t;
    this.strideRight = a.strideRight + (b.strideRight - a.strideRight) * t;
    this.strideForward = a.strideForward + (b.strideForward - a.strideForward) * t;
    this.orbit = a.orbit + (b.orbit - a.orbit) * t;
    this.pitch = a.pitch + (b.pitch - a.pitch) * t;
    this.incline = a.incline + (b.incline - a.incline) * t;
    this.bank = a.bank + (b.bank - a.bank) * t;
    this.speed = a.speed + (b.speed - a.speed) * t;
    this.turn = a.turn + (b.turn - a.turn) * t;
    this.travel = a.travel + (b.travel - a.travel) * t;
    this.gravity = b.gravity;
    this.airborneHeight = a.airborneHeight + (b.airborneHeight - a.airborneHeight) * t;
    // Impulses are discontinuous. Interpolating through zero here would
    // briefly show the apex pose at takeoff or just before touchdown.
    this.jumpSpeed =
      a.airborneHeight === 0
        ? b.jumpSpeed
        : b.airborneHeight === 0 && t < 1
          ? a.jumpSpeed
          : a.jumpSpeed + (b.jumpSpeed - a.jumpSpeed) * t;
    this.landing = a.landing + (b.landing - a.landing) * t;
    this.time = a.time + (b.time - a.time) * t;
    return this;
  }
}

const pawSide = (i: number) => (i % 2 ? 1 : -1);
const pawFore = (i: number) => (i < 2 ? 1 : -1);
const pawWidth = 0.09;
const pawReach = 0.22;

class Footing {
  readonly heights = new Float64Array(4);
  y = 0;
  grade = 0;
  incline = 0;
  bank = 0;

  sample(
    deck: Deck,
    body: Body,
    x: number,
    z: number,
    yaw: number,
    reference?: Footing | number,
    clearance = -Infinity,
  ) {
    const previous = typeof reference === 'number' ? undefined : reference;
    const supportY = typeof reference === 'number' ? reference : undefined;
    let sum = 0;
    let rise = 0;
    let roll = 0;
    this.grade = 0;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const width = body.prints?.side ?? pawWidth * body.scale;
    const reach = body.prints?.fore ?? pawReach * body.scale;
    for (let i = 0; i < 4; i++) {
      const fore = pawFore(i);
      const side = pawSide(i);
      const dx = side * width;
      const dz = fore * reach;
      const px = x + dx * cos - dz * sin;
      const pz = z - dx * sin - dz * cos;
      const patch = supportAt(deck, px, pz, previous?.heights[i] ?? supportY);
      if (!patch) return false;
      const y = treadHeight(patch, pz, px);
      if (previous) {
        const old = previous.heights[i] ?? 0;
        if (Math.abs(y - old) > body.step && clearance < Math.max(y, old)) return false;
      }
      if (Math.abs(patch.grade) > Math.abs(this.grade)) this.grade = patch.grade;
      this.heights[i] = y;
      sum += y;
      rise += y * fore;
      roll += y * side;
    }
    this.y = sum / 4;
    this.incline = Math.atan(rise / (4 * reach));
    this.bank = Math.atan(roll / (4 * width));
    return true;
  }
}

/** Shared by free walking and constrained motion across the lift. */
export class BodySweep extends Contact {
  private readonly from = new Vector3();
  private readonly delta = new Vector3();

  sweep(
    body: Body,
    obstacles: readonly Box[],
    pose: WalkingPose,
    x: number,
    y: number,
    z: number,
    yaw: number,
    incline: number,
    raised = false,
    extra?: readonly Box[],
  ) {
    const { position, yaw: oldYaw, incline: oldIncline } = pose;
    this.reset();
    for (const part of body.capsules) {
      const f = part.forward;
      this.from.set(
        position.x - Math.sin(oldYaw) * f,
        (raised ? y : position.y) + part.y + f * Math.sin(raised ? incline : oldIncline),
        position.z - Math.cos(oldYaw) * f,
      );
      this.delta
        .set(x - Math.sin(yaw) * f, y + part.y + f * Math.sin(incline), z - Math.cos(yaw) * f)
        .sub(this.from);
      // Enclose the small arc between the swept chord and the turning animal.
      const radius = part.radius + Math.abs(f) * (1 - Math.cos((yaw - oldYaw) / 2));
      for (const obstacle of obstacles)
        sweepCapsule(this.from, this.delta, radius, part.half, obstacle, this);
      if (extra)
        for (const obstacle of extra)
          sweepCapsule(this.from, this.delta, radius, part.half, obstacle, this);
    }
    return this.time < 1;
  }
}

/** Stay over a valid footprint even in a jump. Unsupported drops lead to vacuum or water. */
export class CharacterController {
  readonly pose = new WalkingPose();
  readonly previous = new WalkingPose();
  readonly velocity = new Vector3();
  readonly normal = new Vector3();
  readonly deck: Deck;
  readonly body: Body;
  contacts = 0;
  grounded = true;
  blocked: 'clear' | 'solid' | 'edge' | 'steep' | 'overlap' = 'clear';
  private ground = new Footing();
  private candidate = new Footing();
  private readonly origin = new Vector3();
  private readonly delta = new Vector3();
  private readonly motion = new Vector3();
  private readonly hit = new BodySweep();
  private readonly touchdown = new WalkingPose();
  private jumpHeld = false;
  private drive = 0;
  private downhill = 0;

  constructor(deck: Deck, body: Body, x = 0, z = 0, yaw = 0, supportY?: number) {
    this.deck = deck;
    this.body = body;
    if (!this.ground.sample(deck, body, x, z, yaw, supportY))
      throw new RangeError('Unsupported start');
    this.pose.yaw = yaw;
    this.pose.position.set(x, this.ground.y, z);
    this.pose.incline = this.ground.incline;
    this.pose.bank = this.ground.bank;
    this.previous.interpolate(this.pose, this.pose, 0);
  }

  /** Latest grounded contact in the unpitched, yaw-relative pilot frame. */
  readSupport(i: number, out: { x: number; y: number; z: number }) {
    out.x = pawSide(i) * (this.body.prints?.side ?? pawWidth * this.body.scale);
    out.y = (this.ground.heights[i] ?? this.pose.position.y) - this.pose.position.y;
    out.z = -pawFore(i) * (this.body.prints?.fore ?? pawReach * this.body.scale);
  }

  /** Change coordinates without restarting a stride, jump or camera orbit. */
  reframe(rotation: Quaternion, offset: Vector3) {
    const target = this.origin.copy(this.pose.position).applyQuaternion(rotation).add(offset);
    const heading = (yaw: number) => {
      const v = this.delta.set(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(rotation);
      const change = Math.atan2(v.x, v.z) - yaw;
      return yaw + Math.atan2(Math.sin(change), Math.cos(change));
    };
    const yaw = heading(this.pose.yaw);
    // The old footprint is expressed in a different tangent frame. Query
    // support at the transformed ground level, preserving any jump offset.
    const supportY = target.y - this.pose.airborneHeight;
    if (!this.candidate.sample(this.deck, this.body, target.x, target.z, yaw, supportY))
      return false;
    const height = this.candidate.y + this.pose.airborneHeight;
    if (Math.abs(height - target.y) > this.body.step) return false;
    // Check the destination in its own coordinates. Sweeping from the old
    // local position would cross unrelated objects at every grid change.
    const arrival = this.touchdown;
    arrival.position.set(target.x, height, target.z);
    arrival.yaw = yaw;
    arrival.incline = this.candidate.incline * this.groundTilt(this.pose.airborneHeight);
    if (
      this.hit.sweep(
        this.body,
        this.deck.obstacles,
        arrival,
        target.x,
        this.candidate.y,
        target.z,
        yaw,
        this.candidate.incline,
      )
    )
      return false;
    this.previous.position.applyQuaternion(rotation).add(offset);
    this.previous.yaw = heading(this.previous.yaw);
    this.previous.orbit = heading(this.previous.orbit);
    this.pose.orbit = heading(this.pose.orbit);
    this.velocity.applyQuaternion(rotation);
    this.accept(target.x, target.z, yaw);
    this.pose.position.y = height;
    const tilt = this.groundTilt(this.pose.airborneHeight);
    this.pose.incline *= tilt;
    this.pose.bank *= tilt;
    this.previous.incline = this.pose.incline;
    this.previous.bank = this.pose.bank;
    return true;
  }

  /** Keep the launch velocity, but discard grounded input before free motion. */
  releaseSupport() {
    this.grounded = false;
    this.drive = this.downhill = 0;
    this.jumpHeld = false;
  }

  /** Check a future landing without moving the live walker or its support. */
  canLand(x: number, z: number, yaw: number, supportY: number) {
    if (!this.candidate.sample(this.deck, this.body, x, z, yaw, supportY)) return false;
    const { y, incline } = this.candidate;
    this.touchdown.position.set(x, y, z);
    this.touchdown.yaw = yaw;
    this.touchdown.incline = incline;
    return !this.hit.sweep(this.body, this.deck.obstacles, this.touchdown, x, y, z, yaw, incline);
  }

  land() {
    const { position: p, yaw } = this.pose;
    this.grounded = this.canLand(p.x, p.z, yaw, p.y);
    if (this.grounded) this.accept(p.x, p.z, yaw);
    this.velocity.set(0, 0, 0);
    this.pose.speed = this.pose.jumpSpeed = this.pose.airborneHeight = 0;
  }

  canStand() {
    const { position: p, yaw, incline } = this.pose;
    return (
      this.ground.sample(this.deck, this.body, p.x, p.z, yaw, p.y) &&
      Math.abs(this.ground.y - p.y) < 0.001 &&
      !this.sweep(p.x, p.y, p.z, yaw, incline)
    );
  }

  private sweep(x: number, y: number, z: number, yaw: number, incline: number, raised = false) {
    return this.hit.sweep(this.body, this.deck.obstacles, this.pose, x, y, z, yaw, incline, raised);
  }

  private accept(x: number, z: number, yaw: number) {
    const old = this.ground;
    this.ground = this.candidate;
    this.candidate = old;
    this.pose.position.set(x, this.ground.y, z);
    this.pose.incline = this.ground.incline;
    this.pose.bank = this.ground.bank;
    this.pose.yaw = yaw;
  }

  private resolveOverlap() {
    const { position: p, yaw, incline } = this.pose;
    let allowance = 0.045 * this.body.scale;
    while (this.sweep(p.x, p.y, p.z, yaw, incline)) {
      this.blocked = 'overlap';
      this.normal.copy(this.hit.normal);
      const distance = this.hit.depth + skin;
      if (distance > allowance || Math.abs(this.normal.y) > 0.01 || this.contacts >= contactBudget)
        return false;
      allowance -= distance;
      this.contacts++;
      const x = p.x + distance * this.normal.x;
      const z = p.z + distance * this.normal.z;
      if (!this.candidate.sample(this.deck, this.body, x, z, yaw, this.ground)) return false;
      this.accept(x, z, yaw);
    }
    return true;
  }

  private move(yaw: number, backStep: number) {
    const { position: p } = this.pose;
    const motion = this.motion;
    while (this.contacts < contactBudget) {
      const x = p.x + motion.x;
      const z = p.z + motion.z;
      if (!this.candidate.sample(this.deck, this.body, x, z, yaw, this.ground)) {
        this.blocked = 'edge';
        if (yaw === this.pose.yaw) return;
        // A paw can be at the lip of a drop. Reverse out before turning.
        yaw = this.pose.yaw;
        if (backStep > 0) motion.set(Math.sin(yaw) * backStep, 0, Math.cos(yaw) * backStep);
        continue;
      }
      const { y, incline, grade } = this.candidate;
      if (Math.abs(grade) > maxGrade && y > p.y + 1e-8) {
        this.blocked = 'steep';
        this.normal.set(0, 1, grade).normalize();
        return;
      }
      // A riser needs overhead room at the old footprint, then a clear
      // forward sweep and four valid landings. Never accumulate a failed lift.
      const lift = y > p.y && this.sweep(p.x, y, p.z, this.pose.yaw, incline);
      if (!lift && !this.sweep(x, y, z, yaw, incline, y > p.y)) {
        this.accept(x, z, yaw);
        return;
      }
      this.contacts++;
      this.blocked = 'solid';
      this.normal.copy(this.hit.normal);
      if (lift) return;
      if (yaw !== this.pose.yaw) {
        // A low overhang can block the head's turn while leaving room to
        // back out. Sweep again on the old heading before rejecting the move.
        yaw = this.pose.yaw;
        if (backStep > 0) motion.set(Math.sin(yaw) * backStep, 0, Math.cos(yaw) * backStep);
        continue;
      }
      if (Math.abs(this.normal.y) > 0.98) return;
      const t = Math.max(0, this.hit.time - skin / (motion.length() || 1));
      if (t > 0 && Math.abs(y - p.y) < 1e-8) {
        const ax = p.x + t * motion.x;
        const az = p.z + t * motion.z;
        if (!this.candidate.sample(this.deck, this.body, ax, az, yaw, this.ground)) return;
        this.accept(ax, az, yaw);
        motion.multiplyScalar(1 - t);
      }
      const n = this.delta.set(this.normal.x, 0, this.normal.z).normalize();
      motion.addScaledVector(n, -motion.dot(n));
      if (motion.lengthSq() < 1e-12) return;
    }
  }

  private groundTilt(height: number) {
    return Math.max(0, 1 - height / (0.15 * this.body.scale));
  }

  private jump(dt: number, yaw: number) {
    const pose = this.pose;
    const p = pose.position;
    const rise = dt * (pose.jumpSpeed - 0.5 * pose.gravity * dt);
    pose.jumpSpeed -= pose.gravity * dt;
    // Sweep vertically before moving across the deck. A low lintel cuts the
    // ascent short without cancelling momentum or letting the head pass through.
    if (rise > 0 && this.sweep(p.x, p.y + rise, p.z, pose.yaw, pose.incline)) {
      p.y += Math.max(0, rise * this.hit.time - skin);
      pose.jumpSpeed = 0;
      this.contacts++;
      this.blocked = 'solid';
      this.normal.copy(this.hit.normal);
    } else p.y += rise;
    // Keep the old support if motion is blocked. On a downhill landing the
    // feet must be able to descend to the new floor during this same tick.
    const fallY = p.y;
    p.y = Math.max(this.ground.y, fallY);

    const x = p.x + this.motion.x;
    const z = p.z + this.motion.z;
    // Validate the whole descent column. Crates, doors and crew are solid
    // obstacles, never landing surfaces. Preserve the course and shore limits.
    const floor = this.candidate;
    if (!floor.sample(this.deck, this.body, x, z, yaw, this.ground, p.y)) {
      this.blocked = 'edge';
    } else if (Math.abs(floor.grade) > maxGrade) {
      this.blocked = 'steep';
    } else {
      const y = Math.max(fallY, floor.y);
      const landing = this.touchdown;
      landing.position.set(x, y, z);
      landing.yaw = yaw;
      landing.incline = floor.incline * this.groundTilt(y - floor.y);
      if (
        this.sweep(x, y, z, yaw, landing.incline) ||
        this.hit.sweep(this.body, this.deck.obstacles, landing, x, floor.y, z, yaw, floor.incline)
      ) {
        this.contacts++;
        this.blocked = 'solid';
        this.normal.copy(this.hit.normal);
      } else {
        this.accept(x, z, yaw);
        p.y = y;
      }
    }
    pose.airborneHeight = p.y - this.ground.y;
    this.grounded = pose.airborneHeight <= 0;
    const tilt = this.groundTilt(pose.airborneHeight);
    pose.incline = this.ground.incline * tilt;
    pose.bank = this.ground.bank * tilt;
    if (this.grounded) {
      pose.jumpSpeed = 0;
      pose.landing = 1;
    }
  }

  /** Keep a reserved interaction pose grounded while turning to the speaker. */
  face(x: number, z: number, dt: number) {
    const pose = this.pose;
    this.previous.interpolate(pose, pose, 0);
    pose.aiming = false;
    this.drive = pose.speed = pose.turn = pose.landing = 0;
    this.velocity.set(0, 0, 0);
    pose.time += dt;
    const p = pose.position;
    const angle = Math.atan2(p.x - x, p.z - z) - pose.yaw;
    const turn = MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -5.5 * dt, 5.5 * dt);
    const yaw = pose.yaw + turn;
    if (
      !this.candidate.sample(this.deck, this.body, p.x, p.z, yaw, this.ground) ||
      this.sweep(p.x, this.candidate.y, p.z, yaw, this.candidate.incline)
    )
      return;
    this.accept(p.x, p.z, yaw);
    pose.turn = turn / dt;
  }

  step(input: WalkingInput, dt: number, sprintFactor = 1, mobility = 1, push?: Vector3) {
    const pose = this.pose;
    this.previous.interpolate(pose, pose, 0);
    pose.time += dt;
    this.contacts = 0;
    this.blocked = 'clear';
    this.normal.set(0, 0, 0);
    if (input.recenter) {
      pose.orbit += Math.atan2(Math.sin(pose.yaw - pose.orbit), Math.cos(pose.yaw - pose.orbit));
      pose.pitch = defaultPitch;
    }
    pose.orbit += input.orbit * dt * 2.35 + (input.lookYaw ?? 0);
    pose.pitch = MathUtils.clamp(
      pose.pitch + input.pitch * dt * 1.35 + (input.lookPitch ?? 0),
      -0.95,
      1.05,
    );
    const launch =
      input.jump && !this.jumpHeld && this.grounded && Math.abs(this.ground.grade) <= maxGrade;
    this.jumpHeld = input.jump;
    pose.landing = Math.max(0, pose.landing - dt / 0.2);
    const moving = input.forward !== 0 || input.right !== 0;
    const desired = pose.orbit - Math.atan2(input.right, input.forward);
    const aim = !!input.aim && !launch && this.grounded;
    const facing = aim ? pose.orbit : desired;
    const angle =
      moving || aim ? Math.atan2(Math.sin(facing - pose.yaw), Math.cos(facing - pose.yaw)) : 0;
    const yaw = pose.yaw + MathUtils.clamp(angle, -5.5 * dt, 5.5 * dt);
    const run = runSpeed * sprintFactor * suits[this.deck.pilot?.suit ?? 'flight'].runFactor;
    const speed = moving
      ? (input.run && !input.aim ? run : walkSpeed) * this.body.scale * mobility
      : 0;
    if (pose.airborneHeight > 0) {
      // Coast on release. Bound the total change of horizontal velocity so
      // reversing the controls cannot stop or turn a leap in a single tick.
      this.motion.set(this.velocity.x, 0, this.velocity.z);
      if (moving) {
        this.delta.set(-Math.sin(desired) * speed, 0, -Math.cos(desired) * speed).sub(this.motion);
        const limit = 4 * this.body.scale * dt;
        this.motion.addScaledVector(this.delta, Math.min(1, limit / (this.delta.length() || 1)));
      }
      this.motion.multiplyScalar(dt);
    } else {
      // Keep short walking steps precise and the run's stopping distance
      // within the existing interaction markers.
      const acceleration =
        Math.max(speed, this.drive) <= walkSpeed * this.body.scale ? 8 : moving ? 14 : 24;
      const change = dt * acceleration * this.body.scale;
      this.drive += MathUtils.clamp(speed - this.drive, -change, change);
      // Decelerate along the previous stride when a strafe key is released.
      const direction = moving
        ? desired
        : aim
          ? Math.atan2(-this.velocity.x, -this.velocity.z)
          : yaw;
      const distance = this.drive * dt * (aim ? 1 : Math.max(0, Math.cos(angle)));
      this.motion.set(-Math.sin(direction) * distance, 0, -Math.cos(direction) * distance);
    }
    if (push && this.grounded) this.motion.addScaledVector(push, dt);
    const grade = this.ground.grade;
    if (Math.abs(grade) > maxGrade) {
      this.downhill = MathUtils.clamp(
        this.downhill + ((9.81 * grade) / (1 + grade * grade)) * dt,
        -1.2,
        1.2,
      );
      this.motion.z =
        Math.sign(grade) * Math.max(Math.abs(this.downhill) * dt, Math.sign(grade) * this.motion.z);
    } else this.downhill = 0;
    if (pose.airborneHeight === 0) this.grounded = this.resolveOverlap();
    this.origin.copy(pose.position);
    if (launch && this.grounded) {
      // Keep the push-off fixed. Sample gravity once for this ballistic arc.
      const gravity = this.deck.conditions?.gravity;
      pose.gravity = gravity && gravity > 0 ? gravity : jumpGravity;
      pose.jumpSpeed = jumpImpulse(this.body.scale);
      pose.landing = 0;
    }
    if (pose.airborneHeight > 0 || pose.jumpSpeed > 0) {
      this.jump(dt, yaw);
    } else if (this.grounded && (yaw !== pose.yaw || this.motion.lengthSq() > 0)) {
      this.move(yaw, aim ? 0 : Math.max(0, -Math.cos(angle)) * dt * this.body.scale);
    }
    this.velocity.subVectors(pose.position, this.origin).divideScalar(dt);
    if (!this.grounded || pose.landing === 1) this.velocity.y = pose.jumpSpeed;
    pose.turn = (pose.yaw - this.previous.yaw) / dt;
    pose.speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (pose.landing === 1) this.drive = pose.speed;
    if (pose.speed < 0.0001 || (!aim && Math.cos(angle) < 0)) this.drive = 0;
    pose.aiming = aim && this.grounded;
    if (pose.aiming && pose.speed > 0.001) {
      // Project actual travel after sweeps and sliding into the animal's frame.
      const sin = Math.sin(pose.yaw),
        cos = Math.cos(pose.yaw);
      pose.strideRight = MathUtils.clamp(
        (this.velocity.x * cos - this.velocity.z * sin) / pose.speed,
        -1,
        1,
      );
      pose.strideForward = MathUtils.clamp(
        (-this.velocity.x * sin - this.velocity.z * cos) / pose.speed,
        -1,
        1,
      );
    } else if (!pose.aiming) {
      pose.strideRight = 0;
      pose.strideForward = 1;
    }

    const blend = runWeight(pose.speed / this.body.scale);
    pose.travel +=
      (pose.speed * dt) / ((walkStride + (runStride - walkStride) * blend) * this.body.scale);
  }
}
