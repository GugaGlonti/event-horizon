import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { StationBox } from '@/engine/stations/stationTypes';
import type { Position3 } from '@/engine/world/worldTypes';
import { solarRing } from './heliosStreet';
export type BuildingTemplate =
  | 'slab'
  | 'setback'
  | 'lowrise'
  | 'hangar'
  | 'industrial'
  | 'habitat'
  | 'observatory'
  | 'arcade'
  | 'reactor';
export interface BuildingInstance extends StationBox {
  readonly id: string;
  readonly template: BuildingTemplate;
  readonly blockId: string;
  readonly districtId: string;
  readonly variant: number;
  readonly landmark?: boolean;
}
export interface BuildingPart {
  center: Position3;
  size: Position3;
  shape: 'box' | 'roof' | 'round';
}
const parts: Record<BuildingTemplate, readonly BuildingPart[]> = {
  // Same five metre-space sections as the Helios Blender collision recipe.
  observatory: [
    [0, 100, 240],
    [100, 290, 160],
    [290, 428, 202],
    [428, 520, 120],
    [520, 640, 26],
  ].map(
    ([bottom = 0, top = 0, width = 0]): BuildingPart => ({
      center: [0, (bottom + top) / 1280 - 0.5, 0],
      size: [width / 240, (top - bottom) / 640, width / 240],
      shape: 'round',
    }),
  ),
  arcade: [
    { center: [0, -0.34, 0], size: [1, 0.32, 1], shape: 'box' },
    { center: [-0.19, 0.16, 0], size: [0.43, 0.68, 0.78], shape: 'box' },
    { center: [0.25, 0.06, 0.12], size: [0.32, 0.48, 0.56], shape: 'box' },
  ],
  reactor: [
    { center: [0, -0.39, 0], size: [1, 0.22, 1], shape: 'box' },
    { center: [0, 0.11, 0], size: [0.76, 0.78, 0.76], shape: 'round' },
  ],
  slab: [{ center: [0, 0, 0], size: [1, 1, 1], shape: 'box' }],
  setback: [
    { center: [0, -0.225, 0], size: [1, 0.55, 1], shape: 'box' },
    { center: [0, 0.2, 0], size: [0.72, 0.3, 0.72], shape: 'box' },
    { center: [0, 0.425, 0], size: [0.44, 0.15, 0.44], shape: 'box' },
  ],
  lowrise: [
    { center: [0, -0.05, 0], size: [1, 0.9, 1], shape: 'box' },
    { center: [-0.15, 0.45, 0.1], size: [0.35, 0.1, 0.4], shape: 'box' },
  ],
  hangar: [
    { center: [0, -0.125, 0], size: [1, 0.75, 1], shape: 'box' },
    { center: [0, 0.375, 0], size: [1, 0.25, 1], shape: 'roof' },
  ],
  industrial: [
    { center: [0, -0.1, 0], size: [1, 0.8, 1], shape: 'box' },
    { center: [-0.25, 0.35, 0], size: [0.18, 0.3, 0.18], shape: 'round' },
    { center: [0.25, 0.35, 0], size: [0.18, 0.3, 0.18], shape: 'round' },
  ],
  habitat: [{ center: [0, 0, 0], size: [1, 1, 1], shape: 'round' }],
};
export function buildingParts(template: BuildingTemplate) {
  return parts[template];
}
export function buildingCollisionBoxes(building: BuildingInstance): StationBox[] {
  const rotation = new Quaternion().fromArray(building.orientation ?? [0, 0, 0, 1]);
  const boxes: StationBox[] = parts[building.template].map((part) => {
    const center = new Vector3(
      part.center[0] * building.size[0],
      part.center[1] * building.size[1],
      part.center[2] * building.size[2],
    )
      .applyQuaternion(rotation)
      .add(new Vector3().fromArray(building.center));
    return {
      center: center.toArray(),
      size: [
        part.size[0] * building.size[0],
        part.size[1] * building.size[1],
        part.size[2] * building.size[2],
      ],
      orientation: building.orientation ?? [0, 0, 0, 1],
      role: building.role,
      buildingId: building.id,
    };
  });

  if (building.template === 'observatory') {
    // Four tilted rails enclose the annulus without sealing its central aperture.
    const { radius, tube, height, tilt } = solarRing;
    const q = rotation
      .clone()
      .multiply(new Quaternion().setFromAxisAngle({ x: 0, y: 0, z: 1 }, tilt));
    const pole = new Vector3(0, height - building.size[1] / 2, 0)
      .applyQuaternion(rotation)
      .add(new Vector3().fromArray(building.center));
    const outer = radius + tube,
      inner = (radius - tube) / Math.SQRT2;
    const r = (outer + inner) / 2;
    for (const side of [-1, 1])
      for (const across of [false, true]) {
        const center = new Vector3(across ? 0 : r * side, 0, across ? r * side : 0)
          .applyQuaternion(q)
          .add(pole);
        boxes.push({
          center: center.toArray(),
          size: across
            ? [outer * 2, tube * 2, outer - inner]
            : [outer - inner, tube * 2, outer * 2],
          orientation: q.toArray(),
          role: building.role,
          buildingId: building.id,
        });
      }
  }
  return boxes;
}
