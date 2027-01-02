import { expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import { PlanetaryEnvironment } from '@/engine/planetary/PlanetaryEnvironment';
import { planetaryTelemetry } from '@/engine/planetary/telemetry';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

// Body, simulation second, latitude, longitude and expected weather at 600 m AGL.
// Keep the two Verdant passes at the same point on opposite sides of the spring thaw.
const passes = [
  ['rime', 254, 0.3, 0.4, 'blizzard'],
  ['boreal', 3180, 0.12, 2.46, 'blizzard'],
  ['hoarfrost', 1170, 0.3, 0.4, 'blizzard'],
  ['hush', 1024, 0.3, 0.4, 'blizzard'],
  ['thalassa', 32640, 0.31, -0.7, 'rain'],
  ['cairn', 69830, 0.286, -0.7, 'sandstorm'],
  ['pyra', 22580, 0.298, -0.7, 'ash'],
  ['verdant', 43700, 0.42, -3.133927700232061, 'snow'],
  ['verdant', 45300, 0.42, -3.133927700232061, 'clear'],
  ['lyra', 30, 0.3, 0.4, 'clear'],
] as const;

it.each(passes)(
  'matches a predicted descent and climb over %s at %i s',
  (body, time, latitude, longitude, kind) => {
    const system = SYSTEMS.find((s) => s.bodies.some((b) => b.id === body));
    if (!system) throw Error('Missing approach system');
    const world = new MultiplayerWorld(system.id);
    world.time = time;
    world.system.update(time);
    const pilot = world.addPlayer('approach', 'Approach');
    const { ship } = pilot;
    const pose = scenarioPose(world.system, {
      kind: 'surface',
      body,
      latitude,
      longitude,
      altitude: 600,
    });
    const position = new Vector3().fromArray(pose.position);
    ship.controller.relocate(position, new Quaternion().fromArray(pose.orientation), 0, 'travel');
    ship.controller.resolveMotion(position, new Vector3().fromArray(pose.velocity));
    ship.sync();

    const client = ship.controller.createMotionPreview();
    client.restore(ship.controller.snapshot());
    client.environment = new PlanetaryEnvironment(new SystemRuntime(system, time));
    const prediction = new Prediction(client, world.tickRate);
    prediction.setTraffic(undefined, time, ship.radius);
    for (let seq = 1; seq <= 60; seq++) {
      const input = neutralInput(seq);
      input.paused = false;
      input.flight.lift = seq <= 12 ? -1 : seq <= 18 ? 0 : seq <= 42 ? 1 : 0;
      expect(pilot.inputs.accept(input)).toBe(true);
      world.step();
      prediction.apply(input);
      if (seq % 6) continue;
      const state = ship.controller.snapshot();
      expect(
        new Vector3().fromArray(client.snapshot().position).distanceTo(ship.position),
      ).toBeLessThan(1e-6);
      client.environment.world.update(world.time);
      const sample = planetaryTelemetry(client);
      const reference = planetaryTelemetry(ship.controller);
      expect(sample.weather?.kind).toBe(kind);
      if (kind === 'blizzard') expect(sample.weather?.visibility).toBeLessThan(25);
      expect(sample.weather).toEqual(reference.weather);
      expect(sample.windShear).toBeCloseTo(reference.windShear, 7);
      expect(sample.freshSnowCm).toEqual(reference.freshSnowCm);
      if (body === 'lyra') {
        expect(sample.wind).toBeNull();
        expect(sample.windShear).toBe(0);
      }
      if (body === 'verdant') {
        if (kind === 'snow') expect(sample.freshSnowCm).toBeGreaterThan(0);
        else expect(sample.freshSnowCm).toBe(0);
      }
      prediction.setTraffic(undefined, world.time, ship.radius);
      prediction.reconcile(state, seq);
    }
    expect(prediction.corrections).toBe(0);
  },
);
