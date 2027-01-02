import { Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyRotation, surfaceDirection } from '@/engine/planetary/coordinates';
import { terrainPoint } from '@/engine/planetary/terrain';
import { buildTerrainPatch, cubeDirection } from '@/engine/planetary/terrainLod';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import { VisionFrame } from '@/features/planets/rendering/SyntheticVision';

const system = SYSTEMS.find((s) => s.id === 'solara');
const moon = system?.bodies.find((b) => b.id === 'lyra');
if (!system || !moon) throw Error('Missing Lyra');

describe('synthetic vision', () => {
  it('keeps the same body-local grid point under a rotating moon through origin shifts and changes of lens and bank', () => {
    const world = new SystemRuntime(system);
    const frame = new VisionFrame();
    const local = surfaceDirection(0.23, -0.91);
    const point = terrainPoint(moon, local);
    const sample = terrainPoint(moon, surfaceDirection(0.231, -0.9105));
    const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 2e7);
    let anchor: Vector3 | undefined;
    for (const time of [271, 7230]) {
      world.update(time);
      const centre = world.positions.get(moon.id);
      if (!centre) throw Error('Missing centre');
      const spin = bodyRotation(moon, time);
      const pilot = point.clone().addScaledVector(local, 320).applyQuaternion(spin).add(centre);
      const ground = sample.clone().applyQuaternion(spin).add(centre);
      for (const offset of [0, 1024, -2048]) {
        const origin = new Vector3().copy(pilot).divideScalar(1024).round().multiplyScalar(1024);
        origin.x += offset;
        frame.update(moon, time, centre, origin, pilot, null);
        const render = new Vector3().subVectors(ground, origin);
        const grid = frame.uniforms.uGrid.value;
        anchor ??= render.clone().applyMatrix4(grid);
        expect(render.clone().applyMatrix4(grid).distanceTo(anchor)).toBeLessThan(1e-5);
        for (const [bank, fov] of [
          [0.5, 79],
          [-1.2, 38],
        ] as const) {
          camera.position.subVectors(pilot, origin);
          camera.lookAt(render);
          camera.rotateZ(bank);
          camera.fov = fov;
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          const mark = anchor.clone().applyMatrix4(grid.clone().invert()).project(camera);
          expect(mark.distanceTo(render.clone().project(camera))).toBeLessThan(1e-6);
        }
      }
    }
  });
  it('uses the radar height at a shared vertex of a parent and its refined patch', () => {
    const direction = cubeDirection(4, 0, 0);
    const ground = new Vector3().copy(terrainPoint(moon, direction));
    for (const level of [6, 7]) {
      const cell = 2 ** (level - 1);
      const patch = buildTerrainPatch(moon, { face: 4, level, x: cell, y: cell });
      const corner = new Vector3()
        .fromArray(patch.anchor)
        .add(new Vector3().fromArray(patch.positions));
      expect(corner.distanceTo(ground)).toBeLessThan(0.002);
    }
  });
  it('distinguishes ground range from slant range, clearing the course on diversion', () => {
    const frame = new VisionFrame();
    const centre = new Vector3();
    const pilot = new Vector3(moon.radius + 400, 0, 0);
    const course = { id: 'port', name: 'Port', bearing: 90, groundRange: 300, distance: 500 };
    frame.update(moon, 0, centre, pilot, pilot, course);
    const line = frame.uniforms.uCourse.value;
    expect(line.x).toBeCloseTo(1);
    expect(line.y).toBeCloseTo(0);
    expect(line.w).toBe(300);
    frame.update(moon, 0, centre, pilot, pilot, null);
    expect(line.length()).toBe(0);
  });
  it('hides outgoing overlays immediately and releases retired terrain cells', () => {
    const frame = new VisionFrame();
    const mesh = new Mesh();
    const retire = frame.register(mesh);
    expect(mesh.visible).toBe(false);
    frame.visible = true;
    expect(mesh.visible).toBe(true);
    frame.visible = false;
    retire();
    frame.visible = true;
    expect(mesh.visible).toBe(false);
  });
});
