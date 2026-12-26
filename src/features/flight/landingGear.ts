import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';

// Leave time for the 1.1 s leg animation on a manual descent. The gap prevents
// repeated cycling while skimming uneven ground or hovering near the threshold.
const LOWER_AT = 40;
const RAISE_AT = 60;

/** Presentation only. The same logical positions drive local and observed ships. */
export class LandingGear {
  private readonly lowered = new WeakSet<CombatShip>();
  private readonly sample = new SurfaceSample();

  down(ship: CombatShip) {
    return this.lowered.has(ship);
  }

  update(simulation: CombatSimulation, planet: PlanetaryReadout) {
    for (const ship of simulation.ships.values()) {
      let clearance = Infinity;
      if (ship === simulation.player) {
        if (planet.landingAvailable) clearance = planet.clearance;
      } else {
        // Only nearby fitted hulls have visible animated mechanisms.
        if (
          !ship.config.fit ||
          ship.position.distanceToSquared(simulation.player.position) > 2000 ** 2
        )
          continue;
        const surface = simulation.environment?.sample(ship.position, this.sample);
        if (surface?.body?.landable)
          clearance = surface.altitude - ship.controller.landingClearanceMetres;
      }
      const berth = simulation.stations?.states.get(ship.id)?.phase;
      if (
        ship.controller.surface.phase !== 'flying' ||
        berth === 'docking' ||
        berth === 'docked' ||
        clearance <= LOWER_AT
      )
        this.lowered.add(ship);
      else if (clearance >= RAISE_AT) this.lowered.delete(ship);
    }
  }
}
