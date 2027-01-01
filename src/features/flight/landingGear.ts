import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { CombatShip } from '@/engine/combat/combatTypes';
import { SURFACE_FLIGHT_CONFIG } from '@/engine/planetary/config';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { portPose } from '@/engine/stations/stationGeometry';

// Leave time for the 1.1 s leg animation on a manual descent. The gap prevents
// repeated cycling while skimming uneven ground or hovering near the threshold.
const LOWER_AT = SURFACE_FLIGHT_CONFIG.landingAssistClearance;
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
          clearance = surface.altitude - ship.controller.terrainClearance(surface.normal);
      }
      const stations = simulation.stations;
      const lease = stations?.leases.get(ship.id);
      if (stations && lease?.approach === 'aligning') {
        const station = stations.facility(lease.stationId);
        const port = station?.ports.find((item) => item.id === lease.portId);
        if (station && port) {
          const pose = portPose(stations.world, station, port);
          clearance = Math.min(clearance, ship.position.distanceTo(pose.position));
        }
      }
      if (
        ship.controller.surface.phase !== 'flying' ||
        lease?.approach === 'final' ||
        clearance <= LOWER_AT
      )
        this.lowered.add(ship);
      else if (clearance >= RAISE_AT) this.lowered.delete(ship);
    }
  }
}
