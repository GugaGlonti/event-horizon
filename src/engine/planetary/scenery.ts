import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition, Position3 } from '@/engine/world/worldTypes';
import type { TransportRoute } from './cities';
import { surfaceDirection, tangentFrame } from './coordinates';
import { builtAt } from './earthworks';
import { environmentArt } from './environmentArt';
import { waterLevel } from './inlandWater';
import { riverAt } from './rivers';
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
  canopySlot?: number;
}

export function solidScenery(kind: SceneryKind) {
  return kind === 'broadleaf' || kind === 'conifer' || kind === 'rock';
}

export function sceneryFrame(item: SceneryInstance) {
  const up = new Vector3().fromArray(item.position).normalize();
  if (item.kind === 'rock' || item.kind === 'crystal' || item.kind === 'deadwood')
    up.multiplyScalar(0.45).addScaledVector(new Vector3().fromArray(item.normal), 0.55).normalize();
  return tangentFrame(up, item.heading);
}

const GRID = 11;
const SLOTS_PER_CELL = GRID ** 2;

export interface CanopyTile {
  // Root, signed width (negative for firs), stature, tint, variation and surface normal.
  trees: Float32Array<ArrayBuffer>;
  // One-based indices allow zero to mean an empty slot.
  slots: Uint16Array<ArrayBuffer>;
}
export const CANOPY_STRIDE = 10;
const CELL_COUNT = SCENERY_REGION_FACTOR ** 2;

export function createCanopyTile(body: CelestialDefinition, tile: SceneryTile) {
  const style = environmentArt(body);
  if (tile.lod !== 'regional' || (style !== 'meadow' && style !== 'orchard')) return;
  return {
    trees: new Float32Array(CELL_COUNT * SLOTS_PER_CELL * CANOPY_STRIDE),
    slots: new Uint16Array(CELL_COUNT * SLOTS_PER_CELL),
    count: 0,
  };
}
type CanopyWriter = NonNullable<ReturnType<typeof createCanopyTile>>;

const regionalKinds = new Set<SceneryKind>([
  'broadleaf',
  'conifer',
  'rock',
  'succulent',
  'crystal',
]);

const foundations = new WeakMap<CelestialDefinition, ReturnType<typeof sceneryFoundations>>();
const transportSpans = new WeakMap<
  readonly TransportRoute[],
  { radius: number; spans: ReturnType<typeof routeSpans> }
>();

function sceneryFoundations(body: CelestialDefinition) {
  return {
    cities: (body.settlements ?? []).map((city) => {
      const { latitude, longitude, radius } = city;
      const up = surfaceDirection(latitude, longitude);
      return { city, up, inverse: tangentFrame(up).invert(), radius };
    }),
    zones: (body.landingZones ?? []).map(({ latitude, longitude, radius }) => ({
      up: surfaceDirection(latitude, longitude),
      radius,
    })),
  };
}

function routeSpans(routes: readonly TransportRoute[], radius: number) {
  return routes.flatMap((route) =>
    route.points.slice(1).flatMap((b, i) => {
      const a = route.points[i];
      if (!a) return [];
      const start = new Vector3().fromArray(a).normalize().multiplyScalar(radius);
      const end = new Vector3().fromArray(b).normalize().multiplyScalar(radius);
      const chord = end.sub(start);
      return [{ start, chord, inverseLengthSquared: 1 / Math.max(1, chord.lengthSq()) }];
    }),
  );
}

