import {
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Points,
  Scene,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FramePacing } from '@/engine/rendering/framePacing';
import { TunnelPreparation } from '@/features/exploration/rendering/tunnelPreparation';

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

  it('prepares only live player programs with the tunnel lights and restores normal flight', () => {
    const scene = new Scene(),
      camera = new PerspectiveCamera();
    const group = new Group(),
      player = new Group();
    const mask = new Mesh(undefined, new MeshBasicMaterial()),
      flash = new Mesh(undefined, new MeshBasicMaterial());
    group.add(mask, flash);
    group.visible = false;
    const paint = new MeshStandardMaterial();
    const hull = new Mesh(undefined, paint),
      wing = new Mesh(undefined, paint);
    player.add(hull, wing);
    scene.add(player, group);
    const preparation = new TunnelPreparation();
    const pacing = new FramePacing();
    const program = { cacheKey: 'travel', isReady: vi.fn(() => true), getUniforms: vi.fn() };
    const owners = new Set([paint, mask.material, flash.material]);
    const compile = vi.fn((node: Mesh) => {
      expect(group.visible).toBe(true);
      return new Set([node.material]);
    });
    const renderer = {
      compile,
      getRenderTarget: () => null,
      extensions: { has: () => true },
      properties: {
        has: (m: typeof paint) => owners.has(m),
        get: () => ({ currentProgram: program }),
      },
    } as unknown as WebGLRenderer;
    let time = 100;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => time);
    function frame() {
      time += 16;
      pacing.begin(time, true);
      preparation.offer(renderer, scene, camera, pacing, group, null, player, mask, flash);
      expect(group.visible).toBe(false);
      pacing.finish(time + 2);
    }
    try {
      for (let i = 0; i < 6; i++) frame();
      expect(compile.mock.calls.map(([node]) => node)).toEqual([mask, flash, hull]);
      // The outgoing hull can be disposed while a driver job is still pending.
      owners.delete(paint);
      for (let i = 0; i < 3; i++) frame();
      expect(program.getUniforms).toHaveBeenCalledTimes(2);
      expect(compile).toHaveBeenCalledTimes(3);
      const cockpit = new Group();
      owners.add(paint);
      cockpit.add(wing);
      compile.mockImplementationOnce(() => {
        throw new Error('test loss');
      });
      pacing.begin(time + 16, true);
      expect(() =>
        preparation.offer(renderer, scene, camera, pacing, group, null, cockpit, mask, flash),
      ).toThrow('test loss');
      expect(group.visible).toBe(false);
    } finally {
      clock.mockRestore();
      for (const mesh of [mask, flash, hull, wing]) mesh.geometry.dispose();
      paint.dispose();
      mask.material.dispose();
      flash.material.dispose();
    }
  });

  it('warms resident background points for each system without descending into scenery', () => {
    const scene = new Scene(),
      camera = new PerspectiveCamera(),
      group = new Group();
    const foreground = new Group(),
      backdrop = new Group(),
      nested = new Group();
    const mask = new Mesh(),
      flash = new Mesh(),
      dust = new Points(),
      hidden = new Mesh();
    backdrop.userData.systemScenery = true;
    scene.add(backdrop, foreground, group);
    backdrop.add(dust, nested);
    nested.add(hidden);
    const preparation = new TunnelPreparation();
    const compile = vi.fn((_object: Mesh | Points) => new Set());
    const renderer = {
      compile,
      properties: { has: () => true, get: () => ({ currentProgram: {} }) },
    } as unknown as WebGLRenderer;
    const pacing = new FramePacing();
    vi.spyOn(pacing, 'prepare').mockImplementation((_, __, ___, object, run) => {
      expect(object).not.toBe(hidden);
      run?.();
      return true;
    });
    try {
      for (const id of ['a', 'a', 'a', 'a', 'b', 'b'])
        preparation.offer(
          renderer,
          scene,
          camera,
          pacing,
          group,
          null,
          foreground,
          mask,
          flash,
          id,
        );
      expect(compile.mock.calls.map(([node]) => node)).toEqual([mask, flash, dust, dust]);
      expect(group.visible).toBe(false);
    } finally {
      for (const node of [mask, flash, dust, hidden]) {
        node.geometry.dispose();
        if (!Array.isArray(node.material)) node.material.dispose();
      }
    }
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
