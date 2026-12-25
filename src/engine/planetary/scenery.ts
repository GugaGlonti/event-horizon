import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition, Position3 } from '@/engine/world/worldTypes';
import type { TransportRoute } from './cities';
import { surfaceDirection, tangentFrame } from './coordinates';
import { environmentArt } from './environmentArt';
import { waterLevel } from './inlandWater';
import {
  SCENERY_REGION_FACTOR,
  type SceneryCell,
  type SceneryTile,
  sceneryCellDirection,
  sceneryCellKey,
} from './sceneryCells';
import { seededRandom } from './seededRandom';
import { describeSurface } from './surfaceDescription';
import { range, surfaceNoise } from './surfaceNoise';
import { terrainHeight, terrainNormal } from './terrain';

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

export interface SceneryInstance {
  id: string;
  kind: SceneryKind;
  position: Position3;
  normal: Position3;
  height: number;
  width: number;
  heading: number;
  tint: number;
  warmth: number;
  detailRank: number;
  regional: boolean;
}

const GRID = 11;
const regionalKinds = new Set<SceneryKind>([
  'broadleaf',
  'conifer',
  'rock',
  'succulent',
  'crystal',
]);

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
  regionalOnly = false,
): SceneryInstance[] {
  const result: SceneryInstance[] = [];
  const art = environmentArt(body);
  const localScale = body.radius / 145;
  const seed = body.terrain?.seed ?? 1;
  const cellSeed =
    seed ^
    Math.imul(cell.face + 1, 73856093) ^
    Math.imul(cell.x, 19349663) ^
    Math.imul(cell.y, 83492791);
  const cellId = sceneryCellKey(cell);

  for (let i = 0; i < GRID ** 2; i++) {
    // Each slot has its own random stream. Changing which candidates a tier evaluates
    // cannot change the coordinates, species or appearance of any other candidate.
    const random = seededRandom(cellSeed ^ Math.imul(i + 1, 0x9e3779b9));
    const regionalSample = random() < 0.024;
    if (regionalOnly && !regionalSample) continue;
    const x = ((i % GRID) + 0.15 + random() * 0.7) / GRID;
    const y = (Math.floor(i / GRID) + 0.15 + random() * 0.7) / GRID;
    const direction = sceneryCellDirection(body.radius, cell, x, y);
    const height = terrainHeight(body, direction);
    if (height <= waterLevel(body, direction) + 4) continue;
    const normal = terrainNormal(body, direction);
    const slope = Math.max(0, 1 - normal.dot(direction));
    if (slope > 0.36) continue;
    const sample = describeSurface(body, direction, height, slope);
    const meadow = surfaceNoise(
      direction.x * localScale * 2.4,
      direction.y * localScale * 2.4,
      direction.z * localScale * 2.4,
      seed + 871,
    );
    const bands = surfaceNoise(
      (direction.x + direction.y * 0.37) * localScale * 0.44,
      direction.y * localScale * 1.52,
      direction.z * localScale * 0.64,
      seed + 311,
    );
    const chance = random();
    const fertile = sample.cover[0] > 0.32;
    const wooded = art === 'meadow' || art === 'coast' || art === 'bloom' || art === 'orchard';
    const exposed = art === 'glacier' || art === 'ember' || art === 'regolith';
    const forest = Math.min(0.83, sample.forest * (art === 'bloom' ? 2.25 : 2.02));
    const understory = i % 5 === 4 && fertile;
    let kind: SceneryKind;
    if (wooded && !understory && chance < forest && slope < 0.15) {
      const cold = 1 - range(270, 291, sample.temperature);
      const pine = Math.min(0.86, 0.17 + cold * 0.6 + Math.max(0, meadow - 0.48) * 0.4);
      kind = art !== 'bloom' && random() < pine ? 'conifer' : 'broadleaf';
    } else if (exposed && sample.lava < 0.58 && bands > 0.47 && chance > 0.78) {
      kind = 'crystal';
    } else if (chance > 0.94 - sample.cover[1] * (0.18 + bands * 0.17) && bands > 0.26) {
      kind = 'rock';
    } else if (art === 'mesa' && slope < 0.1 && bands > 0.51 && chance > 0.68) {
      kind = 'succulent';
    } else if (wooded && sample.forest > 0.16 && chance > 0.86 && slope < 0.1) {
      kind = 'deadwood';
    } else if (wooded && fertile && slope < 0.13 && sample.cultivation < 0.38) {
      kind =
        sample.forest > 0.12 && meadow > 0.58 && chance > 0.49
          ? 'fungi'
          : meadow > 0.6 && chance < 0.79
            ? 'flowers'
            : bands > 0.48 && chance < 0.56
              ? 'shrub'
              : 'tuft';
    } else continue;

    const regional = regionalSample && regionalKinds.has(kind);
    if ((regionalOnly && !regional) || sceneryExcluded(body, direction, routes)) continue;
    const size = random();
    const [width, stature] = (
      {
        broadleaf:
          art === 'bloom'
            ? [9 + size ** 2 * 17, 8 + size * 18]
            : art === 'coast'
              ? [6 + size * 7, 9 + size * 14]
              : [6 + size ** 1.6 * 15, 7 + size * 14],
        conifer: [3.2 + size * 6.2, 8 + size ** 1.2 * 22],
        rock: [0.8 + size ** 5 * 24, 0.45 + size ** 5 * 10],
        shrub: [1.5 + size * 3.6, 0.65 + size * 2.1],
        tuft: [2.4 + size * 3.8, 0.28 + size * 0.69],
        deadwood: [3 + size * 6, 0.9 + size * 2.2],
        flowers: [3 + size * 4.2, 0.5 + size * 0.9],
        fungi: [1.4 + size * 3.4, 0.9 + size * 2.7],
        succulent: [1.6 + size * 4, 1.7 + size * 5.2],
        crystal: [1.8 + size ** 2 * 13.5, 1.5 + size ** 2 * 16],
      } as const
    )[kind];
    const burial =
      kind === 'rock' || kind === 'deadwood'
        ? Math.min(stature * 0.35, width * Math.sqrt(slope) * 0.25 + 0.13)
        : Math.min(0.46, stature * 0.14);
    result.push({
      id: `${body.id}/${cellId}/${i}`,
      kind,
      position: direction.multiplyScalar(body.radius + height - burial).toArray(),
      normal: normal.toArray(),
      height: stature,
      width,
      heading: random() * Math.PI * 2,
      tint: 0.83 + random() * 0.31,
      warmth: sample.moisture * 0.6 + random() * 0.38,
      detailRank: random(),
      regional,
    });
  }
  return result;
}

export function buildSceneryTile(
  body: CelestialDefinition,
  tile: SceneryTile,
  routes: readonly TransportRoute[] = [],
) {
  if (tile.lod === 'local') return buildSceneryCell(body, tile, routes);
  const instances: SceneryInstance[] = [];
  for (let y = 0; y < SCENERY_REGION_FACTOR; y++) {
    for (let x = 0; x < SCENERY_REGION_FACTOR; x++) {
      const cell = {
        face: tile.face,
        x: tile.x * SCENERY_REGION_FACTOR + x,
        y: tile.y * SCENERY_REGION_FACTOR + y,
      };
      for (const item of buildSceneryCell(body, cell, routes, true)) instances.push(item);
    }
  }
  return instances;
}
