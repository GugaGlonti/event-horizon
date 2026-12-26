import { type RefObject, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { BufferGeometry, Float32BufferAttribute, type Mesh, type ShaderMaterial } from 'three';
import type { BankWalk, WalkingPatch } from '@/engine/characters/fieldWalk';
import { Vector3 } from '@/engine/math/linear';
import { describeSurface } from '@/engine/planetary/surfaceDescription';
import { terrainNormal } from '@/engine/planetary/terrain';
import { PLANET_SURFACE_ORDER } from '@/engine/rendering/planetDepth';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { reserveVisualBytes } from './visualBudget';

// Use the normal terrain shader on the fixed metre grid. The outer row dips
// beneath the streamed patches to hide the seam beyond the current support area.
function geometryFor(body: CelestialDefinition, field: WalkingPatch) {
  const vertices: number[] = [],
    normals: number[] = [],
    directions: number[] = [],
    cover: number[] = [],
    climate: number[] = [],
    wetness: number[] = [],
    heights: number[] = [],
    indices: number[] = [];
  const { width: w, elevations, frame } = field;
  const point = new Vector3(),
    normal = new Vector3();
  for (let i = 0; i < elevations.length; i++) {
    const x = (i % w) + field.left,
      z = Math.floor(i / w) + field.back;
    const edge = i % w === 0 || i % w === w - 1 || i < w || i + w >= elevations.length;
    point.set(x, (elevations[i] ?? 0) - (edge ? 0.8 : 0), z).applyQuaternion(frame.rotation);
    vertices.push(point.x, point.y, point.z);
    const h = point.add(frame.center).length() - body.radius;
    point.normalize();
    terrainNormal(body, point, normal);
    const s = describeSurface(body, point, h, 1 - normal.dot(point));
    heights.push(h);
    directions.push(point.x, point.y, point.z);
    normals.push(normal.x, normal.y, normal.z);
    climate.push(s.forest, s.lava, s.pigment, s.cultivation);
    wetness.push(s.wetness);
    cover.push(...s.cover);
    if (i % w < w - 1 && i + w < elevations.length)
      indices.push(i, i + w, i + 1, i + 1, i + w, i + w + 1);
  }
  const geo = new BufferGeometry();
  const position = new Float32BufferAttribute(vertices, 3);
  geo.setAttribute('position', position);
  geo.setAttribute('aCoarse', position);
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geo.setAttribute('aDirection', new Float32BufferAttribute(directions, 3));
  geo.setAttribute('aElevation', new Float32BufferAttribute(heights, 1));
  geo.setAttribute('aCover', new Float32BufferAttribute(cover, 4));
  geo.setAttribute('aClimate', new Float32BufferAttribute(climate, 4));
  geo.setAttribute('aWetness', new Float32BufferAttribute(wetness, 1));
  geo.setAttribute('aEdgeLock', new Float32BufferAttribute(new Float32Array(elevations.length), 1));
  geo.setIndex(indices);
  return geo;
}

export function BankSurface({
  field,
  body,
  material,
  weight,
}: {
  field: BankWalk;
  body: CelestialDefinition;
  material: ShaderMaterial;
  weight: RefObject<number>;
}) {
  const mesh = useRef<Mesh>(null);
  const patch = useSyncExternalStore(field.subscribe, field.current);
  const geo = useMemo(() => geometryFor(body, patch), [body, patch]);
  useLayoutEffect(() => {
    const bytes = Array.from(new Set(Object.values(geo.attributes))).reduce(
      (sum, att) => sum + att.array.byteLength,
      geo.index?.array.byteLength ?? 0,
    );
    const release = reserveVisualBytes(bytes);
    if (mesh.current) mesh.current.visible = !!release;
    // Publish the inlay and its terrain cut in the same commit, even if React
    // defers rendering the replacement while the pilot walks across the overlap.
    const { frame, left, width, back } = patch;
    const uniforms = material.uniforms;
    uniforms.uBankCenter?.value.copy(frame.center);
    uniforms.uBankX?.value.set(1, 0, 0).applyQuaternion(frame.rotation);
    uniforms.uBankZ?.value.set(0, 0, 1).applyQuaternion(frame.rotation);
    uniforms.uBankBounds?.value.set(left, left + width - 1, back, -back);
    const enabled = material.uniforms.uBank;
    if (enabled) enabled.value = Number(!!release);
    return () => {
      if (enabled) enabled.value = 0;
      release?.();
      geo.dispose();
    };
  }, [geo, material, patch]);
  return (
    <mesh
      ref={mesh}
      position={patch.frame.center.toArray()}
      renderOrder={PLANET_SURFACE_ORDER}
      geometry={geo}
      material={material}
      dispose={null}
      onBeforeRender={() => {
        if (material.uniforms.uPatchDepth) material.uniforms.uPatchDepth.value = 16;
        if (material.uniforms.uTerrainWeight)
          material.uniforms.uTerrainWeight.value = weight.current;
        if (material.uniforms.uInlay) material.uniforms.uInlay.value = 1;
        material.uniformsNeedUpdate = true;
      }}
    />
  );
}
