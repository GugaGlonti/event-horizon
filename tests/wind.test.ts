import { describe, expect, it, vi } from 'vitest';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { deriveShip, factoryFit } from '@/engine/fleet/shipFit';
import { Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import { SURFACE_FLIGHT_CONFIG, WIND_CONFIG } from '@/engine/planetary/config';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { FlightController } from '@/engine/simulation/FlightController';
import { corridor, relativeMotion } from '@/engine/stations/approach';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { portPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const site = walkingPorts.rime;
const loads = [
  { model: 'peregrine', cargo: 0 },
  { model: 'mule', cargo: 8 },
] as const;
const skies = ['calm', 'crosswind', 'shear'] as const;
type Sky = (typeof skies)[number];

function approach(sky: Sky, load: (typeof loads)[number]) {
  const calm = sky === 'calm';
  const realm = calm
    ? {
        ...MAIN_REALM,
        systems: MAIN_REALM.systems.map((s) =>
          s.id !== site.system
            ? s
            : {
                ...s,
                bodies: s.bodies.map((b) =>
                  b.id !== site.body || !b.climate
                    ? b
                    : { ...b, climate: { ...b.climate, windSpeed: 0 } },
                ),
              },
        ),
      }
    : MAIN_REALM;
  const world = new MultiplayerWorld(site.system, 'public', 30, realm);
  world.time = sky === 'shear' ? 710 : 30;
  world.system.update(world.time);
  const station = world.system.definition.stations?.find((s) => s.id === site.station);
  const port = station?.ports[0];
  const operations = world.simulation.stations;
  if (!station || !port || !operations) throw Error('Missing Rime Survey');
  const pose = () => portPose(world.system, station, port);
  const pilot = world.addPlayer('pilot', 'Pilot');
  const { ship } = pilot;
  const fit = deriveShip({ ...factoryFit(load.model), cargo: load.cargo });
  ship.configure(fit);
  const start = pose();
  const point = start.approach;
  const field = new PlanetaryEnvironment(world.system);
  const initial = field.sample(point, new SurfaceSample());
  ship.controller.relocate(point, start.orientation, 0, 'travel');
  ship.controller.resolveMotion(point, initial.velocity);
  ship.sync();
  // Measure displacement over the rotating ground. A pad tangent plane would
  // include the projection of the descent onto a slightly different local up.
  function drift() {
    const current = field.sample(ship.position, new SurfaceSample());
    if (!current.body) throw Error('Missing ground');
    return current.local.distanceTo(initial.local) * current.body.radius;
  }
  return { world, pilot, ship, pose, drift, operations, fit };
}

describe('approach winds', () => {
  it('clears all air motion when the same sampler leaves the atmosphere', () => {
    const { world, ship } = approach('shear', loads[0]);
    const field = new PlanetaryEnvironment(world.system);
    const sample = field.sample(ship.position, new SurfaceSample());
    expect(sample.wind.length()).toBeGreaterThan(1);
    field.sample(ship.position.clone().addScaledVector(sample.up, 100000), sample);
    expect(sample.density).toBe(0);
    expect(sample.wind.length()).toBe(0);
    const velocity = new Vector3(3, -1, 50);
    ship.controller.applySurfaceDrag(velocity, sample, 1 / 120);
    expect(velocity.toArray()).toEqual([3, -1, 50]);
  });
  it('keeps turbulent air continuous in space, bounded and repeatable through a forecast', () => {
    const p = surfaceDirection(0.12, 2.46);
    const boreal = SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === 'boreal');
    if (!boreal) throw Error('Missing Boreal');
    const copy = structuredClone(boreal);
    const vertical = [];
    const speeds = [];
    for (let i = 0; i < 200; i++) {
      const time = 3200 + i / 10;
      const wind = weatherAt(boreal, time, p, 450);
      weatherAt(boreal, time + 1200, p, 450);
      expect(wind).toEqual(weatherAt(copy, time, p, 450));
      const near = weatherAt(boreal, time + 0.00001, surfaceDirection(0.12, 2.46 + 1e-8), 450);
      expect(Math.abs(wind.windUp - near.windUp)).toBeLessThan(0.01);
      vertical.push(wind.windUp);
      speeds.push(Math.hypot(wind.windNorth, wind.windEast));
    }
    expect(Math.max(...speeds)).toBeLessThanOrEqual(WIND_CONFIG.horizontalLimit + 1e-9);
    expect(Math.max(...speeds) - Math.min(...speeds)).toBeGreaterThan(4);
    expect(Math.min(...vertical)).toBeLessThan(-1);
    expect(Math.max(...vertical)).toBeGreaterThan(1);
    expect(Math.max(...vertical.map(Math.abs))).toBeLessThanOrEqual(WIND_CONFIG.verticalLimit);
    expect(Math.abs(weatherAt(boreal, 3200, p).windUp)).toBe(0);
    expect(weatherAt(boreal, 3200, p, 1e6)).toMatchObject({ windEast: 0, windNorth: 0, windUp: 0 });
  });

  it.each(loads)('matches $model drift, climb recovery and delayed replay to authority', (load) => {
    const distances = [];
    for (const sky of skies) {
      const { world, pilot, ship, drift, fit } = approach(sky, load);
      const time = world.time;
      function local() {
        const c = new FlightController(fit.flight, fit.planetary);
        c.restore(ship.controller.snapshot());
        c.environment = new PlanetaryEnvironment(new SystemRuntime(world.system.definition, time));
        return c;
      }
      const solo = local(),
        client = local();
      if (!solo.environment || !client.environment) throw Error('Missing local atmosphere');
      const prediction = new Prediction(client, world.tickRate);
      prediction.setTraffic(undefined, time, ship.radius);
      const conditions = planetaryTelemetry(solo);
      expect(conditions.windShear >= WIND_CONFIG.shearWarning).toBe(sky === 'shear');
      if (sky === 'crosswind') expect(Math.abs(conditions.wind?.cross ?? 0)).toBeGreaterThan(0.1);
      const history = [];
      let descent = 0,
        recovery = 0;
      for (let seq = 1; seq <= 100; seq++) {
        const input = neutralInput(seq);
        input.paused = false;
        input.flight.lift = seq <= 18 ? -1 : seq <= 45 ? 0 : 1;
        if (!pilot.inputs.accept(input)) throw Error('Rejected input');
        world.step();
        for (let i = 0; i < 4; i++) {
          const clock = solo.environment.world;
          clock.update(clock.time + 1 / 120);
          solo.step(input.flight, 1 / 120);
        }
        prediction.apply(input);
        history.push({ time: world.time, seq, state: ship.controller.snapshot() });
        const delayed = history.length > 4 ? history.shift() : null;
        if (delayed && seq % 10 === 0) {
          prediction.setTraffic(undefined, delayed.time, ship.radius);
          prediction.reconcile(delayed.state, delayed.seq);
        }
        const vs = planetaryTelemetry(solo).verticalSpeed;
        if (seq === 45) {
          distances.push(drift());
          descent = vs;
        }
        if (seq > 45 && vs > 0 && !recovery) recovery = (seq - 45) / world.tickRate;
        if (seq % 10 === 0)
          for (const c of [solo, client]) {
            expect(
              new Vector3().fromArray(c.snapshot().position).distanceTo(ship.position),
            ).toBeLessThan(1e-6);
            expect(c.copyVelocity(new Vector3()).distanceTo(ship.velocity)).toBeLessThan(1e-7);
          }
      }
      expect(client.environment.world.time).toBe(time);
      expect(prediction.corrections).toBe(0);
      expect(descent).toBeLessThan(-10);
      expect(recovery).toBeGreaterThan(0);
      expect(recovery).toBeLessThan(1.8);
    }
    expect(distances[1]).toBeGreaterThan(distances[0] ?? 0);
    expect(distances[2]).toBeGreaterThan(distances[1] ?? 0);
  });

  it.each(loads)(
    'lands $model under autopilot and holds the rotating pad through gusts',
    (load) => {
      for (const sky of skies) {
        const { world, pilot, ship, pose, operations } = approach(sky, load);
        const initialHull = ship.health.hull;
        const config = ship.controller.planetaryConfig;
        const touchdown = vi.spyOn(ship.controller, 'touchDown');
        const flare = SURFACE_FLIGHT_CONFIG.touchdownSpeedAltitude;
        let sawUpperFinal = false;
        let peakFlareSink = 0;
        for (let seq = 1; seq <= world.tickRate * 40; seq++) {
          pilot.inputs.accept({
            ...neutralInput(seq),
            paused: false,
            autopilot: { kind: 'contact', id: site.station, revision: 1 },
          });
          world.step();
          const state = operations.state(pilot.id);
          const pad = pose();
          if (state.phase === 'final') {
            const { height, radial } = corridor(pad, ship.position);
            const { sink } = relativeMotion(ship, pad);
            // Final starts at the overhead gate. Leave enough distance to
            // brake to the touchdown limit by the start of the flare.
            if (height > flare) {
              sawUpperFinal = true;
              const maxSink = Math.sqrt(
                config.landingVerticalSpeed ** 2 +
                  2 * DOCKING_CONFIG.finalAcceleration * (height - flare),
              );
              expect(sink, sky).toBeLessThan(maxSink);
              expect(radial, sky).toBeLessThan(1.5);
            } else {
              peakFlareSink = Math.max(peakFlareSink, sink);
              expect(radial, sky).toBeLessThan(1);
            }
          }
          if (state.phase === 'landed') break;
        }
        expect(operations.state(pilot.id)).toMatchObject({ phase: 'landed', portId: 'pad-1' });
        expect(sawUpperFinal, sky).toBe(true);
        expect(peakFlareSink, sky).toBeGreaterThan(0);
        expect(peakFlareSink, sky).toBeLessThan(config.landingVerticalSpeed);
        // The pad lock replaces the velocity before the next room snapshot.
        expect(touchdown, sky).toHaveBeenCalledOnce();
        const contact = touchdown.mock.calls[0];
        touchdown.mockRestore();
        if (!contact) throw Error(`Missing touchdown in ${sky}`);
        const [, vertical, drift] = contact;
        expect(vertical, sky).toBeLessThan(0);
        expect(-vertical, sky).toBeLessThan(config.landingVerticalSpeed);
        expect(drift, sky).toBeLessThan(config.landingGroundSpeed);
        for (let i = 0; i < 60; i++) world.step();
        expect(ship.position.distanceTo(pose().position)).toBeLessThan(1e-6);
        expect(operations.occupancy.get(`${site.station}/pad-1`)).toBe(pilot.id);
        expect(planetaryTelemetry(ship.controller).windShear).toBe(0);
        expect(ship.health.hull).toBe(initialHull);
      }
    },
  );

  it('releases the lease and returns control for a climb away in shear', () => {
    const { world, pilot, ship, operations } = approach('shear', loads[1]);
    expect(operations.request(pilot.id, site.station, 'pad-1')).toBeNull();
    for (let seq = 1; seq <= 60; seq++) {
      const input = neutralInput(seq);
      input.paused = false;
      input.flight.lift = seq > 10 ? 1 : 0;
      pilot.inputs.accept(input);
      world.step();
      if (seq === 10) expect(ship.controller.flightLocked).toBe(true);
    }
    expect(operations.occupancy.size).toBe(0);
    expect(ship.controller.flightLocked).toBe(false);
    expect(planetaryTelemetry(ship.controller).verticalSpeed).toBeGreaterThan(0);
  });
});
