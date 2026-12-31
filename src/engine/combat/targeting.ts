import { Vector3 } from '@/engine/math/linear';
import { escort } from './capital';
import type { CombatShip, ProjectileConfig } from './combatTypes';

export interface TargetingConfig {
  readonly range: number;
  readonly aheadAngle: number;
}

export function squadmates(a: CombatShip | undefined, b: CombatShip) {
  return !!a?.squad && a.squad === b.squad;
}
export function validTarget(ship: CombatShip, player: CombatShip, range: number) {
  return (
    ship.id !== player.id &&
    !squadmates(player, ship) &&
    !(player.team === ship.team && escort(ship.id)) &&
    (ship.team !== player.team || ship.team === 'player') &&
    !ship.transferring &&
    !ship.health.destroyed &&
    ship.position.distanceToSquared(player.position) <= range * range
  );
}

/** Selection uses logical positions and the ship's nose, independently of either camera. */
export function nearestAhead(
  ships: Iterable<CombatShip>,
  player: CombatShip,
  forward: Readonly<Vector3>,
  config: TargetingConfig,
) {
  let selected: string | null = null;
  let nearest = Infinity;
  const cone = Math.cos(config.aheadAngle);
  for (const ship of ships) {
    if (!validTarget(ship, player, config.range)) continue;
    const x = ship.position.x - player.position.x;
    const y = ship.position.y - player.position.y;
    const z = ship.position.z - player.position.z;
    const distance = x * x + y * y + z * z;
    if (
      distance < nearest &&
      distance > 1e-12 &&
      (x * forward.x + y * forward.y + z * forward.z) / Math.sqrt(distance) >= cone
    ) {
      nearest = distance;
      selected = ship.id;
    }
  }
  return selected;
}

/** Constant-velocity intercept; projectile inherits the shooter's velocity. */
export function leadTime(
  relativePosition: Readonly<Vector3>,
  relativeVelocity: Readonly<Vector3>,
  projectileSpeed: number,
  maxTime: number,
) {
  const a = relativeVelocity.lengthSq() - projectileSpeed ** 2;
  const b = 2 * relativePosition.dot(relativeVelocity);
  const c = relativePosition.lengthSq();
  if (projectileSpeed <= 0 || maxTime <= 0 || c < 1e-12) return 0;
  if (Math.abs(a) < 1e-8) {
    const time = b < 0 ? -c / b : 0;
    return time > 0 && time <= maxTime ? time : 0;
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return 0;
  const root = Math.sqrt(discriminant);
  const t1 = (-b - root) / (2 * a);
  const t2 = (-b + root) / (2 * a);
  const t = Math.min(t1 > 0 ? t1 : Infinity, t2 > 0 ? t2 : Infinity);
  return Number.isFinite(t) && t <= maxTime ? t : 0;
}

/** Advance the muzzle-to-target offset to the intercept. The velocity is scratch. */
export function projectileLead(
  offset: Vector3,
  velocity: Vector3,
  shooter: CombatShip,
  target: CombatShip,
  round: ProjectileConfig,
) {
  velocity.copy(target.velocity).addScaledVector(shooter.velocity, -round.velocityInheritance);
  const time = leadTime(
    offset,
    velocity,
    round.speed,
    Math.min(round.lifetime, round.range / round.speed),
  );
  offset.addScaledVector(velocity, time);
  return time;
}

/** Sight geometry only. Collision, ammunition, charge and damage stay with combat. */
export class WeaponSight {
  readonly point = new Vector3();
  private readonly velocity = new Vector3();
  private readonly offset = new Vector3();
  private readonly forward = new Vector3();

  solve(ship: CombatShip, target: CombatShip, position = target.position) {
    if (ship.weapon === 2 || target.health.destroyed || target.transferring) return false;
    this.offset.subVectors(position, ship.position);
    if (ship.weapon === 3) {
      if (this.offset.lengthSq() > ship.config.railgun.range ** 2) return false;
    } else {
      const round = ship.weapon === 4 ? ship.config.flak : ship.config.laser;
      if (!projectileLead(this.offset, this.velocity, ship, target, round)) return false;
    }
    this.point.copy(ship.position).add(this.offset);
    return true;
  }

  aligned(ship: CombatShip, target: CombatShip) {
    if (!this.solve(ship, target)) return false;
    const distance = this.offset.length();
    if (distance <= 0) return false;
    const assist = ship.weapon === 1 ? ship.config.laser.aimAssistAngle : 0;
    const angle = Math.max(assist, Math.asin(Math.min(1, target.radius / distance)));
    this.forward.set(0, 0, -1).applyQuaternion(ship.orientation);
    return this.forward.dot(this.offset) >= Math.cos(angle) * distance;
  }
}
