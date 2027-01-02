import { type QuaternionLike, Vector3, type VectorLike } from '@/engine/math/linear';
import type { WalkingPose } from './CharacterController';
import { type Deck, DeckTrace } from './deck';
import type { GroundTarget } from './groundTargets';
import { grenades, type Throwable } from './throwableTypes';

export const throwLimit = 18;
export const fieldLimit = 8;
const tick = 1 / 30,
  radius = 0.063;
const horizon = 150;
export class Canister {
  readonly point = new Vector3();
  readonly velocity = new Vector3();
  kind: Throwable = 'he';
  serial = 0;
  age = 0;
  bounces = 0;
  active = false;
  duration = 0;
  resting = false;
  get spec() {
    return grenades[this.kind];
  }
  reset(kind: Throwable, serial: number) {
    this.kind = kind;
    this.serial = serial;
    this.bounces = this.age = this.duration = 0;
    this.active = this.resting = false;
    return this;
  }
}

// A fixed-size pool per thrower. The dotted path uses the live sweep, bounce,
// field forces and fuse step on a scratch body without mutating the world.
export class Throwables extends DeckTrace {
  readonly pool = Array.from({ length: fieldLimit }, () => new Canister());
  readonly path = Array.from({ length: horizon + 1 }, () => new Vector3());
  readonly preview = new Canister();
  readonly push = new Vector3();
  private readonly ray = new Vector3();
  private readonly diff = new Vector3();
  private readonly eye = new Vector3();
  private readonly stepVector = new Vector3();
  private readonly chest = new Vector3();
  private readonly sample = new Vector3();

