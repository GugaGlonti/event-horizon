import type { StationBox } from '@/engine/stations/stationTypes';
import type { Position3 } from '@/engine/world/worldTypes';
import {
  type BuildingInstance,
  type BuildingTemplate,
  buildingCollisionBoxes,
} from './buildingTemplates';
import { type CityBlock, cityPlan, hasMarina, planRadius, yawRotation } from './cityPlan';
import type { SettlementDefinition } from './environmentTypes';
import { seededRandom } from './seededRandom';
import { grow } from './urbanGrowth';
import { havenChannels } from './urbanWater';

export type BuildingUse =
  | 'command'
  | 'shipyard'
  | 'power'
  | 'research'
  | 'housing'
  | 'industry'
  | 'commerce'
  | 'hangar';
export interface CityBuilding extends BuildingInstance {
  use: BuildingUse;
}
export interface CityLayout extends ReturnType<typeof cityPlan> {
  foundations?: import('./urbanGrowth').Foundation[];
  version?: 2;
  seed: number;
  cityId: string;
  buildings: CityBuilding[];
  collisionBoxes: StationBox[];
  landmark: Position3;
}
function archetype(
  city: SettlementDefinition,
  block: CityBlock,
  variant: number,
): [BuildingTemplate, BuildingUse] {
  const { style } = city;
  if (block.districtId === 'industry')
    return variant % 3 === 0 ? ['reactor', 'power'] : ['industrial', 'industry'];
  if (block.districtId === 'spaceport')
    return variant % 2 === 0 ? ['hangar', 'hangar'] : ['lowrise', 'commerce'];
  if (block.districtId === 'research')
    return [variant % 3 === 0 ? 'reactor' : 'habitat', 'research'];
  if (style === 'domes' || style === 'habitats') return ['habitat', 'housing'];
  if (style === 'industrial') return ['industrial', 'industry'];
  if (style === 'modules') return ['lowrise', 'housing'];
  if (block.districtId === 'civic')
    return [variant % 3 === 0 ? 'setback' : variant % 3 === 1 ? 'arcade' : 'slab', 'commerce'];
  return [variant % 4 === 0 ? 'arcade' : variant % 4 === 1 ? 'slab' : 'lowrise', 'housing'];
}

