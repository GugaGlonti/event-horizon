import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { stationTelemetry } from '@/engine/stations/telemetry';
import { SYSTEMS } from '@/engine/world/systems';

function fixture(system = 'solara') {
  const world = new MultiplayerWorld(system);
  const a = world.addPlayer('a', 'Alpha'),
    b = world.addPlayer('b', 'Bravo');
  const station = world.system.definition.stations?.[0],
    operations = world.simulation.stations;
  if (!station || !operations) throw new Error('Missing station');
  const port = station.ports[0];
  if (!port) throw new Error('Missing port');
  const pose = portPose(world.system, station, port);
  const move = (id: string, point: Vector3, rotation = pose.orientation) => {
    const ship = world.simulation.ships.get(id);
    if (!ship) throw new Error('ship');
    ship.controller.relocate(point, rotation);
    ship.sync();
  };
  move(a.id, pose.approach);
  move(b.id, pose.approach.clone().add(new Vector3(80, 0, 0)));
  return { world, a, b, station, operations, port, pose, move };
}
describe('authoritative station operations', () => {
  it('defines original large orbital and compact industrial facilities', () => {
    expect(
      SYSTEMS.flatMap((s) => s.stations ?? []).filter((s) => s.type !== 'surface'),
    ).toHaveLength(8);
    expect(fixture().station.ports).toHaveLength(12);
    expect(fixture('vesper').station.type).toBe('industrial');
  });
  it('carries approach velocity into the flare and slows before pad contact', () => {
    const { operations, station, port, a, pose } = fixture();
    expect(operations.request(a.id, station.id, port.id)).toBeNull();
    const previous = new Vector3();
    let contactSpeed = 0;
    for (let i = 0; i < 120 * 20; i++) {
      const final = operations.state(a.id).phase === 'final';
      previous.copy(a.ship.velocity);
      operations.step(1 / 120);
      if (!final) continue;
      if (a.ship.controller.surface.phase === 'landing') {
        contactSpeed = previous.sub(pose.velocity).length();
        break;
      } else {
        expect(a.ship.velocity.distanceTo(previous)).toBeLessThanOrEqual(
          DOCKING_CONFIG.finalAcceleration / 120 + 1e-6,
        );
      }
    }
    expect(contactSpeed).toBeGreaterThan(0);
    expect(contactSpeed).toBeLessThan(0.4);
  });
  it('brakes lateral drift on a low final approach without snapping to the pad centre', () => {
    const { operations, station, port, a, pose } = fixture();
    expect(operations.request(a.id, station.id, port.id)).toBeNull();
    operations.step(1 / 120);
    const point = pose.position
      .clone()
      .add(new Vector3(0.2, 1, 0).applyQuaternion(pose.orientation));
    const velocity = pose.velocity
      .clone()
      .add(new Vector3(2, -2, 0).applyQuaternion(pose.orientation));
    a.ship.controller.resolveMotion(point, velocity);
    a.ship.sync();
    expect(operations.assist(a.id)).toBeNull();
    for (let i = 0; i < 120 * 3 && a.ship.controller.surface.phase === 'flying'; i++) {
      point.copy(a.ship.position);
      velocity.copy(a.ship.velocity);
      operations.step(1 / 120);
      expect(point.distanceTo(a.ship.position)).toBeLessThan(0.025);
    }
    expect(a.ship.controller.surface.phase).toBe('landing');
    expect(velocity.distanceTo(pose.velocity)).toBeLessThan(0.4);
    expect(a.ship.position.distanceTo(pose.position)).toBeLessThan(0.001);
  });
  const catalogueBerths = SYSTEMS.flatMap((system) =>
    (system.stations ?? []).flatMap((station) =>
      station.ports.map((port) => [system.id, station.id, port.id] as const),
    ),
  );
  it.each(catalogueBerths)(
    'flies the complete berth corridor in %s, %s/%s',
    (systemId, stationId, portId) => {
      const world = new MultiplayerWorld(systemId);
      const a = world.addPlayer('approach', 'Approach');
      const b = world.addPlayer('waiting', 'Waiting');
      const station = world.system.definition.stations?.find((station) => station.id === stationId);
      const port = station?.ports.find((port) => port.id === portId);
      const operations = world.simulation.stations;
      if (!station || !port || !operations) throw new Error('Missing berth fixture.');
      const pose = portPose(world.system, station, port);
      a.ship.controller.relocate(pose.overhead, pose.orientation);
      a.ship.controller.resolveMotion(pose.overhead, pose.velocity);
      a.ship.sync();
      expect(operations.nearbySpot(a.id, stationId)?.id).toBe(portId);
      expect(operations.leases.size).toBe(0);
      // Start above a surface entry point to avoid spawning inside surrounding mountains.
      const offset = station.surfaceAnchor ? new Vector3(0, 50, 0) : new Vector3(0, 0, 180);
      const approach = pose.approach.clone().add(offset.applyQuaternion(pose.orientation));
      a.ship.controller.relocate(approach, pose.orientation);
      a.ship.controller.resolveMotion(approach, pose.velocity);
      a.ship.sync();
      b.ship.controller.relocate(
        approach.clone().add(new Vector3(90, 0, 0).applyQuaternion(pose.orientation)),
        pose.orientation,
      );
      b.ship.sync();
      expect(traceStation(world.system, approach, pose.position, a.ship.radius + 0.25)).toBeNull();
      expect(operations.request(a.id, station.id, port.id)).toBeNull();
      expect(operations.request(b.id, station.id, port.id)).toMatch(/occupied/);
      const command = { flight: createFlightInput(), fire: false };
      let descending = false;
      for (let tick = 0; tick < 120 * 50 && operations.state(a.id).phase !== 'landed'; tick++) {
        world.system.update(tick / 120);
        world.simulation.step(command, 1 / 120);
        if (!descending && operations.state(a.id).phase === 'final') {
          const current = portPose(world.system, station, port);
          const offset = a.ship.position.clone().sub(current.position);
          const up = new Vector3(0, 1, 0).applyQuaternion(current.orientation);
          expect(offset.normalize().dot(up)).toBeGreaterThan(0.97);
          expect(a.ship.velocity.clone().sub(current.velocity).dot(up)).toBeLessThan(0);
          descending = true;
        }
      }
      expect(descending).toBe(true);
      expect(a.ship.controller.surface.phase).toBe('landed');
      expect(operations.state(a.id).phase).toBe('landed');
      expect(performGameplayAction(world.simulation, a.id, { kind: 'takeoff' })).toBeNull();
      expect(a.ship.controller.surface.phase).toBe('taking-off');
      expect(operations.occupancy.get(`${station.id}/${port.id}`)).toBe(a.id);
      expect(operations.service(a.id, 'repair')).toMatch(/landed/);
      for (let tick = 0; tick < 120 * 6 && operations.state(a.id).phase !== 'none'; tick++) {
        world.system.update(world.system.time + 1 / 120);
        world.simulation.step(command, 1 / 120);
      }
      expect(a.ship.controller.surface.phase).toBe('flying');
      expect(operations.state(a.id).phase).toBe('none');
      expect(operations.occupancy.size).toBe(0);
      expect(a.ship.health.hull).toBe(100);
      const released = portPose(world.system, station, port);
      const releaseOffset = a.ship.position.clone().sub(released.position);
      expect(releaseOffset.length()).toBeGreaterThan(50);
      expect(releaseOffset.length()).toBeLessThan(released.position.distanceTo(released.approach));
      const outward = station.surfaceAnchor
        ? new Vector3(0, 1, 0).applyQuaternion(released.orientation)
        : released.exit.clone().sub(released.position).normalize();
      expect(releaseOffset.normalize().dot(outward)).toBeGreaterThan(0.999);
      expect(a.ship.velocity.clone().sub(released.velocity).dot(outward)).toBeCloseTo(
        DOCKING_CONFIG.departureSpeed,
        0,
      );
    },
  );
  it('skips an unleased berth blocked on the final leg and respects explicit port requests', () => {
    const f = fixture('vesper');
    f.move('b', f.pose.overhead.clone().lerp(f.pose.approach, 0.4));
    expect(f.operations.request('a', f.station.id, f.port.id)).toMatch(/obstructed/);
    expect(f.operations.occupancy.size).toBe(0);
    expect(f.operations.request('a', f.station.id)).toBeNull();
    expect(f.operations.state('a').portId).not.toBe(f.port.id);
    expect(f.operations.occupancy.size).toBe(1);
  });

  it('assigns distinct leases on simultaneous automatic requests and reuses released berths', () => {
    const f = fixture('vesper');
    expect(f.operations.request('a', f.station.id)).toBeNull();
    expect(f.operations.request('b', f.station.id)).toBeNull();
    expect(f.operations.state('b').portId).toBe('port-east');
    expect(f.operations.occupancy.size).toBe(2);
    f.operations.cancel('a');
    expect(f.operations.request('a', f.station.id)).toBeNull();
    expect(f.operations.state('a').portId).toBe(f.port.id);
  });

  it('resolves every city to an accessible pad and every orbital to its individual berths', () => {
    for (const system of SYSTEMS) {
      const world = new MultiplayerWorld(system.id);
      const pilot = world.addPlayer('pilot', 'Pilot');
      const operations = world.simulation.stations;
      if (!operations) throw new Error('Station authority missing');
      for (const station of system.stations ?? []) {
        if (!station.surfaceAnchor)
          expect(station.ports).toHaveLength(station.id === 'solara-orbital' ? 12 : 3);
        for (const port of station.ports) {
          const pose = portPose(world.system, station, port);
          pilot.ship.controller.relocate(pose.approach, pose.orientation);
          pilot.ship.controller.resolveMotion(pose.approach, pose.velocity);
          pilot.ship.sync();
          const target = station.id.replace(/-spaceport$/, '');
          expect(stationTelemetry(world.simulation, pilot.id, target).stationId).toBe(station.id);
          expect(operations.request(pilot.id, station.id), `${station.id}/${port.id}`).toBeNull();
          expect(operations.state(pilot.id).portId, station.id).toBe(port.id);
          operations.cancel(pilot.id);
        }
      }
    }
  });

  it('rejects distant requests, exclusively assigns ports, and releases timed-out clearances', () => {
    const f = fixture();
    f.move('a', f.pose.approach.clone().add(new Vector3(3000, 0, 0)));
    expect(f.operations.request('a', f.station.id, f.port.id)).toMatch(/2.5 km/);
    f.move('a', f.pose.approach);
    expect(f.operations.request('a', f.station.id, f.port.id)).toBeNull();
    expect(f.operations.request('b', f.station.id, f.port.id)).toMatch(/occupied/);
    f.operations.step(91);
    expect(f.operations.occupancy.size).toBe(0);
    f.move('a', f.pose.approach.clone().add(new Vector3(0, 100, 0)));
    expect(f.operations.request('b', f.station.id, f.port.id)).toBeNull();
  });
  it('automatically flies the approach, aligns and captures with bounded continuous motion', () => {
    const f = fixture();
    f.move('a', f.pose.approach.clone().add(new Vector3(0, 0, 400)));
    expect(f.operations.request('a', f.station.id, f.port.id)).toBeNull();
    let gateSpeed = 0;
    const command = { flight: createFlightInput(), fire: true };
    for (let tick = 0; tick < 120 * 50 && f.operations.state('a').phase !== 'landed'; tick++) {
      const previous = f.a.ship.position.clone();
      f.world.simulation.step(command, 1 / 120, new Map([['a', command]]));
      expect(f.a.ship.position.distanceTo(previous)).toBeLessThanOrEqual(
        DOCKING_CONFIG.requestMaxSpeed / 120 + 1e-6,
      );
      // Guidance can cut the corner once the overhead point is visible.
      if (previous.z >= f.pose.approach.z && f.a.ship.position.z <= f.pose.approach.z)
        gateSpeed = f.a.ship.velocity.length();
      expect(f.a.ship.command.fire).toBe(false);
    }
    expect(gateSpeed).toBeGreaterThan(100);
    expect(f.operations.state('a').phase).toBe('landed');
    expect(f.a.ship.position.distanceTo(f.pose.position)).toBeLessThan(0.01);
    expect(f.operations.occupancy.get(`${f.station.id}/${f.port.id}`)).toBe('a');
  });

  it('turns around a hangar wall and cuts in once the berth is visible', () => {
    const f = fixture();
    const start = f.pose.approach.clone().add(new Vector3(-250, 0, -70));
    const incoming = f.pose.approach.clone().sub(start).normalize().multiplyScalar(100);
    f.move('a', start);
    f.a.ship.controller.resolveMotion(start, incoming);
    f.a.ship.sync();
    expect(traceStation(f.world.system, start, f.pose.position, f.a.ship.radius)).not.toBeNull();
    expect(f.operations.request('a', f.station.id, f.port.id)).toBeNull();
    f.operations.step(1 / 120);
    expect(f.operations.state('a').phase).toBe('approaching');
    for (let i = 0; i < 120 * 10 && f.operations.state('a').phase === 'approaching'; i++)
      f.operations.step(1 / 120);
    expect(f.operations.state('a').phase).toBe('aligning');
    expect(f.a.ship.position.distanceTo(f.pose.approach)).toBeGreaterThan(30);
    expect(f.a.ship.velocity.length()).toBeGreaterThan(20);
    for (let i = 0; i < 120 * 20 && f.operations.state('a').phase !== 'landed'; i++)
      f.operations.step(1 / 120);
    expect(f.operations.state('a').phase).toBe('landed');
  });

  it('reports signed closing speed toward the assigned approach point relative to the berth', () => {
    const f = fixture('vesper');
    const direction = new Vector3(0, 0, -1).applyQuaternion(f.pose.orientation);
    const start = f.pose.approach.clone().addScaledVector(direction, -40);
    f.move('a', start);
    expect(f.operations.request('a', f.station.id, f.port.id)).toBeNull();

    const transverse = new Vector3(1, 0, 0).applyQuaternion(f.pose.orientation);
    for (const speed of [20, 0, -12]) {
      const velocity = f.pose.velocity
        .clone()
        .addScaledVector(direction, speed)
        .addScaledVector(transverse, 9);
      f.a.ship.controller.resolveMotion(start, velocity);
      f.a.ship.sync();
      const readout = stationTelemetry(f.world.simulation, 'a', null);
      expect(readout.waypoint).toEqual(f.pose.approach.toArray());
      expect(readout.closingSpeed).toBeCloseTo(speed);
    }
  });

  it('releases an automatic approach on manual movement or paused network input', () => {
    const f = fixture();
    f.operations.request('a', f.station.id, f.port.id);
    f.operations.step(1 / 120);
    f.operations.cancelOnInput('a', { ...createFlightInput(), yaw: 1 });
    expect(f.operations.state('a').phase).toBe('none');
    expect(f.a.ship.controller.flightLocked).toBe(false);
    f.operations.request('a', f.station.id, f.port.id);
    f.a.inputs.accept({ ...neutralInput(1), paused: true });
    f.world.step();
    expect(f.operations.occupancy.size).toBe(0);
  });

  it('rejects unsafe approach paths and cancels before a new obstacle is crossed', () => {
    const f = fixture();
    const start = f.pose.approach.clone().add(new Vector3(0, 0, 200));
    f.move('a', start);
    f.move('b', start.clone().lerp(f.pose.approach, 0.5));
    expect(f.operations.request('a', f.station.id, f.port.id)).toMatch(/obstructed/);
    f.move('b', start.clone().add(new Vector3(80, 0, 0)));
    expect(f.operations.request('a', f.station.id, f.port.id)).toBeNull();
    f.operations.step(1 / 120);
    f.move('b', f.a.ship.position.clone().add(new Vector3(0, 0, -10)));
    const before = f.a.ship.position.clone();
    f.operations.step(1 / 120);
    expect(f.operations.state('a').phase).toBe('none');
    expect(f.a.ship.position.distanceTo(before)).toBe(0);
  });

  it('rejects capture under the deck, beside it or rising away from it', () => {
    const f = fixture();
    expect(f.operations.request('a', f.station.id, f.port.id)).toBeNull();
    f.operations.step(1 / 120);
    for (const offset of [new Vector3(0, -20, 0), new Vector3(0, 0, 20), new Vector3(0, 2, 20)]) {
      f.move('a', f.pose.position.clone().add(offset));
      expect(f.operations.assist('a')).toMatch(/above/);
    }
    const above = f.pose.position.clone().add(new Vector3(0, 20, 0));
    f.a.ship.controller.resolveMotion(above, new Vector3(0, 1, 0));
    f.a.ship.sync();
    expect(f.operations.assist('a')).toMatch(/above/);
    expect(f.operations.state('a').phase).toBe('aligning');
  });

  it('refuses a shortcut when another ship blocks the descent above a clear berth', () => {
    const f = fixture();
    f.move('b', f.pose.position.clone().add(new Vector3(0, 32, 0)));
    expect(f.operations.request('a', f.station.id, f.port.id)).toMatch(/obstructed/);
    expect(f.operations.occupancy.size).toBe(0);
  });

  it('validates distance, relative speed and orientation before final capture', () => {
    const f = fixture();
    f.operations.request('a', f.station.id, f.port.id);
    f.operations.step(1 / 120);
    expect(f.operations.assist('a')).toMatch(/range/);
    const near = f.pose.position.clone().add(new Vector3(0, 20, 0));
    f.move('a', near);
    f.a.ship.controller.resolveMotion(near, new Vector3(0, 0, -4));
    f.a.ship.sync();
    expect(f.operations.assist('a')).toMatch(/speed/);
    f.move('a', near, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.3));
    expect(f.operations.assist('a')).toMatch(/Align/);
    f.move('a', near);
    expect(f.operations.assist('a')).toBeNull();
    for (let i = 0; i < 120 * 14 && f.a.ship.controller.surface.phase !== 'landed'; i++)
      f.operations.step(1 / 120);
    expect(f.operations.state('a').phase).toBe('landed');
    expect(f.a.ship.position.distanceTo(f.pose.position)).toBeLessThan(0.001);
    expect(f.a.ship.controller.flightLocked).toBe(true);
  });
  it('keeps damage through landing, repairs only on a pad and safely takes off', () => {
    const f = fixture();
    f.a.ship.health.hull = 40;
    f.a.ship.health.shields = 10;
    f.a.ship.controller.restore({ ...f.a.ship.controller.snapshot(), fuel: 0.25 });
    expect(f.operations.service('a', 'repair')).toMatch(/landed/);
    expect(f.operations.service('a', 'fuel')).toMatch(/landed/);
    f.operations.request('a', f.station.id, f.port.id);
    f.operations.step(0.01);
    f.move('a', f.pose.position.clone().add(new Vector3(0, 10, 0)));
    f.operations.assist('a');
    for (let i = 0; i < 120 * 14 && f.a.ship.controller.surface.phase !== 'landed'; i++)
      f.operations.step(1 / 120);
    expect(f.a.ship.health.hull).toBe(40);
    for (const service of ['repair', 'shields', 'fuel'] as const)
      expect(f.operations.service('a', service)).toBeNull();
    expect(f.a.ship.health.hull).toBe(100);
    expect(f.a.ship.health.shields).toBe(100);
    expect(f.a.ship.controller.getTelemetry().fuel).toBe(1);
    f.move('b', f.pose.position.clone().lerp(f.pose.exit, 0.2));
    expect(f.operations.takeoff('a')).toMatch(/obstructed/);
    f.move('b', f.pose.approach.clone().add(new Vector3(80, 0, 0)));
    expect(f.operations.takeoff('a')).toBeNull();
    for (let i = 0; i < 481; i++) f.operations.step(1 / 120);
    expect(f.operations.state('a').phase).toBe('none');
    expect(f.operations.occupancy.size).toBe(0);
    expect(f.a.ship.controller.flightLocked).toBe(false);
    expect(f.a.ship.position.distanceTo(f.pose.position)).toBeGreaterThan(100);
    f.move('a', f.pose.approach.clone().add(new Vector3(0, 100, 0)));
    expect(f.operations.request('b', f.station.id, f.port.id)).toBeNull();
  });
  it('cleans reservations on removal, destruction and disconnect cleanup', () => {
    const f = fixture();
    f.operations.request('a', f.station.id, f.port.id);
    f.world.removePlayer('a');
    expect(f.operations.occupancy.size).toBe(0);
    f.operations.request('b', f.station.id, f.port.id);
    f.b.ship.health.hull = 0;
    f.operations.step(0.01);
    expect(f.operations.occupancy.size).toBe(0);
  });
  it('sweeps hull walls while leaving a flyable hangar opening and interior', () => {
    const f = fixture(),
      station = stationPose(f.world.system, f.station);
    const point = (x: number, y: number, z: number) =>
      station.position.clone().add(new Vector3(x, y, z));
    expect(traceStation(f.world.system, point(0, -25, 400), point(0, -25, 50), 5)).toBeNull();
    expect(
      traceStation(f.world.system, point(0, -25, 50), point(130, -25, 50), 5)?.fraction,
    ).toBeGreaterThan(0);
    expect(traceStation(f.world.system, point(0, -25, 50), point(0, -100, 50), 5)?.normal.y).toBe(
      1,
    );
    expect(traceStation(f.world.system, point(0, 20, 600), point(0, 20, -600), 5)).toBeNull();
    expect(
      traceStation(f.world.system, point(108, 20, 600), point(108, 20, -600), 5),
    ).not.toBeNull();
  });
});

