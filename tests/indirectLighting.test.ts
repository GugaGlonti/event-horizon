import { Group, Mesh, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { FixtureBank, FixtureField } from '@/engine/rendering/fixtureLighting';
import { createSurfaceLight } from '@/engine/rendering/surfaceLighting';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { sampleHemisphere } from '@/features/planets/rendering/indirectLighting';
import { sampleStarlight, stellarUniforms } from '@/features/planets/rendering/stellarLighting';

function requireValue<T>(value: T | undefined) {
  if (!value) throw Error('Missing Solara body');
  return value;
}
const system = requireValue(SYSTEMS.find((s) => s.id === 'solara'));
const body = (id: string) => requireValue(system.bodies.find((b) => b.id === id));
const star = body('solara-star'),
  pelagos = body('pelagos'),
  lyra = body('lyra');
function isolatedWorld(withMoon = false) {
  const world = new SystemRuntime(system);
  for (const id of world.positions.keys())
    if (id !== star.id && id !== pelagos.id && !(withMoon && id === lyra.id))
      world.positions.delete(id);
  return world;
}
describe('Indirect illumination', () => {
  it('trades local ground for the parent disc above the atmosphere without requiring a moon', () => {
    const world = isolatedWorld();
    const center = requireValue(world.positions.get(pelagos.id));
    const up = requireValue(world.positions.get(star.id)).clone().sub(center).normalize();
    const field = stellarUniforms(star);
    const energy = [1, 1.04, 1.12, 12, 30].map((height) => {
      const point = center.clone().addScaledVector(up, height * pelagos.radius);
      sampleStarlight(world, star, point, null, field, pelagos);
      expect(field.uBounce.value.w).toBeLessThanOrEqual(0.29);
      return field.uBounce.value.w;
    });
    expect(energy[0]).toBe(0);
    expect(energy[1]).toBeGreaterThan(0);
    expect(energy[2]).toBeGreaterThan(energy[1] ?? 0);
    expect(energy[3]).toBeGreaterThan(energy[4] ?? 0);
    expect(field.uBounce.value.x).toBeCloseTo(-up.x);
    sampleStarlight(
      world,
      star,
      center.clone().addScaledVector(up, -pelagos.radius * 1.25),
      null,
      field,
      pelagos,
    );
    expect(field.uBounce.value.w).toBeCloseTo(0);
  });
  it('blends two equally bright reflectors across a dominance change', () => {
    const world = isolatedWorld(true);
    requireValue(world.positions.get(star.id)).set(pelagos.radius * 10, lyra.radius * 10, -5000000);
    requireValue(world.positions.get(pelagos.id)).set(10 * pelagos.radius, 0, 0);
    const moon = requireValue(world.positions.get(lyra.id));
    const sample = stellarUniforms(star);
    const values = [9.999, 10, 10.001].map((scale) => {
      moon.set(0, lyra.radius * scale, 0);
      sampleStarlight(world, star, new Vector3(), null, sample);
      return sample.uBounce.value.x;
    });
    expect(values[1]).toBeCloseTo(0.5);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(0.001);
  });
  it('keeps ground, weather, local up and district power separate from air density', () => {
    const light = createSurfaceLight(),
      up = new Vector3(1, 0, 0);
    light.uStarIntensity.value = 2.1;
    sampleHemisphere(light, pelagos, up, 0, 1, 0, 0);
    const clear = light.uSkyFill.value.b;
    const ground = light.uGroundFill.value.clone();
    sampleHemisphere(light, pelagos, up, 0, 1, 1, 0);
    expect(light.uSkyFill.value.b).toBeLessThan(clear);
    sampleHemisphere(light, pelagos, up, 0, 0.1, 0, 0);
    expect(light.uSkyFill.value.b).toBeCloseTo(clear * Math.sqrt(0.1));
    sampleHemisphere(light, lyra, up, 0, 1, 0, 0);
    expect(light.uSkyFill.value.getHex()).toBe(0);
    expect(light.uGroundFill.value.equals(ground)).toBe(false);
    expect(light.uGroundFill.value.r).toBeGreaterThan(0);
    up.negate();
    sampleHemisphere(light, pelagos, up, 0, 1, 0, 0);
    expect(light.uFillUp.value.x).toBe(-1);
    const dark = light.uGroundFill.value.r;
    expect(light.uSkyFill.value.b).toBeLessThan(clear);
    sampleHemisphere(light, pelagos, up, 0, 1, 0, 1);
    expect(light.uGroundFill.value.r).toBeGreaterThan(dark + 0.1);
    sampleHemisphere(light, undefined, up, 0, 0, 0, 0);
    expect(light.uGroundFill.value.getHex()).toBe(0);
  });
  it('tracks room transforms across a rebase even with spill disabled and removes the mask on teardown', () => {
    const light = createSurfaceLight(),
      remote = createSurfaceLight(light);
    const bank = new FixtureBank('roof'),
      frame = new Group(),
      field = new FixtureField(light);
    bank.enclosure = { bounds: new Vector4(45, 0, -20, 20), top: 8, aperture: 0 };
    const slab = new Mesh();
    bank.solidDeck = { bounds: new Vector4(45, -0.3, -20, 20), mesh: slab };
    bank.brightness = 0;
    bank.supply = 0;
    bank.rooms = { centers: new Vector4(1, 25, 0, 0), size: new Vector4(0, 7, 11, 1.6) };
    const release = field.mount(bank, frame);
    for (const shift of [1024, 0]) {
      frame.position.set(shift, 0, 0);
      frame.rotation.y = Math.PI / 2;
      frame.updateMatrixWorld();
      const eye = new Vector3(shift + 4, 2, 0);
      bank.rooms.centers.w = shift ? 0 : 3.7;
      field.update(eye, 0, 0.01, frame, true);
      expect(remote.uSuites.value.w).toBe(bank.rooms.centers.w);
      expect(eye.applyMatrix4(remote.uCoverFrame.value).z).toBeCloseTo(4);
      expect(remote.uCover.value.x).toBe(45);
      expect(remote.uDeck.value.y).toBe(-0.3);
      expect(remote.uDeck.value.x).toBe(45);
      slab.visible = false;
      field.update(new Vector3(shift + 4, 2, 0), 0, 0.01, frame);
      expect(remote.uDeck.value.x).toBe(0);
      slab.visible = true;
      field.update(new Vector3(shift + 30, 2, 0), 0, 0.01, frame);
      expect(remote.uDeck.value.x).toBe(0);
    }
    release();
    field.update(new Vector3(), 2, 0.01, frame);
    expect(remote.uCover.value.x).toBe(0);
  });
});
