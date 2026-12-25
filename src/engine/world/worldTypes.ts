import type { EnvironmentArt } from '@/engine/planetary/environmentArt';
import type {
  Civilization,
  ClimateDefinition,
  PlanetArchetype,
  RestrictedZoneDefinition,
  SettlementDefinition,
} from '@/engine/planetary/environmentTypes';
import type {
  GravityDefinition,
  LandingZoneDefinition,
  SurfacePointDefinition,
  SurfaceRiverDefinition,
  TerrainDefinition,
} from '@/engine/planetary/planetTypes';
import type { StationDefinition } from '@/engine/stations/stationTypes';

/** Serializable world data. Distances are gameplay metres; time is simulation seconds. */
export type Position3 = readonly [number, number, number];
export type Rotation4 = readonly [number, number, number, number];
export type BodyKind = 'star' | 'rocky' | 'gas-giant' | 'moon';
export type SurfacePattern = 'ocean' | 'desert' | 'ice' | 'volcanic' | 'bands' | 'cratered';

export interface CelestialDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly kind: BodyKind;
  readonly radius: number;
  readonly archetype?: PlanetArchetype;
  readonly artProfile?: EnvironmentArt;
  readonly civilization?: Civilization;
  readonly climate?: ClimateDefinition;
  /** Omit for the archetype default; null explicitly disables the ocean. */
  readonly ocean?: { readonly level: number; readonly color: string } | null;
  readonly settlements?: readonly SettlementDefinition[];
  readonly restrictedZones?: readonly RestrictedZoneDefinition[];
  readonly hazards?: readonly string[];
  readonly gravity?: GravityDefinition;
  readonly terrain?: TerrainDefinition;
  readonly landable?: boolean;
  readonly landingZones?: readonly LandingZoneDefinition[];
  readonly pointsOfInterest?: readonly SurfacePointDefinition[];
  readonly rivers?: readonly SurfaceRiverDefinition[];
  readonly parentId?: string;
  readonly position?: Position3;
  readonly orbit?: {
    readonly radius: number;
    readonly period: number;
    readonly phase: number;
    readonly inclination: number;
  };
  readonly rotation: { readonly tilt: number; readonly speed: number };
  readonly surface: {
    readonly pattern: SurfacePattern;
    readonly palette: readonly [string, string, string];
    readonly seed: number;
    readonly brightness: number;
  };
  readonly atmosphere?: {
    readonly color: string;
    readonly strength: number;
    readonly scale: number;
    readonly height?: number;
    readonly scaleHeight?: number;
    readonly density?: number;
    /** Optional visual optical-depth coefficients. Flight density uses the fields above. */
    readonly scattering?: {
      readonly rayleigh: number;
      readonly aerosol: number;
      readonly aerosolColor: string;
    };
    /** Bounded optical mist over lowland or lake terrain, in body-relative metres. */
    readonly valleyMist?: readonly {
      readonly latitude: number;
      readonly longitude: number;
      readonly elevation: number;
      readonly radius: number;
      readonly width: number;
      readonly thickness: number;
      readonly bearing: number;
      readonly strength: number;
    }[];
  };
  /** Ring radii are multiples of body radius. Tilt is relative to the body's equator. */
  readonly rings?: {
    readonly inner: number;
    readonly outer: number;
    readonly color: string;
    readonly tilt: number;
  };
}

export interface SpawnDefinition {
  readonly id: string;
  /** Omit for a world-space arrival in an empty range. */
  readonly bodyId?: string;
  readonly offset: Position3;
  readonly orientation: Rotation4;
}

export interface StarSystemDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly civilization?: Civilization;
  readonly kind?: 'range';
  readonly chartPosition: readonly [number, number];
  /** Light years on shared galactic axes: +Y up, -Z chart north; never local metres. */
  readonly galacticPosition: Position3;
  readonly environment: {
    readonly background: string;
    readonly nebula: string;
    readonly accent: string;
    readonly ambient: number;
    readonly seed: number;
  };
  readonly bodies: readonly CelestialDefinition[];
  readonly stations?: readonly StationDefinition[];
  readonly spawns: readonly SpawnDefinition[];
  readonly arrivalId: string;
  readonly defaultTargetId: string | null;
  readonly referenceMarkers?: readonly {
    readonly label: string;
    readonly position: Position3;
  }[];
  readonly fixedAsteroids?: readonly {
    readonly position: Position3;
    readonly radius: number;
  }[];
}
