import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection } from './coordinates';
import { describeSurface } from './surfaceDescription';
import { surfaceHeight, terrainHeight, terrainNormal, terrainPoint } from './terrain';

export interface TerrainPatch {
  face: number;
  level: number;
  x: number;
  y: number;
}
export const patchKey = (p: TerrainPatch) => `${p.face}/${p.level}/${p.x}/${p.y}`;
export function cubeDirection(face: number, u: number, v: number, out = new Vector3()) {
  switch (face) {
    case 0:
      out.set(1, v, -u);
      break;
    case 1:
      out.set(-1, v, u);
      break;
    case 2:
      out.set(u, 1, -v);
      break;
    case 3:
      out.set(u, -1, v);
      break;
    case 4:
      out.set(u, v, 1);
      break;
    default:
      out.set(-u, v, -1);
  }
  return out.normalize();
}
/** Inverse of the projected face basis. Callers select a face facing the point. */
export function cubeFaceUV(face: number, p: Readonly<Vector3>) {
  switch (face) {
    case 0:
    case 1:
      return { u: -p.z / p.x, v: p.y / Math.abs(p.x) };
    case 2:
    case 3:
      return { u: p.x / Math.abs(p.y), v: -p.z / p.y };
    default:
      return { u: p.x / p.z, v: p.y / Math.abs(p.z) };
  }
}

export function cubeFaceIndex(direction: Readonly<Vector3>) {
  const { x, y, z } = direction;
  const ax = Math.abs(x),
    ay = Math.abs(y),
    az = Math.abs(z);
  if (ax >= ay && ax >= az) return x >= 0 ? 0 : 1;
  if (ay >= az) return y >= 0 ? 2 : 3;
  return z >= 0 ? 4 : 5;
}

export function terrainDepthAt(patches: Iterable<TerrainPatch>, direction: Readonly<Vector3>) {
  const face = cubeFaceIndex(direction);
  const { u, v } = cubeFaceUV(face, direction);
  for (const patch of patches) {
    if (patch.face !== face) continue;
    const side = 2 ** patch.level;
    const x = Math.min(side - 1, Math.floor((u + 1) * side * 0.5));
    const y = Math.min(side - 1, Math.floor((v + 1) * side * 0.5));
    if (patch.x === x && patch.y === y) return patch.level;
  }
  return -1;
}

export function patchChildren(p: TerrainPatch): TerrainPatch[] {
  return [0, 1, 2, 3].map((i) => ({
    face: p.face,
    level: p.level + 1,
    x: p.x * 2 + (i % 2),
    y: p.y * 2 + Math.floor(i / 2),
  }));
}
export const terrainRoots = (): TerrainPatch[] =>
  Array.from({ length: 6 }, (_, face) => ({ face, level: 0, x: 0, y: 0 }));
export interface TerrainView {
  /** Half the drawing-buffer height divided by tan(vertical FOV / 2). */
  pixelsPerRadian: number;
  errorPixels: number;
  maxDepth?: number;
  direction: Readonly<Vector3>;
  /** Sine of the angle from the view axis to a corner of the frustum. */
  cornerSin: number;
  cornerCos: number;
  /** Split patches from the previous selection receive a modest merge margin. */
  previousSplits?: ReadonlySet<string>;
  /** Bounded body-local future eye. The current view still determines visibility. */
  lead?: Readonly<Vector3>;
}

const harbours = new WeakMap<CelestialDefinition, Vector3[]>();
function harbourSites(body: CelestialDefinition) {
  const cached = harbours.get(body);
  if (cached) return cached;
  const cuts = (body.settlements ?? []).flatMap((city) =>
    city.survey?.design.projects.some((p) => p.treatment === 'channel')
      ? [
          surfaceDirection(city.latitude, city.longitude).multiplyScalar(
            body.radius + city.elevation,
          ),
        ]
      : [],
  );
  harbours.set(body, cuts);
  return cuts;
}