import { StationSimulation } from '@/engine/stations/StationSimulation';
import { SystemRuntime } from '@/engine/world/SystemRuntime';

it('completes automatic landing to an analytically moving station', () => {
  const f = fixture();
  const moving = { ...f.station, orbit: { radius: 300, period: 1200, phase: 0, inclination: 0 } };
  const system = new SystemRuntime({
    ...f.world.system.definition,
    stations: [
      ...(f.world.system.definition.stations ?? []).filter((station) => station.id !== moving.id),
      moving,
    ],
  });
  const operations = new StationSimulation(system, f.world.simulation.ships);
  let pose = portPose(system, moving, f.port);
  f.move('a', pose.approach);
  f.move('b', pose.approach.clone().add(new Vector3(500, 0, 0)));
  f.a.ship.controller.resolveMotion(f.a.ship.position, pose.velocity);
  f.a.ship.sync();
  expect(operations.request('a', moving.id, f.port.id)).toBeNull();
  for (let tick = 0; tick < 120 * 60 && operations.state('a').phase !== 'landed'; tick++) {
    system.update(system.time + 1 / 120);
    operations.step(1 / 120);
  }
  pose = portPose(system, moving, f.port);
  expect(operations.state('a').phase).toBe('landed');
  expect(f.a.ship.position.distanceTo(pose.position)).toBeLessThan(0.01);
  expect(f.a.ship.velocity.distanceTo(pose.velocity)).toBeLessThan(0.01);
});

