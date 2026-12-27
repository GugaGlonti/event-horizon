import type { StationBox } from '@/engine/stations/stationTypes';
import { generateCityLayout } from './cityLayout';
import { yawRotation } from './cityPlan';
import { exposedSpan, foundationSupport, roadSupport } from './citySupports';
import type { SettlementDefinition } from './environmentTypes';

import { urbanPlan } from './urbanPlan';
import { transitSolids } from './urbanTransit';

export function urbanFlight(city: SettlementDefinition): StationBox[] {
  const plan = urbanPlan(city);
  if (!plan) return [];
  const boxes: StationBox[] = [...transitSolids(city), ...plan.venues, ...plan.flight].map(
    ({ id, center, size, yaw }) => ({
      urbanId: id,
      center,
      size,
      orientation: yawRotation(yaw),
      role: 'hull',
    }),
  );
  if (!city.survey) return boxes;
  const layout = generateCityLayout(city);
  function addShafts(piers: ReturnType<typeof roadSupport>['piers']) {
    for (const { key, x, z, top, bottom, width, c, s } of piers) {
      boxes.push({
        urbanId: `pier/${key}`,
        center: [x, (bottom + top) / 2, z],
        size: [width, top - bottom, width],
        orientation: yawRotation(Math.atan2(s, c)),
        role: 'hull',
      });
    }
  }
  for (const foundation of layout.foundations ?? []) {
    const { slab, piers } = foundationSupport(city, foundation);
    if (!piers.length) continue;
    addShafts(piers);
    const {
      id,
      center: [x, y, z],
      width,
      depth,
      yaw,
    } = foundation;
    boxes.push({
      urbanId: `slab/${id}`,
      center: [x, y - slab * 0.5, z],
      size: [width, slab, depth],
      orientation: yawRotation(yaw),
      role: 'hull',
    });
  }
  // Only free spans need separate flight boxes. Terrain sweeps own cuts,
  // causeways and fills. Keep daylight between a viaduct and the street below.
  for (const [i, road] of layout.roads.entries()) {
    const { top, slab, clear, piers } = roadSupport(city, road, i);
    addShafts(piers);
    if (!piers.length && !(road.bridge && clear >= 1) && !exposedSpan(city, road)) continue;
    const {
      center: [x, , z],
      size: [l, , w],
      orientation: [, sy, , cy],
      grade = 0,
    } = road;
    const pitch = 0.5 * Math.atan(grade),
      sp = Math.sin(pitch),
      cp = Math.cos(pitch);
    const scale = Math.hypot(1, grade);
    boxes.push({
      urbanId: `span/${i}`,
      center: [x, top - slab * 0.5, z],
      size: [l * scale, slab / scale, w],
      orientation: [sy * sp, sy * cp, cy * sp, cy * cp],
      role: 'hull',
    });
  }
  return boxes;
}
