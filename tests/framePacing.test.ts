import {
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderTarget,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FramePacing } from '@/engine/rendering/framePacing';

describe('flight presentation frame budget', () => {
  it('yields to expensive submissions but never starves terrain or exceeds the cap', () => {
    const pacing = new FramePacing();
    expect(pacing.uploads(3, 0, false)).toBe(3);
    pacing.begin(10, true);
    pacing.finish(26);
    expect(pacing.uploads(3, 20, false)).toBe(0);
    expect(pacing.uploads(3, 65, false)).toBe(1);
    expect(pacing.uploads(3, 0, true)).toBe(1);
    expect(pacing.uploads(0, 300, true)).toBe(0);
    pacing.begin(27, true);
    pacing.finish(29);
    expect(pacing.uploads(3, 0, false)).toBe(1);
    for (let i = 1; i <= 5; i++) {
      pacing.begin(27 + i * 16, true);
      pacing.finish(29 + i * 16);
    }
    expect(pacing.uploads(3, 0, false)).toBe(3);
  });

  it('only prepares on a spare active main frame and uses the actual scene lighting', () => {
    const pacing = new FramePacing();
    const scene = new Scene(),
      camera = new PerspectiveCamera(),
      mesh = new Mesh(undefined, new MeshBasicMaterial());
    const target = new WebGLRenderTarget();
    const renderer = {
      compile: vi.fn(() => new Set([mesh.material])),
      properties: { has: vi.fn(() => true), get: vi.fn() },
      extensions: { has: vi.fn(() => true) },
      getRenderTarget: vi.fn((): WebGLRenderTarget | null => null),
    };
    const program = { cacheKey: 'jump', isReady: vi.fn(() => false), getUniforms: vi.fn() };
    renderer.properties.get.mockReturnValue({ currentProgram: program });
    const prepare = () => pacing.prepare(renderer, scene, camera, mesh);
    const now = vi.spyOn(performance, 'now').mockReturnValue(101);
    try {
      pacing.begin(100, true);
      expect(prepare()).toBe(false);
      pacing.begin(116, false);
      expect(prepare()).toBe(false);
      pacing.begin(500, true);
      expect(pacing.uploads(3, 10, false)).toBe(0);
      expect(pacing.uploads(3, 1000, false)).toBe(1);
      expect(prepare()).toBe(false);
      pacing.begin(516, true);
      now.mockReturnValue(525);
      expect(prepare()).toBe(false);
      pacing.begin(532, true);
      now.mockReturnValue(536);
      renderer.getRenderTarget.mockReturnValueOnce(target);
      expect(prepare()).toBe(false);
      expect(prepare()).toBe(false);
      expect(prepare()).toBe(false);
      expect(renderer.compile).toHaveBeenCalledExactlyOnceWith(mesh, camera, scene);
      // During the normal draw the material returned to its daylight variant.
      renderer.properties.get.mockReturnValue({
        currentProgram: { cacheKey: 'day' },
        programs: new Map([['jump', program]]),
      });
      pacing.begin(548, true);
      now.mockReturnValue(550);
      expect(prepare()).toBe(false);
      expect(program.getUniforms).not.toHaveBeenCalled();
      program.isReady.mockReturnValue(true);
      pacing.begin(564, true);
      now.mockReturnValue(566);
      expect(prepare()).toBe(true);
      expect(program.getUniforms).toHaveBeenCalledOnce();
      pacing.finish(581);
      pacing.begin(582, true);
      expect(prepare()).toBe(false);
      const unsupported = new FramePacing();
      unsupported.begin(548, true);
      unsupported.begin(564, true);
      renderer.extensions.has.mockReturnValue(false);
      expect(unsupported.prepare(renderer, scene, camera, mesh)).toBe(true);
      expect(renderer.compile).toHaveBeenCalledTimes(1);
    } finally {
      now.mockRestore();
      target.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  });
});
