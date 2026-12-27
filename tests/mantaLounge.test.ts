import { Group, Mesh, PerspectiveCamera, Raycaster, Vector3, WebGLRenderTarget } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { orbitalDeck, orbitalHalls } from '@/engine/characters/orbitalWalk';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { Contact, sweepCapsule } from '@/engine/physics/capsule';
import { mantaBoard } from '@/engine/stations/mantaLounge';
import { mantaMaterials } from '@/features/stations/mantaFinish';

describe('Solara passenger lounge', () => {
  it('keeps the approach and carpet entrance clear and the pressure shell sealed', () => {
    const hall = orbitalHalls.orbital,
      deck = orbitalDeck(hall);
    function sweep(x: number, z: number, dx: number, dz: number) {
      const hit = new Contact();
      for (const body of deck.walls)
        sweepCapsule(
          { x: x + hall.gate, y: surveyDeckY + 0.46, z: z + hall.roomZ },
          { x: dx, y: 0, z: dz },
          0.31,
          0.15,
          body,
          hit,
        );
      return hit.time;
    }
    for (const x of [-1.6, 0, 0.7]) {
      expect(sweep(x, 25, 0, -48)).toBe(1);
      expect(sweep(x, -23, 0, 48)).toBe(1);
    }
    expect(sweep(0, 14.4, 6.45, 0)).toBe(1);
    expect(sweep(6.45, 14.4, 0, -5)).toBe(1);
    expect(sweep(0, 0, 0, -25)).toBeLessThan(1);
    expect(sweep(0, 0, 15, 0)).toBeLessThan(1);
    expect(sweep(0, 10.7, -8, 0)).toBeLessThan(1);
    expect(sweep(0, 8.7, 6, 0)).toBeLessThan(1);
    expect(sweep(6.45, 9.4, 0.4, -2.5)).toBeLessThan(1);
  });
  it('keeps the departure board visible, culls distant furniture, and releases reflection resources', () => {
    const model = mantaMaterials();
    const room = new Group(),
      camera = new PerspectiveCamera(56, 16 / 9, 0.01, 2e7);
    const shell = new Mesh(model.parts.shell, model.materials.shell);
    room.add(shell);
    const before = new WebGLRenderTarget(1, 1);
    const setRenderTarget = vi.fn();
    const renderer = { getRenderTarget: () => before, setRenderTarget, render: vi.fn() };
    const release = vi.fn();
    const objects = [...Object.values(model.parts), ...Object.values(model.materials)];
    for (const part of objects) part.addEventListener('dispose', release);
    try {
      const meshes = Object.values(model.parts);
      expect(meshes).toHaveLength(3);
      expect(model.bytes).toBeLessThan(4 * 1024 * 1024);
      expect(meshes.reduce((n, g) => n + (g.index?.count ?? 0) / 3, 0)).toBeLessThan(85000);
      for (const g of meshes) {
        expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true);
        expect(g.userData.sources[0].start).toBe(0);
      }
      camera.position.set(-1.6, 1.39, 17.4);
      const screen = new Vector3(...mantaBoard.at).sub(camera.position);
      const ray = new Raycaster(camera.position, screen.clone().normalize(), 0, screen.length());
      expect(ray.intersectObject(shell)).toHaveLength(0);
      const frame = () => model.capture(renderer, camera, room, 1 / 60, 900);
      frame();
      const target = setRenderTarget.mock.calls[0]?.[0];
      expect(target).toBeInstanceOf(WebGLRenderTarget);
      target.addEventListener('dispose', release);
      expect(setRenderTarget).toHaveBeenLastCalledWith(before);
      camera.position.z -= 1;
      frame();
      frame();
      expect(renderer.render).toHaveBeenCalledTimes(1);
      frame();
      expect(renderer.render).toHaveBeenCalledTimes(2);
      camera.position.z = 600;
      frame();
      expect(room.visible).toBe(true);
      expect(shell.geometry.drawRange.count).toBeLessThan((shell.geometry.index?.count ?? 0) * 0.5);
      camera.position.z = 3800;
      frame();
      expect(room.visible).toBe(false);
      expect(renderer.render).toHaveBeenCalledTimes(2);
    } finally {
      before.dispose();
      model.dispose();
    }
    expect(release).toHaveBeenCalledTimes(objects.length + 1);
  });
});
