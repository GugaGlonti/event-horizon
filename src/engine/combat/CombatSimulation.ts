import { Quaternion, Vector3 } from '@/engine/math/linear';
import {
  COLLISION_LAYERS,
  collides,
  type SphereBody,
  SphereSolver,
  sweepSphere,
} from '@/engine/physics/spheres';
import type { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { StationSimulation } from '@/engine/stations/StationSimulation';
import { resolveStationContact, traceStation } from '@/engine/stations/stationGeometry';
import { breach, escort, raid } from './capital';
import {
  type AiConfig,
  type CombatEffect,
  type CombatEvent,
  type CombatEventDetail,
  CombatShip,
  type Obstacle,
  type Projectile,
  type RailgunTrace,
  type ShipCommand,
  type ShipConfig,
} from './combatTypes';
import { COMBAT_ENTITY_LIMITS, ENCOUNTER_CONFIG, TARGETING_CONFIG } from './config';
import { impactDamage } from './damage';
import { FleetBattle } from './FleetBattle';
import { ShipAi } from './ShipAi';
import { tailMount } from './tailGun';
import {
  leadTime,
  nearestAhead,
  projectileLead,
  squadmates,
  type TargetingConfig,
  validTarget,
} from './targeting';
import { fittedGun, flakDirection, missileCanLock } from './weapons';

/** Authoritative gameplay state. No renderer, browser, stores, clocks or async work. */
export class CombatSimulation {
  environment: PlanetaryEnvironment | null = null;
  stations: StationSimulation | null = null;
  readonly fleet = new FleetBattle();
  readonly ships = new Map<string, CombatShip>();
  readonly projectiles: Projectile[] = [];
  readonly effects: CombatEffect[] = [];
  readonly events: CombatEvent[] = [];
  readonly tracers: RailgunTrace[] = [];
  readonly obstacles: Obstacle[] = [];
  readonly player: CombatShip;
  pvp = false;
  targetId: string | null = null;
  kills = 0;
  time = 0;
  alpha = 0;
  impact = 0;
  private sequence = 0;
  private eventSequence = 0;
  private readonly solver = new SphereSolver();
  private readonly ai = new ShipAi();
  private readonly bodies: SphereBody[] = [];
  private readonly sphereObstacles: Obstacle[] = [];
  private readonly direction = new Vector3();
  private readonly end = new Vector3();
  private readonly aim = new Vector3();
  private readonly relativeVelocity = new Vector3();
  private readonly point = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly turn = new Quaternion();
  private hitFraction = 1;
  private hitShip: CombatShip | null = null;
  private hitDetected = false;
  readonly aiConfig: AiConfig;
  readonly targeting: TargetingConfig;

  get targetRange() {
    return this.player.config.sensorRange ?? this.targeting.range;
  }

  constructor(
    config: ShipConfig,
    aiConfig: AiConfig,
    controller?: FlightController,
    targeting: TargetingConfig = TARGETING_CONFIG,
  ) {
    this.aiConfig = aiConfig;
    this.targeting = targeting;
    this.player = new CombatShip('player', 'player', config, controller);
    this.ships.set(this.player.id, this.player);
  }

  spawn(
    config: ShipConfig,
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
    stationary = false,
    id = `hostile-${++this.sequence}`,
    protection = 0,
  ) {
    if (
      [...this.ships.values()].filter((s) => s.team === 'hostile').length >=
        ENCOUNTER_CONFIG.maximumEnemies ||
      this.ships.has(id) ||
      this.ships.size >= COMBAT_ENTITY_LIMITS.ships
    )
      return null;
    const ship = new CombatShip(id, 'hostile', config);
    ship.controller.relocate(position, orientation, 0, 'travel');
    ship.sync();
    ship.previous.copy(ship.position);
    ship.previousOrientation.copy(ship.orientation);
    ship.home.copy(ship.position);
    ship.stationary = stationary;
    ship.health.invulnerability = protection;
    this.ships.set(ship.id, ship);
    this.event(ship.id, ship.position, { kind: 'spawned', sourceId: null });
    return ship;
  }

  clearEncounter() {
    this.fleet.reset();
    this.player.wingReady = 0;
    for (const [id, ship] of this.ships) if (ship !== this.player) this.ships.delete(id);
    this.bodies.length = 0;
    this.projectiles.length = 0;
    this.effects.length = 0;
    this.events.length = 0;
    this.tracers.length = 0;
    this.obstacles.length = 0;
    this.sphereObstacles.length = 0;
    this.targetId = null;
    this.impact = 0;
    this.kills = 0;
    this.player.railgunCharge = 0;
    this.player.command.fire = false;
  }

  respawn(protection = 3) {
    this.clearEncounter();
    const player = this.player;
    player.health.hull = player.config.defense.hull;
    player.health.shields = player.config.defense.shields;
    player.health.invulnerability = protection;
    player.cooldown = 0;
    player.tailCooldown = 0;
    player.weapon = 1;
    player.hitFlash = 0;
    player.shieldHit = false;
    player.barrel = 0;
    player.aiState = 'patrol';
    player.aiElapsed = player.aiTime = player.aiReaction = 0;
    player.health.sinceDamage = 0;
    player.sync();
    player.previous.copy(player.position);
    player.previousOrientation.copy(player.orientation);
  }

  cycleTarget() {
    this.targetId = this.nextTargetId();
  }

  private nextTargetId() {
    const nearby = [...this.ships.values()].filter((ship) =>
      validTarget(ship, this.player, this.targetRange),
    );
    const index = nearby.findIndex((ship) => ship.id === this.targetId);
    return nearby[(index + 1) % nearby.length]?.id ?? null;
  }

  private aheadTargetId() {
    this.direction.set(0, 0, -1).applyQuaternion(this.player.orientation);
    return nearestAhead(this.ships.values(), this.player, this.direction, {
      ...this.targeting,
      range: this.targetRange,
    });
  }

  targetAhead() {
    this.targetId = this.aheadTargetId();
  }

  clearTarget() {
    this.targetId = null;
  }

  private event(shipId: string, position: Readonly<Vector3>, detail: CombatEventDetail) {
    if (this.events.length >= COMBAT_ENTITY_LIMITS.events) this.events.shift();
    this.events.push({
      id: ++this.eventSequence,
      time: this.time,
      shipId,
      position: [position.x, position.y, position.z],
      ...detail,
    });
  }

  private effect(
    kind: CombatEffect['kind'],
    position: Readonly<Vector3>,
    team: CombatShip['team'],
  ) {
    if (this.effects.length >= COMBAT_ENTITY_LIMITS.effects) this.effects.shift();
    this.effects.push({
      id: ++this.sequence,
      kind,
      position: new Vector3().copy(position),
      team,
      age: 0,
      lifetime:
        kind === 'explosion'
          ? 2.3
          : kind === 'detonation'
            ? 1.15
            : kind === 'shot' || kind === 'railgun-shot' || kind === 'flak-shot'
              ? 0.07
              : 0.35,
    });
  }

  private weaponHit(ship: CombatShip, damage: number, sourceId: string, point: Readonly<Vector3>) {
    const scale = ship.config.defense.weaponDamageScale ?? 1;
    this.damage(ship, damage * scale, sourceId, point);
  }

  damage(
    ship: CombatShip,
    amount: number,
    sourceId: string | null = null,
    point?: Readonly<Vector3>,
  ) {
    // Slot IDs survive respawn; an old object must never damage or destroy its replacement.
    if (this.ships.get(ship.id) !== ship) return;
    const shield = ship.controller.shieldsEnabled && ship.health.shields > 0;
    const beforeShield = ship.health.shields,
      beforeHull = ship.health.hull;
    if (ship.transferring || !ship.health.damage(amount, ship.controller.shieldsEnabled)) return;
    if (sourceId && raid(ship.id)) {
      const source = this.ships.get(sourceId);
      if (source?.team === 'player') this.fleet.contribute(source);
    }
    this.event(ship.id, ship.position, {
      kind: 'damage',
      sourceId,
      shields: beforeShield - ship.health.shields,
      ...(shield && ship.health.shields === 0 && { shieldCollapsed: true }),
      hull: beforeHull - ship.health.hull,
    });
    if (ship.sections && point) breach(ship, point, beforeHull - ship.health.hull);
    ship.hitFlash = 0.3;
    ship.shieldHit = shield;
    if (ship.health.destroyed) {
      ship.railgunCharge = 0;
      ship.aiState = 'destroyed';
      if (ship.sections)
        for (const z of [-1, -0.5, 0.5, 1]) {
          const blast = new Vector3(z * 12, 0, z * ship.radius)
            .applyQuaternion(ship.orientation)
            .add(ship.position);
          this.effect('explosion', blast, ship.team);
        }
      ship.command.fire = false;
      this.event(ship.id, ship.position, { kind: 'destroyed', sourceId });
    }
    if (ship === this.player) this.impact = Math.min(1, this.impact + amount / 50);
    this.effect(
      ship.health.destroyed ? 'explosion' : shield ? 'shield' : 'impact',
      ship.position,
      ship.team,
    );
    if (ship.health.destroyed && ship.team === 'hostile') {
      this.kills++;
      this.ships.delete(ship.id);
      if (this.targetId === ship.id) this.cycleTarget();
    }
  }

  private collision = (a: SphereBody, b: SphereBody, speed: number) => {
    for (const body of [a, b]) {
      const ship = this.ships.get(body.id);
      if (ship) this.damage(ship, impactDamage(speed, ship.config.mass), body === a ? b.id : a.id);
    }
  };

  turret(ship: CombatShip, point: Vector3, target: CombatShip, damage: number) {
    if (this.projectiles.length >= COMBAT_ENTITY_LIMITS.projectiles) return;
    const speed = 850;
    const velocity = new Vector3()
      .subVectors(target.position, point)
      .addScaledVector(target.velocity, point.distanceTo(target.position) / speed)
      .normalize()
      .multiplyScalar(speed);
    this.battery(ship, point, velocity, damage, speed);
  }

  fireTail(x: number, y: number) {
    const ship = this.player;
    if (
      ship.config.fit?.model !== 'tern' ||
      ship.tailCooldown > 0 ||
      ship.health.destroyed ||
      ship.transferring ||
      !ship.controller.weaponsEnabled ||
      !Number.isFinite(x + y) ||
      Math.abs(x) > tailMount.horizontal ||
      Math.abs(y) > tailMount.vertical ||
      this.projectiles.length >= COMBAT_ENTITY_LIMITS.projectiles
    )
      return false;
    const direction = new Vector3(-x, y, 1).normalize().applyQuaternion(ship.orientation);
    const point = new Vector3(0, tailMount.height, tailMount.z)
      .applyQuaternion(ship.orientation)
      .add(ship.position)
      .addScaledVector(direction, tailMount.length);
    this.battery(
      ship,
      point,
      direction.multiplyScalar(850).add(ship.velocity),
      tailMount.damage,
      850,
    );
    ship.tailCooldown = 0.114;
    return true;
  }

  private battery(
    ship: CombatShip,
    point: Vector3,
    velocity: Vector3,
    damage: number,
    speed: number,
  ) {
    this.projectiles.push({
      kind: 'gun',
      gun: 'battery',
      id: ++this.sequence,
      owner: ship.id,
      team: ship.team,
      position: point.clone(),
      previous: point.clone(),
      velocity,
      damage,
      radius: 1.6,
      life: 2,
      range: 1700,
      speed,
    });
    this.event(ship.id, point, { kind: 'fired', weapon: 1 });
    this.effect('shot', point, ship.team);
  }
  private fire(ship: CombatShip) {
    if (ship.cooldown > 1e-9 || ship.health.destroyed || !ship.controller.weaponsEnabled) return;
    const laser = ship.config.laser;
    if (ship.weapon === 1 && laser.hardpoints.length === 0) return;
    const projectileCount =
      ship.weapon === 4
        ? ship.config.flak.pellets
        : ship.weapon === 1 && laser.firingMode === 'synchronized'
          ? laser.hardpoints.length
          : 1;
    if (
      ship.weapon !== 3 &&
      this.projectiles.length + projectileCount > COMBAT_ENTITY_LIMITS.projectiles
    )
      return;
    if (ship.config.fit) {
      if (ship.heatLimited || ship.ammunitionEmpty) return;
      ship.heat += ship.weaponHeat;
      if (ship.weapon === 2) ship.missiles--;
      if (ship.weapon === 4) ship.flak--;
    }
    this.direction.set(0, 0, -1).applyQuaternion(ship.orientation);
    this.point
      .set(0, ship.weapon === 2 ? -0.4 : 0, -6)
      .applyQuaternion(ship.orientation)
      .add(ship.position);
    const target = ship.targetId
      ? this.ships.get(ship.targetId)
      : ship === this.player && this.targetId
        ? this.ships.get(this.targetId)
        : undefined;
    if (ship.weapon === 3) {
      const railgun = ship.config.railgun;
      ship.cooldown = railgun.interval;
      ship.railgunCharge = 0;
      this.event(ship.id, this.point, { kind: 'fired', weapon: ship.weapon });
      this.end.copy(this.point).addScaledVector(this.direction, railgun.range);
      const hullRay = this.trace(this.point, this.end, ship.id, ship.team, railgun.radius, 0);
      this.end.lerpVectors(this.point, this.end, this.hitFraction);
      if (this.tracers.length >= COMBAT_ENTITY_LIMITS.tracers) this.tracers.shift();
      this.tracers.push({
        id: ++this.sequence,
        owner: ship.id,
        start: this.point.clone(),
        end: this.end.clone(),
        team: ship.team,
        age: 0,
        lifetime: railgun.duration,
      });
      if (this.hitDetected)
        this.event(ship.id, this.end, {
          kind: 'impact',
          armament: 'rail',
          ...(hullRay && { hullRay }),
          sourceId: ship.id,
          targetId: this.hitShip?.id ?? null,
        });
      if (this.hitShip) this.weaponHit(this.hitShip, railgun.damage, ship.id, this.end);
      if (this.hitDetected) this.effect('impact', this.end, ship.team);
      this.effect('railgun-shot', this.point, ship.team);
      return;
    }
    if (ship.weapon === 4) {
      const flak = ship.config.flak;
      ship.cooldown += flak.interval;
      const phase = this.sequence * 2.399963229728653;
      for (let index = 0; index < flak.pellets; index++) {
        flakDirection(index, flak.pellets, flak.spreadAngle, phase, this.direction).applyQuaternion(
          ship.orientation,
        );
        this.projectiles.push({
          id: ++this.sequence,
          owner: ship.id,
          team: ship.team,
          kind: 'flak',
          position: this.point.clone(),
          previous: this.point.clone(),
          velocity: this.direction
            .clone()
            .multiplyScalar(flak.speed)
            .addScaledVector(ship.velocity, flak.velocityInheritance),
          damage: flak.damage,
          radius: flak.radius,
          life: flak.lifetime,
          range: flak.range,
          speed: flak.speed,
        });
      }
      this.effect('flak-shot', this.point, ship.team);
      this.event(ship.id, this.point, { kind: 'fired', weapon: ship.weapon });
      return;
    }
    const config = ship.weapon === 2 ? ship.config.missile : ship.config.laser;
    ship.cooldown += config.interval;
    for (let cannon = 0; cannon < projectileCount; cannon++) {
      this.direction.set(0, 0, -1).applyQuaternion(ship.orientation);
      if (ship.weapon === 1) {
        const hardpoint = laser.hardpoints[ship.barrel % laser.hardpoints.length];
        if (!hardpoint) continue;
        this.point.fromArray(hardpoint).applyQuaternion(ship.orientation).add(ship.position);
        ship.barrel = (ship.barrel + 1) % laser.hardpoints.length;
      }
      if (ship.weapon === 1 && target && !target.health.destroyed && config.aimAssistAngle > 0) {
        this.aim.subVectors(target.position, this.point);
        const time = projectileLead(this.aim, this.relativeVelocity, ship, target, config);
        this.aim.normalize();
        if (time > 0 && this.direction.dot(this.aim) >= Math.cos(config.aimAssistAngle))
          this.direction.copy(this.aim);
      }
      const state = {
        id: ++this.sequence,
        owner: ship.id,
        team: ship.team,
        position: this.point.clone(),
        previous: this.point.clone(),
        velocity: this.direction
          .clone()
          .multiplyScalar(config.speed)
          .addScaledVector(ship.velocity, config.velocityInheritance),
        damage: config.damage,
        radius: config.radius,
        life: config.lifetime,
        range: config.range,
        speed: config.speed,
      };
      if (ship.weapon === 2)
        this.projectiles.push({
          ...state,
          kind: 'missile',
          targetId: missileCanLock(ship, target) ? (target?.id ?? null) : null,
          heading: this.direction.clone(),
          inheritedVelocity: ship.velocity.clone().multiplyScalar(config.velocityInheritance),
          turnRate: ship.config.missile.turnRate,
        });
      else this.projectiles.push({ ...state, kind: 'gun', gun: fittedGun(ship.config.fit) });
      this.effect(ship.weapon === 2 ? 'missile-launch' : 'shot', this.point, ship.team);
      this.event(ship.id, this.point, { kind: 'fired', weapon: ship.weapon });
    }
  }

  /** Shared nearest-hit query. A zero motion fraction traces an instantaneous rail shot. */
  private trace(
    start: Readonly<Vector3>,
    end: Readonly<Vector3>,
    owner: string,
    team: CombatShip['team'],
    radius: number,
    motionFraction: number,
    travel = 0,
  ) {
    this.hitFraction = 1;
    this.hitShip = null;
    this.hitDetected = false;
    const source = this.ships.get(owner);
    for (const ship of this.ships.values()) {
      if (
        ship.id === owner ||
        squadmates(source, ship) ||
        (ship.team === team &&
          !(this.pvp && team === 'player' && !escort(owner) && !escort(ship.id))) ||
        ship.health.destroyed ||
        ship.transferring
      )
        continue;
      if (
        !collides(
          COLLISION_LAYERS.projectile,
          COLLISION_LAYERS.ship | COLLISION_LAYERS.environment,
          ship.layer,
          ship.mask,
        )
      )
        continue;
      const from = motionFraction === 0 ? ship.position : ship.previous;
      const t = sweepSphere(
        start.x - from.x,
        start.y - from.y,
        start.z - from.z,
        end.x - start.x - (ship.position.x - ship.previous.x) * motionFraction,
        end.y - start.y - (ship.position.y - ship.previous.y) * motionFraction,
        end.z - start.z - (ship.position.z - ship.previous.z) * motionFraction,
        ship.config.radius + radius,
      );
      if (t !== null && t <= this.hitFraction) {
        this.hitFraction = t;
        this.hitShip = ship;
        this.hitDetected = true;
      }
    }
    for (const obstacle of this.sphereObstacles) {
      if (
        !collides(
          COLLISION_LAYERS.projectile,
          COLLISION_LAYERS.ship | COLLISION_LAYERS.environment,
          obstacle.layer,
          obstacle.mask,
        )
      )
        continue;
      const from = motionFraction === 0 ? obstacle.position : obstacle.previous;
      const t = sweepSphere(
        start.x - from.x,
        start.y - from.y,
        start.z - from.z,
        end.x - start.x - (obstacle.position.x - obstacle.previous.x) * motionFraction,
        end.y - start.y - (obstacle.position.y - obstacle.previous.y) * motionFraction,
        end.z - start.z - (obstacle.position.z - obstacle.previous.z) * motionFraction,
        obstacle.radius + radius,
      );
      if (t !== null && t <= this.hitFraction) {
        this.hitFraction = t;
        this.hitShip = null;
        this.hitDetected = true;
      }
    }
    const terrainHit = this.environment?.trace(start, end, radius);
    if (terrainHit !== null && terrainHit !== undefined && terrainHit <= this.hitFraction) {
      this.hitFraction = terrainHit;
      this.hitShip = null;
      this.hitDetected = true;
    }
    const stationHit = this.environment && traceStation(this.environment.world, start, end, radius);
    const vesselHit = this.stations?.traffic.trace(start, end, radius, travel);
    if (vesselHit && vesselHit.fraction <= this.hitFraction) {
      this.hitFraction = vesselHit.fraction;
      this.hitShip = null;
      this.hitDetected = true;
    }
    if (stationHit && stationHit.fraction <= this.hitFraction) {
      this.hitFraction = stationHit.fraction;
      this.hitShip = null;
      this.hitDetected = true;
    }
    // Keep the relative sweep that won the collision test. A homing missile or
    // an off-axis hardpoint cannot be reconstructed from the shooter's later pose.
    const target = this.hitShip;
    if (!target) return;
    const from = motionFraction === 0 ? target.position : target.previous;
    const path = this.relativeVelocity
      .subVectors(end, start)
      .addScaledVector(this.aim.subVectors(target.position, from), -motionFraction);
    const inverse = this.rotation.copy(target.orientation).invert();
    const hit = this.aim
      .subVectors(start, from)
      .addScaledVector(path, this.hitFraction)
      .applyQuaternion(inverse);
    path.applyQuaternion(inverse).normalize();
    return [hit.x, hit.y, hit.z, path.x, path.y, path.z] as const;
  }

  private advanceProjectiles(dt: number) {
    for (let index = this.projectiles.length - 1; index >= 0; index--) {
      const shot = this.projectiles[index];
      if (!shot) continue;
      const travel = Math.min(dt, shot.life, shot.range / shot.speed);
      if (shot.kind === 'missile' && shot.targetId) {
        const target = this.ships.get(shot.targetId);
        if (
          !target ||
          target.health.destroyed ||
          squadmates(this.ships.get(shot.owner), target) ||
          (target.team === shot.team && !(this.pvp && shot.team === 'player'))
        )
          shot.targetId = null;
        else {
          this.aim.subVectors(target.position, shot.position);
          this.relativeVelocity.subVectors(target.velocity, shot.inheritedVelocity);
          const time = leadTime(this.aim, this.relativeVelocity, shot.speed, shot.life);
          this.aim.addScaledVector(this.relativeVelocity, time).normalize();
          const angle = Math.acos(Math.max(-1, Math.min(1, shot.heading.dot(this.aim))));
          if (angle > 1e-8) {
            this.rotation.setFromUnitVectors(shot.heading, this.aim);
            this.turn
              .identity()
              .slerp(this.rotation, Math.min(1, (shot.turnRate * travel) / angle));
            shot.heading.applyQuaternion(this.turn).normalize();
          }
          shot.velocity.copy(shot.heading).multiplyScalar(shot.speed).add(shot.inheritedVelocity);
        }
      }
      shot.previous.copy(shot.position);
      this.end.copy(shot.position).addScaledVector(shot.velocity, travel);
      const hullRay = this.trace(
        shot.position,
        this.end,
        shot.owner,
        shot.team,
        shot.radius,
        travel / dt,
        travel,
      );
      shot.position.lerp(this.end, this.hitFraction);
      shot.life -= dt;
      shot.range = Math.max(0, shot.range - shot.speed * travel);
      if (this.hitDetected) {
        this.event(shot.owner, shot.position, {
          kind: 'impact',
          armament: shot.kind === 'gun' ? (shot.gun ?? 'pulse') : shot.kind,
          ...(hullRay && { hullRay }),
          sourceId: shot.owner,
          targetId: this.hitShip?.id ?? null,
          ...(shot.kind === 'missile' && { missile: true }),
        });
        if (this.hitShip) this.weaponHit(this.hitShip, shot.damage, shot.owner, shot.position);
        this.effect(shot.kind === 'missile' ? 'detonation' : 'impact', shot.position, shot.team);
      }
      if (this.hitDetected || shot.life <= 1e-9 || shot.range <= 1e-9)
        this.projectiles.splice(index, 1);
    }
  }

  advanceVisuals(dt: number) {
    this.impact *= Math.exp(-8 * dt);
    for (let index = this.effects.length - 1; index >= 0; index--) {
      const effect = this.effects[index];
      if (effect) {
        effect.age += dt;
        if (effect.age >= effect.lifetime) this.effects.splice(index, 1);
      }
    }
    for (let index = this.tracers.length - 1; index >= 0; index--) {
      const tracer = this.tracers[index];
      if (tracer) {
        tracer.age += dt;
        if (tracer.age >= tracer.lifetime) this.tracers.splice(index, 1);
      }
    }
  }

  step(command: ShipCommand, dt: number, commands?: ReadonlyMap<string, ShipCommand>) {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1) throw new RangeError('Invalid combat tick.');
    if (command.weapon && command.weapon !== this.player.weapon) {
      this.player.railgunCharge = 0;
      this.player.weapon = command.weapon;
    }
    Object.assign(this.player.command.flight, command.flight);
    this.player.command.flight.guidedVelocity = command.flight.guidedVelocity;
    this.player.command.fire = command.fire;
    this.player.command.weapon = this.player.weapon;
    this.time += dt;
    this.advanceVisuals(dt);
    this.bodies.length = 0;
    for (const ship of this.ships.values()) {
      const input =
        commands?.get(ship.id)?.flight ??
        (ship === this.player ? command.flight : ship.command.flight);
      this.stations?.cancelOnInput(ship.id, input);
    }
    this.stations?.step(dt);
    this.fleet.step(this, dt);
    for (const ship of this.ships.values()) {
      ship.sync();
      ship.previous.copy(ship.position);
      ship.previousOrientation.copy(ship.orientation);
      ship.health.step(
        dt,
        ship.controller.shieldsEnabled && ship.controller.surface.phase !== 'landed',
      );
      ship.hitFlash = Math.max(0, ship.hitFlash - dt);
      // Carry the fraction of a tick after reload into a shot fired this tick only.
      if (ship.cooldown > 0) ship.cooldown -= dt;
      if (ship.tailCooldown > 0) ship.tailCooldown -= dt;
      ship.heat = Math.max(0, ship.heat - (ship.config.cooling ?? 0) * dt);
      if (ship.health.destroyed || ship.transferring) continue;
      const controlled = this.fleet.control(this, ship, dt);
      if (!controlled && ship.team === 'hostile' && !commands?.has(ship.id)) {
        let target = this.player;
        let distance = Infinity;
        for (const candidate of this.ships.values()) {
          if (candidate.team !== 'player' || candidate.health.destroyed || candidate.transferring)
            continue;
          const next = candidate.position.distanceToSquared(ship.position);
          if (next < distance) {
            target = candidate;
            distance = next;
          }
        }
        this.ai.step(
          ship,
          distance < Infinity ? target : null,
          this.obstacles,
          this.aiConfig,
          dt,
          this.ships,
        );
      } else if (!controlled && commands) {
        const next = commands.get(ship.id);
        if (next) {
          Object.assign(ship.command.flight, next.flight);
          ship.command.flight.guidedVelocity = next.flight.guidedVelocity;
          ship.command.fire = next.fire;
          if (next.weapon && next.weapon !== ship.weapon) {
            ship.railgunCharge = 0;
            ship.weapon = next.weapon;
          }
        } else ship.command.fire = false;
      }
      const input = commands || ship !== this.player ? ship.command.flight : command.flight;
      ship.controller.environment = ship.stationary ? null : this.environment;
      ship.controller.landingClearance = ![...this.ships.values()].some(
        (other) =>
          other !== ship &&
          !other.health.destroyed &&
          other.position.distanceTo(ship.position) < ship.radius + other.radius + 10,
      );
      ship.controller.step(this.stations?.manualControls(ship, input) ?? input, dt);
      if (ship.controller.flightLocked || !ship.controller.weaponsEnabled) {
        ship.command.fire = false;
        ship.railgunCharge = 0;
      }
      ship.sync();
      if (ship.controller.impactSpeed > 0)
        this.damage(ship, impactDamage(ship.controller.impactSpeed, ship.config.mass));
      ship.integratedVelocity.copy(ship.velocity);
      // Terrain has already swept the full segment. Feed its corrected velocity into the sphere solver.
      if (ship.controller.environment)
        ship.velocity.subVectors(ship.position, ship.previous).divideScalar(dt);
      ship.motionVelocity.copy(ship.velocity);
      ship.position.copy(ship.previous);
      this.bodies.push(ship);
    }
    // Ships and shots share the same solid spheres for this substep. Terrain
    // already has its own sweep, so classify bodies once before tracing shots.
    this.sphereObstacles.length = 0;
    for (const obstacle of this.obstacles) {
      if (
        this.environment?.world.definition.bodies.some(
          (body) => obstacle.id === `body:${body.id}` && body.terrain,
        )
      )
        continue;
      this.sphereObstacles.push(obstacle);
      this.bodies.push(obstacle);
    }
    this.solver.solve(this.bodies, dt, this.collision);
    for (const ship of this.ships.values()) {
      // Preserve the terrain/grounding response while retaining impulses from the sphere solve.
      if (ship.controller.environment)
        ship.velocity.add(ship.integratedVelocity).sub(ship.motionVelocity);
      const stationHit =
        this.environment &&
        !ship.controller.flightLocked &&
        traceStation(this.environment.world, ship.previous, ship.position, ship.radius, dt);
      const vesselHit =
        !ship.controller.flightLocked &&
        this.stations?.traffic.trace(ship.previous, ship.position, ship.radius, dt);
      const hit =
        vesselHit && (!stationHit || vesselHit.fraction < stationHit.fraction)
          ? vesselHit
          : stationHit;
      if (hit) {
        const closing = resolveStationContact(ship.previous, ship.position, ship.velocity, hit);
        if (closing > 0) this.damage(ship, impactDamage(closing, ship.config.mass), hit.stationId);
      }
      if (ship.controller.flightLocked) ship.sync();
      else ship.controller.resolveMotion(ship.position, ship.velocity);
    }
    // Existing projectiles sweep relative to this tick's moving colliders.
    this.advanceProjectiles(dt);
    // New projectiles start at the end of the tick, avoiding a one-tick target motion error.
    for (const ship of this.ships.values()) {
      const firing =
        !ship.transferring &&
        !ship.controller.flightLocked &&
        ship.controller.weaponsEnabled &&
        (commands || ship !== this.player ? ship.command.fire : command.fire);
      if (ship.weapon === 3) {
        if (!firing || ship.health.destroyed || ship.cooldown > 1e-9) ship.railgunCharge = 0;
        else {
          const chargeTime = ship.config.railgun.chargeTime;
          const charging = ship.cooldown === 0 ? dt : Math.max(0, -ship.cooldown);
          ship.railgunCharge = Math.min(chargeTime, ship.railgunCharge + charging);
          if (ship.railgunCharge + 1e-9 >= chargeTime) this.fire(ship);
        }
      } else {
        ship.railgunCharge = 0;
        if (firing) this.fire(ship);
      }
      if (ship.cooldown < 1e-9) ship.cooldown = 0;
    }
    if (
      this.targetId &&
      (!this.ships.has(this.targetId) ||
        (this.ships.get(this.targetId)?.position.distanceTo(this.player.position) ?? Infinity) >
          this.targetRange)
    )
      this.targetId = null;
  }

  /** Interpolated logical pose for rendering. */
  present(ship: CombatShip, position: Vector3, orientation: Quaternion) {
    position.lerpVectors(ship.previous, ship.position, this.alpha);
    this.rotation.slerpQuaternions(ship.previousOrientation, ship.orientation, this.alpha);
    orientation.copy(this.rotation);
  }

  /** JSON data only. This is a transport boundary, not a networking or reconciliation layer. */
  snapshot() {
    return {
      version: 2 as const,
      time: this.time,
      sequence: this.sequence,
      eventSequence: this.eventSequence,
      kills: this.kills,
      targetId: this.targetId,
      aiConfig: { ...this.aiConfig },
      targeting: { ...this.targeting },
      ships: [...this.ships.values()].map((ship) => ({
        id: ship.id,
        team: ship.team,
        config: structuredClone(ship.config),
        flight: ship.controller.snapshot(),
        previous: ship.previous.toArray(),
        previousOrientation: ship.previousOrientation.toArray(),
        home: ship.home.toArray(),
        stationary: ship.stationary,
        health: {
          shields: ship.health.shields,
          hull: ship.health.hull,
          sinceDamage: ship.health.sinceDamage,
          invulnerability: ship.health.invulnerability,
        },
        weapon: ship.weapon,
        cooldown: ship.cooldown,
        railgunCharge: ship.railgunCharge,
        barrel: ship.barrel,
        hitFlash: ship.hitFlash,
        shieldHit: ship.shieldHit,
        aiState: ship.aiState,
        aiElapsed: ship.aiElapsed,
        aiTime: ship.aiTime,
        aiReaction: ship.aiReaction,
        aiPhase: ship.aiPhase,
        command: {
          ...ship.command,
          flight: {
            ...ship.command.flight,
            ...(ship.command.flight.guidedVelocity && {
              guidedVelocity: { ...ship.command.flight.guidedVelocity },
            }),
          },
        },
      })),
      projectiles: this.projectiles.map((shot) => ({
        ...shot,
        position: shot.position.toArray(),
        previous: shot.previous.toArray(),
        velocity: shot.velocity.toArray(),
        ...(shot.kind === 'missile'
          ? { heading: shot.heading.toArray(), inheritedVelocity: shot.inheritedVelocity.toArray() }
          : {}),
      })),
      obstacles: this.obstacles.map((obstacle) => ({
        ...obstacle,
        position: obstacle.position.toArray(),
        previous: obstacle.previous.toArray(),
        velocity: obstacle.velocity.toArray(),
      })),
      effects: this.effects.map((effect) => ({ ...effect, position: effect.position.toArray() })),
      tracers: this.tracers.map((trace) => ({
        ...trace,
        start: trace.start.toArray(),
        end: trace.end.toArray(),
      })),
      events: this.events.map((event) => ({
        ...event,
        position: [...event.position],
        ...(event.kind === 'impact' && event.hullRay && { hullRay: [...event.hullRay] }),
      })),
    };
  }
}
