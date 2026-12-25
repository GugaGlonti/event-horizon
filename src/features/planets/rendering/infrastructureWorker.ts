import { Vector3 } from '@/engine/math/linear';
import { generateTransportRoutes } from '@/engine/planetary/cities';
import { terrainHeight } from '@/engine/planetary/terrain';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

const HALF_WIDTH = 7;

export function buildInfrastructure(body: CelestialDefinition) {
  const positions: number[] = [];
  const indices: number[] = [];
  const sea = body.ocean?.level ?? -Infinity;
  const point = new Vector3(),
    next = new Vector3(),
    tangent = new Vector3();
  const side = new Vector3(),
    center = new Vector3(),
    edge = new Vector3();
  for (const route of generateTransportRoutes(body)) {
    const base = positions.length / 3;
    let row = 0;
    for (let i = 0; i < route.points.length; i++) {
      const current = route.points[i];
      if (!current) continue;
      const following = route.points[i + 1];
      point.fromArray(current);
      next.fromArray(following ?? current);
      tangent
        .fromArray(following ?? current)
        .sub(center.fromArray(route.points[Math.max(0, i - 1)] ?? current));
      const subdivisions = following
        ? Math.min(4, Math.max(1, Math.ceil(point.distanceTo(next) / 85)))
        : 1;
      for (let step = 0; step < subdivisions; step++) {
        center
          .copy(point)
          .lerp(next, step / subdivisions)
          .normalize();
        side.crossVectors(center, tangent).normalize().multiplyScalar(HALF_WIDTH);
        for (const sign of [1, -1]) {
          edge.copy(center).multiplyScalar(body.radius).addScaledVector(side, sign).normalize();
          const elevation = Math.max(terrainHeight(body, edge), sea + 6) + 2;
          edge.multiplyScalar(body.radius + elevation);
          positions.push(edge.x, edge.y, edge.z);
        }
        if (row > 0) {
          const a = base + (row - 1) * 2,
            b = a + 2;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
        row++;
      }
    }
  }
  return { vertices: new Float32Array(positions), triangles: new Uint16Array(indices) };
}
