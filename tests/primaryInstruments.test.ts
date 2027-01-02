import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { flightWind, planetaryTelemetry } from '@/engine/planetary/telemetry';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { portPose } from '@/engine/stations/stationGeometry';
import { stationTelemetry } from '@/engine/stations/telemetry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { PathProjection } from '@/features/flight/components/FlightPath';

function lunarFlight() {
  const definition = SYSTEMS.find((s) => s.id === 'solara');
  const moon = definition?.bodies.find((b) => b.id === 'lyra');
  if (!definition || !moon) throw new Error('Missing Lyra');
  const world = new SystemRuntime(definition);
  const controller = new FlightController(FLIGHT_CONFIG);
  const env = new PlanetaryEnvironment(world);
  controller.environment = env;
  return (time: number, longitude: number, heading: number, bank: number, velocity: Vector3) => {
    world.update(time);
    const centre = world.positions.get(moon.id);
    if (!centre) throw new Error('Missing moon centre');
    const local = surfaceDirection(0.23, longitude);
    const spin = bodyRotation(moon, time);
    const frame = spin.clone().multiply(tangentFrame(local, (heading * Math.PI) / 180));
    const point = local
      .clone()
      .multiplyScalar(moon.radius + 3200)
      .applyQuaternion(spin)
      .add(centre);
    const sample = env.sample(point, new SurfaceSample());
    controller.relocate(
      point,
      frame.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), bank)),
    );
    controller.resolveMotion(point, velocity.applyQuaternion(frame).add(sample.velocity));
    return { readout: planetaryTelemetry(controller), height: surfaceHeight(moon, local) };
  };
}

