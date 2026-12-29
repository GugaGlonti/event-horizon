import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { terrainHeight } from '@/engine/planetary/terrain';
import { urbanFlight } from '@/engine/planetary/urbanFlight';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { transitPose } from '@/engine/planetary/urbanTransit';
import { havenChannels, urbanWater } from '@/engine/planetary/urbanWater';
import { areasFor } from '@/engine/realms/structureAreas';
import { siteScenario, sites } from '@/engine/realms/structureSites';
import { createSurfaceLight } from '@/engine/rendering/surfaceLighting';
import { SYSTEMS } from '@/engine/world/systems';
import { bakeStreetDetail, restoreStreetDetail } from '@/features/planets/rendering/streetDetail';
import { streetFinish } from '@/features/planets/rendering/streetFinish';
import { urbanGeometry } from '@/features/planets/rendering/urbanGeometry';

describe('Shared urban ground and architecture', () => {
  for (const system of SYSTEMS)
    for (const body of system.bodies)
      for (const city of body.settlements ?? []) {
        const p = urbanPlan(city);
        if (!p) continue;
        it(`${city.name} reconstructs all surveyed parts at the same address`, () => {
          const copy = JSON.parse(JSON.stringify(city));
          expect(JSON.parse(JSON.stringify(p))).toEqual(urbanPlan(copy));
          for (const set of [p.solids, p.decks, p.walks, p.flight, p.venues]) {
            const ids = set.map((v) => v.id);
            expect(new Set(ids).size).toBe(ids.length);
          }
          const boxes = system.stations?.find((s) => s.id === `${city.id}-spaceport`)?.boxes;
          expect(boxes?.length).toBeLessThanOrEqual(512);
          expect(boxes?.filter((b) => b.urbanId)).toEqual(urbanFlight(copy));
          const site = sites.find((s) => s.id === p.profile);
          if (!site) throw Error('Missing lab entry');
          const areas = areasFor(site);
          const walking =
            areas.find((a) => a.id === 'transit')?.views.filter((v) => 'anchor' in v) ?? [];
          expect(walking).toHaveLength(2);
          for (const [i, view] of walking.entries()) {
            const start = siteScenario(site, view, 'Day');
            expect(start.streetStart).toBe(true);
            expect(transitPose(p.line, (start.time ?? 0) + 2)).toMatchObject({ stop: i, open: 1 });
          }
        });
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
                incident: createSurfaceLight(),
                night: { value: 0 },
                supply: { value: 1 },
                faction: { value: 0 },
                time: { value: 0 },
              });
              expect(map.image.data?.length).toBe(256 * 256 * 4);
              expect(map.image.data?.some((v) => v > 0)).toBe(true);
              const transfer: ArrayBuffer[] = [];
              const worker = bakeStreetDetail(structuredClone(p), true, transfer);
              const result = structuredClone(worker, { transfer });
              expect(worker.mask.byteLength).toBe(0);
              expect(result.mask.every((v, i) => v === map.image.data?.[i])).toBe(true);
              const restored = restoreStreetDetail(result);
              expect(restored).toHaveLength(meshes.length);
              for (const [i, g] of restored.entries()) {
                const expected = meshes[i];
                if (!expected) throw Error('Missing reference batch');
                expect(g.userData).toEqual(expected.userData);
                expect(g.boundingSphere).toEqual(expected.boundingSphere);
                expect(g.index?.array.constructor).toBe(expected.index?.array.constructor);
                expect(g.index?.count).toBe(expected.index?.count);
                expect(g.index?.array.every((v, k) => v === expected.index?.array[k])).toBe(true);
                for (const key of Object.keys(expected.attributes)) {
                  const attribute = g.getAttribute(key);
                  const source = expected.getAttribute(key);
                  expect(attribute.normalized).toBe(source.normalized);
                  expect(attribute.array.constructor).toBe(source.array.constructor);
                  expect(attribute.count).toBe(source.count);
                  expect(attribute.array.every((v, k) => v === source.array[k])).toBe(true);
                }
                g.dispose();
              }
              map.dispose();
            }
            for (const mesh of meshes) mesh.dispose();
          }
          expect(JSON.stringify(p)).toEqual(original);
        });
        if (p.profile !== 'haven') continue;
        it('keeps ferry and bridge channels wet and building centres and corners dry on the rotating body', () => {
          const frame = tangentFrame(surfaceDirection(city.latitude, city.longitude));
          const depth = (x: number, z: number) => {
            const d = new Vector3(x, body.radius + city.elevation, z)
              .applyQuaternion(frame)
              .normalize();
            return waterLevel(body, d) - terrainHeight(body, d);
          };
          for (const [l, r, t, b] of havenChannels) {
            const x = (l + r) / 2,
              z = p.pad + (t + b) / 2;
            expect(urbanWater(city, x, z)).toBe(true);
            expect(depth(x, z)).toBeGreaterThan(2.5);
          }
          for (let z = p.line.b; z <= p.line.a; z += 2)
            expect(depth(p.line.x, z)).toBeCloseTo(3, 3);
          for (const {
            center: [x, , z],
            id,
            size: [w, , d],
            orientation: [, s, , h] = [0, 0, 0, 1],
          } of generateCityLayout(city).buildings) {
            expect(depth(x, z), id).toBeLessThan(0);
            const cos = 1 - 2 * s * s,
              sin = 2 * s * h;
            for (const a of [-w / 2, w / 2])
              for (const b of [-d / 2, d / 2])
                expect(depth(x + a * cos + b * sin, z + b * cos - a * sin), id).toBeLessThan(0);
          }
        });
      }
});