/** Keep coarse coverage everywhere. Spend the subdivision budget on visible projected error. */
export function selectTerrainPatches(
  body: CelestialDefinition,
  camera: Readonly<Vector3>,
  budget = 150,
  view?: TerrainView,
) {
  const leaves = terrainRoots();
  const center = new Vector3(),
    toPatch = new Vector3(),
    closest = new Vector3();
  const faceDepth = [camera.x, -camera.x, camera.y, -camera.y, camera.z, -camera.z];
  const faceView = faceDepth.map((depth, face) => (depth > 1 ? cubeFaceUV(face, camera) : null));
  const cameraRadius = camera.length();
  const relief = body.terrain?.relief ?? 0;
  const resolution = body.terrain?.patchResolution ?? 16;
  const outer = body.radius + relief;
  const maxDepth = Math.min(body.terrain?.maxLevel ?? 0, view?.maxDepth ?? Infinity);
  if (view && cameraRadius > outer) {
    const bearing = Math.acos(
      Math.max(-1, Math.min(1, -camera.dot(view.direction) / cameraRadius)),
    );
    if (bearing > Math.asin(outer / cameraRadius) + Math.asin(view.cornerSin)) return leaves;
  }
  // The cut harbour floor can be sixty metres below its rim. Prioritise
  // samples there while the outlet and quay are resolvable on screen.
  const cuts = harbourSites(body);
  const error = (patch: TerrainPatch) => {
    if (patch.level >= maxDepth) return 0;
    const size = 2 / 2 ** patch.level;
    const u0 = -1 + patch.x * size,
      v0 = -1 + patch.y * size;
    cubeDirection(patch.face, -1 + (patch.x + 0.5) * size, -1 + (patch.y + 0.5) * size, center);
    const span = body.radius * size;
    if (patch.level > 0) {
      const conservativeAngle = size * 0.72;
      // Beyond the conservative horizon, leave the parent in place without requesting children.
      if (
        center.dot(camera) + cameraRadius * conservativeAngle <
        body.radius - Math.sqrt((body.radius + relief) ** 2 - body.radius ** 2)
      )
        return 0;
    }
    center.multiplyScalar(body.radius + (patch.level > 4 ? terrainHeight(body, center) : 0));
    toPatch.subVectors(center, camera);
    const range = toPatch.length();
    const bounds = span * 0.74 + Math.min(relief, span * 0.65);
    const uv = faceView[patch.face];
    let separationFromSurface = range - span * 0.32;
    if (uv) {
      cubeDirection(
        patch.face,
        Math.max(u0, Math.min(u0 + size, uv.u)),
        Math.max(v0, Math.min(v0 + size, uv.v)),
        closest,
      );
      closest.multiplyScalar(body.radius + surfaceHeight(body, closest));
      separationFromSurface = closest.distanceTo(camera);
    }
    const lead = view?.lead;
    // Keep detail where the camera is now. Bias only patches that are closer ahead.
    const advance = lead ? Math.max(0, range - center.distanceTo(lead)) * 0.72 : 0;
    const distance = Math.max(12, separationFromSurface * 0.37, separationFromSurface - advance);
    if (view) {
      const cosine = toPatch.dot(view.direction) / Math.max(1, range);
      const separation =
        range *
        (Math.sqrt(Math.max(0, 1 - cosine * cosine)) * view.cornerCos - cosine * view.cornerSin);
      const nearby = range < bounds + 150;
      if (!nearby && (cosine < -view.cornerSin || separation > bounds)) return 0;
    }
    const cell = span / resolution;
    const chordError = cell ** 2 / (8 * body.radius);
    const reliefError = Math.min((body.terrain?.baseRelief ?? relief) * 0.18, cell * 0.17);
    const cutting =
      cell > 9 &&
      patch.level >= 5 &&
      cuts.some((c) => center.distanceToSquared(c) < (1500 + span * 0.7) ** 2);
    const projected =
      ((chordError + reliefError * (cutting ? 3.5 : 1)) * (view?.pixelsPerRadian ?? 810)) /
      distance;
    return view?.previousSplits?.has(patchKey(patch)) ? projected * 1.18 : projected;
  };
  const errors = leaves.map(error);
  while (leaves.length + 3 <= budget) {
    let best = -1;
    let score = view?.errorPixels ?? 3;
    for (let i = 0; i < errors.length; i++) {
      const priority = errors[i] ?? 0;
      if (priority > score) {
        best = i;
        score = priority;
      }
    }
    const parent = leaves[best];
    if (!parent) break;
    const children = patchChildren(parent);
    leaves.splice(best, 1, ...children);
    errors.splice(best, 1, ...children.map(error));
  }
  return leaves;
}
export function terrainSplitKeys(leaves: readonly TerrainPatch[]) {
  const splits = new Set<string>();
  for (const leaf of leaves) {
    let { level, x, y } = leaf;
    while (level > 0) {
      level--;
      x >>= 1;
      y >>= 1;
      const key = patchKey({ face: leaf.face, level, x, y });
      if (splits.has(key)) break;
      splits.add(key);
    }
  }
  return splits;
}
export interface PatchMesh {
  anchor: [number, number, number];
  positions: Float32Array<ArrayBuffer>;
  coarse: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  elevations: Float32Array<ArrayBuffer>;
  directions: Float32Array<ArrayBuffer>;
  cover: Float32Array<ArrayBuffer>;
  climate: Float32Array<ArrayBuffer>;
  wetness: Uint8Array<ArrayBuffer>;
  indices: Uint16Array<ArrayBuffer>;
}
/** Patch-local floats; all large-coordinate subtraction happens first in CPU doubles. */
export function buildTerrainPatch(body: CelestialDefinition, patch: TerrainPatch): PatchMesh {
  const resolution = body.terrain?.patchResolution ?? 16;
  const width = resolution + 1,
    gridCount = width * width;
  const count = gridCount + width * 4;
  const positions = new Float32Array(count * 3),
    coarse = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3),
    elevations = new Float32Array(count);
  const directions = new Float32Array(count * 3),
    cover = new Float32Array(count * 4),
    climate = new Float32Array(count * 4);
  const wetness = new Uint8Array(count);
  const size = 2 / 2 ** patch.level,
    u0 = -1 + patch.x * size,
    v0 = -1 + patch.y * size;
  const anchor = terrainPoint(body, cubeDirection(patch.face, u0 + size / 2, v0 + size / 2));
  const point = new Vector3(),
    normal = new Vector3();
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x,
        direction = cubeDirection(
          patch.face,
          u0 + (x / resolution) * size,
          v0 + (y / resolution) * size,
        );
      terrainPoint(body, direction, point);
      elevations[i] = point.length() - body.radius;
      terrainNormal(body, direction, normal);
      normals.set(normal.toArray(), i * 3);
      directions.set(direction.toArray(), i * 3);
      const description = describeSurface(
        body,
        direction,
        elevations[i],
        1 - normal.dot(direction),
      );
      cover.set(description.cover, i * 4);
      climate.set(
        [description.forest, description.lava, description.pigment, description.cultivation],
        i * 4,
      );
      wetness[i] = Math.round(description.wetness * 255);
      positions.set(point.sub(anchor).toArray(), i * 3);
    }
  // Parent vertices coincide with every second child sample. Reuse those heights.
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const cx = Math.floor(x / 2) * 2,
        cy = Math.floor(y / 2) * 2;
      const fx = (x - cx) / 2,
        fy = (y - cy) / 2;
      const a = (cy * width + cx) * 3,
        b = (cy * width + Math.min(resolution, cx + 2)) * 3;
      const c = (Math.min(resolution, cy + 2) * width + cx) * 3;
      const d = (Math.min(resolution, cy + 2) * width + Math.min(resolution, cx + 2)) * 3;
      for (let axis = 0; axis < 3; axis++) {
        const pa = positions[a + axis] ?? 0,
          pb = positions[b + axis] ?? 0;
        const pc = positions[c + axis] ?? 0,
          pd = positions[d + axis] ?? 0;
        coarse[(y * width + x) * 3 + axis] =
          fx + fy <= 1
            ? pa + (pb - pa) * fx + (pc - pa) * fy
            : pd + (pc - pd) * (1 - fx) + (pb - pd) * (1 - fy);
      }
    }
  const indices: number[] = [];
  for (let y = 0; y < resolution; y++)
    for (let x = 0; x < resolution; x++) {
      const a = y * width + x,
        b = a + 1,
        c = a + width,
        d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  // Radial skirts close mixed-level boundaries on all six faces without T-junction holes.
  for (let edge = 0; edge < 4; edge++)
    for (let k = 0; k < width; k++) {
      const source =
        edge === 0
          ? k
          : edge === 1
            ? k * width + resolution
            : edge === 2
              ? resolution * width + resolution - k
              : (resolution - k) * width;
      const index = gridCount + edge * width + k;
      point
        .fromArray(positions.subarray(source * 3, source * 3 + 3))
        .add(anchor)
        .normalize();
      const depth = Math.max(4, body.radius * size * 0.024);
      for (let axis = 0; axis < 3; axis++) {
        const offset = (point.toArray()[axis] ?? 0) * depth;
        positions[index * 3 + axis] = (positions[source * 3 + axis] ?? 0) - offset;
        coarse[index * 3 + axis] = (coarse[source * 3 + axis] ?? 0) - offset;
        normals[index * 3 + axis] = normals[source * 3 + axis] ?? 0;
      }
      elevations[index] = elevations[source] ?? 0;
      directions.set(directions.subarray(source * 3, source * 3 + 3), index * 3);
      cover.set(cover.subarray(source * 4, source * 4 + 4), index * 4);
      climate.set(climate.subarray(source * 4, source * 4 + 4), index * 4);
      wetness[index] = wetness[source] ?? 0;
      if (k < resolution) {
        const nextSource =
          edge === 0
            ? source + 1
            : edge === 1
              ? source + width
              : edge === 2
                ? source - 1
                : source - width;
        indices.push(source, index, nextSource, nextSource, index, index + 1);
      }
    }
  return {
    anchor: anchor.toArray(),
    positions,
    coarse,
    normals,
    elevations,
    directions,
    cover,
    climate,
    wetness,
    indices: new Uint16Array(indices),
  };
}
