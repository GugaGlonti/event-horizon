import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import {
  lobbyZ,
  mantaArray,
  mantaGates,
  mantaReach,
  mantaSurface,
  solaraId,
} from '@/engine/stations/solara';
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
  it('follows the swept wings, solar panels and command cab without blocking the lounge', () => {
    const cross = (x: number, z: number) => traceStation(world, at(x, 210, z), at(x, 0, z), 1);
    for (const s of [-1, 1]) {
      expect(
        traceStation(
          world,
          at(s * mantaArray.x, 176, mantaArray.z),
          at(s * mantaArray.x, 131, mantaArray.z),
          0.1,
        ),
      ).toBeTruthy();
      for (const x of [115, 175, 245, 325, 390, 416]) {
        for (const t of [0.03, 0.28, 0.62, 0.85]) {
          const { z, top } = mantaSurface(x, t);
          expect(
            traceStation(world, at(s * x, top + 30, z), at(s * x, top - 5, z), 1),
          ).toBeTruthy();
        }
      }
      expect(cross(s * 370, 150)).toBeNull();
      for (const { end } of mantaGates) {
        const x = end + mantaReach;
        for (const dx of [-23, 0, 23]) {
          for (const y of [-46, -30, -14]) {
            expect(
              traceStation(world, at(s * x + dx, y, -500), at(s * x + dx, y, -10), 1),
            ).toBeNull();
          }
        }
      }
      for (const { end, z } of mantaGates) {
        const x = end - 10;
        expect(traceStation(world, at(s * x, -16, z), at(s * x, -40, z), 1)).toBeTruthy();
      }
    }
    expect(traceStation(world, at(0, 200, 30), at(0, 150, 30), 1)).toBeTruthy();
    expect(traceStation(world, at(13, 169, 50), at(13, 169, 25), 0.25)).toBeTruthy();
    expect(traceStation(world, at(198, 32, -146), at(198, -10, -146), 1)).toBeTruthy();
    expect(traceStation(world, at(34, -33, -8), at(198, -30, -146), 0.1)).toBeNull();
    expect(traceStation(world, at(0, -16, 52), at(0, -16, lobbyZ - 1), 0.1)).toBeTruthy();
    expect(traceStation(world, at(20, 0, 50), at(20, -34, 50), 0.1)).toBeTruthy();
  });
  it('bakes the station without a ship, crew or pad lease and recolours only the leased signals', () => {
    let triangles = 0;
    for (const mesh of Object.values({ ...solaraExterior(), ...surveyHangar() })) {
      expect(mesh.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      const pane = mesh.getAttribute('pane');
      if (pane) {
        expect(pane.count).toBe(mesh.getAttribute('position').count);
        expect(pane.array.every(Number.isFinite)).toBe(true);
      }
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
