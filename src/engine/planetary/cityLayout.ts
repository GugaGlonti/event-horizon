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
export function generateCityLayout(city: SettlementDefinition): CityLayout {
  const plan = cityPlan(city);
  const buildings: CityBuilding[] = [],
    collisionBoxes: StationBox[] = [];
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
  const landmarkHeight = observatory ? 640 : capital ? 500 : small ? 43 : 164;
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
        side * r * 0.22,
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
