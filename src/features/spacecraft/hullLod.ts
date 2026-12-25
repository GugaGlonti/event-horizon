import { BufferAttribute, type BufferGeometry, type MeshStandardMaterial, Vector3 } from 'three';
import { lodDither } from '@/engine/rendering/renderLod';

/** A bounded index simplification using the asset's own vertices, UVs and normals. */
export function simplifyHull(source: BufferGeometry, divisions: number) {
  const index = source.getIndex();
  const position = source.getAttribute('position');
  if (!index || !position) return null;
  source.computeBoundingBox();
  const bound = source.boundingBox;
  if (!bound) return null;
  const normal = source.getAttribute('normal');
  const uv = source.getAttribute('uv');
  const cell = Math.max(0.001, bound.getSize(new Vector3()).length() / divisions);
  const representative = new Map<string, number>();
  const remap = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    // Limit vertex sharing to similar shading directions and atlas neighborhoods.
    const sector = normal
      ? (normal.getX(i) > 0 ? 1 : 0) + (normal.getY(i) > 0 ? 2 : 0) + (normal.getZ(i) > 0 ? 4 : 0)
      : 0;
    const key = [
      Math.round((position.getX(i) - bound.min.x) / cell),
      Math.round((position.getY(i) - bound.min.y) / cell),
      Math.round((position.getZ(i) - bound.min.z) / cell),
      sector,
      uv ? Math.floor(uv.getX(i) * 8) : 0,
      uv ? Math.floor(uv.getY(i) * 8) : 0,
    ].join('/');
    const existing = representative.get(key);
    if (existing === undefined) representative.set(key, i);
    remap[i] = existing ?? i;
  }
  const triangles = new Set<string>();
  const compact: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = remap[index.getX(i)] ?? 0;
    const b = remap[index.getX(i + 1)] ?? 0;
    const c = remap[index.getX(i + 2)] ?? 0;
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join('/');
    if (triangles.has(key)) continue;
    triangles.add(key);
    compact.push(a, b, c);
  }
  if (!compact.length || compact.length >= index.count) return null;
  // Attribute buffers belong to this tier. Disposing it cannot detach the original hull.
  const geometry = source.clone();
  geometry.setIndex(
    new BufferAttribute(
      position.count > 65535 ? new Uint32Array(compact) : new Uint16Array(compact),
      1,
    ),
  );
  return geometry;
}

export function maskHull(
  material: MeshStandardMaterial,
  tier: number,
  radius: number,
  focal: { value: number },
) {
  const illuminate = material.onBeforeCompile;
  const illuminationKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    illuminate.call(material, shader, renderer);
    shader.uniforms.uHullFocal = focal;
    shader.uniforms.uHullRadius = { value: radius };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uHullFocal,uHullRadius; varying float vHullPixels;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      vHullPixels=uHullFocal*uHullRadius/max(.1,length(modelViewMatrix[3].xyz));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying float vHullPixels;
      ${lodDither}`,
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
      float p=lodNoise();
      float near=smoothstep(21.,52.,vHullPixels);
      float mid=smoothstep(3.,11.,vHullPixels);
      if(p>=smoothstep(.42,1.35,vHullPixels)) discard;
      ${tier === 0 ? 'if(p>=near) discard;' : tier === 1 ? 'if(p<near || p>=mid) discard;' : 'if(p<mid) discard;'}`,
      );
  };
  material.customProgramCacheKey = () => `${illuminationKey}/hull-lod-${tier}`;
}
