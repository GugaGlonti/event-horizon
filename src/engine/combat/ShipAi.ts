import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { routeSpeed, routeStop } from '@/engine/navigation/autopilotSpeed';
import { combatTurnSpeed } from './combatGuidance';
import type { AiConfig, AiState, CombatShip, Obstacle } from './combatTypes';
import { FIGHTER_TACTICS as tactics } from './config';
import { leadTime, projectileLead } from './targeting';

/** One planner, with a retained velocity command on each ship until its next reaction. */
export class ShipAi {
  private readonly direction = new Vector3();
  private readonly relative = new Vector3();
  private readonly velocity = new Vector3();
  private readonly side = new Vector3();
  private readonly home = new Vector3();
  private readonly inverse = new Quaternion();

  step(
    ship: CombatShip,
    target: CombatShip | null,
    obstacles: readonly Obstacle[],
    config: AiConfig,
    dt: number,
    ships?: ReadonlyMap<string, CombatShip>,
  ) {
    const command = ship.command;
    const input = command.flight;
    if (target?.health.destroyed || target?.transferring) target = null;
    if (ship.targetId !== (target?.id ?? null)) command.fire = false;
    ship.targetId = target?.id ?? null;
    ship.aiTime += dt;
    ship.aiElapsed += dt;
    ship.aiReaction -= dt;
    if (ship.aiReaction > 1e-9 && !ship.health.destroyed && !ship.stationary) return;
    ship.aiReaction = Math.max(dt, config.reactionTime);
    input.pitch = input.yaw = input.roll = input.strafe = input.lift = input.throttle = 0;
    input.boost = input.brake = input.reverse = false;
    command.fire = false;
    input.guidedVelocity = undefined;
    if (ship.health.destroyed) {
      ship.aiState = 'destroyed';
      return;
    }
    if (ship.stationary) return;

    const controller = ship.controller;
    const turn = combatTurnSpeed(controller);
    const top = Math.min(controller.travelMaxSpeed, turn * tactics.pursuit);
    const speed = ship.velocity.length();
    const homeDistance = this.home.subVectors(ship.home, ship.position).length();
    const remaining = config.disengageRange - homeDistance;
    const outward =
      homeDistance > 0 ? Math.max(0, -ship.velocity.dot(this.home) / homeDistance) : 0;
    const distance = target
      ? this.relative.subVectors(target.position, ship.position).length()
      : Infinity;
    const closing =
      target && distance > 0
        ? -this.velocity.subVectors(target.velocity, ship.velocity).dot(this.relative) / distance
        : 0;
    const detection = Math.min(config.detectionRange, ship.config.sensorRange ?? Infinity);
    const gun = weapon(ship);
    const reach = 'lifetime' in gun ? Math.min(gun.range, gun.lifetime * gun.speed) : gun.range;
    const attackRange = Math.min(config.attackRange, reach);
    let next: AiState = ship.aiState;
    if (remaining <= routeStop(controller, outward) + outward * config.reactionTime)
      next = 'disengage';
    else if (
      next === 'disengage' &&
      (distance > detection || homeDistance > config.disengageRange / 2)
    )
      next = homeDistance < tactics.homeTolerance ? 'patrol' : 'disengage';
    else if (!target) next = homeDistance < tactics.homeTolerance ? 'patrol' : 'disengage';
    else if (ship.health.hull / ship.config.defense.hull <= config.retreatHull) next = 'retreat';
    else if (distance > detection)
      next =
        next !== 'patrol' &&
        (distance > config.disengageRange || homeDistance > tactics.homeTolerance)
          ? 'disengage'
          : 'patrol';
    else if (next === 'evade' && ship.aiElapsed < config.evadeDuration) next = 'evade';
    else if (this.mustBreak(ship, target, distance, closing, config)) next = 'evade';
    else next = distance <= attackRange ? 'attack' : 'pursue';
    if (next !== ship.aiState) {
      ship.aiState = next;
      ship.aiElapsed = 0;
    }

    const course = ship.guidanceVelocity;
    input.guidedVelocity = course;
    if (next === 'patrol') {
      this.direction
        .set(
          Math.sin(ship.aiTime * 0.2 + ship.aiPhase) * 180,
          60 * Math.sin(ship.aiTime * 0.13 + ship.aiPhase),
          -180,
        )
        .add(this.home);
      course.copy(this.direction).clampLength(0, turn * tactics.patrol);
    } else if (next === 'disengage' || !target) {
      this.direction.copy(this.home);
      course.copy(this.home).clampLength(0, Math.min(top, routeSpeed(controller, homeDistance)));
    } else {
      this.planPass(ship, target, config, distance, closing, turn, top, reach);
    }

    if (ships) this.separate(ship, ships, turn, top);
    let avoiding = false;
    for (const obstacle of obstacles) {
      this.relative.subVectors(ship.position, obstacle.position);
      const clearance = this.relative.length() - obstacle.radius - ship.radius;
      if (clearance < 90 + speed * 1.2) {
        this.direction.copy(this.relative);
        course.copy(this.direction).normalize().multiplyScalar(turn);
        command.fire = false;
        avoiding = true;
        break;
      }
    }
    this.steer(ship, target, distance, remaining, avoiding, config);
  }