export function sceneryExcluded(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  routes: readonly TransportRoute[],
  park = false,
) {
  let fixed = foundations.get(body);
  if (!fixed) {
    fixed = sceneryFoundations(body);
    foundations.set(body, fixed);
  }
  const radiusSquared = body.radius ** 2;
  for (const { city, up, inverse, radius } of fixed.cities) {
    const distance = up.distanceToSquared(direction) * radiusSquared;
    if (city.survey) {
      if (distance > (radius * 1.35) ** 2) continue;
      const local = new Vector3()
        .copy(direction)
        .multiplyScalar((body.radius + city.elevation) / direction.dot(up))
        .applyQuaternion(inverse);
      if (builtAt(city, local.x, local.z, 7)) return true;
      if (Math.abs(local.x) < 190 && local.z > radius * 0.64 - 218 && local.z < radius * 0.64 + 580)
        return true;
      continue;
    }
    if (!park && distance < (radius * 1.35) ** 2) return true;
    if (distance > (radius * 0.64 + 1160) ** 2) continue;
    const offset = new Vector3().subVectors(direction, up).multiplyScalar(body.radius);
    offset.applyQuaternion(inverse);
    if (Math.abs(offset.x) < 300 && offset.z > radius * 0.3 && offset.z < radius * 0.64 + 850)
      return true;
  }
  for (const { up, radius } of fixed.zones)
    if (up.distanceToSquared(direction) * radiusSquared < (radius * 2) ** 2) return true;
  if (!routes.length) return false;
  let transport = transportSpans.get(routes);
  if (transport?.radius !== body.radius) {
    transport = { radius: body.radius, spans: routeSpans(routes, body.radius) };
    transportSpans.set(routes, transport);
  }
  const point = new Vector3().copy(direction).multiplyScalar(body.radius);
  const offset = new Vector3();
  for (const { start, chord, inverseLengthSquared } of transport.spans) {
    offset.subVectors(point, start);
    const t = Math.max(0, Math.min(1, offset.dot(chord) * inverseLengthSquared));
    if (offset.addScaledVector(chord, -t).lengthSq() < 35 ** 2) return true;
  }
  return false;
}
// A separate random stream preserves all tree identities when the seasonal
// ground cover changes. Only river-adjacent local cells sample this finer grid.
function addBankCover(
  result: SceneryInstance[],
  body: CelestialDefinition,
  cell: SceneryCell,
  cellSeed: number,
  routes: readonly TransportRoute[],
) {
  const center = sceneryCellDirection(body.radius, cell, 0.5, 0.5);
  const reach = riverAt(body, center);
  if (!reach || reach.distance > reach.halfWidth + 260) return;
  const grid = 33;
  const scale = body.radius / 32;
  const seed = body.terrain?.seed ?? 1;
  let admitted = 0;
  // A coprime stride distributes the bounded sample across the whole cell.
  for (let n = 0; n < grid * grid && admitted < 80; n++) {
    const slot = (n * 317) % (grid * grid);
    const random = seededRandom(cellSeed ^ Math.imul(slot + 1, 0x74d83b95));
    const direction = sceneryCellDirection(
      body.radius,
      cell,
      ((slot % grid) + random()) / grid,
      (Math.floor(slot / grid) + random()) / grid,
    );
    const river = riverAt(body, direction);
    if (!river) continue;
    const bank = river.distance - river.halfWidth;
    if (bank < 1.6 || bank > 42) continue;
    const clump = surfaceNoise(
      direction.x * scale,
      direction.y * scale,
      direction.z * scale,
      seed + 291,
    );
    if (random() > (1 - range(9, 42, bank)) * (0.23 + 1.23 * clump)) continue;
    const height = terrainHeight(body, direction);
    if (
      height <= waterLevel(body, direction, river) + 0.4 ||
      height < river.level ||
      height > river.level + 9
    )
      continue;
    const normal = terrainNormal(body, direction);
    if (normal.dot(direction) < 0.969 || sceneryExcluded(body, direction, routes)) continue;
    const chance = random();
    const kind = chance < 0.12 ? 'shrub' : chance < 0.31 && bank > 7 ? 'flowers' : 'tuft';
    const size = 0.68 + 0.69 * random();
    const width = Math.min(
      bank * 1.35,
      (kind === 'shrub' ? 5.3 : kind === 'flowers' ? 3.2 : 7.3) * size,
    );
    const stature = (kind === 'shrub' ? 2.45 : kind === 'flowers' ? 0.92 : 1.48) * size;
    const position = direction.multiplyScalar(body.radius + height - 0.12);
    result.push({
      id: `${body.id}/${sceneryCellKey(cell)}/bank-${slot}`,
      kind,
      position: position.toArray(),
      normal: normal.toArray(),
      height: stature,
      width,
      heading: random() * Math.PI * 2,
      tint: 1.08 + clump * 0.45,
      warmth: 0.49 + random() * 0.36,
      detailRank: random(),
      regional: false,
    });
    admitted++;
  }
}

