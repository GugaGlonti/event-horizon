import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
} from 'three';
import { GARDEN_STRIDE, gardenRows } from '@/engine/planetary/cityGardens';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { cityParks } from '@/engine/planetary/cityParks';
import { foundationSupport, roadSupport } from '@/engine/planetary/citySupports';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { surveyHeight } from '@/engine/planetary/landSurvey';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { transitSolids } from '@/engine/planetary/urbanTransit';
import { havenSolids } from '@/engine/stations/haven';
import { heliosSolids } from '@/engine/stations/helios';
import { rimeFlight } from '@/engine/stations/rime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { type Point, PortBatch } from '@/features/stations/terminalGeometry';
import { SurveyArea } from './terrainSurveyArea';
import { ink } from './terrainSurveySurface';

function layer(name: string, b: PortBatch) {
  const g = new Group();
  g.name = name;
  const geometry = b.build(true);
  if (!geometry.index?.count) geometry.dispose();
  else
    g.add(
      new Mesh(
        geometry,
        new MeshLambertMaterial({
          side: DoubleSide,
          vertexColors: true,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        }),
      ),
    );
  return g;
}

export function overlays(city: SettlementDefinition, radius: number, body: CelestialDefinition) {
  const area = new SurveyArea(radius);
  const layout = generateCityLayout(city),
    streets = urbanPlan(city);
  const footing = new PortBatch(),
    mass = new PortBatch(),
    routes = new PortBatch(),
    plants = new PortBatch();
  const roadLines: number[] = [],
    crowns: number[] = [];
  area.water(city);
  function shafts(batch: PortBatch, piers: ReturnType<typeof roadSupport>['piers']) {
    for (const { x, z, top, bottom, width, c, s } of piers)
      batch.yawBox(
        '#ae805f',
        [x, (bottom + top) / 2, z],
        width,
        top - bottom,
        width,
        Math.atan2(s, c),
      );
  }
  for (const f of layout.foundations ?? []) {
    const {
      center: [x, y, z],
      width,
      depth,
      yaw,
      kind,
    } = f;
    const { slab: h, piers } = foundationSupport(city, f);
    shafts(footing, piers);
    area.plot('other', x, z, width, depth, yaw);
    footing.yawBox(ink.slab, [x, y - h * 0.5, z], width, h, depth, yaw);
    footing.yawBox(
      kind === 'lot' ? '#ffcd81' : '#e1a56d',
      [x, y + 0.025, z],
      width,
      0.05,
      depth,
      yaw,
    );
  }
  for (const { center, size, orientation } of layout.collisionBoxes) {
    const yaw = orientation ? 2 * Math.atan2(orientation[1], orientation[3]) : 0;
    const [x, y, z] = center,
      [w, h, d] = size;
    area.plot('buildings', x, z, w, d, yaw);
    mass.yawBox(ink.roof, [x, y, z], w, h, d, yaw);
  }
  for (const [i, road] of layout.roads.entries()) {
    const {
      center: [x, y, z],
      size: [length, h, width],
      orientation: [, s, , c],
      grade = 0,
      bridge,
    } = road;
    const yaw = 2 * Math.atan2(s, c);
    area.plot('streets', x, z, length, width, yaw);
    const corner = (a: number, b: number): Point => [
      x + (1 - 2 * s * s) * a + 2 * s * c * b,
      y + h * 0.5 + grade * a,
      z + (1 - 2 * s * s) * b - 2 * s * c * a,
    ];
    const u = length * 0.5,
      v = width * 0.5;
    roadLines.push(...corner(-u, 0), ...corner(u, 0));
    shafts(routes, roadSupport(city, road, i).piers);
    routes.face(
      bridge ? ink.transit : ink.street,
      corner(-u, -v),
      corner(-u, v),
      corner(u, v),
      corner(u, -v),
    );
  }
  if (streets) {
    const { pad, profile } = streets;
    const terminal =
      profile === 'helios'
        ? heliosSolids(pad)
        : profile === 'haven'
          ? havenSolids(pad)
          : rimeFlight(pad);
    for (const {
      center: [x, y, z],
      size: [w, h, d],
      orientation,
    } of terminal) {
      const yaw = orientation ? 2 * Math.atan2(orientation[1], orientation[3]) : 0;
      area.plot('buildings', x, z, w, d, yaw);
      mass.yawBox('#dfac71', [x, y, z], w, h, d, yaw);
    }
    for (const {
      center: [x, y, z],
      size: [w, h, d],
      yaw,
    } of streets.venues) {
      area.plot('buildings', x, z, w, d, yaw);
      mass.yawBox(ink.roof, [x, y, z], w, h, d, yaw);
    }
    for (const {
      id,
      center: [x, y, z],
      width,
      depth,
      yaw,
    } of streets.decks) {
      const garden = id === 'gardens';
      area.plot(garden ? 'vegetation' : 'streets', x, z, width, depth, yaw);
      (garden ? plants : routes).yawBox(
        garden ? ink.park : ink.street,
        [x, y - 0.05, z],
        width,
        0.1,
        depth,
        yaw,
      );
    }
    const skyway = streets.flight.filter((f) => f.id.includes('/transit/skyway-'));
    for (const {
      center: [x, y, z],
      size: [w, h, d],
      yaw,
    } of [...transitSolids(city), ...skyway]) {
      area.plot('streets', x, z, w, d, yaw);
      routes.yawBox(ink.transit, [x, y, z], w, h, d, yaw);
    }
  }
  const rows = gardenRows(city, layout, body);
  for (let i = 0; i < rows.length; i += GARDEN_STRIDE) {
    const x = rows[i] ?? 0,
      z = rows[i + 1] ?? 0,
      h = rows[i + 2] ?? 0,
      y = rows[i + 5] ?? 0;
    crowns.push(x, y + h, z);
    area.plot('vegetation', x, z, h * 0.72, h * 0.72, 0, true);
    plants.drum(ink.park, x, z, y, y + h * 0.64, h * 0.13, h * 0.36, 6);
    plants.drum(ink.crown, x, z, y + h * 0.64, y + h, h * 0.36, h * 0.125, 6);
  }
  for (const { x, z, radius: r } of cityParks(city)) {
    area.plot('vegetation', x, z, r * 2, r * 2, 0, true);
    const y = surveyHeight(city, x, z);
    crowns.push(x, y + 1, z);
    plants.drum(ink.park, x, z, y - 0.5, y + 0.5, r, r, 16);
  }
  // Screen-space locator marks keep subpixel routes and individual trees
  // legible at the overview scale without inflating their measured footprint.
  const markers = (coords: number[]) =>
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(coords, 3));
  const trees = new Points(
    markers(crowns),
    new PointsMaterial({ size: 3, sizeAttenuation: false, color: ink.crown }),
  );
  const links = new LineSegments(
    markers(roadLines),
    new LineBasicMaterial({ color: ink.street, depthTest: false }),
  );
  links.renderOrder = 2;
  return {
    trees,
    links,
    foundations: layer('Foundation plates', footing),
    buildings: layer('Building envelopes', mass),
    infrastructure: layer('Streets and transit', routes),
    vegetation: layer('Trees and parks', plants),
    metrics: { ...area.result(), buildingCount: layout.buildings.length },
  };
}