  ready: Throwable | undefined;
  count = 0;
  distance = 0;
  strength = 0;
  unsafe = false;
  blocked = false;
  serial = 0;
  since = 10;
  warning: Throwable | undefined;
  warningTime = 0;
  emp = 0;
  flash = 0;
  glare = 0;
  shake = 0;
  private clock = 0;
  private readonly world: Deck;
  private readonly targets: readonly GroundTarget[];
  constructor(deck: Deck, targets: readonly GroundTarget[]) {
    super(deck, targets);
    this.world = deck;
    this.targets = targets;
  }
  get gravity() {
    return this.world.conditions?.gravity ?? 9.81;
  }
  get live() {
    return this.pool.some((b) => b.serial);
  }
  clear() {
    this.cancel();
    for (const b of this.pool) b.serial = 0;
    this.warning = undefined;
    this.emp = this.flash = this.glare = this.shake = this.warningTime = this.clock = 0;
    this.push.set(0, 0, 0);
    this.since = 10;
  }
  cancel() {
    this.ready = undefined;
    this.count = 0;
  }
  reframe(q: QuaternionLike, offset: VectorLike) {
    this.push.applyQuaternion(q);
    for (const b of this.pool)
      if (b.serial) {
        b.point.applyQuaternion(q).add(offset);
        b.velocity.applyQuaternion(q);
      }
    this.count = 0;
  }
  plan(pose: WalkingPose, mouth: Vector3, scale: number, left = false, preview = true) {
    this.count = 0;
    if (!this.ready) return false;
    const b = this.preview.reset(this.ready, this.serial + 1);
    const yaw = pose.orbit,
      pitch = pose.pitch + 0.105;
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    const origin = this.chest.copy(pose.position);
    origin.y += 0.43 * scale;
    this.blocked = this.clearance(origin, this.diff.subVectors(mouth, origin), radius) < 1;
    if (this.blocked) return false;
    const eye = this.eye.copy(pose.position);
    eye.y += 1.12 * scale;
    const reach = throwLimit * scale;
    const ray = this.ray.set(fx * Math.cos(pitch), -Math.sin(pitch), fz * Math.cos(pitch));
    const side = (left ? -0.51 : 0.51) * scale;
    eye.addScaledVector(ray, -1.8);
    eye.x -= fz * side;
    eye.z += fx * side;
    const arm = this.diff.subVectors(eye, origin);
    eye.copy(origin).addScaledVector(arm, this.clearance(origin, arm, 0.085));
    ray.multiplyScalar(reach + 3);
    const hit = this.clearance(eye, ray, 0);
    const target = this.diff.copy(eye).addScaledVector(ray, hit).sub(mouth);
    const length = Math.hypot(target.x, target.z);
    const span = hit === 1 ? reach : Math.min(reach, length);
    const fraction = span / reach;
    const rise =
      hit === 1 ? Math.max(0, -Math.sin(pitch)) * reach * 0.48 : Math.min(target.y, reach * 0.48);
    const t = 0.28 + 1.18 * Math.sqrt(fraction);
    b.point.copy(mouth);
    b.velocity.set((fx * span) / t, rise / t + this.gravity * t * 0.5, (fz * span) / t);
    if (hit < 1 && length > 0.01) {
      b.velocity.x = ((target.x / length) * span) / t;
      b.velocity.z = ((target.z / length) * span) / t;
    }
    // Carry horizontal momentum into both the prediction and the released body.
    b.velocity.x +=
      pose.speed *
      (pose.strideRight * Math.cos(pose.yaw) - pose.strideForward * Math.sin(pose.yaw));
    b.velocity.z -=
      pose.speed *
      (pose.strideRight * Math.sin(pose.yaw) + pose.strideForward * Math.cos(pose.yaw));
    this.strength = fraction;
    if (preview) {
      this.path[0]?.copy(mouth);
      this.count = 1;
      for (let i = 1; i <= horizon; i++) {
        const end = this.fly(b);
        this.path[i]?.copy(b.point);
        this.count++;
        if (end) break;
      }
      this.distance = mouth.distanceTo(b.point);
      this.unsafe = origin.distanceTo(b.point) <= b.spec.radius;
    }
    return true;
  }
  release() {
    const b = this.pool.find((v) => !v.serial);
    if (!b || !this.ready || this.blocked) return false;
    b.reset(this.ready, ++this.serial);
    b.point.copy(this.preview.point);
    b.velocity.copy(this.preview.velocity);
    this.since = 0;
    this.cancel();
    return true;
  }
  private pull(b: Canister) {
    for (const g of this.pool) {
      if (
        !g.serial ||
        !g.active ||
        g.kind !== 'gravity' ||
        (g.age + b.age >= g.duration && b === this.preview)
      )
        continue;
      this.attract(b, g.point);
    }
  }
  attractFrom(center: VectorLike) {
    for (const b of this.pool) if (b.serial && !b.active) this.attract(b, center);
  }
  private attract(b: Canister, center: VectorLike) {
    const d = this.diff.subVectors(center, b.point);
    const n = d.length();
    const range = grenades.gravity.radius;
    if (n > 0.15 && n < range && this.clearLine(b.point, d)) {
      b.velocity.addScaledVector(d, (16 * tick * (1 - n / range)) / n);
      b.resting = false;
    }
  }
  private fly(b: Canister) {
    b.age += tick;
    this.pull(b);
    if (!b.resting) {
      const v = b.velocity;
      const move = this.stepVector.copy(v).multiplyScalar(tick);
      move.y -= 0.5 * this.gravity * tick * tick;
      v.y -= this.gravity * tick;
      const f = this.clearance(b.point, move, radius);
      b.point.addScaledVector(move, f);
      if (f < 1) {
        const n = this.sweepHit.normal;
        b.point.addScaledVector(n, 0.003);
        if (!b.spec.fuse) return true;
        const speed = v.dot(n);
        if (speed < -0.65) b.bounces++;
        v.addScaledVector(n, -Math.min(0, speed) * (speed < -0.9 ? 1.34 : 1));
        const ice = this.world.throwSurface?.(b.point) === 'ice';
        v.multiplyScalar(ice ? 0.96 : n.y > 0.7 ? 0.64 : 0.78);
        b.resting = n.y > 0.99 && v.length() < 0.22;
      }
    }
    return b.age + 1e-8 >= (b.spec.fuse || horizon * tick);
  }
  obscures(from: VectorLike, to: VectorLike) {
    for (const b of this.pool) {
      if (!b.serial || !b.active || b.kind !== 'smoke') continue;
      const ray = this.ray.subVectors(to, from);
      const t = Math.max(
        0,
        Math.min(1, this.diff.subVectors(b.point, from).dot(ray) / (ray.lengthSq() || 1)),
      );
      if (this.sample.copy(from).addScaledVector(ray, t).distanceTo(b.point) < b.spec.radius)
        return true;
    }
    return false;
  }
  private drawObjects(b: Canister) {
    for (const target of this.world.range?.plates ?? this.targets) {
      const p = target.movable;
      if (!p || target.hp <= 0) continue;
      const d = this.diff.subVectors(b.point, p);
      const n = d.length();
      if (n > b.spec.radius || n < 0.4 || this.clearance(p, d, 0, target.body) < 1) continue;
      d.y = 0;
      d.normalize().multiplyScalar(3 * tick * (1 - n / b.spec.radius));
      const { half } = target.body;
      const f = this.clearance(p, d, Math.min(half.x, half.y, half.z) * 0.98, target.body);
      p.addScaledVector(d, f);
    }
  }
  // Sample the same blockers as damage for the visible burning footprint.
  reach(center: VectorLike, x: number, z: number) {
    return this.clearance(center, this.diff.set(x, 0, z), 0);
  }
  private hurt(b: Canister, duration: number) {
    this.damageTargets(this.targets, b, duration);
    const plates = this.world.range?.plates;
    if (plates && plates !== this.targets) this.damageTargets(plates, b, duration);
  }
  private damageTargets(targets: readonly GroundTarget[], b: Canister, duration: number) {
    for (const target of targets) {
      if (target.switchHit) continue;
      const p = target.body.center;
      if (target.hp <= 0) continue;
      const d = b.point.distanceTo(p);
      if (
        d > b.spec.radius ||
        this.clearance(b.point, this.diff.subVectors(p, b.point), 0, target.body) < 1
      )
        continue;
      const damage = Math.min(
        target.hp,
        b.kind === 'he' ? 120 * (1 - d / b.spec.radius) : 15 * duration,
      );
      target.hp = Math.max(0, target.hp - damage);
      target.hit = this.time;
      target.damaged?.(damage, 'grenade', b.serial);
      const plate = this.world.range?.plates.find((t) => t === target);
      if (plate) {
        plate.damage += damage;
        if (!b.age) plate.record(p);
        if (plate.hp <= 0 && plate.kind !== 'crate') plate.hp = 100;
      }
    }
  }
  // Coordinates supplied by the owning room are already in this pilot's deck frame.
  affect(
    pose: WalkingPose,
    b: Canister,
    center: VectorLike,
    dt: number,
    scale: number,
    friendly = false,
  ) {
    const p = this.chest.copy(pose.position);
    p.y += 0.47 * scale;
    const d = this.diff.subVectors(p, center);
    const range = d.length();
    const factor = Math.max(0, 1 - range / b.spec.radius);
    if (!factor || !this.clearLine(center, d)) return;
    if (b.kind === 'fire' || b.kind === 'he') {
      const pilot = this.world.pilot;
      if (pilot && !friendly)
        pilot.health = Math.max(0, pilot.health - (b.kind === 'fire' ? 15 * dt : 120 * factor));
      if (b.kind === 'he') {
        this.shake = Math.max(this.shake, factor);
        d.y = 0;
        this.push.addScaledVector(d.normalize(), factor * 10);
      }
    } else if (b.kind === 'gravity') {
      d.y = 0;
      if (range > 0.23) this.push.addScaledVector(d.normalize(), -factor * 28 * dt);
    } else if (b.kind === 'emp') this.emp = b.spec.duration;
    else if (b.kind === 'flash') {
      const facing = (d.x * Math.sin(pose.yaw) + d.z * Math.cos(pose.yaw)) / (range || 1);
      const glare = factor * (0.65 + 0.35 * facing);
      this.glare = Math.max(this.glare, glare);
      this.flash = b.spec.duration;
    }
  }
  stepped = false;
  time = 0;
  advance(dt: number, pose?: WalkingPose, scale = 1) {
    this.stepped = false;
    this.warningTime = Math.max(0, this.warningTime - dt);
    if (!this.warningTime) this.warning = undefined;
    this.time += dt;
    this.since = Math.min(10, this.since + dt);
    this.emp = this.emp <= dt + 1e-8 ? 0 : this.emp - dt;
    this.flash = this.flash <= dt + 1e-8 ? 0 : this.flash - dt;
    if (!this.flash) this.glare = 0;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.push.multiplyScalar(Math.exp(-6 * dt));
    if (!this.live) {
      this.clock = 0;
      return;
    }
    this.clock += dt;
    while (this.clock + 1e-9 >= tick) {
      this.stepped = true;
      this.clock -= tick;
      for (const b of this.pool) {
        if (!b.serial) continue;
        if (!b.active) {
          if (!this.fly(b)) continue;
          b.active = true;
          b.age = 0;
          b.duration = b.spec.duration;
          if (b.kind === 'fire') {
            const surface = this.world.throwSurface?.(b.point);
            if (surface === 'water') {
              b.serial = 0;
              continue;
            }
            if (surface === 'ice') b.duration *= 0.5;
          }
          if (b.kind === 'he') this.hurt(b, 0);
          if (pose && b.kind !== 'gravity' && b.kind !== 'fire')
            this.affect(pose, b, b.point, 0, scale);
        } else {
          b.age += tick;
          if (b.age + 1e-8 >= Math.max(0.5, b.duration)) {
            b.serial = 0;
            continue;
          }
        }
        if (b.kind === 'fire') this.hurt(b, tick);
        if (b.kind === 'gravity') this.drawObjects(b);
        if (pose && (b.kind === 'fire' || b.kind === 'gravity'))
          this.affect(pose, b, b.point, tick, scale);
      }
    }
  }
}
