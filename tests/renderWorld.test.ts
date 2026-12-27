import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { terrainHeight } from '@/engine/planetary/terrain';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { RenderWorld } from '@/features/flight/RenderWorld';
import { ServerRenderClock } from '@/features/multiplayer/ServerRenderClock';

it('samples all systems at one fractional time, including moving moon centres and their anchors', () => {
  const first = SYSTEMS[0];
  if (!first) throw new Error('Missing system');
  const view = new RenderWorld(new SystemRuntime(first));
  for (const system of SYSTEMS) {
    const source = new SystemRuntime(system, 1234);
    view.reset(source);
    expect(view.world.definition).toBe(system);
    source.update(1234.008);
    view.interpolate(source.time, 0.25);
    expect(view.world.time).toBeCloseTo(1234.002, 9);
    for (const body of system.bodies) {
      const shown = view.world.positions.get(body.id);
      if (!shown) throw new Error('Missing body');
      expect(shown).not.toBe(source.positions.get(body.id));
      const expected = source.bodyPositionAt(body, 1234.002, shown.clone());
      expect(shown.distanceTo(expected)).toBeLessThan(1e-6);
    }
    expect(source.time).toBe(1234.008);
  }
});

it('carries a parked hull through orbital motion and spin on Lyra without changing its anchor', () => {
  const server = new MultiplayerWorld('solara');
  const ship = server.addPlayer('pilot', 'Pilot').ship;
  const body = server.system.definition.bodies.find((b) => b.id === 'lyra');
  if (!body) throw new Error('Missing Lyra');
  const up = surfaceDirection(0.16, -0.75);
  const local = tangentFrame(up);
  Object.assign(ship.controller.surface, {
    phase: 'landed',
    bodyId: body.id,
    anchor: up.toArray(),
    orientation: local.toArray(),
  });
  const original = ship.controller.snapshot();
  const view = new RenderWorld(server.system);
  const p = new Vector3(),
    q = new Quaternion();
  const radius = body.radius + terrainHeight(body, up) + ship.controller.landingClearanceMetres;
  for (const time of [0.021, 0.057, 39000.02]) {
    view.sample(time);
    expect(view.anchored(ship, null, p, q)).toBe(true);
    const center = view.world.positions.get(body.id);
    if (!center) throw new Error('Missing orbital position');
    const spin = bodyRotation(body, time);
    expect(
      p.distanceTo(up.clone().applyQuaternion(spin).multiplyScalar(radius).add(center)),
    ).toBeLessThan(1e-6);
    expect(spin.multiply(local).angleTo(q)).toBeLessThan(1e-6);
  }
  expect(ship.controller.snapshot()).toEqual(original);
  expect(server.system.time).toBe(0);
});

it('smooths uneven packet arrivals, stops on a stall and resets immediately on reconnect', () => {
  const clock = new ServerRenderClock();
  clock.reset(10);
  let latest = 10;
  for (let frame = 1; frame <= 24; frame++) {
    if (frame % 6 === 0) latest += 0.05;
    const before = clock.time;
    clock.advance(1 / 120, latest, (frame % 6) / 120 + (frame % 2 ? 0.013 : 0));
    expect(clock.time - before).toBeGreaterThan(0.007);
    expect(clock.time - before).toBeLessThan(0.01);
  }
  for (let i = 1; i <= 25; i++) {
    const before = clock.time;
    clock.advance(1 / 60, latest, i / 60);
    expect(clock.time - before).toBeGreaterThan(0.014);
  }
  const before = clock.time;
  latest += 0.43;
  clock.advance(1 / 60, latest, 0);
  expect(clock.time - before).toBeGreaterThan(0.014);
  expect(clock.time - before).toBeLessThan(0.019);
  for (let i = 1; i <= 50; i++) clock.advance(1 / 60, latest, i / 60);
  expect(clock.time).toBeCloseTo(latest + 0.5);
  clock.advance(0.01, 12, 0);
  expect(clock.time).toBe(12);
  clock.advance(0.01, 11, 0);
  expect(clock.time).toBe(12);
  clock.reset(2);
  expect(clock.time).toBe(2);
});