  private steer(
    ship: CombatShip,
    target: CombatShip | null,
    distance: number,
    remaining: number,
    avoiding: boolean,
    config: AiConfig,
  ) {
    const { command, controller, guidanceVelocity: course, aiState: next } = ship;
    const input = command.flight;
    // A speed order is in world space. Apply the same lateral and reverse limits
    // as a pilot would have while swinging the nose onto the intercept.
    this.inverse.copy(ship.orientation).invert();
    course.applyQuaternion(this.inverse);
    const forward = Math.max(-ship.config.flight.reverseMaxSpeed, -course.z);
    course.z = 0;
    course.clampLength(0, controller.strafeSpeed);
    course.z = -forward;
    course.applyQuaternion(ship.orientation);
    if (course.dot(this.home) < 0) course.clampLength(0, routeSpeed(controller, remaining));

    this.direction.applyQuaternion(this.inverse).normalize();
    if (!avoiding && (next === 'attack' || next === 'pursue')) {
      this.direction.x += Math.sin(ship.aiTime * 1.7 + ship.aiPhase) * config.aimError;
      this.direction.y += Math.cos(ship.aiTime * 1.3 + ship.aiPhase) * config.aimError;
      this.direction.normalize();
    }
    command.fire &&= this.direction.z < -Math.cos(config.aimTolerance);
    // Track the line's angular motion while turning. Test alignment against
    // the current firing solution, before anticipating the next reaction.
    if (!avoiding && next === 'attack' && target && distance > 0) {
      this.velocity.subVectors(target.velocity, ship.velocity).applyQuaternion(this.inverse);
      this.velocity.addScaledVector(this.direction, -this.velocity.dot(this.direction));
      const response = 1 / (2 * config.maneuverability * controller.steeringRate);
      this.direction.addScaledVector(this.velocity, Math.min(1, response) / distance).normalize();
    }
    input.yaw = MathUtils.clamp(
      Math.atan2(this.direction.x, -this.direction.z) * 2 * config.maneuverability,
      -1,
      1,
    );
    input.pitch = MathUtils.clamp(
      Math.atan2(this.direction.y, Math.hypot(this.direction.x, this.direction.z)) *
        2 *
        config.maneuverability,
      -1,
      1,
    );
  }

