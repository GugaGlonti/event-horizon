import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { tangentFrame } from './coordinates';
import { inlandLakes } from './inlandWater';
import { type SceneryCell, sceneryCellDirection } from './sceneryCells';
import { terrainHeight } from './terrain';

export const COASTAL_DEPTH_SIZE = 128;
export const COASTAL_DEPTH_SPAN = 7800;

export function coastalDepthFrame(radius: number, tile: SceneryCell) {
  const center = sceneryCellDirection(radius, tile, 0.5, 0.5, true);
  const tangent = tangentFrame(center);
  const east = new Vector3(1, 0, 0).applyQuaternion(tangent);
  const north = new Vector3(0, 0, -1).applyQuaternion(tangent);
  return { center, east, north };
}

export function containsCoast(
  body: CelestialDefinition,
  tile: SceneryCell,
  span = COASTAL_DEPTH_SPAN,
) {
  if (!body.ocean) return false;
  // The nine-point shortcut misses whole island chains at aerial scale.
  // Admit the wide strip job instead of doing a denser search on the flight thread.
  if (span > COASTAL_DEPTH_SPAN) return true;
  const { center, east, north } = coastalDepthFrame(body.radius, tile);
  if (
    inlandLakes(body).some(
      ({ direction, point }) =>
        direction.distanceTo(center) * body.radius < span * 0.59 + point.lake.radius,
    )
  )
    return true;
  const position = new Vector3();
  const sea = body.ocean.level;
  const factor = (span * 0.43) / body.radius;
  let sand = false;
  let seaFloor = false;
  for (const [x, y] of [
    [0, 0],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [0, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
  ] as const) {
    position
      .copy(center)
      .addScaledVector(east, x * factor)
      .addScaledVector(north, y * factor)
      .normalize();
    const height = terrainHeight(body, position);
    if (height >= sea - 14) sand = true;
    if (height <= sea + 4) seaFloor = true;
    if (sand && seaFloor) return true;
  }
  return false;
}

/** Two linearly filterable bytes store signed depth with one-eighth metre steps. */
export function bakeCoastalDepth(
  body: CelestialDefinition,
  tile: SceneryCell,
  row: number,
  rows: number,
  span = COASTAL_DEPTH_SPAN,
) {
  const { center, east, north } = coastalDepthFrame(body.radius, tile);
  const size = COASTAL_DEPTH_SIZE;
  const pixels = new Uint8Array(size * rows * 2);
  const position = new Vector3();
  const factor = span / body.radius;
  const sea = body.ocean?.level ?? 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < size; x++) {
      position
        .copy(center)
        .addScaledVector(east, ((x + 0.5) / size - 0.5) * factor)
        .addScaledVector(north, ((row + y + 0.5) / size - 0.5) * factor)
        .normalize();
      const depth = sea - terrainHeight(body, position);
      const encoded = Math.max(0, Math.min(65535, Math.round(32768 + depth * 8)));
      const i = (size * y + x) * 2;
      pixels[i] = encoded >> 8;
      pixels[i + 1] = encoded & 255;
    }
  }
  return pixels;
}
