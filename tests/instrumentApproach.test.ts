import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import {
  actionSchema,
  decodeShipAction,
  encodeShipAction,
  readPadLease,
  snapshotSchema,
} from '@/engine/network/protocol';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { type CollisionContact, forecastCollision } from '@/engine/simulation/collisionForecast';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { performGameplayAction } from '@/engine/simulation/shipActions';
import { scanTerrain } from '@/engine/simulation/terrainRadar';
import { corridor, padOffset } from '@/engine/stations/approach';
import { portPose, traceStation } from '@/engine/stations/stationGeometry';
import { stationTelemetry } from '@/engine/stations/telemetry';
import { verticalGuidance } from '@/features/flight/flightScales';

function start(orbital: boolean, offset: readonly [number, number, number], behind = false) {
  const room = new MultiplayerWorld(orbital ? 'solara' : 'vesper');
  room.time = orbital ? 0 : 985618;
  room.system.update(room.time);
  const pilot = room.addPlayer('approach', 'Pilot');
  const { ship, id } = pilot;
  const stationId = orbital ? 'solara-orbital' : 'rime-regional-0-spaceport';
  const operations = room.simulation.stations;
  const station = operations?.facility(stationId);
  const first = station?.ports[0];
  if (!station || !operations || !first) throw Error('Missing Main station');
  const pose = portPose(room.system, station, first);
  const point = new Vector3(...offset)
    .applyQuaternion(pose.orientation)
    .add(behind ? pose.position : pose.approach);
  ship.controller.relocate(point, pose.orientation, 0, 'travel');
  ship.controller.resolveMotion(point, pose.velocity);
  ship.sync();
  ship.controller.environment = room.simulation.environment;
  const read = () => stationTelemetry(room.simulation, id, stationId);
  return { room, stationId, station, operations, pilot, ship, id, pose, read };
}

const starts = [
  ['left', false, [-130, 0, 20]],
  ['right', false, [130, 0, 20]],
  ['high', false, [0, 115, 0]],
  ['low', false, [0, -60, 0]],
  ['behind', true, [0, 180, -600]],
  ['off axis', true, [-250, 0, -70]],
] as const;

