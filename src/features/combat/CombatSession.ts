import { Quaternion, Vector3 } from 'three';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { carrier, destroyer } from '@/engine/combat/capital';
import { combatGuidance } from '@/engine/combat/combatGuidance';
import type { ShipConfig, WeaponSlot } from '@/engine/combat/combatTypes';
import { Encounter, type EncounterPlan, type EncounterSlot } from '@/engine/combat/Encounter';
import { encounterSpace } from '@/engine/combat/encounterSpace';
import { addSystemObstacles } from '@/engine/combat/systemObstacles';
import { missileCanLock } from '@/engine/combat/weapons';
import { EQUIPMENT, FLAK_CAPACITY, MISSILE_CAPACITY, SLOT_IDS } from '@/engine/fleet/definitions';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { COMBAT_ARENA_ID, type RealmMetadata } from '@/engine/realms/realmDirectory';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import { AmbientTraffic } from '@/engine/stations/AmbientTraffic';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { type CombatReadout, useCombatStore } from '@/stores/combatStore';
import { CombatAudio } from './CombatAudio';
import {
  AI_CONFIG,
  ENCOUNTER_CONFIG,
  ENEMY_SHIP,
  PLAYER_SHIP,
  PRACTICE_TARGET,
  TARGETING_CONFIG,
} from './config';
import { DuelReview } from './DuelReview';

/** Adapts world definitions and low-frequency UI to the pure gameplay simulation. */
export class CombatSession {
  readonly simulation: CombatSimulation;
  readonly audio = new CombatAudio();
  private world: SystemRuntime | null = null;
  readonly encounter = new Encounter(ENCOUNTER_CONFIG);
  private readonly forward = new Vector3(0, 0, -1);
  private readonly point = new Vector3();
  private readonly arrival = new Vector3();
  private readonly direction = new Vector3();
  private readonly orientation = new Quaternion();
  readonly combatEnabled: boolean;
  readonly manualEncounters: boolean;
  readonly plan: EncounterPlan | undefined;
  private readonly opponent: ShipConfig;
  private review: DuelReview | undefined;
  private readonly command: {
    flight: FlightInput;
    fire: boolean;
    weapon: WeaponSlot;
  };
  targetNames: ReadonlyMap<string, string> | null = null;
  status = 'Range ready';

  constructor(
    controller: FlightController,
    input: FlightInput,
    realm?: RealmMetadata,
    player = PLAYER_SHIP,
    plan?: EncounterPlan,
    opponent = ENEMY_SHIP,
  ) {
    this.combatEnabled = realm?.combat ?? true;
    const arena = import.meta.env.DEV && realm?.id === COMBAT_ARENA_ID;
    this.plan = arena ? plan : undefined;
    this.opponent = arena ? opponent : ENEMY_SHIP;
    this.manualEncounters = arena && !plan;
    this.simulation = new CombatSimulation(player, AI_CONFIG, controller, TARGETING_CONFIG);
    this.command = { flight: input, fire: false, weapon: 1 };
  }

  private traffic: AmbientTraffic | null = null;
  setWorld(world: SystemRuntime, resetOperations = true) {
    this.world = world;
    this.simulation.environment = new PlanetaryEnvironment(world);
    if (resetOperations || !this.simulation.stations) {
      this.traffic?.clear();
      this.simulation.stations = new StationSimulation(world, this.simulation.ships);
      this.traffic = new AmbientTraffic(world, this.simulation);
    }
    this.simulation.player.controller.environment = this.simulation.environment;
    this.simulation.clearEncounter();
    this.encounter.reset(world.definition.id);
    this.review =
      this.plan?.kind === 'waves' && this.plan.sizes.length === 1 && this.plan.sizes[0] === 1
        ? new DuelReview(this.simulation.player.config, this.opponent)
        : undefined;
    addSystemObstacles(world, this.simulation.obstacles);
    this.simulation.player.sync();
    this.status = this.combatEnabled ? 'Sector clear' : 'Range ready';
    if (this.plan) {
      this.arrival.fromArray(world.arrival().position);
      this.encounter.schedule(this.plan);
      this.encounter.advance(0, this.simulation.ships, this.spawnSlot);
      if (this.plan.kind !== 'zones') this.simulation.targetAhead();
    }
    this.publish();
  }

