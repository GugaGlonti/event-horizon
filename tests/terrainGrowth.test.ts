import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { cityRoutes } from '@/engine/planetary/cityRoutes';
import { exposedSpan, foundationSupport, roadSupport } from '@/engine/planetary/citySupports';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { gradeAt } from '@/engine/planetary/earthworks';
import { defaultGrowth, portApproach } from '@/engine/planetary/growthNetwork';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { surveySettlement } from '@/engine/planetary/landSurvey';
import { naturalTerrainHeight, terrainHeight } from '@/engine/planetary/terrain';
import { urbanFlight } from '@/engine/planetary/urbanFlight';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const sites = SYSTEMS.flatMap((system) =>
  system.bodies.flatMap((body) =>
    (body.settlements ?? []).flatMap((city) => (city.survey ? [{ system, body, city }] : [])),
  ),
);
describe.each(sites)('$city.name terrain-led development', ({ system, body, city }) => {
  const p = urbanPlan(city);
  if (!p || !city.survey) throw Error('Missing surveyed port');
  const layout = generateCityLayout(city);
  it('surveys the unmodified body and rebuilds the same plan from worker data', () => {
    const { survey, ...source } = city;
    const rebuilt = surveySettlement({ ...body, settlements: [] }, source, naturalTerrainHeight);
    expect(rebuilt.survey).toEqual(survey);
    expect(generateCityLayout(JSON.parse(JSON.stringify(city)))).toEqual(layout);
    expect(layout.version).toBe(2);
    expect(layout.foundations?.filter((f) => f.id.startsWith('walk/')).length).toBeGreaterThan(50);
  });
  it('keeps unbuilt ground untouched inside the navigation bound', () => {
    const r = body.radius + city.elevation;
    const q = tangentFrame(surfaceDirection(city.latitude, city.longitude));
    const dir = new Vector3();
    let preserved = 0,
      altered = 0;
    for (let i = -23; i <= 23; i++)
      for (let j = -23; j <= 23; j++) {
        if (i * i + j * j > 23 ** 2) continue;
        const x = (i * city.radius) / 23,
          z = (j * city.radius) / 23;
        dir.set(x, r, z).normalize().applyQuaternion(q);
        const before = naturalTerrainHeight(body, dir),
          after = terrainHeight(body, dir);
        if (before === after) preserved++;
        else {
          altered++;
          // A coarse planning sample can lie below a catch slope while the
          // actual ground at the same point rises above it. Check the full
          // terrain query against the works using its original surface.
          const cosine = r / Math.hypot(x, r, z);
          const ground = (body.radius + before) * cosine - r;
          expect(gradeAt(city, x, z, ground)).toBeCloseTo((body.radius + after) * cosine - r, 5);
        }
      }
    expect(altered).toBeGreaterThan(50);
    expect(preserved).toBeGreaterThan(altered);
  });
  it.each(['local', 'grid', 'branching'] as const)(
    'connects each %s growth stage through grade-limited junctions',
    (pattern) => {
      for (const stage of [1, 2, 3, 4] as const) {
        const { links, roads } = cityRoutes(city, p, { ...defaultGrowth, pattern, stage });
        const edges = links.filter((link) => link.stage <= stage);
        const reached = new Set([portApproach(p).join()]);
        const all = new Set(edges.flatMap(({ a, b }) => [a.join(), b.join()]));
        let count = 0;
        while (count !== reached.size) {
          count = reached.size;
          for (const { a, b } of edges)
            if (reached.has(a.join()) || reached.has(b.join())) {
              reached.add(a.join());
              reached.add(b.join());
            }
        }
        expect(reached).toEqual(all);
        expect(roads.length).toBe(edges.length);
        expect(Math.max(...roads.map((r) => Math.abs(r.grade ?? 0)))).toBeLessThanOrEqual(0.120001);
      }
    },
  );
  if (city.id === 'rime-regional-0')
    it('joins streets on the glacier at shared nodes instead of crossing mid-span', () => {
      const { links } = cityRoutes(city, p, defaultGrowth);
      // A graph can be connected even when two roads visually intersect
      // between nodes. The western lookout spans a ravine, not another road.
      const intersections: number[][] = [];
      for (const [i, { a, b }] of links.entries()) {
        const dx = b[0] - a[0],
          dz = b[1] - a[1];
        for (const [j, { a: c, b: d }] of links.entries()) {
          if (j <= i) continue;
          const ux = d[0] - c[0],
            uz = d[1] - c[1];
          const det = dx * uz - dz * ux;
          if (Math.abs(det) < 1e-8) continue;
          const t = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / det;
          const u = ((c[0] - a[0]) * dz - (c[1] - a[1]) * dx) / det;
          if (Math.min(t, u, 1 - t, 1 - u) > 1e-6) intersections.push([i, j]);
        }
      }
      expect(intersections).toEqual([]);
    });
  it('sweeps the complete exposed street length from above and below, and each pier from the side', () => {
    const world = new SystemRuntime(system);
    world.update(930);
    const station = system.stations?.find((st) => st.id === `${city.id}-spaceport`);
    if (!station) throw Error('Missing port');
    const pose = stationPose(world, station);
    const point = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).applyQuaternion(pose.orientation).add(pose.position);
    const up = surfaceDirection(city.latitude, city.longitude);
    const q = tangentFrame(up);
    const r = body.radius + city.elevation;
    const shafts = (layout.foundations ?? []).flatMap((f) => foundationSupport(city, f).piers);
    const missed: string[] = [];
    for (const [i, road] of layout.roads.entries()) {
      shafts.push(...roadSupport(city, road, i).piers);
      const {
        center: [x, y, z],
        size: [length, h],
        orientation: [, s, , c],
        grade = 0,
      } = road;
      for (let d = -length / 2 + 6; d < length / 2 - 5; d++) {
        const a = x + d * (1 - 2 * s * s),
          b = z - d * 2 * s * c,
          top = y + h / 2 + grade * d;
        const dir = new Vector3(a, r, b).normalize().applyQuaternion(q);
        const ground =
          (body.radius + Math.max(waterLevel(body, dir), terrainHeight(body, dir))) * dir.dot(up) -
          r;
        if (top - ground <= 20) continue;
        const above = point(a, top + 9, b),
          below = point(a, top - 9, b);
        if (!traceStation(world, above, below, 5) || !traceStation(world, below, above, 5))
          missed.push(`span/${i} at ${d}`);
      }
    }
    for (const { key, x, z, top, bottom } of shafts) {
      const y = (bottom + top) / 2;
      if (!traceStation(world, point(x - 12, y, z), point(x + 12, y, z), 5)) missed.push(key);
    }
    expect(missed).toEqual([]);
  });
  it('aligns the flight envelope of each exposed span with the walking grade', () => {
    const spans = urbanFlight(city).filter((b) => b.urbanId?.startsWith('span/'));
    if (p.profile === 'rime') expect(spans.length).toBeGreaterThan(0);
    for (const [i, road] of layout.roads.entries())
      if (exposedSpan(city, road))
        expect(spans.some((box) => box.urbanId === `span/${i}`)).toBe(true);
    for (const box of spans) {
      const road = layout.roads[Number(box.urbanId?.split('/')[1])];
      if (!road || !box.orientation) throw Error('Unknown span');
      const q = new Quaternion().fromArray(box.orientation);
      const axis = new Vector3(1, 0, 0).applyQuaternion(q);
      expect(axis.y / Math.hypot(axis.x, axis.z)).toBeCloseTo(road.grade ?? 0, 7);
      const surface = new Vector3(0, box.size[1] / 2, 0).applyQuaternion(q);
      expect(
        box.center[1] +
          surface.y -
          ((road.grade ?? 0) * (surface.x * axis.x + surface.z * axis.z)) /
            Math.hypot(axis.x, axis.z),
      ).toBeCloseTo(road.center[1] + road.size[1] / 2, 6);
    }
  });
});
