import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { hasMarina, inMarina } from '@/engine/planetary/cityPlan';
import {
  applyCityChange,
  cityOperations,
  initialCityState,
  readCityState,
  survivingStructures,
} from '@/engine/planetary/cityState';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { terrainHeight } from '@/engine/planetary/terrain';
import { testWorld } from '@/engine/realms/testWorlds';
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
const intact = initialCityState(layout, 'solara');
const down = applyCityChange(layout, intact, {
  type: 'damage',
  buildingId: command.id,
  points: 100,
});
const claim = { type: 'capture', claimant: 'vesper', points: 50 } as const;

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
  it('identifies the real swept hit across five original sections and the tilted solar ring', () => {
    const world = new SystemRuntime(system);
    const pose = stationPose(world, port);
    const above = (y: number) =>
      new Vector3(0, y, 0).applyQuaternion(pose.orientation).add(pose.position);
    const hit = traceStation(world, above(900), above(1), 0);
    expect(hit?.buildingId).toBe(command.id);
    expect(hit?.fraction).toBeCloseTo(260 / 899, 4);
    const shapes = productionAsset('helios-observatory').collision;
    const boxes = port.boxes.filter((box) => box.buildingId === command.id);
    expect(boxes).toHaveLength(shapes.length + 4);
    for (const [i, box] of boxes.slice(0, shapes.length).entries()) {
      const shape = required(shapes[i]);
      if (shape.shape !== 'box') throw new Error('Expected observatory section');
      expect(box.center).toEqual(shape.center);
      expect(box.size.map((x) => x / 2)).toEqual(shape.halfExtents);
    }
    for (const rail of boxes.slice(shapes.length)) {
      const [x, y, z] = rail.center;
      const at = (h: number) =>
        new Vector3(x, h, z).applyQuaternion(pose.orientation).add(pose.position);
      expect(traceStation(world, at(y + 18), at(y), 0)?.buildingId).toBe(command.id);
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
            // Follow the trace below the actual footing, including valley floors below the port.
            const hit = traceStation(
              world,
              above(900),
              above(box.center[1] - box.size[1] / 2 - 1),
              0.1,
            );
            expect(hit?.buildingId).toBe(box.buildingId);
            expect(hit?.velocity).toEqual(pose.velocity);
            hit?.velocity.set(999, 999, 999);
          }
        }
      }
    }
  });
  it('flies through the destroyed observatory in the recovery realm and keeps Main intact', () => {
    const lab = testWorld('capital-lab');
    const recovered = required(lab.systems.find((s) => s.id === 'helios-recovery'));
    const rebuiltPort = required(recovered.stations?.find((p) => p.id === port.id));
    const world = new SystemRuntime(recovered);
    const pose = stationPose(world, rebuiltPort);
    const above = (y: number) =>
      new Vector3(0, y, 0).applyQuaternion(pose.orientation).add(pose.position);
    expect(traceStation(world, above(900), above(1), 1)).toBeNull();
    expect(rebuiltPort.cityState?.owner).toBe('Vesper');
    expect(rebuiltPort.ports).toEqual(port.ports);
    expect(port.cityState).toBeUndefined();
    expect(port.boxes.filter((box) => box.buildingId === command.id)).toHaveLength(9);
  });
  it('keeps unique plot identities, powered shipyards and bounded collision in the full catalogue', () => {
    for (const system of SYSTEMS)
      for (const body of system.bodies)
        for (const city of body.settlements ?? []) {
          const plan = generateCityLayout(city);
          const ids = new Set(plan.buildings.map((b) => b.id));
          expect(ids.size).toBe(plan.buildings.length);
          expect(new Set(plan.collisionBoxes.map((b) => b.buildingId))).toEqual(ids);
          expect(plan.collisionBoxes.length).toBeLessThan(512);
          if (city.kind === 'capital')
            expect(cityOperations(plan, initialCityState(plan)).shipyard).toBe(true);
        }
  });
});
describe('authority city state', () => {
  it('removes all broken building parts together, restores them on repair and rejects foreign saves', () => {
    expect(intact.damage).toEqual({});
    const saved = JSON.parse(JSON.stringify(down));
    const regenerated = generateCityLayout(JSON.parse(JSON.stringify(city)));
    const survivors = survivingStructures(regenerated, readCityState(regenerated, saved));
    expect(survivors.buildings).toEqual(layout.buildings.filter((b) => b.id !== command.id));
    expect(survivors.collisionBoxes).toEqual(
      layout.collisionBoxes.filter((b) => b.buildingId !== command.id),
    );
    const repaired = applyCityChange(layout, down, {
      type: 'repair',
      buildingId: command.id,
      points: 100,
    });
    expect(repaired).toEqual(intact);
    for (const change of [
      { seed: city.seed + 1 },
      { version: 2 },
      { cityId: 'other' },
      { damage: { missing: 100 } },
      { damage: { [command.id]: 101 } },
    ])
      expect(() => readCityState(layout, { ...saved, ...change })).toThrow();
    expect(() => applyCityChange(layout, down, { ...claim, points: NaN })).toThrow();
    expect(() =>
      applyCityChange(layout, down, { type: 'damage', buildingId: 'other', points: 2 }),
    ).toThrow();
  });
  it('requires command loss, allows a single contender and retains damage through transfer', () => {
    expect(applyCityChange(layout, intact, claim)).toBe(intact);
    const contested = applyCityChange(layout, down, claim);
    expect(contested.owner).toBe('solara');
    expect(applyCityChange(layout, contested, { ...claim, claimant: 'third' })).toBe(contested);
    expect(applyCityChange(layout, contested, { type: 'interrupt' })).toEqual(down);
    expect(
      applyCityChange(layout, contested, { type: 'repair', buildingId: command.id, points: 1 })
        .capture,
    ).toBeNull();
    const captured = applyCityChange(layout, contested, claim);
    expect(captured).toMatchObject({ capture: null, owner: 'vesper', damage: down.damage });
    expect(applyCityChange(layout, captured, claim)).toBe(captured);
  });
  it('loses shipyard service on power loss and stops capture in a ruined settlement', () => {
    let state = applyCityChange(layout, down, claim);
    const destroy = (buildingId: string) =>
      applyCityChange(layout, state, { type: 'damage', buildingId, points: 100 });
    for (const b of layout.buildings) if (b.use === 'power') state = destroy(b.id);
    expect(cityOperations(layout, state).shipyard).toBe(false);
    for (const b of layout.buildings) state = destroy(b.id);
    expect(cityOperations(layout, state)).toMatchObject({ ruined: true, capturable: false });
    expect(state.capture).toBeNull();
    expect(applyCityChange(layout, state, claim)).toBe(state);
  });
});