  private separate(
    ship: CombatShip,
    ships: ReadonlyMap<string, CombatShip>,
    turn: number,
    top: number,
  ) {
    for (const other of ships.values()) {
      if (
        ship === other ||
        ship.team !== other.team ||
        other.health.destroyed ||
        other.transferring
      )
        continue;
      const clearance = ship.radius + other.radius + tactics.separation;
      this.relative.subVectors(ship.position, other.position);
      this.velocity.subVectors(ship.velocity, other.velocity);
      const time = MathUtils.clamp(
        -this.relative.dot(this.velocity) / (this.velocity.lengthSq() || 1),
        0,
        tactics.separationSeconds,
      );
      const miss = this.side.copy(this.relative).addScaledVector(this.velocity, time).length();
      if (miss >= clearance) continue;
      if (miss < 1) this.side.copy(this.relative);
      ship.guidanceVelocity.addScaledVector(this.side.normalize(), turn * (1 - miss / clearance));
    }
    ship.guidanceVelocity.clampLength(0, top);
  }

  private mustBreak(
    ship: CombatShip,
    target: CombatShip,
    distance: number,
    closing: number,
    config: AiConfig,
  ) {
    const clearance = Math.max(config.evadeDistance, ship.radius + target.radius);
    if (distance < clearance || (config.evadeOnHit && ship.hitFlash > 0.16)) return true;
    if (closing <= 0) return false;
    // A fast crossing is safe if the projected pass already misses by enough.
    const closestTime = (distance * closing) / this.velocity.lengthSq();
    const response = Math.sqrt(
      (2 * clearance) / ship.controller.turnAcceleration(ship.velocity.length()),
    );
    return (
      closestTime < response + config.reactionTime &&
      distance * (distance - closing * closestTime) < clearance * clearance
    );
  }

  private planPass(
    ship: CombatShip,
    target: CombatShip,
    config: AiConfig,
    distance: number,
    closing: number,
    turn: number,
    top: number,
    reach: number,
  ) {
    const course = ship.guidanceVelocity;
    const line = this.relative;
    // A stable side for each pilot keeps the fighters from all taking the same pass.
    this.side.set(Math.cos(ship.aiPhase), Math.sin(ship.aiPhase), 0);
    if (distance > 0) this.side.crossVectors(line, this.side).normalize();
    if (ship.aiState === 'evade' || ship.aiState === 'retreat') {
      const retreat = ship.aiState === 'retreat';
      this.direction
        .copy(line)
        .normalize()
        .negate()
        .addScaledVector(this.side, retreat ? 0.35 : 2);
      course
        .copy(this.direction)
        .normalize()
        .multiplyScalar(retreat ? top : turn);
      ship.command.flight.roll = 0.5;
      return;
    }

    // Fly toward the future intercept. Aim the gun separately using projectile inheritance.
    const gun = weapon(ship);
    this.direction.copy(line);
    let solution = true;
    if ('lifetime' in gun) {
      const shot = projectileLead(this.direction, this.velocity, ship, target, gun);
      solution = shot > 0;
    }
    ship.command.fire = ship.aiState === 'attack' && solution;
    const preferred = Math.max(
      config.evadeDistance,
      Math.min(config.preferredDistance, reach * 0.6),
    );
    const gap = distance - preferred - Math.max(0, closing) * config.reactionTime;
    const approach = Math.min(routeSpeed(ship.controller, gap), gap / tactics.spacingSeconds);
    const press = turn * (1 + 0.5 * config.aggressiveness);
    if (ship.aiState === 'pursue' || !solution) {
      const intercept = leadTime(line, target.velocity, top, tactics.interceptSeconds);
      course
        .copy(line)
        .addScaledVector(target.velocity, intercept || tactics.interceptSeconds)
        .normalize()
        .multiplyScalar(top);
      if (!solution) this.direction.copy(course);
    } else {
      course
        .copy(target.velocity)
        .multiplyScalar(tactics.matchVelocity)
        .addScaledVector(line, MathUtils.clamp(approach, -turn, press) / distance)
        .addScaledVector(this.side, ship.weapon === 3 ? 0 : turn * tactics.orbit)
        .clampLength(0, top);
    }
  }
}

function weapon(ship: CombatShip) {
  switch (ship.weapon) {
    case 1:
      return ship.config.laser;
    case 2:
      return ship.config.missile;
    case 3:
      return ship.config.railgun;
    case 4:
      return ship.config.flak;
  }
}
