import type { Position3, Rotation4 } from '@/engine/world/worldTypes';

export interface GravityDefinition {
  /** Acceleration at reference radius, m/s². Smoothly fades at influenceRadius. */
  readonly surfaceAcceleration: number;
  readonly influenceRadius: number;
}
export interface TerrainDefinition {
  readonly seed: number;
  readonly relief: number;
  /** Background relief where an authored mountain region needs additional headroom. */
  readonly baseRelief?: number;
  readonly frequency: number;
  readonly octaves: number;
  readonly patchResolution: number;
  readonly maxLevel: number;
}
export interface LandingZoneDefinition {
  readonly id: string;
  readonly name: string;
  /** Radians in the body's rotating frame. +X is longitude zero, +Z is east. */
  readonly latitude: number;
  readonly longitude: number;
  readonly radius: number;
  readonly elevation: number;
}
export interface SurfacePointDefinition {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly landform?:
    | 'canyon'
    | 'mountain'
    | 'caldera'
    | 'crater'
    | 'archipelago'
    | 'fracture'
    | 'glacier';
  /** A closed inland basin with an independent liquid datum. Distances are in metres. */
  readonly lake?: {
    readonly level: number;
    readonly radius: number;
    readonly depth: number;
    /** Ratio of the short axis to the long axis. One is circular before shore shaping. */
    readonly aspect?: number;
    /** Clockwise from local north. */
    readonly bearing?: number;
    readonly outlet?: {
      /** Clockwise from local north. Width is the full channel width. */
      readonly heading: number;
      readonly width: number;
      readonly run: number;
      readonly drop: number;
    };
  };
  readonly latitude: number;
  readonly longitude: number;
}
export interface SurfaceRiverDefinition {
  readonly id: string;
  readonly nodes: readonly {
    readonly latitude: number;
    readonly longitude: number;
    readonly level: number;
    readonly width: number;
  }[];
}
export type LandingPhase = 'flying' | 'landing' | 'landed' | 'taking-off';
export interface SurfaceState {
  phase: LandingPhase;
  bodyId: string | null;
  timer: number;
  /** Attached direction in the body frame, transported as doubles. */
  anchor: Position3 | null;
  orientation: Rotation4 | null;
}
export const createSurfaceState = (): SurfaceState => ({
  phase: 'flying',
  bodyId: null,
  timer: 0,
  anchor: null,
  orientation: null,
});