it('measures approach speed in the moving station frame', () => {
  const f = fixture();
  const moving = { ...f.station, orbit: { radius: 300, period: 9, phase: 0, inclination: 0 } };
  const system = new SystemRuntime({
    ...f.world.system.definition,
    stations: [
      ...(f.world.system.definition.stations ?? []).filter((s) => s.id !== moving.id),
      moving,
    ],
  });
  const operations = new StationSimulation(system, f.world.simulation.ships),
    pose = portPose(system, moving, f.port);
  f.world.simulation.stations = operations;
  f.move('a', pose.approach);
  f.move('b', pose.approach.clone().add(new Vector3(80, 0, 0)));
  const limit = DOCKING_CONFIG.requestMaxSpeed;
  f.a.ship.controller.resolveMotion(
    pose.approach,
    pose.velocity.clone().add(new Vector3(limit, 0, 0)),
  );
  f.a.ship.sync();
  expect(stationTelemetry(f.world.simulation, 'a', moving.id).ports[0]?.relativeSpeed).toBe(limit);
  expect(operations.request('a', moving.id, f.port.id)).toMatch(/Slow below 150 m\/s/);
  f.a.ship.controller.resolveMotion(pose.approach, pose.velocity);
  f.a.ship.sync();
  expect(f.a.ship.velocity.length()).toBeGreaterThan(limit);
  expect(stationTelemetry(f.world.simulation, 'a', moving.id).ports[0]?.relativeSpeed).toBe(0);
  expect(operations.request('a', moving.id, f.port.id)).toBeNull();
  operations.step(0.01);
  const point = pose.position.clone().add(new Vector3(0, 20, 0));
  f.move('a', point);
  f.a.ship.controller.resolveMotion(point, pose.velocity.clone().add(new Vector3(0, 0, 2)));
  f.a.ship.sync();
  expect(operations.assist('a')).toBeNull();
});
it('keeps a real clearance margin above the hangar floor during a slightly drifting capture', () => {
  const f = fixture();
  f.operations.request('a', f.station.id, f.port.id);
  f.operations.step(1 / 120);
  const point = f.pose.position.clone().add(new Vector3(0, 39, 0.0002));
  f.move('a', point);
  expect(f.operations.assist('a')).toBeNull();
  for (let i = 0; i < 120 * 14 && f.a.ship.controller.surface.phase !== 'landed'; i++)
    f.operations.step(1 / 120);
  expect(f.operations.state('a').phase).toBe('landed');
  expect(traceStation(f.world.system, f.pose.position, f.pose.position, 5.25)).toBeNull();
});

