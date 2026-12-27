import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { habitat, habitatFrame, lobbyZ, solaraId, solarWing } from '@/engine/stations/solara';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { berthMarkings } from '@/features/stations/berthMarkings';
import { solaraExterior } from '@/features/stations/solaraExterior';
import { surveyHangar } from '@/features/stations/surveyHangar';

describe('Solara Orbital', () => {
  const system = SYSTEMS.find((s) => s.id === 'solara');
  const station = system?.stations?.find((s) => s.id === solaraId);
  if (!system || !station) throw new Error('Missing Solara Orbital');
  const world = new SystemRuntime(system);
  world.update(30);
  const pose = stationPose(world, station);
  const at = (x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyQuaternion(pose.orientation).add(pose.position);
  it('keeps three continuous approach, flare and departure paths', () => {
    expect(station.ports.map((port) => port.id)).toEqual(['hangar-1', 'port-east', 'port-west']);
    expect(station.boxes.length).toBeLessThanOrEqual(512);
    for (const port of station.ports) {
      const { approach, overhead, position, exit } = portPose(world, station, port);
      for (const [a, b] of [
        [approach, overhead],
        [overhead, position],
        [position, exit],
      ] as const)
        expect(traceStation(world, a, b, 5.25)).toBeNull();
    }
  });
  it('matches the inclined habitat, panels and walkable gallery without filling the open courtyard', () => {
    const rotation = new Quaternion().fromArray(habitatFrame.quaternion);
    const origin = new Vector3().fromArray(habitatFrame.position);
    const upper = (x: number, y: number, z: number) =>
      at(...new Vector3(x, y, z).applyQuaternion(rotation).add(origin).toArray());
    const cross = (x: number, z: number) =>
      traceStation(world, upper(x, 195, z), upper(x, 58, z), 1);
    expect(cross(habitat.radius, habitat.z)).toBeTruthy();
    expect(cross(solarWing.x, solarWing.z)).toBeTruthy();
    expect(cross(171, habitat.z + 104)).toBeNull();
    expect(traceStation(world, at(0, -16, 52), at(0, -16, lobbyZ - 1), 0.1)).toBeTruthy();
    expect(traceStation(world, at(20, 0, 50), at(20, -34, 50), 0.1)).toBeTruthy();
  });
  it('bakes the station without a ship, crew or pad lease and recolours only the leased signals', () => {
    let triangles = 0;
    for (const mesh of Object.values({ ...solaraExterior(), ...surveyHangar() })) {
      expect(mesh.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      expect(mesh.boundingSphere?.radius).toBeLessThan(460);
      triangles += (mesh.index?.count ?? 0) / 3;
      mesh.dispose();
    }
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(60000);
    const markings = berthMarkings(station);
    const color = markings.geometry.getAttribute('color');
    const before = color.array.slice();
    markings.update(new Map([[`${solaraId}/hangar-1`, 'player']]), 'player');
    const changes = color.array.filter((v, i) => v !== before[i]).length;
    expect(changes).toBeGreaterThan(0);
    expect(changes).toBeLessThan(before.length / 4);
    markings.update(undefined, 'player');
    expect(color.array).toEqual(before);
    markings.geometry.dispose();
  });
});
