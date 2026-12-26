import type { CityState } from '@/engine/planetary/cityState';
import type { Position3, Rotation4 } from '@/engine/world/worldTypes';
export const STATION_SERVICES = ['repair', 'shields', 'fuel'] as const;
export type StationService = (typeof STATION_SERVICES)[number];
export interface StationBox {
  readonly buildingId?: string;
  readonly center: Position3;
  readonly size: Position3;
  readonly role: 'hull' | 'hangar' | 'arm';
  readonly orientation?: Rotation4;
}
export interface DockingPortDefinition {
  readonly id: string;
  readonly name: string;
  readonly kind: 'external' | 'hangar' | 'surface';
  /** Maximum fitted hull width, height and length in metres. */
  readonly clearance?: Position3;
  readonly position: Position3;
  readonly orientation: Rotation4;
  readonly approach: Position3;
}
export interface StationDefinition {
  /** Immutable city revision used to build this surface facility's collision set. */
  readonly cityState?: CityState;
  readonly id: string;
  readonly name: string;
  readonly type: 'orbital' | 'industrial' | 'research' | 'trading' | 'surface';
  readonly parentId?: string;
  readonly position: Position3;
  readonly orientation: Rotation4;
  /** Body-local anchor; follows axial rotation and shares the normal docking authority. */
  readonly surfaceAnchor?: {
    readonly latitude: number;
    readonly longitude: number;
    readonly elevation: number;
  };
  readonly orbit?: {
    readonly radius: number;
    readonly period: number;
    readonly phase: number;
    readonly inclination: number;
  };
  readonly ports: readonly DockingPortDefinition[];
  readonly boxes: readonly StationBox[];
  readonly services: readonly StationService[];
}
/** A settlement and its spaceport are distinct navigation contacts for the same facility. */
export function stationForTarget(
  stations: readonly StationDefinition[] | undefined,
  targetId: string | null,
) {
  if (!targetId) return undefined;
  return stations?.find(
    (station) =>
      station.id === targetId || (station.surfaceAnchor && station.id === `${targetId}-spaceport`),
  );
}

export type DockingPhase =
  | 'undocked'
  | 'requested'
  | 'approaching'
  | 'aligning'
  | 'docking'
  | 'docked'
  | 'undocking';
export interface DockingState {
  phase: DockingPhase;
  stationId: string | null;
  portId: string | null;
  timer: number;
  /** Berth-local offset of the free end of the capture or release path. */
  start: Position3 | null;
  orientation: Rotation4 | null;
}
export const createDockingState = (): DockingState => ({
  phase: 'undocked',
  stationId: null,
  portId: null,
  timer: 0,
  start: null,
  orientation: null,
});