import { performGameplayAction } from '@/engine/simulation/shipActions';

it('reports successful landing, services and takeoff as successful intentions', () => {
  const f = fixture(),
    act = (action: Parameters<typeof performGameplayAction>[2]) =>
      performGameplayAction(f.world.simulation, 'a', action);
  expect(act({ kind: 'request-pad', stationId: f.station.id, portId: f.port.id })).toBeNull();
  f.operations.step(1 / 120);
  f.move('a', f.pose.position.clone().add(new Vector3(0, 20, 0.0002)));
  expect(act({ kind: 'final-descent' })).toBeNull();
  for (let i = 0; i < 120 * 14 && f.a.ship.controller.surface.phase !== 'landed'; i++)
    f.operations.step(1 / 120);
  for (const service of ['repair', 'shields', 'fuel'] as const)
    expect(act({ kind: 'service', service })).toBeNull();
  expect(act({ kind: 'takeoff' })).toBeNull();
});
it('holds a blocked takeoff path and releases controls only beyond the hangar mouth', () => {
  const f = fixture();
  f.operations.request('a', f.station.id, f.port.id);
  f.operations.step(0.01);
  f.move('a', f.pose.position.clone().add(new Vector3(0, 10, 0)));
  f.operations.assist('a');
  for (let i = 0; i < 120 * 8; i++) f.operations.step(1 / 120);
  expect(f.operations.takeoff('a')).toBeNull();
  f.operations.step(1);
  const held = f.a.ship.position.clone();
  expect(f.a.ship.velocity.length()).toBeGreaterThan(0);
  f.move('b', held.clone().addScaledVector(f.pose.exit.clone().sub(held).normalize(), 30));
  f.operations.step(1);
  f.operations.step(1);
  expect(f.a.ship.position.toArray()).toEqual(held.toArray());
  expect(f.operations.state('a').phase).toBe('taking-off');
  f.move('b', f.pose.approach.clone().add(new Vector3(80, 0, 0)));
  for (let i = 0; i < 480; i++) f.operations.step(1 / 120);
  expect(f.operations.state('a').phase).toBe('none');
  const center = stationPose(f.world.system, f.station).position;
  const side = Math.sign(f.pose.exit.z - center.z);
  expect(side * (f.a.ship.position.z - center.z)).toBeGreaterThan(
    124 + DOCKING_CONFIG.departureClearance - 0.01,
  );
});

