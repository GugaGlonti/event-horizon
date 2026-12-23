import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { StationService } from '@/engine/stations/stationTypes';
export type GameplayAction =
  | { kind: 'takeoff' }
  | { kind: 'dock'; stationId: string; portId?: string | undefined }
  | { kind: 'capture' }
  | { kind: 'cancel-docking' }
  | { kind: 'undock' }
  | { kind: 'service'; service: StationService };
/** The same intention validation is used by offline composition and the room authority. */
export function performGameplayAction(
  simulation: CombatSimulation,
  id: string,
  action: GameplayAction,
): string | null {
  const ship = simulation.ships.get(id),
    stations = simulation.stations;
  if (!ship || ship.health.destroyed || ship.transferring) return 'Ship is unavailable.';
  switch (action.kind) {
    case 'takeoff':
      if (
        [...simulation.ships.values()].some(
          (other) =>
            other !== ship &&
            !other.health.destroyed &&
            other.position.distanceTo(ship.position) < 35,
        )
      )
        return 'Takeoff clearance obstructed.';
      return ship.controller.requestTakeoff() ? null : 'Takeoff requires a landed ship.';
    case 'dock':
      return stations
        ? stations.request(id, action.stationId, action.portId)
        : 'Docking unavailable.';
    case 'capture':
      return stations ? stations.assist(id) : 'Docking unavailable.';
    case 'cancel-docking':
      return stations?.cancel(id) ? null : 'Undock to release this berth.';
    case 'undock':
      return stations ? stations.undock(id) : 'Docking unavailable.';
    case 'service':
      return stations ? stations.service(id, action.service) : 'Docking unavailable.';
  }
}
