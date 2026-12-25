import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { tangentFrame } from './coordinates';
import { cubeDirection, cubeFaceIndex, cubeFaceUV } from './terrainLod';

export const SCENERY_CELL_METRES = 256;
export const SCENERY_REGION_FACTOR = 4;
export const SCENERY_CELL_LIMIT = 32;
export const SCENERY_REGION_LIMIT = 18;
export const SCENERY_LOCAL_LIMIT = SCENERY_CELL_LIMIT - SCENERY_REGION_LIMIT;

export interface SceneryCell {
  face: number;
  x: number;
  y: number;
}
export interface SceneryTile extends SceneryCell {
  lod: 'local' | 'regional';
}

export const sceneryCellKey = (cell: SceneryCell) => `${cell.face}/${cell.x}/${cell.y}`;
export const sceneryTileKey = (tile: SceneryTile) => `${tile.lod}/${sceneryCellKey(tile)}`;
// Subdivide each original eight-cell block into four worker jobs without moving any local slot.
const regionsPerFace = (radius: number) =>
  2 * Math.max(1, Math.ceil((2 * radius) / (SCENERY_CELL_METRES * 8)));

export function sceneryCellDirection(
  radius: number,
  cell: SceneryCell,
  x: number,
  y: number,
  regional = false,
) {
  const count = regionsPerFace(radius) * (regional ? 1 : SCENERY_REGION_FACTOR);
  return cubeDirection(cell.face, 2 * ((cell.x + x) / count) - 1, 2 * ((cell.y + y) / count) - 1);
}

export function sceneryCellAt(radius: number, direction: Readonly<Vector3>, regional = false) {
  const face = cubeFaceIndex(direction);
  const { u, v } = cubeFaceUV(face, direction);
  const count = regionsPerFace(radius) * (regional ? 1 : SCENERY_REGION_FACTOR);
  const index = (value: number) =>
    Math.min(count - 1, Math.max(0, Math.floor(((value + 1) * count) / 2)));
  return { face, x: index(u), y: index(v) };
}

function nearbyCells(radius: number, direction: Vector3, regional: boolean, limit: number) {
  // Project a denser sampling grid than the ownership grid. Rank the actual cells,
  // rather than the tangent-grid samples that happened to discover them.
  const frame = tangentFrame(direction);
  const step = SCENERY_CELL_METRES * (regional ? SCENERY_REGION_FACTOR : 1) * 0.58;
  const east = new Vector3(step, 0, 0).applyQuaternion(frame);
  const south = new Vector3(0, 0, step).applyQuaternion(frame);
  const origin = direction.clone().multiplyScalar(radius);
  const point = new Vector3();
  const cells = new Map<string, SceneryCell>();
  for (let y = -4; y <= 4; y++) {
    for (let x = -4; x <= 4; x++) {
      point.copy(origin).addScaledVector(east, x).addScaledVector(south, y);
      const cell = sceneryCellAt(radius, point, regional);
      cells.set(sceneryCellKey(cell), cell);
    }
  }
  return [...cells.values()]
    .map((cell) => ({
      cell,
      distance: sceneryCellDirection(radius, cell, 0.5, 0.5, regional).distanceToSquared(direction),
    }))
    .sort(
      (a, b) =>
        a.distance - b.distance ||
        a.cell.face - b.cell.face ||
        a.cell.x - b.cell.x ||
        a.cell.y - b.cell.y,
    )
    .slice(0, limit)
    .map(({ cell }) => cell);
}

export function selectSceneryCells(body: CelestialDefinition, local: Readonly<Vector3>) {
  return nearbyCells(body.radius, new Vector3().copy(local).normalize(), false, SCENERY_CELL_LIMIT);
}

export function selectSceneryTiles(
  body: CelestialDefinition,
  eye: Readonly<Vector3>,
  velocity: Readonly<Vector3>,
  look: Readonly<Vector3>,
  altitude: number,
  latencyMs = 0,
) {
  const up = new Vector3().copy(eye).normalize();
  const tangent = (vector: Readonly<Vector3>) =>
    new Vector3().copy(vector).addScaledVector(up, -up.dot(vector));
  const motion = tangent(velocity);
  const aim = tangent(look).multiplyScalar(Math.min(1420, 510 + altitude * 0.58));
  const latency = Math.min(0.55, latencyMs / 1000);
  const predictedAltitude = altitude + Math.min(0, up.dot(velocity)) * (0.78 + latency);
  const toward = (offset: Vector3) =>
    up.clone().multiplyScalar(body.radius).add(offset).normalize();
  const orderedTiles = (
    lod: SceneryTile['lod'],
    eyeCount: number,
    limit: number,
    leadMetres: number,
  ) => {
    const lead = motion.clone().multiplyScalar((lod === 'regional' ? 1.1 : 0.76) + latency);
    lead.add(aim.clone().multiplyScalar(lod === 'regional' ? 1 : 0.18));
    if (lead.lengthSq() > leadMetres ** 2) lead.normalize().multiplyScalar(leadMetres);
    const regional = lod === 'regional';
    const current = nearbyCells(body.radius, up, regional, eyeCount);
    const nearCorridor = nearbyCells(
      body.radius,
      toward(lead.clone().multiplyScalar(0.31)),
      regional,
      3,
    );
    const farCorridor = nearbyCells(
      body.radius,
      toward(lead.clone().multiplyScalar(0.66)),
      regional,
      3,
    );
    const ahead = nearbyCells(body.radius, toward(lead), regional, limit);
    const cells = new Map(current.map((cell) => [sceneryCellKey(cell), cell]));
    for (const cell of [...nearCorridor, ...farCorridor, ...ahead]) {
      if (cells.size === limit) break;
      cells.set(sceneryCellKey(cell), cell);
    }
    return [...cells.values()].map((cell) => ({ ...cell, lod }));
  };
  return [
    ...orderedTiles('regional', 9, SCENERY_REGION_LIMIT, 2650),
    ...(altitude < 1575 || predictedAltitude < 1260
      ? orderedTiles('local', 6, SCENERY_LOCAL_LIMIT, 2550)
      : []),
  ];
}