  depart() {
    this.encounter.clear();
    this.traffic?.clear();
    this.simulation.clearEncounter();
    this.audio.stop();
    this.review = undefined;
    this.status = 'Encounter left behind';
    this.publish();
  }

  get requestedWeapon() {
    return this.command.weapon;
  }

  selectWeapon(slot: WeaponSlot) {
    if (this.simulation.player.health.destroyed) return;
    if (this.simulation.player.weapon !== slot) this.simulation.player.railgunCharge = 0;
    this.command.weapon = slot;
    this.simulation.player.weapon = slot;
    this.publish();
  }

  cancelWeaponCharge() {
    if (this.simulation.player.railgunCharge === 0) return;
    this.simulation.player.railgunCharge = 0;
    this.publish();
  }

  reset(world: SystemRuntime) {
    this.command.weapon = 1;
    this.simulation.respawn(ENCOUNTER_CONFIG.spawnProtection);
    if (this.plan || this.manualEncounters) {
      this.simulation.player.heat = 0;
      this.simulation.player.missiles = MISSILE_CAPACITY;
      this.simulation.player.flak = FLAK_CAPACITY;
    }
    this.setWorld(world);
  }

  private safe(point: Readonly<Vector3>, radius: number) {
    return (
      this.simulation.obstacles.every(
        (obstacle) => point.distanceTo(obstacle.position) > obstacle.radius + radius + 100,
      ) &&
      [...this.simulation.ships.values()].every(
        (ship) => point.distanceTo(ship.position) > ship.config.radius + radius + 60,
      )
    );
  }

  private findSpawn(slot: Readonly<EncounterSlot>, practice: boolean) {
    const player = this.simulation.player;
    if (!encounterSpace(this.simulation, player)) return false;
    const index = slot.index;
    const hull = practice ? PRACTICE_TARGET : this.opponent;
    if (slot.home) {
      // Keep the original patrol assignment. Retry occupied positions on the scheduler.
      this.point.fromArray(slot.home);
      return (
        this.point.distanceTo(player.position) >= ENCOUNTER_CONFIG.spawnDistance &&
        this.safe(this.point, hull.radius)
      );
    }
    for (let attempt = 0; attempt < 48; attempt++) {
      const angle = index * 2.399 + attempt * 0.7;
      const radius =
        practice && attempt === 0 ? 0 : ENCOUNTER_CONFIG.spawnRadius + index * 35 + attempt * 12;
      this.point
        .set(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius,
          -(practice
            ? 260
            : ENCOUNTER_CONFIG.spawnDistance + (index % 3) * ENCOUNTER_CONFIG.spawnSpacing),
        )
        .applyQuaternion(player.orientation)
        .add(player.position);
      if (this.safe(this.point, hull.radius)) return true;
    }
    return false;
  }

  private spawnSlot = (slot: Readonly<EncounterSlot>) => {
    const practice = this.encounter.mode === 'practice';
    if (!this.findSpawn(slot, practice)) return false;
    this.direction.subVectors(this.simulation.player.position, this.point).normalize();
    this.orientation.setFromUnitVectors(this.forward, this.direction);
    return (
      this.simulation.spawn(
        practice ? PRACTICE_TARGET : this.opponent,
        this.point,
        this.orientation,
        practice,
        slot.id,
        practice ? 0 : ENCOUNTER_CONFIG.spawnProtection,
      ) !== null
    );
  };

