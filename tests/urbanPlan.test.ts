import { describe, expect, it } from 'vitest';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { SYSTEMS } from '@/engine/world/systems';
import { streetFinish } from '@/features/planets/rendering/streetFinish';
import { urbanGeometry } from '@/features/planets/rendering/urbanGeometry';

describe('Shared urban ground and architecture', () => {
  for (const system of SYSTEMS)
    for (const body of system.bodies)
      for (const city of body.settlements ?? []) {
        const p = urbanPlan(city);
        if (!p) continue;
        it(`${city.name} keeps both street LODs in bounded batches and releases its lighting texture`, () => {
          const original = JSON.stringify(p);
          for (const near of [false, true]) {
            const meshes = urbanGeometry(p, near);
            expect(meshes.length).toBeLessThanOrEqual(8);
            let triangles = 0;
            for (const mesh of meshes) {
              triangles += (mesh.index?.count ?? 0) / 3;
              expect(mesh.userData.sources[0].start).toBe(0);
              mesh.computeBoundingSphere();
              expect(Number.isFinite(mesh.boundingSphere?.radius)).toBe(true);
            }
            expect(triangles).toBeLessThan(near ? 115000 : 50000);
            if (near) {
              const { map } = streetFinish(p, meshes, {
                night: { value: 0 },
                supply: { value: 1 },
                faction: { value: 0 },
                time: { value: 0 },
              });
              expect(map.image.data?.length).toBe(256 * 256 * 4);
              expect(map.image.data?.some((v) => v > 0)).toBe(true);
              map.dispose();
            }
            for (const mesh of meshes) mesh.dispose();
          }
          expect(JSON.stringify(p)).toEqual(original);
        });
      }
});
