import { Vector3 } from '@/engine/math/linear';
import { cubeDirection, cubeFaceUV, patchKey, type TerrainPatch } from './terrainLod';

export function cubeFaceCoordinates(p: Readonly<Vector3>) {
  const x = Math.abs(p.x),
    y = Math.abs(p.y),
    z = Math.abs(p.z);
  if (x >= y && x >= z) return { face: p.x > 0 ? 0 : 1, u: -p.z / p.x, v: p.y / x };
  if (y >= z) return { face: p.y > 0 ? 2 : 3, u: p.x / y, v: -p.z / p.y };
  return { face: p.z > 0 ? 4 : 5, u: p.x / p.z, v: p.y / z };
}

interface EdgePatch {
  patch: TerrainPatch;
  anchor: Readonly<Vector3>;
  positions: Float32Array;
}

const edges = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** Resolve each edge's coarser owner, including across cube faces. */
export function terrainEdgeSources(patch: TerrainPatch, leaves: ReadonlyMap<string, EdgePatch>) {
  const span = 2 / 2 ** patch.level;
  const u0 = patch.x * span - 1;
  const v0 = patch.y * span - 1;
  const direction = new Vector3();
  return edges.map(([dx, dy]) => {
    // All coarser boundaries align with this fine edge, so one midpoint lookup suffices.
    const neighbor = cubeFaceCoordinates(
      cubeDirection(
        patch.face,
        u0 + span * (0.5 + dx * 0.50001),
        v0 + span * (0.5 + dy * 0.50001),
        direction,
      ),
    );
    for (let level = 0; level < patch.level; level++) {
      const tiles = 2 ** level;
      const x = Math.min(tiles - 1, Math.max(0, Math.floor((neighbor.u + 1) * 0.5 * tiles)));
      const y = Math.min(tiles - 1, Math.max(0, Math.floor((neighbor.v + 1) * 0.5 * tiles)));
      const source = leaves.get(patchKey({ face: neighbor.face, level, x, y }));
      if (source) return source;
    }
    return undefined;
  });
}

/** Project each fine edge onto the actual visible coarse triangles. */
export function stitchTerrainEdges(
  entry: EdgePatch,
  leaves: ReadonlyMap<string, EdgePatch>,
  resolution: number,
  out: Float32Array,
  sources = terrainEdgeSources(entry.patch, leaves),
) {
  out.set(entry.positions);
  const { patch, anchor } = entry;
  const span = 2 / 2 ** patch.level;
  const u0 = patch.x * span - 1;
  const v0 = patch.y * span - 1;
  const width = resolution + 1;
  const direction = new Vector3();
  for (const [edge, [dx, dy]] of edges.entries()) {
    const source = sources[edge];
    if (!source) continue;
    const { face, level, x, y } = source.patch;
    const tiles = 2 ** level;
    for (let i = 0; i <= resolution; i++) {
      const col = dx < 0 ? 0 : dx > 0 ? resolution : i;
      const row = dy < 0 ? 0 : dy > 0 ? resolution : i;
      cubeDirection(
        patch.face,
        u0 + (span * col) / resolution,
        v0 + (span * row) / resolution,
        direction,
      );
      const { u, v } = cubeFaceUV(face, direction);
      const coarseX = Math.max(0, Math.min(resolution, ((u + 1) * 0.5 * tiles - x) * resolution));
      const coarseY = Math.max(0, Math.min(resolution, ((v + 1) * 0.5 * tiles - y) * resolution));
      const fixedX = Math.abs(coarseX - Math.round(coarseX)) < 1e-5;
      const floorX = fixedX ? Math.round(coarseX) : Math.floor(coarseX);
      const floorY = fixedX ? Math.floor(coarseY) : Math.round(coarseY);
      const a = (floorY * width + floorX) * 3;
      const b = fixedX
        ? (Math.min(resolution, floorY + 1) * width + floorX) * 3
        : (floorY * width + Math.min(resolution, floorX + 1)) * 3;
      const t = fixedX ? coarseY - floorY : coarseX - floorX;
      const destination = (row * width + col) * 3;
      for (const [axis, offset] of [
        source.anchor.x - anchor.x,
        source.anchor.y - anchor.y,
        source.anchor.z - anchor.z,
      ].entries()) {
        const start = source.positions[a + axis] ?? 0;
        const value = start + ((source.positions[b + axis] ?? 0) - start) * t + offset;
        const skirtIndex =
          (width * width + edge * width + (edge < 2 ? i : resolution - i)) * 3 + axis;
        out[skirtIndex] =
          (out[skirtIndex] ?? 0) + value - (entry.positions[destination + axis] ?? 0);
        out[destination + axis] = value;
      }
    }
  }
}
