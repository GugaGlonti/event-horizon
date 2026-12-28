import { expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { AI_CONFIG, PLAYER_SHIP } from '@/engine/combat/config';
import { Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import { inputSchema, snapshotSchema } from '@/engine/network/protocol';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { forecastCollision } from '@/engine/simulation/collisionForecast';
import { FlightController } from '@/engine/simulation/FlightController';
import { OrbitalTrafficControl } from '@/engine/stations/OrbitalTrafficControl';
import { orbitalBoxes, orbitalGates, orbitalTraffic } from '@/engine/stations/orbitalTraffic';
import { StationSimulation } from '@/engine/stations/StationSimulation';
import { stationPose } from '@/engine/stations/stationGeometry';
import { flightCollisionContacts } from '@/features/flight/flightCollisionContacts';

function fixture(id: string) {
  const world = new MultiplayerWorld(id);
  const pilot = world.addPlayer('pilot', 'Pilot');
  const station = world.system.definition.stations?.find((s) => s.id === `${id}-orbital`);
  const operations = world.simulation.stations;
  if (!station || !operations) throw Error('Missing orbital facility');
  const pose = stationPose(world.system, station);
  const point = (p: Vector3) => p.clone().applyQuaternion(pose.orientation).add(pose.position);
  const place = (p: Vector3, speed = 0) => {
    pilot.ship.controller.relocate(point(p), pose.orientation, speed);
    pilot.ship.sync();
  };
  return { world, pilot, station, operations, traffic: operations.traffic, point, place };
}

it('keeps Nivalis free of scheduled traffic colliders and gate clocks', () => {
  const { station, traffic } = fixture('nivalis');
  expect(orbitalGates(station.id)).toEqual([]);
  expect(traffic.delays(station.id)).toBeUndefined();
  expect(traffic.snapshot()).toBeUndefined();
});

it.each(['solara', 'kharon'])(
  'holds only the obstructed %s lane, independent of AI slots and pad leases',
  (id) => {
    const { world, pilot, station, operations, traffic, point, place } = fixture(id);
    const gate = orbitalGates(station.id)[0];
    if (!gate) throw Error('Missing gate');
    // Sample the arrival away from static facilities, then park in the path.
    world.time = gate.offset + gate.period - gate.timing[2] - gate.timing[1] - 3;
    world.system.update(world.time);
    const ship = orbitalTraffic(station.id, world.time).find((v) => v.gateIndex === 0);
    if (!ship) throw Error('Missing inbound service');
    const center = new Vector3().fromArray(ship.position);
    const sign = Math.sign(ship.velocity[2]);
    const start = center.clone();
    start.z += sign * (pilot.ship.radius + ship.size[2] / 2 + 1);
    place(start);
    const pausedAt = world.time;
    for (let i = 0; i < 15; i++) world.step();
    expect(traffic.heldMask(station.id)).toBe(1);
    expect(world.simulation.ships.size).toBe(1);
    expect(operations.occupancy.size).toBe(0);
    expect(pilot.ship.position.distanceTo(point(start))).toBeLessThan(0.01);
    const snap = snapshotSchema.parse(world.snapshot(pilot.id, 12000));
    const observer = new OrbitalTrafficControl(world.system);
    observer.synchronize(snap.time, snap.gateClocks);
    for (const time of [snap.time - 0.02, snap.time, snap.time + 0.12]) {
      const delays = observer.delays(station.id, time);
      expect(time - (delays?.[0] ?? 0)).toBeCloseTo(pausedAt, 7);
      expect(delays?.slice(1).every((d) => d === 0)).toBe(true);
      const v = orbitalTraffic(station.id, time, delays, observer.heldMask(station.id))[0];
      expect(v?.position[2]).toBeCloseTo(center.z, 5);
      expect(v?.velocity).toEqual([0, 0, 0]);
    }
    expect(world.snapshot(pilot.id, 12000, false, 0, true, false)).not.toHaveProperty('gateClocks');
    expect(inputSchema.safeParse({ ...neutralInput(), gateClocks: snap.gateClocks }).success).toBe(
      false,
    );
    for (const delays of [[-1], [Infinity], [0, 0, 0, 0, 0]])
      expect(
        snapshotSchema.safeParse({
          ...snap,
          gateClocks: [{ stationId: station.id, delays, held: 1 }],
        }).success,
      ).toBe(false);
    place(start.add(new Vector3(0, 200, 0)));
    world.step();
    expect(traffic.heldMask(station.id)).toBe(0);
    expect(traffic.delays(station.id)?.[0]).toBeCloseTo(0.5, 7);
    expect(snap.gateClocks?.[0]?.held).toBe(1);
    observer.synchronize(world.time);
    expect(observer.snapshot()).toBeUndefined();
  },
);

it('sweeps the hull and each live service arm and permits movement back out', () => {
  const { station, traffic, point } = fixture('solara');
  const docked = orbitalTraffic(station.id, 0).find((v) => v.phase === 'turnaround');
  if (!docked) throw Error('Missing docked liner');
  const parts = orbitalBoxes(docked);
  expect(parts.length).toBeGreaterThan(1);
  for (const box of parts) {
    const p = new Vector3().fromArray(box.center);
    const center = point(p);
    expect(traffic.trace(center, center, 0.1, 0, 0, true)?.fraction).toBe(0);
    expect(traffic.trace(center, center, 0.1)).toBeNull();
    const hit = traffic.trace(
      point(p.clone().add(new Vector3(0, 90, 0))),
      point(p.clone().sub(new Vector3(0, 90, 0))),
      0.1,
    );
    expect(hit?.fraction).toBeGreaterThan(0.1);
    expect(hit?.fraction).toBeLessThan(0.6);
  }
});

it('stops a boost crossing during authority and input replay without spawning a second combat ship', () => {
  const { world, pilot, station, traffic, place } = fixture('solara');
  const v = orbitalTraffic(station.id, 0).find((v) => v.phase === 'inbound');
  if (!v) throw Error('Missing scheduled arrival');
  const start = new Vector3().fromArray(v.position);
  start.z += v.size[2] / 2 + pilot.ship.radius + 15;
  place(start, 18000);
  const initial = pilot.ship.controller.snapshot();
  const client = new FlightController(pilot.ship.config.flight);
  client.restore(initial);
  const replay = new Prediction(client);
  const replica = new OrbitalTrafficControl(world.system);
  replay.setTraffic(replica, 0, pilot.ship.radius);
  const input = neutralInput(1);
  replay.apply(input);
  const predicted = client.snapshot().position;
  expect(new Vector3().fromArray(predicted).distanceTo(pilot.ship.position)).toBeLessThan(80);
  world.step();
  expect(world.simulation.ships.size).toBe(1);
  expect(pilot.ship.position.distanceTo(new Vector3().fromArray(initial.position))).toBeLessThan(
    80,
  );
  replica.synchronize(world.time, traffic.snapshot());
  replay.setTraffic(replica, world.time, pilot.ship.radius);
  replay.reconcile(pilot.ship.controller.snapshot(), 1);
  expect(client.snapshot().position).toEqual(pilot.ship.controller.snapshot().position);
});

it('blocks a solo projectile on the moving vessel before it reaches the opposite side', () => {
  const { world, station, point } = fixture('solara');
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  sim.stations = new StationSimulation(world.system, sim.ships);
  const service = orbitalTraffic(station.id, 0).find((v) => v.phase === 'inbound');
  if (!service) throw Error('Missing approach');
  const center = new Vector3().fromArray(service.position);
  const start = point(center.clone().add(new Vector3(0, 100, 0)));
  const end = point(center.clone().sub(new Vector3(0, 100, 0)));
  const dt = 1 / 120;
  const velocity = end.clone().sub(start).divideScalar(dt);
  const position = start.clone();
  sim.projectiles.push({
    id: 1,
    kind: 'gun',
    owner: sim.player.id,
    team: 'player',
    position,
    previous: start,
    velocity,
    speed: velocity.length(),
    damage: 5,
    radius: 0.1,
    life: 1,
    range: 300,
  });
  world.system.update(dt);
  sim.step({ flight: neutralInput().flight, fire: false }, dt);
  expect(sim.projectiles).toHaveLength(0);
  expect(sim.events.at(-1)).toMatchObject({ kind: 'impact', targetId: null });
  expect(start.distanceTo(position)).toBeCloseTo(100 - service.size[1] / 2 - 0.1, 1);
  expect(sim.ships.size).toBe(1);
});

it('names the closing service in solo collision guidance, suppressing the warning when held', () => {
  const { world, station, point } = fixture('solara');
  const sim = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
  sim.stations = new StationSimulation(world.system, sim.ships);
  const environment = new PlanetaryEnvironment(world.system);
  const ship = orbitalTraffic(station.id, 0).find((v) => v.phase === 'inbound');
  if (!ship) throw Error('Missing approach');
  const center = new Vector3().fromArray(ship.position);
  center.z += 160;
  const start = point(center);
  sim.player.controller.resolveMotion(start, new Vector3());
  sim.player.sync();
  const warning = () =>
    forecastCollision(
      start,
      new Vector3(),
      sim.player.radius,
      environment,
      flightCollisionContacts(sim),
    ).warning;
  expect(warning()?.name).toBe(ship.name);
  sim.stations.traffic.synchronize(0, [
    { stationId: station.id, delays: [0, 0, 0, 0], held: 1 << ship.gateIndex },
  ]);
  expect(warning()).toBeNull();
});
