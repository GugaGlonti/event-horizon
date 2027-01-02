import type { CityState } from '@/engine/planetary/cityState';
import type { LandingPhase } from '@/engine/planetary/planetTypes';
import type { Position3, Rotation4 } from '@/engine/world/worldTypes';
export const STATION_SERVICES = ['repair', 'shields', 'fuel'] as const;
export type StationService = (typeof STATION_SERVICES)[number];
export interface StationBox {
  /** Optional structural group for inspecting station flight bounds. */
  readonly section?: string;
  readonly access?: boolean;
  readonly urbanId?: string;
  readonly buildingId?: string;
  readonly center: Position3;
  readonly size: Position3;
  readonly role: 'hull' | 'hangar' | 'arm';
  readonly orientation?: Rotation4;
}
export interface LandingSpot {
  readonly id: string;
  readonly name: string;
  /** Maximum fitted hull width, height and length in metres. */
  readonly clearance: Position3;
  readonly position: Position3;
  readonly orientation: Rotation4;
  readonly approach: Position3;
  /** Optional takeoff route marker in the station frame. */
  readonly departure?: Position3;
}
export function validLandingClearance(value: unknown): value is Position3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((length) => Number.isFinite(length) && length > 0)
  );
}

/** Optional station architecture. Walkway origins are fixed in the station frame.
 * Adding, removing or reordering flight spots never builds or moves a walkway. */
export interface StationWalkways {
  readonly design:
    | 'orbital'
    | 'eclipse'
    | 'foundry'
    | 'helios'
    | 'haven'
    | 'rime'
    | 'city'
    | 'training'
    | 'exchange';
  readonly entrances: readonly Pick<LandingSpot, 'id' | 'position' | 'orientation'>[];
}

export function stationWalkways(
  design: StationWalkways['design'],
  frames: StationWalkways['entrances'],
): StationWalkways {
  return {
    design,
    entrances: frames.map(({ id, position, orientation }) => ({
      id,
      position: [...position],
      orientation: [...orientation],
    })),
  };
}

/** Visual options only. None of these pieces participates in touchdown or walking. */
export interface LandingGuide {
  readonly portId: string;
  readonly marks?: boolean;
  readonly approach?: boolean;
  readonly signal?: boolean;
  readonly number?: number;
}
export interface StationDefinition {
  readonly walkways?: StationWalkways;
  readonly guidance?: readonly LandingGuide[];
  /** Immutable city revision used to build this surface facility's collision set. */
  readonly cityState?: CityState;
  readonly id: string;
  readonly name: string;
  readonly type: 'orbital' | 'industrial' | 'research' | 'trading' | 'surface';
  readonly parentId?: string;
  readonly position: Position3;
  readonly orientation: Rotation4;
  /** Body-local anchor; follows axial rotation and shares the shared pad authority. */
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
  readonly ports: readonly LandingSpot[];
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

export type PadApproach = 'requested' | 'approaching' | 'aligning' | 'final';

/** Only the approach and the cleared corridor belong to the lease.
 * Once in contact, the controller owns the entire landing lifecycle. */
export interface PadLease {
  stationId: string;
  portId: string;
  /** A hand-flown clearance never gives the station control of the ship. */
  manual?: true;
  /** Remaining intercept turns, relative to the moving pad. */
  turns?: Position3[];
  approach: PadApproach | null;
  elapsed: number;
  /** Remaining descent or approved departure offset in pad coordinates. */
  offset: Position3 | null;
}

/** An escape has no reservation and grants no right to land or use services. */
export interface MissedApproach {
  stationId: string;
  portId: string;
  manual: boolean;
  exit: Position3 | null;
  elapsed: number;
}

export type PadStatus = 'none' | PadApproach | Exclude<LandingPhase, 'flying'>;
