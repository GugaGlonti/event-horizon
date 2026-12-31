import { Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { CombatEffect, CombatEvent, ImpactWeapon } from '@/engine/combat/combatTypes';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import { impactBudget, WeaponRibbons } from './weaponVisuals';

export const impactProfiles = {
  pulse: { radius: 0.78, force: 1, sparks: 31, chips: 6 },
  repeater: { radius: 0.46, force: 0.65, sparks: 14, chips: 2 },
  arc: { radius: 0.97, force: 1.13, sparks: 19, chips: 6 },
  rail: { radius: 0.71, force: 1.29, sparks: 44, chips: 15 },
  flak: { radius: 0.38, force: 0.48, sparks: 9, chips: 3 },
  missile: { radius: 1.41, force: 1.53, sparks: 52, chips: 25 },
  battery: { radius: 1.62, force: 1.68, sparks: 64, chips: 31 },
} satisfies Record<ImpactWeapon, { radius: number; force: number; sparks: number; chips: number }>;
export const chipLimit = 192,
  plumeLimit = 96;
const molten = new Color('#ff7824'),
  white = new Color('#ffebba'),
  blue = new Color('#90dcff');
const up = new Vector3(0, 1, 0),
  right = new Vector3(1, 0, 0);
function noise(key: number) {
  const n = Math.imul(key ^ 0x3b4711, 0x9e3779b1);
  return (Math.imul(n ^ (n >>> 16), 0x7feb352d) >>> 0) / 4294967296;
}

/** All impacts sample the simulation clock. No particle integration, or replay
 * of missed frames after pause, reconciliation or an origin change. */
export class ImpactParticles {
  readonly paths = new WeaponRibbons();
  readonly plumes = Array.from({ length: plumeLimit }, () => ({
    point: new Vector3(),
    radius: 0,
    progress: 0,
    seed: 0,
    alpha: 0,
  }));
  plumeCount = 0;
  private readonly replaced = new Float64Array(COMBAT_ENTITY_LIMITS.effects * 2).fill(-1);
  private next = 0;
  private readonly p = new Vector3();
  private readonly q = new Vector3();
  private readonly n = new Vector3();
  private readonly t = new Vector3();
  private readonly b = new Vector3();
  private readonly direction = new Vector3();
  private readonly matrix = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly size = new Vector3();
  private readonly paint = new Color();

  begin() {
    this.paths.count = 0;
    this.plumeCount = 0;
  }
  clear() {
    this.replaced.fill(-1);
  }
  // Replace the generic sphere/centre bursts only for attributed hits we actually render.
  replace(e: CombatEvent, time: number, effects: readonly CombatEffect[]) {
    for (const fx of effects) {
      if (fx.kind !== 'impact' && fx.kind !== 'detonation') continue;
      if (Math.abs(time - e.time - fx.age) > 0.04) continue;
      const [x, y, z] = e.position;
      if ((fx.position.x - x) ** 2 + (fx.position.y - y) ** 2 + (fx.position.z - z) ** 2 < 0.0001)
        this.replaced[this.next++ % this.replaced.length] = fx.id;
    }
  }
  handled(id: number) {
    return this.replaced.includes(id);
  }
  plume(point: Vector3, radius: number, progress: number, seed: number, alpha: number) {
    const f = this.plumes[this.plumeCount];
    if (!f || progress < 0 || progress >= 1) return;
    this.plumeCount++;
    f.point.copy(point);
    f.radius = radius;
    f.progress = progress;
    f.seed = noise(seed);
    f.alpha = alpha;
  }
  private basis(normal: Vector3) {
    this.n.copy(normal);
    this.t.crossVectors(this.n, Math.abs(normal.y) < 0.96 ? up : right).normalize();
    this.b.crossVectors(this.n, this.t);
  }
  private fork(point: Vector3, s: number, time: number, id: number, color: Color) {
    const { p, q, t, b, n, paths } = this;
    for (let j = 0; j < 5; j++) {
      const a = 6.28 * noise(id + 19 * j),
        c = Math.cos(a),
        r = Math.sin(a);
      const length = s * (1.15 + 1.5 * noise(id + 27 * j)) * Math.min(1, 0.17 + time * 15);
      p.copy(point);
      for (let k = 1; k <= 11; k++) {
        const x = (length * k) / 11,
          y = length * 0.105 * (noise(id + j * 641 + k * 3 + Math.floor(time * 20)) - 0.5);
        q.copy(point)
          .addScaledVector(t, x * c - y * r)
          .addScaledVector(b, x * r + y * c)
          .addScaledVector(n, 0.068 * s);
        paths.write(p, q, 0.055 * s, color, (1 - 0.058 * k) * Math.max(0, 1 - time * 1.72), 2);
        p.copy(q);
      }
    }
  }
  spray(
    chips: InstancedMesh,
    point: Vector3,
    normal: Vector3,
    age: number,
    id: number,
    weapon: ImpactWeapon,
    color: Color,
    scale: number,
    shield: boolean,
    collapse = false,
  ) {
    if (age > 1.45 || this.paths.count > impactBudget - 160) return;
    const { p, q, t, b, n, direction, paths, rotation, size, matrix, paint } = this;
    const profile = impactProfiles[weapon],
      s = scale * profile.radius;
    this.basis(normal);
    const flash = Math.exp(-age * (weapon === 'repeater' ? 14 : 8));
    paths.write(point, point, s * 2.7, color, flash * 1.25, 3);
    if ((weapon === 'arc' || collapse) && age < 0.56)
      this.fork(point, collapse ? s * 0.83 : s, age, id, collapse ? white : color);
    if (!shield && weapon === 'rail') {
      q.copy(point).addScaledVector(n, scale * (0.18 + age * 7));
      paths.write(point, q, s * 0.38, color, 1.3 * Math.exp(-age * 5), 2);
    }
    if (!shield && (weapon === 'missile' || weapon === 'battery')) {
      for (let k = 0; k < (weapon === 'battery' ? 6 : 4); k++) {
        const life = (age - 0.045 * k) / 1.21;
        if (life < 0 || life > 1) continue;
        const r = s * Math.sqrt(life),
          a = 2.4 * k;
        p.copy(point)
          .addScaledVector(n, r * 0.8)
          .addScaledVector(t, r * Math.sin(a))
          .addScaledVector(b, r * Math.cos(a));
        this.plume(p, (0.44 + 1.55 * Math.sqrt(life)) * s, life, id + k, 0.86);
      }
    }
    const count = collapse ? 58 : shield ? Math.ceil(profile.sparks * 0.61) : profile.sparks;
    for (let j = 0; j < count; j++) {
      const key = id * 173 + j * 13,
        speed = noise(key),
        phase = 6.283 * noise(key + 1);
      const life = age / ((shield ? 0.25 : 0.46) + noise(key + 2) * (shield ? 0.36 : 0.97));
      if (life >= 1) continue;
      const narrow = weapon === 'rail' && !shield;
      const rise = shield ? 0.38 - 0.58 * life : narrow ? 3.9 : 0.2 + noise(key + 3) * 1.25;
      direction
        .copy(t)
        .multiplyScalar(Math.cos(phase))
        .addScaledVector(b, Math.sin(phase))
        .addScaledVector(n, rise)
        .normalize();
      const velocity = s * (1.34 + speed * speed * (narrow ? 18 : 8.6));
      p.copy(point).addScaledVector(direction, velocity * age);
      q.copy(p).addScaledVector(direction, velocity * (narrow ? 0.061 : 0.034));
      const tint = shield || narrow ? color : j % 3 === 0 ? white : molten;
      paths.write(p, q, s * (0.021 + 0.025 * speed), tint, 1 - life, 2);
      if (j % 3 === 0) paths.write(p, p, s * 0.17, tint, 1 - life, 3);
      if (j >= profile.chips || (shield && !collapse) || chips.count >= chipLimit) continue;
      rotation.setFromAxisAngle(direction, phase + age * (4 + noise(key + 5) * 9));
      size
        .set(0.034 + 0.079 * speed, 0.019, 0.071 + 0.141 * noise(key + 7))
        .multiplyScalar(s * (1 - life * life));
      chips.setMatrixAt(chips.count, matrix.compose(p, rotation, size));
      chips.setColorAt(
        chips.count++,
        paint.setHex(0x69717e).lerp(tint, shield ? 0.85 : flash * 0.67),
      );
    }
  }
  vent(point: Vector3, normal: Vector3, s: number, time: number, id: number, critical: boolean) {
    if (this.paths.count > impactBudget - 100) return;
    const { p, q, t, n, paths } = this;
    this.basis(normal);
    for (let k = 0; k < 8; k++) {
      const f = (time * 1.28 + k / 8) % 1;
      p.copy(point)
        .addScaledVector(n, s * f * 1.46)
        .addScaledVector(t, s * f * 0.41 * (noise(id + k) - 0.5));
      if (critical) this.plume(p, s * (0.27 + 0.54 * f), f * 0.81, k + id, 0.84 * (1 - f));
      else {
        q.copy(p).addScaledVector(n, 0.19 * s);
        paths.write(p, q, s * (0.12 + 0.46 * f), blue, 0.29 * (1 - f), 2);
        paths.write(p, p, s * (0.36 + f), blue, 0.23 * (1 - f), 3);
      }
    }
    const phase = (time + noise(id) * 3) % 2.2;
    if (critical && phase < 0.36) this.fork(point, s * 0.72, phase, id, blue);
  }
}