export function buildSceneryCell(
  body: CelestialDefinition,
  cell: SceneryCell,
  routes: readonly TransportRoute[] = [],
  regionalOnly = false,
  canopy?: CanopyWriter,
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
  const slotStart =
    ((cell.y % SCENERY_REGION_FACTOR) * SCENERY_REGION_FACTOR + (cell.x % SCENERY_REGION_FACTOR)) *
    SLOTS_PER_CELL;

  for (let i = 0; i < GRID ** 2; i++) {
    // Each slot has its own random stream. Changing which candidates a tier evaluates
    // cannot change the coordinates, species or appearance of any other candidate.
    const random = seededRandom(cellSeed ^ Math.imul(i + 1, 0x9e3779b9));
    const regionalSample = random() < 0.057;
    if (regionalOnly && !regionalSample && !canopy) continue;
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
    const forest = Math.min(0.96, sample.forest * (art === 'bloom' ? 2.25 : 1.85));
    const understory = i % 5 === 4 && fertile;
    let kind: SceneryKind;
    if (sample.park > 0.18 && wooded) {
      kind = chance < 0.35 ? 'broadleaf' : chance < 0.74 ? 'shrub' : 'flowers';
    } else if (wooded && !understory && chance < forest && slope < 0.15) {
      const cold = 1 - range(270, 291, sample.temperature);
      const pine = Math.min(
        0.94,
        0.16 + cold * 0.51 + range(0.39, 0.72, bands) * 0.46 + range(470, 840, height) * 0.29,
      );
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
    const tree = kind === 'broadleaf' || kind === 'conifer';
    if (
      (regionalOnly && !regional && !(canopy && tree)) ||
      sceneryExcluded(body, direction, routes, sample.park > 0.18)
    )
      continue;
    const size = random();
    const [width, stature] = (
      {
        broadleaf:
          art === 'bloom'
            ? [9 + size ** 2 * 17, 8 + size * 18]
            : art === 'coast'
              ? [6 + size * 7, 9 + size * 14]
              : [10 + size ** 1.35 * 17, 10 + size * 16],
        conifer: [6.8 + size * 9.4, 13 + size ** 1.2 * 25],
        rock: [0.8 + size ** 5 * 24, 0.45 + size ** 5 * 10],
        shrub: [1.5 + size * 3.6, 0.65 + size * 2.1],
        tuft: [3.4 + size * 6.8, 0.55 + size * 0.96],
        deadwood: [3 + size * 6, 0.9 + size * 2.2],
        flowers: [2.4 + size * 2.1, 0.58 + size * 0.72],
        fungi: [1.4 + size * 3.4, 0.9 + size * 2.7],
        succulent: [1.6 + size * 4, 1.7 + size * 5.2],
        crystal: [1.8 + size ** 2 * 13.5, 1.5 + size ** 2 * 16],
      } as const
    )[kind];
    const burial =
      kind === 'rock' || kind === 'deadwood'
        ? Math.min(stature * 0.35, width * Math.sqrt(slope) * 0.25 + 0.13)
        : Math.min(0.46, stature * 0.14);
    const position = direction.multiplyScalar(body.radius + height - burial);
    const treeHeight = sample.park > 0.18 ? Math.min(stature, 7.5) : stature;
    const spread = sample.park > 0.18 ? Math.min(width, 5) : width;
    const heading = random() * Math.PI * 2;
    const tint = 0.83 + random() * 0.31;
    const warmth = sample.moisture * 0.6 + random() * 0.38;
    const detailRank = random();
    if (canopy && tree) {
      const cursor = canopy.count * CANOPY_STRIDE;
      canopy.slots[slotStart + i] = ++canopy.count;
      canopy.trees.set(
        [
          position.x,
          position.y,
          position.z,
          kind === 'conifer' ? -spread : spread,
          treeHeight,
          tint,
          detailRank,
          normal.x,
          normal.y,
          normal.z,
        ],
        cursor,
      );
      if (!regional) continue;
    }
    result.push({
      id: `${body.id}/${cellId}/${i}`,
      kind,
      position: position.toArray(),
      normal: normal.toArray(),
      height: treeHeight,
      width: spread,
      heading,
      tint,
      warmth,
      detailRank,
      regional,
      ...(tree ? { canopySlot: slotStart + i } : {}),
    });
  }
  if (!regionalOnly && body.rivers?.length && (art === 'meadow' || art === 'orchard'))
    addBankCover(result, body, cell, cellSeed, routes);
  return result;
}

export function buildSceneryTile(
  body: CelestialDefinition,
  tile: SceneryTile,
  routes: readonly TransportRoute[] = [],
  canopy?: CanopyWriter,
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
      for (const item of buildSceneryCell(body, cell, routes, true, canopy)) instances.push(item);
    }
  }
  return instances;
}