  startEncounter(practice = false, count: number = ENCOUNTER_CONFIG.enemies) {
    if (
      !this.manualEncounters ||
      !this.world ||
      this.simulation.player.health.destroyed ||
      [...this.simulation.ships.values()].some((ship) => {
        if (ship.id === carrier)
          return ship.position.distanceTo(this.simulation.player.position) < 800;
        return ship.id !== 'player' && !ship.id.startsWith('wing-');
      })
    )
      return false;
    if (!encounterSpace(this.simulation, this.simulation.player)) return false;
    this.setWorld(this.world, false);
    this.encounter.begin(practice, count);
    this.encounter.advance(0, this.simulation.ships, this.spawnSlot);
    this.seedAsteroids();
    this.simulation.targetAhead();
    this.publish();
    return this.simulation.ships.size > 1;
  }

  private seedAsteroids() {
    if (this.world?.definition.fixedAsteroids?.length) return;
    const player = this.simulation.player;
    for (let index = 0; index < ENCOUNTER_CONFIG.asteroids; index++) {
      this.point
        .set(
          (index % 2 ? 1 : -1) * (240 + index * 45),
          Math.sin(index * 2.4) * 150,
          -260 - index * 130,
        )
        .applyQuaternion(player.orientation)
        .add(player.position);
      const radius = 16 + (index % 3) * 7;
      if (this.safe(this.point, radius))
        this.simulation.obstacles.push({
          id: `asteroid:${index}`,
          kind: 'asteroid',
          inverseMass: 0,
          layer: 2,
          mask: 5,
          radius,
          position: this.point.clone(),
          previous: this.point.clone(),
          velocity: new Vector3(),
        });
    }
  }

  private updateStatus(hostiles: number) {
    if (this.simulation.ships.has(destroyer)) this.status = 'Defend Daybreak / destroy Halberd';
    else if (this.encounter.mode === 'complete')
      this.status =
        this.plan?.kind === 'waves' && this.plan.sizes.length > 1
          ? 'All waves cleared'
          : 'Sector clear';
    else if (this.encounter.mode === 'practice') this.status = 'Practice target / Space to fire';
    else if (this.encounter.mode === 'patrol') {
      const next = this.encounter.nextRespawn;
      if (this.plan?.kind === 'waves') {
        const wave = this.encounter.wave;
        this.status =
          this.plan.sizes.length === 1
            ? this.plan.sizes[0] === 1
              ? 'Duel'
              : 'Dogfight'
            : `Wave ${wave}/${this.plan.sizes.length}${next === null ? '' : ` in ${Math.ceil(next)}s`}`;
        return;
      }
      if (this.plan?.kind === 'zones') {
        const atStart =
          this.simulation.player.position.distanceTo(this.arrival) <=
          ENCOUNTER_CONFIG.safeStartRadius;
        this.status = atStart
          ? 'Safe start · fly toward a patrol'
          : next !== null
            ? `Reinforcements in ${Math.ceil(next)}s`
            : hostiles
              ? 'Patrol in sensor range'
              : 'Approach a patrol marker';
      } else {
        this.status =
          next !== null
            ? `${hostiles} contacts / Reinforcements in ${Math.ceil(next)}s`
            : `Patrol engaged / ${hostiles} contacts`;
      }
    }
  }

  step(input: FlightInput, fire: boolean, dt: number) {
    const world = this.world;
    if (!world) return;
    for (const obstacle of this.simulation.obstacles) {
      obstacle.previous.copy(obstacle.position);
      if (obstacle.kind === 'celestial') {
        const center = world.positions.get(obstacle.id.slice(5));
        if (center) obstacle.velocity.subVectors(center, obstacle.previous).divideScalar(dt);
      }
    }
    this.command.flight = input;
    this.command.fire = this.combatEnabled && fire;
    this.traffic?.update(
      dt,
      this.simulation.player.health.destroyed ? [] : [this.simulation.player.position],
    );
    this.simulation.step(this.command, dt);
    this.review?.sample(this.simulation, dt);
    // Conservative collision iteration limits must not change analytical world trajectories.
    for (const obstacle of this.simulation.obstacles) {
      if (obstacle.kind !== 'celestial') continue;
      const center = world.positions.get(obstacle.id.slice(5));
      if (center) obstacle.position.copy(center);
    }
    if (!this.simulation.player.health.destroyed)
      this.encounter.advance(dt, this.simulation.ships, this.spawnSlot);
  }