describe('Instrument approaches in Main', () => {
  it.each(starts)(
    'flies from %s using pilot inputs and the same automatic corridor',
    (label, orbital, offset) => {
      const entries = [];
      for (const manual of [true, false]) {
        const { room, station, stationId, pilot, ship, id, pose, read } = start(
          orbital,
          offset,
          label === 'behind',
        );
        if (label === 'behind')
          expect(
            traceStation(room.system, ship.position, pose.approach, ship.radius),
          ).not.toBeNull();
        if (manual) {
          const intent = encodeShipAction({ kind: 'request-pad', manual: true, stationId });
          expect(actionSchema.safeParse(intent).success).toBe(true);
          expect(performGameplayAction(room.simulation, id, decodeShipAction(intent))).toBeNull();
        }
        const legs = new Set<string>();
        const flight = createFlightInput();
        const hull = ship.health.hull;
        for (let seq = 1; seq <= room.tickRate * 55; seq++) {
          if ((seq - 1) % 3 === 0) {
            const current = read(),
              cue = current.approach;
            if (current.phase === 'landed') break;
            if (cue) {
              if (!cue.cleared || cue.manual !== manual || (manual && ship.controller.flightLocked))
                throw Error('Unexpected change of clearance or controls');
              if (!legs.size) {
                const snapshot = room.snapshot(id, 100000);
                expect(snapshotSchema.safeParse(snapshot).success).toBe(true);
                const local = snapshot.ships.find((s) => s.id === id);
                if (!local) throw Error('Missing pilot');
                const lease = readPadLease(local);
                expect(!!lease?.manual).toBe(manual);
                if (label === 'behind') expect(lease?.turns?.length).toBeGreaterThan(0);
                if (!orbital) {
                  const weather = planetaryTelemetry(
                    ship.controller,
                    undefined,
                    current.surfacePad?.inbound,
                  );
                  expect(weather.weather?.visibility).toBeLessThanOrEqual(30);
                  expect(weather.wind?.approach).toBe(true);
                }
                entries.push({ port: current.portId, fix: cue.offset });
              }
              if (cue.leg === 'Align' && !legs.has(cue.leg)) {
                const port = station.ports.find((p) => p.id === current.portId);
                if (!port) throw Error('Missing port');
                const frame = portPose(room.system, station, port);
                expect(corridor(frame, ship.position).inside).toBe(true);
                expect(ship.position.distanceTo(frame.approach)).toBeLessThan(30);
              }
              legs.add(cue.leg);
              if (manual && cue.translation) {
                const [x, y, z] = cue.translation;
                flight.strafe = Math.abs(x) > 0.45 ? Math.sign(x) : 0;
                flight.lift = Math.abs(y) > 0.45 || cue.leg === 'Final' ? Math.sign(y) : 0;
                flight.throttleAdjust = Math.abs(z) > 0.45 ? -Math.sign(z) : 0;
              }
            }
          }
          pilot.inputs.accept({
            ...neutralInput(seq),
            flight,
            paused: false,
            ...(!manual && { autopilot: { kind: 'contact', id: stationId, revision: 1 } }),
          });
          room.step();
        }
        expect([...legs]).toEqual(['Intercept', 'Align', 'Final']);
        expect(read().phase).toBe('landed');
        expect(ship.health.hull).toBe(hull);
      }
      expect(entries[0]?.port).toBe(entries[1]?.port);
      const first = entries[0]?.fix,
        second = entries[1]?.fix;
      if (!first || !second) throw Error('Missing intercept');
      expect(new Vector3(...first).distanceTo(new Vector3(...second))).toBeLessThan(1);
    },
    30000,
  );

  it('neutralizes stale controls without dropping the lease on a brief packet gap', () => {
    const { room, operations, id, stationId, pilot, read } = start(false, [0, 0, 0]);
    pilot.inputs.accept({ ...neutralInput(1), paused: false });
    expect(operations.request(id, stationId)).toBeNull();
    for (let i = 0; i < room.tickRate / 2; i++) room.step();
    expect(read().approach?.cleared).toBe(true);
    for (let i = 0; i < room.tickRate; i++) room.step();
    expect(read().approach).toBeNull();
    expect(operations.leases.has(id)).toBe(false);
  });

  for (const orbital of [false, true]) {
    const site = orbital ? 'Solara' : 'Rime';
    it(`${site} checks hazards up to the moving fix without projecting through the deck`, () => {
      const { room, operations, id, stationId, ship, read, pose } = start(orbital, [0, 0, 0]);
      const env = room.simulation.environment;
      if (!env) throw Error('Missing world');
      expect(operations.request(id, stationId)).toBeNull();
      let tested = false;
      for (let tick = 0; tick < 120 * 25 && read().phase !== 'landing'; tick++) {
        room.time += 1 / 120;
        room.system.update(room.time);
        operations.step(1 / 120);
        if (tick % 12 !== 0 || !operations.leases.get(id)?.approach) continue;
        const seconds = operations.forecastSeconds(ship);
        const sample = env.sample(ship.position, new SurfaceSample());
        const footprint = ship.controller.terrainApproach(sample.normal);
        const radar = scanTerrain(
          room.system,
          sample,
          ship.controller,
          ship.position,
          ship.velocity,
          ship.radius,
          undefined,
          footprint,
          seconds,
        );
        const forecast = (traffic: CollisionContact[]) =>
          forecastCollision(
            ship.position,
            ship.velocity,
            ship.radius,
            env,
            traffic,
            null,
            radar,
            footprint,
            seconds,
          );
        expect(forecast([]).warning).toBeNull();
        if (!tested && read().speed > 80) {
          const position = ship.position
            .clone()
            .addScaledVector(ship.velocity.clone().sub(pose.velocity), 0.5);
          expect(
            forecast([
              {
                id: 'crossing',
                name: 'Guest',
                kind: 'ship',
                position,
                velocity: pose.velocity,
                radius: 5,
              },
            ]).hazard?.id,
          ).toBe('crossing');
          tested = true;
        }
      }
      expect(tested).toBe(true);
    });

    it(`${site} leaves the manual pilot stationary until commanded and rejects an unsafe final`, () => {
      const { operations, id, stationId, ship, room, pilot, read, pose } = start(
        orbital,
        [0, 0, 0],
      );
      ship.controller.relocate(pose.overhead, pose.orientation, 0, 'travel');
      ship.controller.resolveMotion(pose.overhead, pose.velocity);
      ship.sync();
      expect(operations.request(id, stationId, undefined, true)).toBeNull();
      let seq = 0;
      for (; seq < 30; seq++) {
        pilot.inputs.accept({ ...neutralInput(seq + 1), paused: false });
        room.step();
      }
      expect(read().phase).toBe('final');
      expect(read().approach?.height).toBeGreaterThan(39);
      const current = read();
      const planet = planetaryTelemetry(ship.controller);
      const vertical = verticalGuidance(planet, current);
      if (orbital) expect(vertical.pad).toBeNull();
      else {
        expect(vertical.pad).toBe(current.approach);
        expect(vertical.target).toBeCloseTo(-11.2, 0);
        expect(vertical.rate).toBeCloseTo(0, 0);
        expect(vertical.target).not.toBe(-planet.descentLimit);
      }
      for (; seq < 200 && read().approach?.cleared; seq++) {
        pilot.inputs.accept({
          ...neutralInput(seq + 1),
          paused: false,
          flight: { ...createFlightInput(), strafe: 1 },
        });
        room.step();
      }
      expect(read().approach?.cleared).toBe(false);
      expect(operations.leases.has(id)).toBe(false);
      expect(ship.controller.flightLocked).toBe(false);
    });
    it(`${site} releases a blocked lane, holds clear, then retries with fresh clearance`, () => {
      const { room, operations, id, stationId, pose, read, ship, station } = start(
        orbital,
        [0, 0, 0],
      );
      const port = station.ports[0];
      if (!port) throw Error('Missing port');
      expect(operations.request(id, stationId, port.id)).toBeNull();
      const guest = room.addPlayer('other', 'Guest');
      expect(operations.request(guest.id, stationId, port.id, true)).toMatch(/occupied/);
      guest.ship.controller.relocate(
        pose.overhead.clone().lerp(pose.approach, 0.5),
        pose.orientation,
      );
      guest.ship.sync();
      const tick = () => {
        room.time += 1 / 120;
        room.system.update(room.time);
        operations.step(1 / 120);
      };
      tick();
      expect(read().approach).toMatchObject({
        cleared: false,
        leg: orbital ? 'Withdraw' : 'Go around',
      });
      expect(read().surfacePad).toBeNull();
      expect(operations.service(id, 'fuel')).toMatch(/reserved/);
      for (const p of station.ports) operations.occupancy.set(`${stationId}/${p.id}`, guest.id);
      for (let i = 0; i < 120 * 10; i++) tick();
      expect(read().approach?.leg).toBe('Hold');
      expect(operations.leases.has(id)).toBe(false);
      operations.occupancy.delete(`${stationId}/${port.id}`);
      guest.ship.controller.relocate(
        pose.approach.clone().addScaledVector(pose.up, 600),
        pose.orientation,
      );
      guest.ship.sync();
      for (let i = 0; i < 120 * 45 && operations.state(id).phase !== 'landed'; i++) tick();
      expect(operations.state(id).phase).toBe('landed');
      expect(operations.service(id, station.services[0] ?? 'repair')).toBeNull();
      expect(
        padOffset(ship.position, portPose(room.system, station, port)).every(
          (n) => Math.abs(n) < 0.01,
        ),
      ).toBe(true);
    }, 15000);
    it.each([true, false])(`${site} cancels recovery after lost ownership, manual=%s`, (manual) => {
      const { operations, stationId, id, read, ship, room } = start(orbital, [0, 0, 0]);
      expect(operations.request(id, stationId, undefined, manual)).toBeNull();
      operations.step(1 / 120);
      const key = `${stationId}/${read().portId}`;
      operations.occupancy.set(key, 'guest');
      operations.step(1 / 120);
      expect(read().approach?.cleared).toBe(false);
      expect(operations.occupancy.get(key)).toBe('guest');
      expect(snapshotSchema.safeParse(room.snapshot(id, 100000)).success).toBe(true);
      expect(operations.cancel(id)).toBe(true);
      operations.step(3);
      expect(read().approach).toBeNull();
      expect(ship.controller.flightLocked).toBe(false);
    });
  }
});
