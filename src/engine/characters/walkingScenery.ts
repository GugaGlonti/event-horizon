import { Quaternion, Vector3 } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { generateTransportRoutes, type TransportRoute } from '@/engine/planetary/cities';
import { environmentArt } from '@/engine/planetary/environmentArt';
import {
  buildSceneryCell,
  type SceneryInstance,
  sceneryFrame,
  solidScenery,
} from '@/engine/planetary/scenery';
import { type SceneryTile, sceneryCellKey, walkingCells } from '@/engine/planetary/sceneryCells';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export interface WalkingFrame {
  up: Vector3;
  center: Vector3;
  rotation: Quaternion;
}

export interface WalkingProp {
  tile: SceneryTile;
  item: SceneryInstance;
}

export interface WalkingObstacle extends Box {
  id: string;
}

export function uprightBox(
  id: string,
  center: Vector3,
  half: Vector3,
  rotation: Quaternion,
): WalkingObstacle {
  const axis = new Vector3(1, 0, 0).applyQuaternion(rotation);
  axis.y = 0;
  axis.normalize();
  return { id, center, half, axis };
}

// The three lobes in ecosystems.py, in glTF axes, normalized by the authored
// width and height in sceneryModels. Preserve the gaps around the smaller rocks.
const boulders = [
  [0.056, 0.062, 0.34, 0.225, 0.96],
  [-0.223, -0.149, 0.23, 0.17, 0.63],
  [0.335, -0.12, 0.148, 0.14, 0.36],
] as const;
const basalt = [[0, 0, 0.39, 0.21, 0.88]] as const;

export class WalkingScenery {
  private cells = new Map<string, WalkingProp[]>();
  private routes?: TransportRoute[];

  collect(
    body: CelestialDefinition,
    frame: WalkingFrame,
    reach: number,
    obstacles: WalkingObstacle[],
  ) {
    const props: WalkingProp[] = [];
    if (!body.terrain) return props;
    const style = environmentArt(body);
    const inverse = frame.rotation.clone().invert();
    const next = new Map<string, WalkingProp[]>();
    const point = new Vector3();
    // Only keep the cells under the current patch. A large, tilted outcrop
    // can reach the pilot even when its origin is outside the patch.
    for (const cell of walkingCells(body.radius, frame.up, reach + 20)) {
      const key = sceneryCellKey(cell);
      let entries = this.cells.get(key);
      if (!entries) {
        this.routes ??= generateTransportRoutes(body);
        const tile: SceneryTile = { ...cell, lod: 'local' };
        entries = buildSceneryCell(body, cell, this.routes)
          .filter((item) => solidScenery(item.kind))
          .map((item) => ({ tile, item }));
      }
      next.set(key, entries);
      for (const prop of entries) {
        const { item } = prop;
        const { id, width, height, kind } = item;
        point.fromArray(item.position).sub(frame.center);
        if (point.lengthSq() > (reach + width * 0.82 + 2) ** 2) continue;
        point.applyQuaternion(inverse);
        const rotation = inverse.clone().multiply(sceneryFrame(item));
        props.push(prop);
        if (kind === 'rock') {
          for (const [x, z, rx, rz, h] of style === 'ember' ? basalt : boulders) {
            const center = new Vector3(x * width, (height * h) / 2, z * width)
              .applyQuaternion(rotation)
              .add(point);
            obstacles.push(
              uprightBox(
                id,
                center,
                new Vector3(rx * width, (height * h) / 2, rz * width),
                rotation,
              ),
            );
          }
        } else {
          // Collide with the stem, leaving clear space below the crown.
          const palm = style === 'coast' && kind === 'broadleaf';
          const radius = width * (kind === 'conifer' ? 0.078 : 0.053);
          const center = new Vector3((palm ? -0.11 : -0.01) * width, height * 0.25, 0)
            .applyQuaternion(rotation)
            .add(point);
          obstacles.push(
            uprightBox(id, center, new Vector3(radius, height * 0.25, radius), rotation),
          );
          if (kind === 'broadleaf' && (style === 'meadow' || style === 'orchard')) {
            // The four exposed root flares on the close deciduous model.
            const scale = width / (style === 'meadow' ? 10.38 : 9.875);
            for (let i = 0; i < 4; i++) {
              const angle = 0.48 + (i * Math.PI) / 2;
              const root = rotation
                .clone()
                .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle));
              for (const [offset, rise] of [
                [0.56, 0.11],
                [1.18, 0.06],
              ] as const) {
                const half = new Vector3(0.35 * scale, (height * rise) / 2, 0.16 * scale);
                const foot = new Vector3(offset * scale, half.y, 0)
                  .applyQuaternion(root)
                  .add(point);
                obstacles.push(uprightBox(id, foot, half, root));
              }
            }
          }
        }
      }
    }
    this.cells = next;
    return props;
  }
}