  dispose() {
    this.traffic?.clear();
    this.simulation.clearEncounter();
    this.audio.dispose();
    this.world = null;
    this.encounter.clear();
  }

  // Sample the same sensor volume as targeting, in ship space at HUD cadence.
  private radar(): CombatReadout['radar'] {
    const { player, ships, targetRange: range } = this.simulation;
    const contacts: CombatReadout['radar']['contacts'][number][] = [];
    if (range > 0 && ships.size > 1) {
      const { x, y, z, w } = player.orientation;
      this.orientation.set(x, y, z, w).invert();
      for (const ship of ships.values()) {
        if (ship === player || ship.health.destroyed || ship.transferring) continue;
        this.point.subVectors(ship.position, player.position);
        if (this.point.lengthSq() > range * range) continue;
        this.point.applyQuaternion(this.orientation).divideScalar(range);
        contacts.push({
          id: ship.id,
          hostile: ship.team === 'hostile',
          right: this.point.x,
          aft: this.point.z,
          elevation: this.point.y,
        });
      }
    }
    return { range, contacts };
  }

  publish() {
    const simulation = this.simulation,
      player = simulation.player;
    const target = simulation.targetId ? simulation.ships.get(simulation.targetId) : null;
    const gun = player.config.fit?.equipment[SLOT_IDS.indexOf('weapon')];
    const radar = this.radar();
    const hostiles =
      this.plan?.kind === 'zones'
        ? radar.contacts.filter((track) => track.hostile).length
        : [...simulation.ships.values()].filter((s) => s.team === 'hostile').length;
    this.updateStatus(hostiles);
    useCombatStore.setState({
      readout: {
        radar,
        ...(this.review && { review: this.review.snapshot() }),
        weapon: player.weapon,
        ...(player.config.fit
          ? {
              systems: {
                heat: player.heat,
                missiles: player.missiles,
                flak: player.flak,
                power: player.config.fit.power,
                heatLimited: player.heatLimited,
                ammunitionEmpty: player.ammunitionEmpty,
                primary: gun ? EQUIPMENT[gun].name : 'Gun',
                condition: Math.min(...player.config.fit.condition),
              },
            }
          : {}),
        shieldsEnabled: player.controller.shieldsEnabled,
        weaponsEnabled: player.controller.weaponsEnabled,
        weaponCooldown: player.cooldown,
        damage: player.hitFlash / 0.3,
        reinforcements: this.encounter.nextRespawn,
        weaponCharge: player.railgunCharge / player.config.railgun.chargeTime,
        missileLocked:
          player.controller.weaponsEnabled && missileCanLock(player, target ?? undefined),
        shields: player.health.shields / player.config.defense.shields,
        hull: player.health.hull / player.config.defense.hull,
        dead: player.health.destroyed,
        invulnerable: player.health.invulnerability > 0,
        hostiles,
        kills: simulation.kills,
        status: this.status,
        target: target
          ? {
              id: target.id,
              name: target.sections
                ? target.config.name
                : (this.targetNames?.get(target.id) ??
                  `${target.config.name} ${target.id.split(':').at(-1)}`),
              ...combatGuidance(player, target),
              shields: target.controller.shieldsEnabled
                ? target.health.shields / Math.max(1, target.config.defense.shields)
                : 0,
              hull: target.health.hull / target.config.defense.hull,
              state:
                target.team === 'player' ? 'pvp' : target.stationary ? 'practice' : target.aiState,
            }
          : null,
      },
    });
  }
}
