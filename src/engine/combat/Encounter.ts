import type { Position3 } from '@/engine/world/worldTypes';
import { ENCOUNTER_CONFIG } from './config';

export interface PatrolZone {
  readonly id: string;
  readonly name: string;
  readonly position: Position3;
  readonly count: number;
}

export type EncounterPlan =
  | { readonly kind: 'zones'; readonly zones: readonly PatrolZone[] }
  | { readonly kind: 'practice' }
  | { readonly kind: 'waves'; readonly sizes: readonly number[] };

export interface EncounterConfig {
  readonly enemies: number;
  readonly maximumEnemies: number;
  readonly arrivalDelay: number;
  readonly respawnDelay: number;
  readonly retryDelay: number;
}

export interface EncounterSlot {
  readonly home?: Position3;
  readonly id: string;
  readonly index: number;
  alive: boolean;
  spawned: boolean;
  remaining: number;
}

/** Pure simulation-time patrol scheduling. The world adapter supplies collision-safe spawns. */
export class Encounter {
  mode: 'dormant' | 'waiting' | 'patrol' | 'practice' | 'complete' = 'dormant';
  readonly slots: EncounterSlot[] = [];
  private systemId = '';
  private generation = 0;
  private arrivalRemaining = 0;
  private waves: readonly number[] = [];
  private waveIndex = 0;

  get wave() {
    return this.waves.length ? this.waveIndex + 1 : 0;
  }

  readonly config: EncounterConfig;
  constructor(config: EncounterConfig) {
    this.config = config;
  }

  reset(systemId: string, mode: 'dormant' | 'waiting' = 'dormant') {
    this.clear();
    this.systemId = systemId;
    this.mode = mode;
    if (mode === 'waiting') this.arrivalRemaining = this.config.arrivalDelay;
  }

  clear() {
    this.slots.length = 0;
    this.arrivalRemaining = 0;
    this.mode = 'dormant';
    this.waves = [];
    this.waveIndex = 0;
  }

  schedule(plan: EncounterPlan) {
    if (plan.kind === 'practice') return this.begin(true);
    this.clear();
    if (plan.kind === 'waves') {
      this.waves = plan.sizes;
      this.populate(false, this.waves[0] ?? 1);
      return;
    }
    const homes: Position3[] = [];
    for (const zone of plan.zones) {
      const [x, y, z] = zone.position;
      for (let i = 0; i < zone.count && homes.length < this.config.maximumEnemies; i++) {
        const angle = (2 * Math.PI * i) / zone.count;
        const radius = ENCOUNTER_CONFIG.patrolRadius;
        homes.push([x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, z]);
      }
    }
    this.populate(false, homes.length, homes);
  }

  begin(practice: boolean, count = this.config.enemies) {
    this.clear();
    this.populate(practice, count);
  }

  private populate(practice: boolean, count: number, homes?: Position3[]) {
    this.slots.length = 0;
    this.mode = practice ? 'practice' : 'patrol';
    this.generation++;
    const total = practice
      ? 1
      : Math.max(
          1,
          Math.min(
            this.config.maximumEnemies,
            Number.isFinite(count) ? Math.floor(count) : this.config.enemies,
          ),
        );
    for (let index = 0; index < total; index++)
      this.slots.push({
        id: `${this.systemId}:${practice ? 'practice' : 'patrol'}-${this.generation}:${index + 1}`,
        index,
        ...(homes?.[index] && { home: homes[index] }),
        alive: false,
        spawned: false,
        remaining: 0,
      });
  }

  advance(
    dt: number,
    ships: ReadonlyMap<string, unknown>,
    spawn: (slot: Readonly<EncounterSlot>) => boolean,
  ) {
    if (this.mode === 'waiting') {
      this.arrivalRemaining -= dt;
      if (this.arrivalRemaining > 1e-9) return;
      this.begin(false);
    }
    if (this.mode !== 'patrol' && this.mode !== 'practice') return;
    for (const slot of this.slots) {
      if (slot.alive && !ships.has(slot.id)) {
        slot.alive = false;
        slot.remaining = this.config.respawnDelay;
        if (this.mode === 'practice') {
          this.mode = 'complete';
          continue;
        }
        continue;
      }
      if (slot.alive || (this.wave && slot.spawned)) continue;
      slot.remaining = Math.max(0, slot.remaining - dt);
      if (slot.remaining > 1e-9) continue;
      if (spawn(slot)) {
        slot.alive = slot.spawned = true;
      } else slot.remaining = this.config.retryDelay;
    }
    // A blocked spawn is still pending. Only destroyed slots count toward a cleared wave.
    if (this.wave && this.slots.every((slot) => slot.spawned && !slot.alive)) {
      const next = this.waves[this.waveIndex + 1];
      if (next === undefined) this.mode = 'complete';
      else {
        this.waveIndex++;
        this.populate(false, next);
        for (const slot of this.slots) slot.remaining = this.config.arrivalDelay;
      }
    }
  }

  get nextRespawn() {
    let next: number | null = null;
    if (this.mode === 'patrol')
      for (const slot of this.slots)
        if (!slot.alive && !(this.wave && slot.spawned))
          next = Math.min(next ?? Infinity, slot.remaining);
    return next;
  }

  snapshot() {
    return {
      mode: this.mode,
      systemId: this.systemId,
      generation: this.generation,
      arrivalRemaining: this.arrivalRemaining,
      config: { ...this.config },
      waves: [...this.waves],
      wave: this.wave,
      slots: this.slots.map((slot) => ({ ...slot, ...(slot.home && { home: [...slot.home] }) })),
    };
  }
}
