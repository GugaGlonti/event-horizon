import { type BufferGeometry, InstancedMesh, type Material, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { approachPaving, cityPaving, PAVING_STRIDE } from '@/engine/planetary/cityPaving';
import { type Street, yawRotation } from '@/engine/planetary/cityPlan';
import { gradeAt } from '@/engine/planetary/earthworks';
import { surveyHeight } from '@/engine/planetary/landSurvey';
import type { Foundation } from '@/engine/planetary/urbanGrowth';
import { SYSTEMS } from '@/engine/world/systems';
import {
  cityConstruction,
  disposeConstruction,
  roadMatrix,
} from '@/features/planets/rendering/cityConstruction';

const cities = SYSTEMS.flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? []));
function cityAt(id: string) {
  const city = cities.find((c) => c.id === id);
  if (!city?.survey) throw Error('Missing surveyed city');
  return city;
}

describe('Surveyed street and foundation geometry', () => {
  it.each([-0.17, 0, 0.24])('places both road edges and the crown at grade %f', (grade) => {
    const yaw = 1.263,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const road: Street = {
      center: [50, -17, 60],
      size: [75, 0.24, 7],
      orientation: yawRotation(yaw),
      grade,
    };
    const m = roadMatrix(road, new Matrix4());
    for (const t of [-0.5, 0, 0.5])
      for (const v of [-0.5, 0.5]) {
        const p = new Vector3(t, 0.5, v).applyMatrix4(m);
        expect(p.x).toBeCloseTo(50 + 75 * t * c + 7 * v * s);
        expect(p.y).toBeCloseTo(-17 + 0.12 + 75 * t * grade);
        expect(p.z).toBeCloseTo(60 - 75 * t * s + 7 * v * c);
      }
    const n = new Vector3(0, 1, 0).transformDirection(m);
    expect(n.dot(new Vector3(1, 0, 0).transformDirection(m))).toBeCloseTo(0);
  });

  it('partitions crossing coplanar decks once and preserves the lower level', () => {
    const city = cityAt('rime-regional-0');
    const slab: Foundation = {
      id: 'a',
      kind: 'public',
      center: [0, 0, 0],
      width: 40,
      depth: 4,
      yaw: 0,
      bottom: -2,
      stage: 1,
    };
    const { vertices, indices, sources } = cityPaving(
      city,
      [],
      [
        slab,
        { ...slab, id: 'b', yaw: Math.PI / 4 },
        { ...slab, id: 'covered' },
        { ...slab, id: 'lower', center: [0, -4, 0] },
      ],
    );
    expect(sources.map((s) => s.id)).toEqual(['lot/a', 'lot/b', 'lot/lower']);
    const p = (i: number) => new Vector3().fromArray(vertices, (indices[i] ?? 0) * PAVING_STRIDE);
    let area = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const a = p(i),
        normal = p(i + 1)
          .sub(a)
          .cross(p(i + 2).sub(a));
      expect(normal.y).toBeGreaterThan(0);
      area += normal.y / 2;
    }
    expect(area).toBeCloseTo(3 * 160 - 16 * Math.SQRT2, 4);
  });

  it.each(['pelagos-capital-0', 'pelagos-regional-2', 'rime-regional-0'])(
    'keeps bounded, inspection-ready supports and closes the approach in %s',
    (id) => {
      const city = cityAt(id),
        layout = generateCityLayout(city),
        root = cityConstruction(city, layout, true);
      const paving = cityPaving(city, layout.blocks);
      expect(paving.sources.some((s) => s.id === 'lot/port')).toBe(true);
      expect(paving.vertices.every(Number.isFinite)).toBe(true);
      const apron = approachPaving(city);
      if (apron) {
        const port = layout.foundations?.find((f) => f.kind === 'port');
        expect(port?.center[2]).toBe(apron.centerZ);
        expect(port?.depth).toBe(2 * apron.halfLength);
        expect(apron.height).toBeCloseTo(0.34);
      }
      const ids = new Set<string>(),
        m = new Matrix4(),
        resources = new Set<BufferGeometry | Material>();
      let tris = 0,
        farTris = 0,
        disposed = 0,
        piers = 0;
      for (const mesh of root.children) {
        if (!(mesh instanceof InstancedMesh)) throw new Error('Unbatched geometry');
        expect(mesh.userData.mask.ids).toEqual(mesh.userData.ids);
        expect(mesh.count).toBeLessThanOrEqual(2048);
        const count =
          (mesh.count *
            (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count)) /
          3;
        tris += count;
        if (!mesh.userData.detailRadius) farTris += count;
        resources.add(mesh.geometry);
        resources.add(mesh.material);
        for (let i = 0; i < mesh.count; i++) {
          const key: string = mesh.userData.ids[i];
          ids.add(key);
          mesh.getMatrixAt(i, m);
          if (!m.elements.every(Number.isFinite) || m.determinant() <= 0) throw Error(key);
          if (key.startsWith('foundation/Pier#')) {
            const foot = new Vector3(0, -0.5, 0).applyMatrix4(m);
            expect(foot.y).toBeLessThanOrEqual(
              (gradeAt(city, foot.x, foot.z, surveyHeight(city, foot.x, foot.z)) ??
                surveyHeight(city, foot.x, foot.z)) + 0.01,
            );
            piers++;
          }
        }
      }
      if (city.id === 'rime-regional-0') expect(piers).toBeGreaterThan(0);
      else expect(piers).toBe(0);
      expect(root.children.length).toBeLessThanOrEqual(6);
      expect(tris).toBeLessThan(57000);
      expect(farTris).toBeLessThan(32000);
      expect(root.userData.bytes).toBeLessThan(256 * 1024);
      expect([...ids].some((v) => v.startsWith('street/Drain#'))).toBe(true);
      expect(ids.has('foundation/Approach slab#apron')).toBe(!!apron);
      for (const r of resources) r.addEventListener('dispose', () => disposed++);
      disposeConstruction(root);
      expect(disposed).toBe(resources.size);
    },
  );
});
