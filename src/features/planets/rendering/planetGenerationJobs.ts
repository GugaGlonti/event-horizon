import type { CityLayout } from '@/engine/planetary/cityLayout';
import type { cityPaving } from '@/engine/planetary/cityPaving';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import type { CanopyTile, SceneryInstance } from '@/engine/planetary/scenery';
import type { SceneryCell, SceneryTile } from '@/engine/planetary/sceneryCells';
import type { PatchMesh, TerrainPatch } from '@/engine/planetary/terrainLod';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { RegionalLayer } from './regionalSurface';
import type { StreetDetail } from './streetDetail';
export type PlanetJob =
  | { kind: 'street'; plan: UrbanPlan; landmark: boolean }
  | { kind: 'terrain'; body: CelestialDefinition; patch: TerrainPatch }
  | {
      kind: 'surface';
      body: CelestialDefinition;
      face: number;
      resolution: number;
      row: number;
      rows: number;
    }
  | { kind: 'scenery'; body: CelestialDefinition; tile: SceneryTile }
  | {
      kind: RegionalLayer;
      span: number;
      body: CelestialDefinition;
      tile: SceneryCell;
      row: number;
      rows: number;
    }
  | { kind: 'roads'; body: CelestialDefinition }
  | { kind: 'city'; city: SettlementDefinition; body?: CelestialDefinition };
export type CityRenderLayout = Pick<CityLayout, 'buildings' | 'blocks' | 'roads'> & {
  rows: Float32Array;
  paving: ReturnType<typeof cityPaving>;
};
export type PlanetResult =
  | { kind: 'street'; detail: StreetDetail }
  | { kind: 'terrain'; data: PatchMesh }
  | { kind: 'surface'; pixels: Uint8Array }
  | { kind: RegionalLayer; pixels: Uint8Array }
  | { kind: 'scenery'; instances: SceneryInstance[]; canopy?: CanopyTile }
  | { kind: 'roads'; vertices: Float32Array; triangles: Uint16Array }
  | { kind: 'city'; layout: CityRenderLayout };
export interface PlanetWorkerRequest {
  id: number;
  revision: number;
  job: PlanetJob;
}
export interface PlanetWorkerResponse {
  id: number;
  revision: number;
  ms: number;
  result: PlanetResult;
}
