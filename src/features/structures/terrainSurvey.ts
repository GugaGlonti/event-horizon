import {
  type BufferGeometry,
  Group,
  LineSegments,
  type Material,
  Mesh,
  type Object3D,
  Points,
} from 'three';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { defaultGrowth, type GrowthOptions } from '@/engine/planetary/urbanGrowth';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { formationProfiles } from './formationProfiles';
import { sampleTerrain } from './terrainSurveyField';
import { overlays } from './terrainSurveyOverlay';
import { ink, relief, shoreline } from './terrainSurveySurface';

export const terrainModes = [
  'natural',
  'engineered',
  'changes',
  'foundations',
  'infrastructure',
  'water',
  'vegetation',
  'complete',
] as const;
export type TerrainMode = (typeof terrainModes)[number];
const height = [
  { label: 'Low ground', color: ink.low },
  { label: 'High ground', color: ink.high },
  { label: 'Water', color: ink.water },
];
const routes = { label: 'Streets and paths', color: ink.street };
const trees = { label: 'Tree crowns', color: ink.crown };
const footings = { label: 'Foundation plates', color: ink.slab };
export const terrainLegend: Record<TerrainMode, readonly { label: string; color: string }[]> = {
  natural: height,
  engineered: height,
  changes: [
    { label: 'Cut', color: ink.cut },
    { label: 'Fill', color: ink.fill },
    { label: 'Within 10 cm', color: ink.unchanged },
  ],
  foundations: [footings, { label: 'Lot surfaces', color: '#ffcd81' }],
  infrastructure: [routes, { label: 'Bridges and transit', color: ink.transit }],
  water: [
    { label: 'Surface water', color: ink.water },
    { label: 'Shoreline', color: ink.shore },
  ],
  vegetation: [{ label: 'Parks and gardens', color: ink.park }, trees],
  complete: [
    { label: 'Buildings', color: ink.roof },
    footings,
    routes,
    trees,
    { label: 'Water', color: ink.water },
  ],
};

function view(name: TerrainMode, ...parts: Object3D[]) {
  const group = new Group();
  group.name = name;
  for (const part of parts) group.add(part.clone());
  return group;
}

// Geometry and materials are shared across the detached comparison groups.
// Keep the survey independent of the camera and release each resource once.
function resources(layers: Record<TerrainMode, Group>) {
  const geometries = new Set<BufferGeometry>(),
    materials = new Set<Material>();
  for (const layer of Object.values(layers))
    layer.traverse((object) => {
      if (object instanceof Mesh || object instanceof LineSegments || object instanceof Points) {
        geometries.add(object.geometry);
        if (Array.isArray(object.material)) for (const m of object.material) materials.add(m);
        else materials.add(object.material);
      }
    });
  return () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    geometries.clear();
    materials.clear();
  };
}

export function buildTerrainSurvey(
  body: CelestialDefinition,
  source: SettlementDefinition,
  growth: GrowthOptions = source.growth ?? defaultGrowth,
) {
  const city = { ...source, growth: { ...growth } };
  const settlements = body.settlements?.map((s) => (s.id === city.id ? city : s)) ?? [];
  if (!settlements.includes(city)) settlements.push(city);
  const preview = { ...body, settlements };
  const grid = sampleTerrain(preview, city);
  const plan = overlays(city, grid.radius, preview);
  const water = shoreline(grid, grid.engineered),
    base = relief(grid, 'base');
  const land = grid.quay === undefined ? base : relief(grid, 'dry');
  const layers = {
    natural: view('natural', relief(grid, 'natural'), shoreline(grid, grid.natural)),
    engineered: view('engineered', relief(grid, 'engineered'), water),
    changes: view('changes', relief(grid, 'changes')),
    foundations: view('foundations', land, plan.foundations),
    infrastructure: view('infrastructure', land, plan.infrastructure, plan.links),
    water: view('water', base, water),
    vegetation: view('vegetation', land, plan.vegetation, plan.trees),
    complete: view(
      'complete',
      base,
      water,
      plan.foundations,
      plan.infrastructure,
      plan.vegetation,
      plan.buildings,
    ),
  };
  return {
    layers,
    radius: grid.radius,
    naturalY: (grid.natural.low + grid.natural.high) * 0.5,
    targetY: (grid.engineered.low + grid.engineered.high) * 0.5,
    profiles: formationProfiles(preview, city),
    metrics: { ...grid.earthwork, ...plan.metrics },
    dispose: resources(layers),
  };
}
export type TerrainSurvey = ReturnType<typeof buildTerrainSurvey>;
export type TerrainMetrics = TerrainSurvey['metrics'];
