import { Vector3 as RenderPoint } from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt } from '@/engine/characters/deck';
import { walkingRoute } from '@/engine/characters/portDirectory';
import { terminalPadX } from '@/engine/characters/terminalHall';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { Vector3 } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import { haven } from '@/engine/stations/haven';
import { helios } from '@/engine/stations/helios';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { apronCoverage } from '@/features/planets/rendering/apronCoverage';
import { havenGeometry } from '@/features/stations/havenGeometry';
import { portGeometry } from '@/features/stations/heliosGeometry';

describe.each([helios, haven])('$name terminal', (terminal) => {
  const site = walkingPorts[terminal.site];
  it('keeps the terminal and service equipment solid while every flight path stays clear', () => {
    const solara = SYSTEMS.find((s) => s.id === 'solara');
    const station = solara?.stations?.find((s) => s.id === site.station);
    if (!solara || !station) throw new Error('Missing terminal');
    const world = new SystemRuntime(solara);
    expect(station.ports.map((port) => port.position[0])).toEqual(terminal.padX);
    expect(station.boxes.length).toBeLessThanOrEqual(512);
    for (const time of [30, 38000]) {
      world.update(time);
      const pose = stationPose(world, station);
      const at = (x: number, y: number, z: number) =>
        new Vector3(x, y, z).applyQuaternion(pose.orientation).add(pose.position);
      for (const port of station.ports) {
        const { approach, overhead, position } = portPose(world, station, port);
        expect(traceStation(world, approach, overhead, 5)).toBeNull();
        expect(traceStation(world, overhead, position, 5)).toBeNull();
        const [x, , z] = port.position;
        for (const [dx, dz] of [
          [x + terminal.gate, -40],
          [0, -100],
          ...(terminal.site === 'helios'
            ? ([
                [terminal.yard, -24],
                [terminal.tower, -49],
              ] as const)
            : ([
                [terminal.clinic, -94],
                [terminal.supply, -83],
                [terminal.shuttleX, terminal.shuttleZ],
              ] as const)),
        ] as const) {
          expect(traceStation(world, at(dx, 100, z + dz), at(dx, 4, z + dz), 0.1)).toBeTruthy();
        }
      }
    }
  });
  it('builds bounded indexed scenery in apron coordinates without any player or lease', () => {
    const parts = terminal.site === 'helios' ? portGeometry() : havenGeometry();
    let triangles = 0;
    for (const part of Object.values(parts)) {
      expect(part.boundingSphere?.radius).toBeLessThan(330);
      expect(part.getAttribute('color').count).toBe(part.getAttribute('position').count);
      expect(part.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      triangles += (part.index?.count ?? 0) / 3;
      part.dispose();
    }
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(50000);
  });
});

describe.each([helios, haven])('$name passenger access', (terminal) => {
  const site = walkingPorts[terminal.site];
  it.each(site.ports)('walks from %s to the public hall and back to the same lounge', (pad) => {
    const deck = new Concourse(terminal.site, 'standard', pad);
    const walker = new CharacterController(deck, dogs['crew-pilot'], terminal.gate, -6.5, 0);
    const p = walker.pose.position;
    let tick = 0;
    function travel(x: number, z: number) {
      for (let i = 0; i < 120 * 40; i++) {
        if (Math.hypot(p.x - x, p.z - z) < 0.15) return;
        const heading = Math.atan2(p.x - x, p.z - z) - walker.pose.orbit;
        deck.step(++tick / 120, 1 / 120, p, false);
        walker.step(
          { ...neutralWalk, forward: Math.cos(heading), right: -Math.sin(heading), run: true },
          1 / 120,
        );
      }
      throw new Error(`Blocked at ${p.x}, ${p.z}`);
    }
    const aisle = terminal.front - 14;
    travel(terminal.gate, aisle);
    travel(-terminalPadX(terminal, pad), aisle);
    expect(deck.room(p)).toBe(`${terminal.name} terminal`);
    expect(deck.sheltered(p)).toBe(true);
    for (const other of site.ports) {
      const offset = terminalPadX(terminal, other) - terminalPadX(terminal, pad);
      expect(!!supportAt(deck, offset + terminal.gate, -50)).toBe(other === pad);
    }
    if (terminal.site === 'haven') {
      // Start behind the central trees. Following the guide should use
      // the clear aisle before crossing to either of the two galleries.
      travel(-terminalPadX(terminal, pad), -117);
      expect(walkingRoute(deck, 'clinic', p).at(-1)?.label).toBe('Clinic reception');
      expect(walkingRoute(deck, 'supply', p).at(-1)?.label).toBe('Supply counter');
    }
    for (const step of walkingRoute(deck, 'ship', p)) {
      travel(step.x, step.z);
      if (deck.room(p) === 'Observation lounge') break;
    }
    expect(deck.room(p)).toBe('Observation lounge');
    travel(terminal.gate, -14);
    travel(terminal.gate + 2.25, -10);
    for (const step of walkingRoute(deck, 'ship', p)) {
      travel(step.x, step.z);
      if (deck.room(p) === 'Observation lounge') break;
    }
    expect(deck.room(p)).toBe('Observation lounge');
  });
});

it('keeps terrain cuts on the rotating apron and clear of the street past its edge', () => {
  for (const system of SYSTEMS) {
    const world = new SystemRuntime(system);
    world.update(38000);
    for (const station of system.stations ?? []) {
      if (!station.surfaceAnchor) continue;
      const body = system.bodies.find((b) => b.id === station.parentId);
      const center = body && world.positions.get(body.id);
      if (!body || !center) throw Error(station.id);
      const masks = apronCoverage(system, body);
      const pose = stationPose(world, station);
      const inverse = bodyRotation(body, world.time).invert();
      const clipped = (x: number, z: number) => {
        const p = new Vector3(x, 6.7, z)
          .applyQuaternion(pose.orientation)
          .add(pose.position)
          .sub(center)
          .applyQuaternion(inverse);
        return masks.some(({ local }) => {
          const v = new RenderPoint(p.x, p.y, p.z).applyMatrix4(local);
          return Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) < 1;
        });
      };
      for (const {
        position: [x, , z],
      } of station.ports) {
        expect(clipped(x, z), station.id).toBe(true);
        expect(clipped(x + 18, z + 25), station.id).toBe(true);
        expect(clipped(x, z + 51), station.id).toBe(false);
      }
    }
  }
});