describe('primary planetary instruments', () => {
  it('keeps ground speed and vertical speed separate through hover, sideways drift and a bank across north', () => {
    const sample = lunarFlight();
    for (const [heading, vertical] of [
      [359, 7],
      [0, 0],
      [1, -1.7],
    ] as const) {
      const { readout } = sample(7230, -0.91, heading, 0.83, new Vector3(4, vertical, -3));
      expect(readout.groundSpeed).toBeCloseTo(5, 6);
      expect(readout.bank).toBeCloseTo((0.83 * 180) / Math.PI, 5);
      expect(readout.verticalSpeed).toBeCloseTo(vertical, 6);
      expect(((readout.heading + 180) % 360) - 180).toBeCloseTo(heading === 359 ? -1 : heading, 5);
      expect(readout.wind).toBeNull();
      expect(new Vector3().copy(readout.groundVelocity).length()).toBeCloseTo(
        Math.hypot(5, vertical),
        6,
      );
    }
    const { readout } = sample(2143, -1.3, 59, 0, new Vector3());
    expect(readout.groundSpeed).toBeCloseTo(0);
    expect(readout.verticalSpeed).toBeCloseTo(0);
    expect(readout.heading).toBeCloseTo(59);
  });

  it('changes AGL over rising terrain without reporting a descent', () => {
    const sample = lunarFlight();
    const [a, b] = [
      sample(100, 0.5, 90, 0, new Vector3(0, 0, -12)),
      sample(100, 0.51, 90, 0, new Vector3(0, 0, -12)),
    ];
    expect(Math.abs(a.height - b.height)).toBeGreaterThan(0.01);
    expect(b.readout.altitude - a.readout.altitude).toBeCloseTo(a.height - b.height, 5);
    expect(a.readout.verticalSpeed).toBeCloseTo(0);
    expect(b.readout.verticalSpeed).toBeCloseTo(0);
  });

  it('shows horizontal wind relative to the nose and signed crosswind along the inbound lane', () => {
    const sample = new SurfaceSample();
    sample.density = 1;
    sample.wind.set(3, 8, -4);
    const nose = new Vector3(0, 0, -1);
    expect(flightWind(sample, nose)).toMatchObject({ speed: 5, cross: 3, approach: false });
    expect(flightWind(sample, nose)?.angle).toBeCloseTo(36.87, 2);
    expect(flightWind(sample, nose, new Vector3(100, -30, 0))).toMatchObject({
      cross: -4,
      approach: true,
    });
    expect(flightWind(sample, nose, new Vector3(0, -10, 0))?.approach).toBe(false);
  });

  it('measures assigned pad height along the rotating normal and clears it on cancellation', () => {
    const world = new MultiplayerWorld('solara');
    const pilot = world.addPlayer('test', 'Test');
    const station = world.system.definition.stations?.find(
      (s) => s.surfaceAnchor && s.parentId === 'pelagos',
    );
    const port = station?.ports[0];
    const operations = world.simulation.stations;
    if (!station || !port || !operations) throw new Error('Missing surface pad');
    const ship = pilot.ship;
    const pose = portPose(world.system, station, port);
    ship.controller.relocate(pose.approach, pose.orientation);
    ship.controller.resolveMotion(pose.approach, pose.velocity);
    ship.sync();
    expect(operations.request(pilot.id, station.id, port.id)).toBeNull();
    for (const time of [0, 9300]) {
      world.system.update(time);
      const pad = portPose(world.system, station, port);
      const offset = new Vector3(30, 40, 0).applyQuaternion(pad.orientation);
      const velocity = new Vector3(3, -2, 4)
        .applyQuaternion(pad.orientation)
        .add(pad.velocity)
        .add(new Vector3().crossVectors(pad.angularVelocity, offset));
      const position = offset.add(pad.position);
      ship.controller.relocate(position, pad.orientation);
      ship.controller.resolveMotion(position, velocity);
      ship.sync();
      const stationData = stationTelemetry(world.simulation, pilot.id, null);
      expect(stationData.captureDistance).toBeCloseTo(50);
      expect(stationData.surfacePad?.height).toBeCloseTo(40);
      expect(stationData.surfacePad?.drift).toBeCloseTo(5);
    }
    operations.cancel(pilot.id);
    expect(stationTelemetry(world.simulation, pilot.id, null).surfacePad).toBeNull();
  });

  it('keeps a downward steering cue on the visible glass without moving an upward bearing', () => {
    const projection = new PathProjection();
    const camera = new PerspectiveCamera();
    projection.project(new Vector3(1, -2, -10), camera, 600, 87, 48);
    expect(projection.edge).toBe(true);
    expect(projection.y).toBeCloseTo(48);
    expect(projection.x).toBeCloseTo(24);
    projection.project(new Vector3(0, 1, -10), camera, 600, 87, 48);
    expect(projection.edge).toBe(false);
    expect(projection.y).toBeCloseTo(-60);
  });

  it('keeps the path marker camera-relative and distinguishes offscreen, aft and stopped flight', () => {
    const projection = new PathProjection();
    const camera = new PerspectiveCamera();
    camera.position.set(1e8, -2000, 3e8);
    expect(projection.project(new Vector3(), camera, 600)).toBe(false);
    expect(projection.project(new Vector3(1, 2, -30), camera, 600)).toBe(true);
    expect(projection.x).toBeCloseTo(20);
    expect(projection.y).toBeCloseTo(-40);
    expect(projection.edge).toBe(false);
    camera.rotateZ(Math.PI / 2);
    projection.project(new Vector3(1, 2, -30), camera, 600);
    expect(projection.x).toBeCloseTo(40);
    expect(projection.y).toBeCloseTo(20);
    projection.project(new Vector3(-1, 0, 0), camera, 600);
    expect(projection.edge).toBe(true);
    expect(projection.aft).toBe(false);
    projection.project(new Vector3(-1, -3, -1), camera, 600, 72);
    expect(Math.hypot(projection.x, projection.y)).toBeCloseTo(72);
    projection.project(new Vector3(0, 0, 1), camera, 600);
    expect(projection.aft).toBe(true);
  });
});
