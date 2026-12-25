import { describe, expect, it } from 'vitest';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { Autopilot } from '@/engine/navigation/Autopilot';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { safeSpeed, stoppingDistance } from '@/engine/simulation/sublightBraking';
import { portPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

function world() {
  const definition = SYSTEMS.find((system) => system.id === 'solara');
  if (!definition) throw new Error('Solara fixture missing');
  return new SystemRuntime(definition);
}

describe('Sublight autopilot', () => {
  it('steers toward a moving station and hands back control at the selected throttle', () => {
    const base = world().definition;
    const system = new SystemRuntime({
      ...base,
      stations:
        base.stations?.map((station) =>
          station.id === 'solara-orbital'
            ? {
                ...station,
                orbit: { radius: 3500, period: 250, phase: 0, inclination: 0.1 },
              }
            : station,
        ) ?? [],
    });
    const station = system.definition.stations?.find((item) => item.id === 'solara-orbital');
    if (!station?.ports[0]) throw new Error('Station fixture missing');
    const controller = new FlightController(PLAYER_SHIP.flight);
    const port = station.ports[0];
    const pose = portPose(system, station, port);
    const outward = pose.approach.clone().sub(pose.position).normalize();
    controller.relocate(pose.approach.clone().addScaledVector(outward, 2300), new Quaternion());
    controller.setFlightMode('travel');
    const navigator = new Autopilot();
    const input = { ...createFlightInput(), throttle: 0.1 };
    const plan = { kind: 'contact', id: station.id, revision: 1 } as const;
    const position = new Vector3();
    for (let tick = 1; tick <= 4200; tick++) {
      system.update(tick / 120);
      const guidance = navigator.guide(plan, system, SYSTEMS, controller, input, 10);
      controller.step(guidance ?? input, 1 / 120);
      if (navigator.readout?.phase !== 'flying') break;
    }
    const arrived = portPose(system, station, port);
    controller.copyTransform(position, new Quaternion());
    expect(navigator.readout).toMatchObject({ phase: 'arrived', reason: null });
    expect(position.distanceTo(arrived.approach)).toBeLessThan(1000);
    expect(position.distanceTo(arrived.position)).toBeGreaterThan(300);
    expect(controller.throttleSetting).toBe(0.1);
    expect(controller.speed).toBeGreaterThan(100);
  });

  it('routes around a facility and releases steering when traffic obstructs the course', () => {
    const system = world();
    const station = system.definition.stations?.find((item) => item.id === 'solara-orbital');
    if (!station?.ports[0]) throw new Error('Station fixture missing');
    const port = portPose(system, station, station.ports[0]);
    const controller = new FlightController(PLAYER_SHIP.flight);
    const origin = port.position.clone().multiplyScalar(2).sub(port.approach);
    origin.addScaledVector(
      new Vector3().subVectors(port.position, port.approach).normalize(),
      2500,
    );
    controller.relocate(origin, new Quaternion());
    controller.setFlightMode('travel');
    const navigator = new Autopilot();
    const input = createFlightInput();
    const plan = { kind: 'contact', id: station.id, revision: 1 } as const;
    navigator.guide(plan, system, SYSTEMS, controller, input, 10);
    expect(navigator.readout?.phase).toBe('flying');
    expect(navigator.readout?.path.length).toBeGreaterThan(1);

    const velocity = new Vector3()
      .subVectors(port.position, origin)
      .normalize()
      .multiplyScalar(100);
    controller.resolveMotion(origin, velocity);
    system.update(0.25);
    const traffic = [
      {
        position: origin.clone().addScaledVector(velocity, 0.75),
        velocity: new Vector3(),
        radius: 8,
      },
    ];
    const guidance = navigator.guide(plan, system, SYSTEMS, controller, input, 10, traffic);
    expect(navigator.readout).toMatchObject({
      phase: 'blocked',
      reason: 'Traffic ahead / reduce throttle',
    });
    expect(guidance).toBeNull();
  });
  it.each([0.6, 1, 1.3])('bounds real stopping travel with fitted brake scale %s', (scale) => {
    for (const speed of [100, 1000, 2000, 2001, 3000]) {
      const controller = new FlightController({ ...PLAYER_SHIP.flight, travelBrakingScale: scale });
      controller.relocate(new Vector3(), new Quaternion(), speed, 'travel');
      const limit = stoppingDistance(speed, scale);
      expect(safeSpeed(limit, scale)).toBeCloseTo(speed);
      const input = createFlightInput();
      for (let tick = 0; controller.speed > 0.1 && tick < 4800; tick++)
        controller.step(input, 1 / 120);
      expect(controller.speed).toBeLessThanOrEqual(0.1);
      expect(new Vector3().fromArray(controller.snapshot().position).length()).toBeLessThan(limit);
    }
  });
});
