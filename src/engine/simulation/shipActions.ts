import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { StationService } from '@/engine/stations/stationTypes';
export type GameplayAction =
  | { kind: 'takeoff' }
  | {
      kind: 'request-pad';
      manual?: true | undefined;
      stationId: string;
      portId?: string | undefined;
    }
  | { kind: 'approach-control'; stationId: string; portId: string; manual: boolean }
  | { kind: 'final-descent' }
  | { kind: 'cancel-landing' }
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
      if (stations?.leases.has(id)) return stations.takeoff(id);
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
    case 'request-pad':
      return stations
        ? stations.request(id, action.stationId, action.portId, action.manual)
        : 'Pad unavailable.';
    case 'approach-control':
      return stations ? stations.transferControl(id, action) : 'Pad unavailable.';
    case 'final-descent':
      return stations ? stations.assist(id) : 'Pad unavailable.';
    case 'cancel-landing':
      return stations?.cancel(id) ? null : 'Take off to release this pad.';
    case 'service':
      return stations ? stations.service(id, action.service) : 'Pad unavailable.';
  }
}
