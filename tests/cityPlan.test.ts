import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { hasMarina, inMarina } from '@/engine/planetary/cityPlan';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { terrainHeight } from '@/engine/planetary/terrain';
import { stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { productionAsset } from '@/features/assets/assetCatalogue';

function required<T>(value: T | undefined) {
  if (!value) throw new Error('Missing fixture');
  return value;
}
const system = required(SYSTEMS[0]);
const body = required(system.bodies.find((b) => b.id === 'pelagos'));
const city = required(body.settlements?.find(hasMarina));
const layout = generateCityLayout(city);
const port = required(system.stations?.find((p) => p.id === `${city.id}-spaceport`));
const command = required(layout.buildings.find((b) => b.use === 'command'));

describe('Port Helios', () => {
  it('lines up survey, water physics, quays and dry aprons in the actual tangent frame', () => {
    const up = surfaceDirection(city.latitude, city.longitude);
    const frame = tangentFrame(up);
    function depth(x: number, z: number) {
      const dir = new Vector3(x, body.radius + city.elevation, z)
        .applyQuaternion(frame)
        .normalize();
      return waterLevel(body, dir) - terrainHeight(body, dir);
    }
    expect(depth(-800, 620)).toBeCloseTo(4.15, 3);
    expect(depth(800, 620)).toBeLessThan(0);
    expect(depth(-800, 12)).toBeLessThan(0);
    for (const pad of port.ports) expect(depth(pad.position[0], pad.position[2])).toBeLessThan(0);
    for (const {
      center: [x, , z],
    } of layout.buildings)
      expect(inMarina(city, x, z)).toBe(false);
  });
  it('identifies the real swept hit across all five Blender collision sections', () => {
    const world = new SystemRuntime(system);
    const pose = stationPose(world, port);
    const above = (y: number) =>
      new Vector3(0, y, 0).applyQuaternion(pose.orientation).add(pose.position);
    const hit = traceStation(world, above(900), above(1), 0);
    expect(hit?.buildingId).toBe(command.id);
    expect(hit?.fraction).toBeCloseTo(260 / 899, 4);
    const shapes = productionAsset('helios-observatory').collision;
    const boxes = port.boxes.filter((box) => box.buildingId === command.id);
    expect(boxes).toHaveLength(shapes.length);
    for (const [i, box] of boxes.entries()) {
      const shape = required(shapes[i]);
      if (shape.shape !== 'box') throw new Error('Expected observatory section');
      expect(box.center).toEqual(shape.center);
      expect(box.size.map((x) => x / 2)).toEqual(shape.halfExtents);
    }
  });
  it('keeps every building hittable through the grouped broad phase at changing world times', () => {
    for (const system of SYSTEMS) {
      const world = new SystemRuntime(system);
      for (const station of system.stations ?? []) {
        if (!station.surfaceAnchor) continue;
        for (const time of [30, 930]) {
          world.update(time);
          const pose = stationPose(world, station);
          const checked = new Set<string>();
          for (const box of station.boxes) {
            if (!box.buildingId || checked.has(box.buildingId)) continue;
            checked.add(box.buildingId);
            const [x, , z] = box.center;
            const above = (y: number) =>
              new Vector3(x, y, z).applyQuaternion(pose.orientation).add(pose.position);
            const hit = traceStation(world, above(900), above(0), 0.1);
            expect(hit?.buildingId).toBe(box.buildingId);
            expect(hit?.velocity).toEqual(pose.velocity);
            hit?.velocity.set(999, 999, 999);
          }
        }
      }
    }
  });
});
