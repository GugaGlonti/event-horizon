import {
  BoxGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  StarProjection,
  StarShadowPass,
  shadowInputs,
  starMapBytes,
} from '@/engine/rendering/starShadow';
import { RenderOrigin } from '@/engine/world/RenderOrigin';

function setup() {
  const field = shadowInputs();
  const pass = new StarShadowPass(field);
  const scene = new Scene();
  const eye = new Vector3();
  const origin = new Vector3();
  const star = new Vector3(0, 1, 0);
  const geometry = new BoxGeometry();
  const material = new MeshBasicMaterial();
  const gate = new InstancedMesh(geometry, material, 1);
  gate.position.y = 35;
  gate.userData.starCaster = 1;
  scene.add(gate);
  const batches: Mesh[][] = [];
  const gl = {
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getViewport: vi.fn(),
    getScissor: vi.fn(),
    getScissorTest: () => true,
    setRenderTarget: vi.fn(),
    setViewport: vi.fn(),
    setScissor: vi.fn(),
    setScissorTest: vi.fn(),
    clear: vi.fn(),
    info: { render: { calls: 1, triangles: 12 } },
    render: vi.fn((depth: Scene) => {
      batches.push(depth.children.slice() as Mesh[]);
    }),
  };
  const render = (skip = '') => {
    scene.updateMatrixWorld();
    pass.render(gl as unknown as WebGLRenderer, scene, eye, origin, star, skip, scene);
  };
  return { pass, field, star, eye, scene, gate, geometry, material, batches, gl, render };
}

describe('local star depth', () => {
  it.each([2, 100000])('rebases at %d m/s without detaching the shadow', (speed) => {
    const fit = new StarProjection();
    const grid = new RenderOrigin();
    const direction = new Vector3(1, 0.1, -0.8).normalize();
    const beam = new Vector3(16384 * 1024 + 512, 0, 0);
    const floor = beam.clone().addScaledVector(direction, -24);
    const eye = new Vector3();
    const at = new Vector3();
    let changed = false;
    for (let i = -1; i <= 1; i++) {
      const point = beam.clone().addScaledVector(new Vector3(1, 0, 0), (speed * i) / 60);
      const old = grid.position.x;
      grid.update(point);
      if (i >= 0 && old !== grid.position.x) changed = true;
      const matrix = fit.fit(grid.toRender(point, eye), grid.position, direction, 1024);
      const a = grid.toRender(beam, at).applyMatrix4(matrix).clone();
      const b = grid.toRender(floor, at).applyMatrix4(matrix);
      expect(a.x).toBeCloseTo(b.x, 9);
      expect(a.y).toBeCloseTo(b.y, 9);
      expect(a.z).toBeLessThan(b.z);
      const logical = fit.fit(point, new Vector3(), direction, 1024);
      expect(beam.clone().applyMatrix4(logical).distanceTo(a)).toBeLessThan(1e-8);
    }
    expect(changed).toBe(true);
  });

  it('reuses snapped coverage until a gate, light, origin or cut changes', () => {
    const { pass, field, gate, eye, render, star, gl } = setup();
    pass.configure(2, () => vi.fn());
    render();
    eye.x = 0.01;
    render();
    expect(gl.render).toHaveBeenCalledTimes(1);
    gate.setMatrixAt(0, new Matrix4().makeTranslation(3, 0, 0));
    gate.instanceMatrix.needsUpdate = true;
    render();
    gate.position.y += 1;
    render();
    star.x = 0.01;
    render();
    eye.x += 10;
    render();
    expect(gl.render).toHaveBeenCalledTimes(5);
    for (const skip of ['eclipse', 'tunnel']) {
      render(skip);
      expect(field.uStarMap.value.x).toBe(0);
      expect(pass.stats.draws).toBe(0);
      render();
      expect(field.uStarMap.value.x).toBe(1 / 1024);
    }
    expect(gl.render).toHaveBeenCalledTimes(7);
    pass.dispose();
  });

  it('selects opaque blockers by solar bounds and priority, independent of the camera frustum', () => {
    const { pass, render, gate, scene, geometry, material, batches } = setup();
    for (let i = 0; i < 20; i++) {
      const mesh = new Mesh(geometry, material);
      mesh.userData.starCaster = 4;
      scene.add(mesh);
    }
    const glass = new Mesh(geometry, new MeshBasicMaterial({ transparent: true }));
    const distant = new Mesh(geometry, material);
    distant.position.x = 500;
    glass.userData.starCaster = distant.userData.starCaster = 1;
    scene.add(glass, distant, gate);
    for (const [tier, count] of [
      [1, 8],
      [2, 12],
      [3, 16],
    ] as const) {
      pass.configure(tier, () => vi.fn());
      render();
      const batch = batches.at(-1);
      expect(batch).toHaveLength(count);
      expect(batch?.[0]).toBe(gate);
      expect(gate.parent).toBe(scene);
      expect(batch).not.toContain(glass);
      expect(batch).not.toContain(distant);
    }
    for (const [draws, count] of [
      [172, 6],
      [155, 6],
      [140, 16],
    ] as const) {
      pass.setSceneDraws(draws);
      render();
      expect(pass.stats.casters).toBe(count);
    }
    pass.dispose();
  });

  it('releases the map for terrain and retains coarse shelter without double charging', () => {
    const { pass, render, field, gate } = setup();
    gate.userData.starShelter = [0, 0, 0, 20, 40, 20];
    const release = vi.fn();
    const reserve = vi.fn((bytes: number) => (bytes <= starMapBytes(512) ? release : null));
    pass.configure(2, reserve);
    render();
    expect(pass.stats.size).toBe(512);
    pass.yieldToTerrain(reserve, true);
    render();
    expect(field.uStarDepth.value).toBeNull();
    expect(field.uShelter.value.elements[15]).toBe(1);
    pass.configure(0, reserve);
    render('eclipse');
    render();
    expect(pass.stats.reason).toBe('low');
    pass.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('restores render state and disables sampling on a failed depth draw', () => {
    const { pass, render, field, scene, material, gl } = setup();
    scene.overrideMaterial = material;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const release = vi.fn();
    try {
      pass.configure(2, () => release);
      gl.render.mockImplementationOnce(() => {
        throw Error('failed draw');
      });
      render();
      expect(gl.setRenderTarget).toHaveBeenLastCalledWith(null, 0, 0);
      expect(gl.setViewport).toHaveBeenCalledOnce();
      expect(gl.setScissor).toHaveBeenCalledOnce();
      expect(gl.setScissorTest).toHaveBeenCalledWith(true);
      expect(scene.overrideMaterial).toBe(material);
      expect(field.uStarDepth.value).toBeNull();
      expect(field.uStarMap.value.x).toBe(0);
      expect(release).toHaveBeenCalledOnce();
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
      pass.dispose();
    }
  });
});
