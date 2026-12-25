import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  LineBasicMaterial,
  LineSegments,
  type Sphere,
  type Vector3,
} from 'three';
import {
  type SceneryTile,
  sceneryCellDirection,
  sceneryTileKey,
} from '@/engine/planetary/sceneryCells';
import { terrainHeight } from '@/engine/planetary/terrain';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { ReadySceneryTile } from './sceneryStream';

export function createSceneryDebug(mode: string | null, body: CelestialDefinition) {
  if (mode !== 'coverage' && mode !== 'bounds' && mode !== 'species') return null;
  const positions = new BufferAttribute(new Float32Array(6144), 3).setUsage(DynamicDrawUsage);
  const colors = new BufferAttribute(new Float32Array(6144), 3).setUsage(DynamicDrawUsage);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colors);
  const material = new LineBasicMaterial({ vertexColors: true });
  const lines = new LineSegments(geometry, material);
  lines.frustumCulled = false;
  geometry.setDrawRange(0, 0);
  let count = 0;
  const color = new Color();
  function point(x: number, y: number, z: number) {
    if (count === positions.count) return;
    positions.setXYZ(count, x, y, z);
    colors.setXYZ(count++, color.r, color.g, color.b);
  }
  function update(
    wanted: readonly SceneryTile[],
    ready: readonly ReadySceneryTile[],
    bounds: readonly { sphere: Sphere; regional: boolean; visible: boolean }[],
    prediction: Vector3,
    ground: Vector3,
  ) {
    count = 0;
    if (mode === 'bounds') {
      for (const { sphere, regional, visible } of bounds) {
        color.set(visible ? (regional ? '#28ddaf' : '#f2cc71') : '#964f9c');
        for (let axis = 0; axis < 3; axis++) {
          for (let i = 0; i < 12; i++) {
            for (const angle of [i, i + 1]) {
              const x = Math.cos((angle * Math.PI) / 6) * sphere.radius;
              const y = Math.sin((angle * Math.PI) / 6) * sphere.radius;
              point(
                sphere.center.x + (axis === 0 ? 0 : x),
                sphere.center.y + (axis === 1 ? 0 : axis === 0 ? x : y),
                sphere.center.z + (axis === 2 ? 0 : y),
              );
            }
          }
        }
      }
    } else if (mode === 'coverage') {
      const tiles = new Map(
        ready.map(({ tile }) => [sceneryTileKey(tile), { tile, resident: true, active: false }]),
      );
      for (const tile of wanted) {
        const key = sceneryTileKey(tile);
        tiles.set(key, { tile, resident: tiles.has(key), active: true });
      }
      for (const { tile, resident, active } of tiles.values()) {
        color.set(
          !resident
            ? '#ed607a'
            : !active
              ? '#776cca'
              : tile.lod === 'regional'
                ? '#35e0b0'
                : '#efd57d',
        );
        for (const [ax, ay, bx, by] of [
          [0, 0, 1, 0],
          [1, 0, 1, 1],
          [1, 1, 0, 1],
          [0, 1, 0, 0],
        ] as const) {
          for (let i = 0; i < 3; i++)
            for (const t of [i / 3, (i + 1) / 3]) {
              const dir = sceneryCellDirection(
                body.radius,
                tile,
                ax + (bx - ax) * t,
                ay + (by - ay) * t,
                tile.lod === 'regional',
              );
              dir.multiplyScalar(body.radius + terrainHeight(body, dir) + 4);
              point(dir.x, dir.y, dir.z);
            }
        }
      }
      color.set('#fff9ec');
      point(ground.x, ground.y, ground.z);
      point(prediction.x, prediction.y, prediction.z);
    } else {
      for (const { tile, instances } of ready) {
        if (tile.lod !== 'local') continue;
        for (const item of instances) {
          const [x, y, z] = item.position;
          color.set(
            item.kind === 'broadleaf'
              ? '#68e886'
              : item.kind === 'conifer'
                ? '#6aaeff'
                : item.kind === 'rock' || item.kind === 'crystal'
                  ? '#e9b960'
                  : '#e98dc1',
          );
          const extension = 1 + (item.height + 5) / body.radius;
          point(x, y, z);
          point(x * extension, y * extension, z * extension);
        }
      }
    }
    geometry.setDrawRange(0, count);
    positions.needsUpdate = colors.needsUpdate = true;
  }
  return {
    lines,
    update,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
