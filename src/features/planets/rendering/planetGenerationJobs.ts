import type { CityLayout } from '@/engine/planetary/cityLayout';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import type { SceneryInstance } from '@/engine/planetary/scenery';
import type { SceneryTile } from '@/engine/planetary/sceneryCells';
import type { PatchMesh, TerrainPatch } from '@/engine/planetary/terrainLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
export type PlanetJob =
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
  | { kind: 'roads'; body: CelestialDefinition }
  | { kind: 'city'; city: SettlementDefinition };
export type CityRenderLayout = Pick<CityLayout, 'buildings' | 'blocks' | 'roads'>;
export type PlanetResult =
  | { kind: 'terrain'; data: PatchMesh }
  | { kind: 'surface'; pixels: Uint8Array }
  | { kind: 'scenery'; instances: SceneryInstance[] }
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