/** Plot keys are independent of traversal, detail residency and which neighbours survive. */
const developments = new WeakMap<SettlementDefinition, CityLayout>();
export function generateCityLayout(city: SettlementDefinition): CityLayout {
  if (!city.survey) return addressPlan(city);
  const prior = developments.get(city);
  if (prior) return prior;
  const layout = grow(city, addressPlan(city));
  developments.set(city, layout);
  return layout;
}
// Preserve all historical damage keys, uses and district assignments. The growth
// planner takes the building programme from here and replaces the old street geometry.
function addressPlan(city: SettlementDefinition): CityLayout {
  const plan = cityPlan(city);
  const buildings: CityBuilding[] = [],
    collisionBoxes: StationBox[] = [];
  const maritime = city.id === 'pelagos-regional-2',
    glacial = city.id === 'rime-regional-0';
  const r = city.radius,
    small = city.kind === 'outpost',
    capital = city.kind === 'capital';
  function add(
    blockId: string,
    lot: number,
    districtId: string,
    template: BuildingTemplate,
    use: BuildingUse,
    x: number,
    z: number,
    width: number,
    depth: number,
    height: number,
    yaw: number,
    variant: number,
  ) {
    // Keep the durable address, use and damage key. Subdivide the frontage within
    // its original lot, preserving the surveyed approaches and transit corridors.
    if (maritime) {
      height = use === 'command' ? 32 : 3.85 * (3 + (variant % 5));
      width *= 0.72;
      depth *= 0.67;
      const extent = 0.5 * (Math.abs(Math.sin(yaw)) * width + Math.abs(Math.cos(yaw)) * depth);
      if (Math.abs(x) > 75 && Math.abs(z) < extent + 16) z = Math.sign(z || 1) * (extent + 16);
    } else if (glacial) {
      const terrace = Math.max(0, Math.floor((r * 0.4 - z) / 182));
      if (use !== 'command') height = 17 + 4 * (variant % 6) + Math.min(83, terrace * 12);
      if (use === 'hangar' || use === 'shipyard') height = 20;
      width *= 0.88;
      depth *= 0.85;
    } else if (hasMarina(city) && use !== 'command') {
      const skyline = Math.max(0, 1 - Math.hypot(x, z) / (r * 0.6));
      const waterfront = z > r * 0.38;
      height = waterfront ? Math.min(37, height) : height * (0.84 + 0.4 * skyline);
      if (z > 0 && Math.abs(x + z * 0.18) < 0.5 * Math.hypot(width, depth) + 16)
        height = Math.min(height, 32 + 9 * lot);
      width *= 0.81;
      depth *= 0.81;
    }
    const instance: CityBuilding = {
      id: `${city.id}/${blockId}/${lot}`,
      blockId,
      districtId,
      template,
      use,
      variant,
      center: [x, height / 2, z],
      size: [width, height, depth],
      orientation: yawRotation(yaw),
      role: template === 'hangar' ? 'hangar' : 'hull',
      landmark: use === 'command',
    };
    const boxes = buildingCollisionBoxes(instance);
    if (collisionBoxes.length + boxes.length > 511) return;
    buildings.push(instance);
    collisionBoxes.push(...boxes);
  }
  const observatory = hasMarina(city);
  const landmarkHeight = observatory ? 640 : maritime ? 32 : capital ? 500 : small ? 43 : 164;
  const span = observatory ? 240 : r * 0.105;
  add(
    'civic-landmark',
    0,
    'civic',
    observatory ? 'observatory' : city.style === 'towers' ? 'setback' : 'habitat',
    'command',
    0,
    0,
    span,
    span,
    landmarkHeight,
    0,
    0,
  );
  if (!small) {
    for (const side of [-1, 1]) {
      add(
        side < 0 ? 'spaceport-west' : 'spaceport-east',
        0,
        'spaceport',
        'hangar',
        side < 0 ? 'shipyard' : 'hangar',
        side < 0 && (city.id === 'rime-regional-0' || city.id === 'pelagos-regional-2')
          ? -390
          : side * r * 0.22,
        r * 0.62,
        Math.min(218, r * 0.117),
        Math.min(232, r * 0.108),
        capital ? 76 : 49,
        0,
        0,
      );
    }
  }

  // Seed the primary lots across the whole footprint before adding secondary lots.
  // Partition wide frontages tangentially and deep ones along the local radius.
  for (let lot = 0; lot < (small ? 1 : 3); lot++) {
    for (const block of plan.blocks) {
      if (block.garden) continue;
      const random = seededRandom(Math.imul(block.seed, 15823) ^ Math.imul(lot + 1, 7949));
      const { inner, outer, start, end } = block;
      const mid = (start + end) * 0.5;
      const min = planRadius(city, inner, mid),
        max = planRadius(city, outer, mid);
      const arc = (end - start) * (max + min) * 0.5,
        depth = max - min;
      const across = arc > depth;
      const count = small
        ? 1
        : Math.max(1, Math.min(3, Math.floor(Math.max(arc, depth) / (capital ? 135 : 96))));
      if (lot >= count || (lot > 0 && random() < (outer > 0.8 ? 0.32 : 0.08))) continue;
      const slot = (lot + 0.42 + 0.16 * random()) / count;
      const angle = across
        ? start + slot * (end - start)
        : mid + (random() - 0.5) * (end - start) * 0.11;
      const lo = planRadius(city, inner, angle),
        hi = planRadius(city, outer, angle);
      const radius = lo + (hi - lo) * (across ? 0.42 + 0.16 * random() : slot);
      const x = Math.cos(angle) * radius,
        z = Math.sin(angle) * radius;
      const wide = Math.min(
        172,
        (((end - start) * radius) / (across ? count : 1)) * (0.49 + 0.26 * random()),
      );
      const deep = Math.min(182, (depth / (across ? 1 : count)) * (0.48 + 0.25 * random()));
      const bound = Math.hypot(wide, deep) * 0.5;
      if (z + bound > 0.3 * r && Math.abs(x) < (small ? 72 : capital ? 198 : 132) + bound) continue;
      if (
        !small &&
        Math.abs(z - r * 0.62) < bound + Math.min(116, r * 0.054) + 10 &&
        Math.abs(Math.abs(x) - r * 0.22) < bound + Math.min(109, r * 0.059) + 10
      )
        continue;
      const variant = Math.floor(random() * 8);
      const [template, use] = archetype(city, block, variant);
      const core = Math.max(0, 1 - radius / (r * 0.71));
      const peak = capital ? 441 : small ? 38 : 152;
      const height = small
        ? 11 + random() * 17
        : template === 'slab' || template === 'setback' || template === 'arcade'
          ? 41 + peak * core ** 1.25 * (0.43 + 0.64 * random()) + random() * 52
          : template === 'reactor' || template === 'industrial'
            ? 46 + random() * 58
            : template === 'habitat'
              ? 32 + random() * Math.min(83, wide * 0.72)
              : 22 + random() * 46;
      add(
        block.id,
        lot,
        block.districtId,
        template,
        use,
        x,
        z,
        wide,
        deep,
        height,
        Math.PI / 2 - angle,
        variant,
      );
    }
  }
  if (maritime) {
    // Mixed-use quays on both sides of the ferry cut. Setbacks keep 8 m
    // service lanes clear alongside the east bank and all berth approaches.
    const pad = r * 0.64;
    const quays = [
      [-216, -236, 7],
      [-216, -184, 6],
      [-219, -131, 5],
      [-226, -80, 5],
      [-229, -29, 6],
      [-222, 26, 4],
      [-233, 75, 3],
      [-271, 102, 4],
      [-285, 144, 6],
      [164, 25, 5],
      [176, -19, 5],
      [160, -165, 4],
      [117, -207, 3],
      [66, -244, 4],
      [12, -230, 4],
      [-51, -208, 3],
      [-122, -217, 4],
    ] as const;
    for (const [i, [x, dz, floors]] of quays.entries()) {
      const z = pad + dz;
      if (
        buildings.some(
          ({ center, size }) =>
            Math.hypot(center[0] - x, center[2] - z) < 0.5 * Math.hypot(size[0], size[2]) + 20,
        )
      )
        continue;
      const block = plan.blocks.reduce((best, b) =>
        Math.hypot(b.center[0] - x, b.center[2] - z) <
        Math.hypot(best.center[0] - x, best.center[2] - z)
          ? b
          : best,
      );
      add(
        block.id,
        i + 30,
        block.districtId,
        'habitat',
        'housing',
        x,
        z,
        48,
        48,
        0,
        Math.sin(i) * 0.27,
        floors - 3,
      );
    }
  }
  // The regional cities have room between large legacy plots for finer-grained
  // housing. Reserve addresses 10–17 before testing clearances so rejected
  // candidates never renumber their neighbours or change the old save keys.
  if (maritime || glacial) {
    const roadAxes = plan.roads.map((road) => {
      const [, s, , c] = road.orientation;
      return { ...road, cos: 1 - 2 * s * s, sin: 2 * s * c };
    });
    for (const block of plan.blocks) {
      if (block.garden) continue;
      const rand = seededRandom(block.seed ^ 0x15df);
      for (let i = 10; i < 18; i++) {
        const a = block.start + (0.12 + 0.76 * rand()) * (block.end - block.start);
        const t = block.inner + (0.1 + 0.8 * rand()) * (block.outer - block.inner);
        const radius = planRadius(city, t, a);
        let x = Math.cos(a) * radius,
          z = Math.sin(a) * radius;
        if (glacial) {
          // Survey teams work in east-west rows on successive valley terraces.
          x = Math.round(x / 56) * 56;
          z = Math.round(z / 52) * 52;
        }
        if (
          (Math.abs(x) < 205 && z > r * 0.22) ||
          (z > r * 0.26 && x < 0) ||
          z > r * 0.75 ||
          Math.abs(z) < 51 ||
          radius > r * 0.79
        )
          continue;
        if (
          buildings.some(
            ({ center, size }) =>
              Math.hypot(center[0] - x, center[2] - z) < 0.5 * Math.hypot(size[0], size[2]) + 32,
          )
        )
          continue;
        if (
          roadAxes.some(({ center, cos, sin, size }) => {
            const u = x - center[0],
              v = z - center[2];
            return (
              Math.abs(u * cos - v * sin) < size[0] / 2 + 25 &&
              Math.abs(u * sin + v * cos) < size[2] / 2 + 25
            );
          })
        )
          continue;
        const variant = Math.floor(rand() * 8);
        // Keep the entire rotated 30.24 × 25.46 m shell and a 2 m bank setback dry.
        // Consume its variant even on rejected lots to preserve neighbouring addresses.
        if (
          maritime &&
          havenChannels.some(
            ([left, right, start, end]) =>
              x + 22 >= left &&
              x - 22 <= right &&
              z - r * 0.64 + 22 >= start &&
              z - r * 0.64 - 22 <= end,
          )
        )
          continue;
        add(
          block.id,
          i,
          block.districtId,
          maritime ? 'habitat' : 'slab',
          'housing',
          x,
          z,
          42,
          38,
          26,
          glacial ? 0 : Math.PI / 2 - a,
          variant,
        );
      }
    }
  }
  // The roof and base of a generated hangar have identical footprints
  // and meet flush. Join their flight boxes after assigning every address
  // so reception modules fit without changing lots or damage keys.
  if (!city.survey && collisionBoxes.length > 505) {
    for (const building of buildings) {
      if (building.template !== 'hangar') continue;
      const i = collisionBoxes.findIndex((box) => box.buildingId === building.id);
      if (i < 0 || !building.orientation) continue;
      const { center, size, orientation, role, id: buildingId } = building;
      collisionBoxes.splice(i, 2, { center, size, orientation, role, buildingId });
      if (collisionBoxes.length <= 505) break;
    }
  }
  return {
    ...plan,
    seed: city.seed,
    cityId: city.id,
    buildings,
    collisionBoxes,
    landmark: [0, landmarkHeight, 0],
  };
}
export function selectCityBlocks(layout: Pick<CityLayout, 'blocks'>, x: number, z: number) {
  return layout.blocks
    .filter((block) => Math.hypot(block.center[0] - x, block.center[2] - z) < 1800)
    .sort(
      (a, b) =>
        Math.hypot(a.center[0] - x, a.center[2] - z) - Math.hypot(b.center[0] - x, b.center[2] - z),
    )
    .slice(0, 16)
    .map((block) => block.id);
}
