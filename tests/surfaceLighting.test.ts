import { Matrix3, Matrix4, Quaternion, ShaderLib, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { scenarioPose } from '@/engine/realms/scenarioPose';
import { createSurfaceLight, lightSurface } from '@/engine/rendering/surfaceLighting';
import { stationPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { createAnchorLighting } from '@/features/planets/rendering/stellarLighting';

describe('incident light at logical anchors', () => {
  it.each(SYSTEMS)('shares a finite world ray at every $id facility', (system) => {
    const world = new SystemRuntime(system, 1234);
    const star = system.bodies.find((b) => b.kind === 'star');
    if (!star) throw Error('Missing star');
    const center = world.positions.get(star.id);
    if (!center) throw Error('No star position');
    const anchor = createAnchorLighting(world);
    const locations = (system.stations ?? []).map((s) => stationPose(world, s).position);
    locations.push(new Vector3().fromArray(world.arrival().position));
    for (const point of locations) {
      anchor.update(world, point, null, 0);
      const light = anchor.light;
      expect(light.uStarIntensity.value).toBeGreaterThanOrEqual(0);
      expect(light.uStarIntensity.value).toBeLessThanOrEqual(2.1 * 1.42);
      const ray = new Vector3().copy(center).sub(point).normalize();
      expect(ray.distanceTo(light.uStarDirection.value)).toBeLessThan(1e-10);
      expect(light.uStarColor.value.toArray().every(Number.isFinite)).toBe(true);
    }
  });

  it('keeps a remote station lit while the viewer crosses a real eclipse', () => {
    const realm = resolveRealm('planetary-lab', true);
    const start = realm?.scenarios.find((s) => s.id === 'pelagos-eclipse');
    const definition = realm?.systems.find((s) => s.id === start?.systemId);
    if (!start || !definition) throw Error('Missing eclipse flight');
    const world = new SystemRuntime(definition, start.time);
    const pose = scenarioPose(world, start.location);
    const point = new Vector3().fromArray(pose.position);
    const viewer = createAnchorLighting(world, 'pelagos');
    const station = definition.stations?.find((s) => s.id === 'solara-orbital');
    if (!station) throw Error('Missing station');
    const remote = createAnchorLighting(world, station.parentId);
    const anchor = stationPose(world, station).position;
    const visibility = [];
    for (const z of [310000, 200000, 0, -200000, -310000]) {
      point.z = z;
      viewer.update(world, point, null, 0);
      remote.update(world, anchor, viewer.light, 0);
      visibility.push(viewer.light.uStarVisibility.value);
      expect(remote.light.uStarIntensity.value).toBeGreaterThan(0);
      expect(remote.light.uStarVisibility.value).toBe(1);
      expect(remote.light.uReflector.value.w).toBeGreaterThan(0);
      if (z === 0) expect(viewer.light.uStarIntensity.value).toBe(0);
    }
    expect(visibility[0]).toBe(1);
    expect(visibility[1]).toBeGreaterThan(0);
    expect(visibility[1]).toBeLessThan(1);
    expect(visibility[2]).toBe(0);
    expect(visibility[3]).toBeCloseTo(visibility[1] ?? -1);
    expect(visibility[4]).toBe(1);
  });

  it('applies each attenuation once and retains uniform identities across updates', () => {
    const system = SYSTEMS.find((s) => s.id === 'solara');
    if (!system) throw Error('Missing Solara');
    const world = new SystemRuntime(system);
    const anchor = createAnchorLighting(world, 'pelagos');
    const viewer = createSurfaceLight();
    const point = new Vector3(2550000, 0, 200000);
    const direction = anchor.light.uStarDirection.value;
    anchor.update(world, point, viewer, 0);
    const original = anchor.light.uStarIntensity.value;
    const visible = anchor.light.uStarVisibility.value;
    expect(visible).toBeGreaterThan(0);
    expect(visible).toBeLessThan(1);
    expect(original).toBeCloseTo(2.1 * 1.42 * visible);
    anchor.update(world, point, viewer, 0.5, 0.75);
    expect(anchor.light.uStarIntensity.value).toBeCloseTo(original * 0.125);
    expect(anchor.light.uStarVisibility.value).toBeCloseTo(visible * 0.25);
    expect(anchor.light.uStarDirection.value).toBe(direction);
    anchor.update(world, point, viewer, 1);
    expect(anchor.light.uStarIntensity.value).toBe(0);
    expect(anchor.light.uReflector.value.w).toBe(0);
  });

  it('moves the light relative to the same Helios roof as Pelagos rotates', () => {
    const system = SYSTEMS.find((s) => s.id === 'solara');
    const body = system?.bodies.find((b) => b.id === 'pelagos');
    const city = body?.settlements?.find((c) => c.name === 'Port Helios');
    const port = system?.stations?.find((s) => s.id === `${city?.id}-spaceport`);
    if (!system || !body || !port) throw Error('Missing Port Helios');
    const world = new SystemRuntime(system);
    const anchor = createAnchorLighting(world, body.id);
    const roof = (time: number) => {
      world.update(time);
      const { position, orientation: q } = stationPose(world, port);
      anchor.update(world, position, null, 0);
      const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w));
      return up.dot(anchor.light.uStarDirection.value);
    };
    const daylight = roof(0);
    expect(daylight).toBeGreaterThan(0.1);
    expect(roof(38000)).toBeLessThan(0);
    expect(anchor.light.uStarIntensity.value).toBe(0);
    expect(roof((2 * Math.PI) / body.rotation.speed)).toBeCloseTo(daylight);
  });

  it('rotates a matte panel independently of the camera in Three view space', () => {
    const system = SYSTEMS.find((s) => s.id === 'solara');
    if (!system) throw Error('Missing Solara');
    const world = new SystemRuntime(system);
    const anchor = createAnchorLighting(world);
    anchor.update(world, new Vector3(2100000, 0, 0), null, 0);
    for (const angle of [0, 0.5, 2.1]) {
      const view = new Matrix4().makeRotationY(angle);
      const ray = anchor.light.uStarDirection.value.clone().transformDirection(view);
      for (const turn of [0, Math.PI]) {
        const modelView = view.clone().multiply(new Matrix4().makeRotationY(turn));
        const normal = new Vector3(-1, 0, 0).applyNormalMatrix(
          new Matrix3().getNormalMatrix(modelView),
        );
        expect(Math.max(0, ray.dot(normal))).toBeCloseTo(turn === 0 ? 1 : 0);
      }
    }
  });
});

it('skips only extinguished local lights while keeping the stellar response and shadow path', () => {
  const shader = { ...ShaderLib.standard, uniforms: {} };
  lightSurface(shader, createSurfaceLight());
  const guards = shader.fragmentShader.match(/if \(directLight.visible\) RE_Direct\(/g);
  expect(guards).toHaveLength(2);
  expect(shader.fragmentShader).toContain('getPointLightInfo(');
  expect(shader.fragmentShader).toContain('getSpotLightInfo(');
  expect(shader.fragmentShader).toContain('getShadow( spotShadowMap');
  expect(shader.fragmentShader).toContain('directionalLight.color = uStarColor');
});
