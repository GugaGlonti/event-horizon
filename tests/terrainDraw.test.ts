import { ShaderMaterial } from 'three';
import { expect, it } from 'vitest';
import { setTerrainDraw } from '@/features/planets/rendering/terrainMaterial';

it('reuses consecutive terrain bindings and refreshes morph, fade, inlay and diagnostic changes', () => {
  const uniforms = {
    uMorph: { value: 1 },
    uTerrainWeight: { value: 1 },
    uPatchDepth: { value: 0 },
    uEnvironmentDebug: { value: 0 },
    uInlay: { value: 0 },
  };
  const material = new ShaderMaterial({ uniforms });
  function draw(depth: number, morph = 1, weight = 1, inlay = 0) {
    setTerrainDraw(material, morph, weight, depth, inlay);
    const dirty = material.uniformsNeedUpdate;
    material.uniformsNeedUpdate = false;
    return dirty;
  }
  expect(draw(6)).toBe(false);
  expect(draw(7, 0.33)).toBe(true);
  expect(draw(8, 0.33)).toBe(false);
  expect(draw(8, 0.33, 0.75)).toBe(true);
  expect(draw(8, 1)).toBe(true);
  expect(draw(16, 1, 1, 1)).toBe(true);
  expect(draw(7)).toBe(true);
  expect(uniforms.uInlay.value).toBe(0);
  uniforms.uEnvironmentDebug.value = 3;
  expect(draw(7)).toBe(true);
  expect(uniforms.uPatchDepth.value).toBe(7);
  expect(draw(7)).toBe(false);
  expect(draw(8)).toBe(true);
  material.uniformsNeedUpdate = true;
  expect(draw(8)).toBe(true);
  material.dispose();
});
