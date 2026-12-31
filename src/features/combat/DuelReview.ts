import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { ShipConfig } from '@/engine/combat/combatTypes';
import { WeaponSight } from '@/engine/combat/targeting';
import { missileCanLock } from '@/engine/combat/weapons';

function label(ship: ShipConfig) {
  return ship.fit?.cargo ? `${ship.name} +${ship.fit.cargo} t` : ship.name;
}

/** Read-only fixed-step observer for a single Arena duel. */
export class DuelReview {
  private readonly sight = new WeaponSight();
  private cursor = 0;
  private tracking = false;
  private lostAt: number | null = null;
  private readonly totals;

  constructor(pilot: ShipConfig, opponent: ShipConfig) {
    this.totals = {
      pilot: label(pilot),
      opponent: label(opponent),
      elapsed: 0,
      onTarget: 0,
      recovery: null as number | null,
      dealt: 0,
      taken: 0,
      outcome: 'Flying',
    };
  }

  sample(sim: CombatSimulation, dt: number) {
    const stats = this.totals;
    if (stats.outcome !== 'Flying') return;
    stats.elapsed += dt;
    const { player, events, targetId } = sim;
    // The event buffer rolls over. Only consume new, attributed losses once.
    for (let i = events.length - 1; i >= 0; i--) {
      const event = events[i];
      if (!event || event.id <= this.cursor) break;
      if (event.kind !== 'damage') continue;
      if (event.shipId === player.id) stats.taken += event.shields + event.hull;
      else if (event.sourceId === player.id) stats.dealt += event.shields + event.hull;
    }
    this.cursor = events.at(-1)?.id ?? this.cursor;
    if (player.health.destroyed || sim.ships.size === 1) {
      stats.outcome = player.health.destroyed ? 'Destroyed' : 'Cleared';
      return;
    }
    const target = targetId && sim.ships.get(targetId);
    if (!target || !player.controller.weaponsEnabled) {
      this.tracking = false;
      this.lostAt = null;
      return;
    }
    const aligned =
      player.weapon === 2 ? missileCanLock(player, target) : this.sight.aligned(player, target);
    if (aligned) {
      if (this.lostAt !== null) stats.recovery = stats.elapsed - this.lostAt;
      this.tracking = true;
      stats.onTarget += dt;
      this.lostAt = null;
    } else if (this.tracking) this.lostAt ??= stats.elapsed;
  }

  snapshot() {
    return { ...this.totals };
  }
}
