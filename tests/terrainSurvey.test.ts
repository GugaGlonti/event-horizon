import { type BufferGeometry, LineSegments, type Material, Mesh, Points, Raycaster } from 'three';
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { MARINA } from '@/engine/planetary/cityPlan';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { naturalTerrainHeight, terrainHeight } from '@/engine/planetary/terrain';
import { defaultGrowth } from '@/engine/planetary/urbanGrowth';
import { transitLine } from '@/engine/planetary/urbanTransit';
import { SYSTEMS } from '@/engine/world/systems';
import { buildTerrainSurvey, terrainModes } from '@/features/structures/terrainSurvey';
import { SurveyArea } from '@/features/structures/terrainSurveyArea';
import { divisions, stride } from '@/features/structures/terrainSurveyField';

const locations = SYSTEMS.flatMap((s) =>
  s.bodies.flatMap((body) =>
    (body.settlements ?? []).flatMap((city) => (transitLine(city) ? [{ body, city }] : [])),
  ),
);
describe('City terrain inspection', () => {
  it('counts projected footprints once even when features coincide or swap order', () => {
    for (const direction of [1, -1]) {
      const area = new SurveyArea(384);
      const features = [
        () => area.plot('other', 0, 0, 20, 20),
        () => area.plot('vegetation', 0, 0, 18, 18),
        () => area.plot('water', 0, 0, 16, 16),
        () => area.plot('streets', 0, 0, 4, 12, Math.PI / 2),
        () => area.plot('buildings', 0, 0, 8, 2),
        () => area.plot('buildings', 0, 0, 4, 2),
      ];
      for (const draw of direction === 1 ? features : features.reverse()) draw();
      expect(area.result()).toEqual({
        actual: 400,
        cellSize: 1,
        buildings: 16,
        streets: 32,
        water: 208,
        vegetation: 68,
        other: 76,
      });
    }
  });

  it('estimates the retained marina without adding adjacent sea or undeveloped lots', () => {
    const city = locations.find(({ city }) => city.id === 'pelagos-capital-0')?.city;
    if (!city) throw Error('Missing Helios');
    const area = new SurveyArea(city.radius * 1.35);
    area.water(city);
    const exact =
      0.5 *
      city.radius ** 2 *
      (MARINA.outer ** 2 - MARINA.inner ** 2) *
      (MARINA.end - MARINA.start);
    expect(area.result().actual / exact).toBeCloseTo(1, 2);
  });

  it.each(locations)(
    'uses the production surface and releases shared resources at $city.name',
    ({ body, city }) => {
      const snapshot = JSON.stringify(body);
      const survey = buildTerrainSurvey(body, city);
      expect(JSON.stringify(body)).toBe(snapshot);
      const m = survey.metrics;
      expect(m.actual).toBe(m.buildings + m.streets + m.vegetation + m.water + m.other);
      expect(m.graded).toBe(m.fill + m.cut);
      expect(m.graded).toBeGreaterThan(0);
      expect(m.graded).toBeLessThan((2 * survey.radius) ** 2);
      expect(m.actual).toBeLessThan(Math.PI * city.radius ** 2);
      expect(m.buildingCount).toBe(generateCityLayout(city).buildings.length);
      expect(Object.values(m).every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      const up = surfaceDirection(city.latitude, city.longitude);
      const frame = tangentFrame(up);
      const r = body.radius + city.elevation;
      for (const [name, query] of [
        ['natural', naturalTerrainHeight],
        ['engineered', terrainHeight],
      ] as const) {
        const shape = survey.layers[name].getObjectByName(`${name} relief`);
        if (!(shape instanceof Mesh)) throw Error('Missing relief');
        const p = shape.geometry.getAttribute('position');
        for (const i of [
          0,
          stride * 31 + 76,
          Math.floor((stride * stride) / 2),
          stride * stride - 1,
        ]) {
          const v = new Vector3(p.getX(i), r, p.getZ(i)).applyQuaternion(frame).normalize();
          expect(p.getY(i)).toBeCloseTo((body.radius + query(body, v)) * v.dot(up) - r, 2);
        }
      }
      const geometries = new Set<BufferGeometry>(),
        materials = new Set<Material>();
      for (const name of terrainModes) {
        let triangles = 0;
        survey.layers[name].traverse((obj) => {
          if (!(obj instanceof Mesh || obj instanceof LineSegments || obj instanceof Points))
            return;
          const geom: BufferGeometry = obj.geometry;
          geometries.add(geom);
          materials.add(obj.material);
          expect(geom.getAttribute('position').array.every(Number.isFinite)).toBe(true);
          if (obj instanceof Mesh)
            triangles += (geom.index?.count ?? geom.getAttribute('position').count) / 3;
        });
        expect(triangles).toBeGreaterThan(divisions ** 2);
        expect(triangles).toBeLessThan(110000);
      }
      let disposed = 0;
      for (const obj of [...geometries, ...materials])
        obj.addEventListener('dispose', () => disposed++);
      survey.dispose();
      survey.dispose();
      expect(disposed).toBe(geometries.size + materials.size);
    },
  );
  it('keeps the Haven ferry channel continuous below the terrain grid resolution', () => {
    const entry = locations.find(({ city }) => city.id === 'pelagos-regional-2');
    if (!entry) throw Error('Missing canal');
    const { body, city } = entry;
    const line = transitLine(city);
    if (!line) throw Error('Missing ferry');
    const survey = buildTerrainSurvey(body, city);
    try {
      const liquids = survey.layers.water.getObjectByName('Shoreline');
      if (!liquids) throw Error('Missing shoreline');
      const ray = new Raycaster();
      ray.ray.direction.set(0, -1, 0);
      for (let z = line.b; z <= line.a; z += 7) {
        ray.ray.origin.set(line.x, 100, z);
        const water = ray.intersectObject(liquids).find((hit) => hit.object instanceof Mesh);
        expect(water?.point.y).toBeCloseTo(-1, 4);
      }
    } finally {
      survey.dispose();
    }
  });
  it('rebuilds the survey from the selected growth plan and leaves the catalogue intact', () => {
    const entry = locations.find(({ city }) => city.id === 'pelagos-capital-0');
    if (!entry) throw Error('Missing survey site');
    const { body, city } = entry;
    const growth = { ...defaultGrowth, stage: 1, density: 0.3, pattern: 'grid' } as const;
    const preview = buildTerrainSurvey(body, city, growth);
    const planned = generateCityLayout({ ...city, growth });
    expect(preview.metrics.buildingCount).toBe(planned.buildings.length);
    expect(planned.buildings.length).toBeLessThan(generateCityLayout(city).buildings.length);
    expect(preview.layers.foundations.getObjectByName('Foundation plates')?.children.length).toBe(
      1,
    );
    expect(city.growth).not.toEqual(growth);
    preview.dispose();
  });
});