it('requires both touchdown and ownership for pad services and releases a lost lease safely', () => {
  const { operations, world, a, b, station, port, pose, move } = fixture();
  const controller = a.ship.controller;
  const key = `${station.id}/${port.id}`;
  a.ship.health.hull = 40;
  expect(operations.request(a.id, station.id, port.id)).toBeNull();
  operations.step(1 / 120);
  move(a.id, pose.position.clone().addScaledVector(pose.up, 2));
  expect(operations.assist(a.id)).toBeNull();
  expect(controller.surface.phase).toBe('flying');
  expect(operations.service(a.id, 'repair')).toMatch(/landed/);
  for (let i = 0; i < 120 * 3 && controller.surface.phase === 'flying'; i++)
    operations.step(1 / 120);
  expect(controller.surface.phase).toBe('landing');
  expect(operations.cancel(a.id)).toBe(false);
  expect(operations.service(a.id, 'repair')).toMatch(/landed/);
  operations.step(1);
  expect(controller.surface.phase).toBe('landed');
  expect(controller.weaponsEnabled).toBe(false);
  expect(world.simulation.stations?.state(a.id).portId).toBe(port.id);
  operations.occupancy.set(key, b.id);
  expect(operations.service(a.id, 'repair')).toMatch(/landed/);
  expect(a.ship.health.hull).toBe(40);
  operations.step(1 / 120);
  expect(controller.surface.phase).toBe('flying');
  expect(controller.flightLocked).toBe(false);
  expect(operations.occupancy.get(key)).toBe(b.id);
});
