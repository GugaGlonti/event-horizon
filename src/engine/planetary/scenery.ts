import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition, Position3 } from '@/engine/world/worldTypes';
import type { TransportRoute } from './cities';
import { surfaceDirection, tangentFrame } from './coordinates';
import { environmentArt } from './environmentArt';
import { seededRandom } from './seededRandom';
import { describeSurface } from './surfaceDescription';
import { range, surfaceNoise } from './surfaceNoise';
import { terrainHeight, terrainNormal } from './terrain';
import { cubeDirection } from './terrainLod';

export const SCENERY_CELL_METRES = 256;
export const SCENERY_CELL_LIMIT = 32;
export const SCENERY_INSTANCE_LIMIT = 4096;
export type SceneryKind =
  | 'broadleaf'
  | 'conifer'
  | 'shrub'
  | 'rock'
  | 'tuft'
  | 'deadwood'
  | 'flowers'
  | 'fungi'
  | 'succulent'
  | 'crystal';
export interface SceneryCell {
  face: number;
  x: number;
  y: number;
}
export interface SceneryInstance {
  kind: SceneryKind;
  position: Position3;
  normal: Position3;
  height: number;
  width: number;
  heading: number;
  tint: number;
  warmth: number;
}
export const sceneryCellKey = (cell: SceneryCell) => `${cell.face}/${cell.x}/${cell.y}`;
function cellAt(body: CelestialDefinition, direction: Readonly<Vector3>): SceneryCell {
  const { x, y, z } = direction,
    ax = Math.abs(x),
    ay = Math.abs(y),
    az = Math.abs(z);
  let face: number, u: number, v: number;
  if (ax >= ay && ax >= az) {
    face = x >= 0 ? 0 : 1;
    u = x >= 0 ? -z / ax : z / ax;
    v = y / ax;
  } else if (ay >= az) {
    face = y >= 0 ? 2 : 3;
    u = x / ay;
    v = y >= 0 ? -z / ay : z / ay;
  } else {
    face = z >= 0 ? 4 : 5;
    u = z >= 0 ? x / az : -x / az;
    v = y / az;
  }
  return {
    face,
    x: Math.floor(((u + 1) * body.radius) / SCENERY_CELL_METRES),
    y: Math.floor(((v + 1) * body.radius) / SCENERY_CELL_METRES),
  };
}
export function selectSceneryCells(body: CelestialDefinition, local: Readonly<Vector3>) {
  const up = new Vector3().copy(local).normalize(),
    frame = tangentFrame(up);
  const east = new Vector3(1, 0, 0).applyQuaternion(frame),
    south = new Vector3(0, 0, 1).applyQuaternion(frame);
  const cells = new Map<string, { cell: SceneryCell; distance: number }>();
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++) {
      const point = up
        .clone()
        .multiplyScalar(body.radius)
        .addScaledVector(east, x * 220)
        .addScaledVector(south, y * 220)
        .normalize();
      const cell = cellAt(body, point),
        key = sceneryCellKey(cell);
      const old = cells.get(key),
        distance = x * x + y * y;
      if (!old || old.distance > distance) cells.set(key, { cell, distance });
    }
  return [...cells.values()]
    .sort((a, b) => a.distance - b.distance)
    .slice(0, SCENERY_CELL_LIMIT)
    .map((c) => c.cell);
}
export function sceneryExcluded(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  routes: readonly TransportRoute[],
) {
  for (const city of body.settlements ?? []) {
    const up = surfaceDirection(city.latitude, city.longitude);
    const offset = new Vector3().subVectors(direction, up).multiplyScalar(body.radius);
    if (offset.lengthSq() < (city.radius * 1.35) ** 2) return true;
    const frame = tangentFrame(up).invert();
    offset.applyQuaternion(frame);
    if (
      Math.abs(offset.x) < 300 &&
      offset.z > city.radius * 0.3 &&
      offset.z < city.radius * 0.64 + 850
    )
      return true;
  }
  for (const zone of body.landingZones ?? [])
    if (
      surfaceDirection(zone.latitude, zone.longitude).distanceToSquared(direction) *
        body.radius ** 2 <
      (zone.radius * 2) ** 2
    )
      return true;
  const point = new Vector3().copy(direction).multiplyScalar(body.radius);
  for (const route of routes)
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1],
        b = route.points[i];
      if (!a || !b) continue;
      const av = new Vector3().fromArray(a).normalize().multiplyScalar(body.radius),
        bv = new Vector3().fromArray(b).normalize().multiplyScalar(body.radius);
      const ab = bv.sub(av),
        t = Math.max(0, Math.min(1, point.clone().sub(av).dot(ab) / Math.max(1, ab.lengthSq())));
      if (av.addScaledVector(ab, t).distanceToSquared(point) < 35 ** 2) return true;
    }
  return false;
}
export function buildSceneryCell(
  body: CelestialDefinition,
  cell: SceneryCell,
  routes: readonly TransportRoute[] = [],
): SceneryInstance[] {
  const random = seededRandom(
    (body.terrain?.seed ?? 1) ^
      Math.imul(cell.face + 1, 73856093) ^
      Math.imul(cell.x, 19349663) ^
      Math.imul(cell.y, 83492791),
  );
  const result: SceneryInstance[] = [];
  const art = environmentArt(body);
  const localScale = body.radius / 145;
  const seed = body.terrain?.seed ?? 1;
  for (let i = 0; i < SCENERY_INSTANCE_LIMIT / SCENERY_CELL_LIMIT; i++) {
    const u = ((cell.x + random()) * SCENERY_CELL_METRES) / body.radius - 1,
      v = ((cell.y + random()) * SCENERY_CELL_METRES) / body.radius - 1;
    if (Math.abs(u) > 1 || Math.abs(v) > 1) continue;
    const direction = cubeDirection(cell.face, u, v),
      height = terrainHeight(body, direction);
    if (height <= (body.ocean?.level ?? -Infinity) + 4 || sceneryExcluded(body, direction, routes))
      continue;
    const normal = terrainNormal(body, direction);
    const slope = 1 - normal.dot(direction);
    if (slope > 0.29) continue;
    const sample = describeSurface(body, direction, height, slope);
    const grove = surfaceNoise(
      direction.x * localScale,
      direction.y * localScale,
      direction.z * localScale,
      seed + 311,
    );
    const meadow = surfaceNoise(
      direction.x * localScale * 2.4,
      direction.y * localScale * 2.4,
      direction.z * localScale * 2.4,
      seed + 871,
    );
    const clearing = range(0.2, 0.61, grove);
    const forest = sample.forest * clearing * (1 - range(0.075, 0.16, slope));
    const chance = random();
    const fertile = sample.cover[0] > 0.33;
    let kind: SceneryKind;
    if (i % 5 === 4 && fertile && slope < 0.12) {
      kind = forest > 0.19 && meadow > 0.7 ? 'fungi' : meadow > 0.48 ? 'flowers' : 'tuft';
    } else if (chance < forest * (art === 'bloom' ? 3.2 : 2.76))
      kind =
        art !== 'bloom' && (sample.temperature < 277 || random() < 0.3) ? 'conifer' : 'broadleaf';
    else if (forest > 0.24 && chance > 0.96) kind = 'deadwood';
    else if (forest > 0.12 && art !== 'glacier' && meadow > 0.6 && chance > 0.84) kind = 'fungi';
    else if (
      (art === 'glacier' || art === 'ember' || art === 'regolith') &&
      meadow > 0.66 &&
      chance > 0.8
    )
      kind = 'crystal';
    else if (art === 'mesa' && slope < 0.09 && grove > 0.43 && chance > 0.87) kind = 'succulent';
    else if (chance > 0.88 - sample.cover[1] * 0.23 && grove > 0.3) kind = 'rock';
    else if (fertile && chance < 0.32) kind = 'shrub';
    else if (fertile && meadow > 0.53 && (forest < 0.22 || art === 'bloom') && chance < 0.64)
      kind = 'flowers';
    else if (fertile && chance < 0.74) kind = 'tuft';
    else continue;
    const size = random();
    const [width, stature] = (
      {
        broadleaf:
          art === 'bloom' ? [10 + size * 13, 9 + size * 18] : [8 + size * 12, 8 + size * 14],
        conifer: [4 + size * 5, 11 + size * 17],
        rock: [0.55 + size ** 2 * 8, 0.32 + size ** 2 * 5],
        shrub: [1.1 + size * 2.6, 0.4 + size * 2],
        tuft: [2.4 + size * 3.1, 0.35 + size * 0.82],
        deadwood: [3 + size * 6, 0.9 + size * 2.3],
        flowers: [3.8 + size * 3.7, 0.62 + size * 1.1],
        fungi: [1.4 + size * 2.8, 0.9 + size * 2.5],
        succulent: [1.6 + size * 3.2, 1.7 + size * 4.3],
        crystal: [1.8 + size * 5.1, 1.5 + size * 5.7],
      } as const
    )[kind];
    result.push({
      kind,
      position: direction
        .multiplyScalar(body.radius + height - Math.min(0.38, stature * 0.14))
        .toArray(),
      normal: normal.toArray(),
      height: stature,
      width,
      heading: random() * Math.PI * 2,
      tint: 0.86 + random() * 0.28,
      warmth: sample.moisture * 0.6 + random() * 0.38,
    });
  }
  return result;
}
