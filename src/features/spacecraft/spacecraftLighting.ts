import { type BufferGeometry, Color, type MeshStandardMaterial, Vector3, Vector4 } from 'three';
import { type FlightLighting, shadeFlightHull } from '@/engine/rendering/flightLighting';
import { finishHull } from '@/features/assets/hullFinish';
import { type HullMarker, lampColors, lampRadius } from './navigationLights';

export interface EngineMount {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface HullLighting {
  readonly color: Color;
  readonly markers: readonly HullMarker[];
}

const markerTargets = [
  ['port', -1, 0.1, 0],
  ['starboard', 1, 0.1, 0],
  ['tail', 0, 0, 1],
  ['dorsal', 0, 1, -0.1],
  ['ventral', 0, -1, -0.1],
  ['pulse-port', -0.85, 0.2, 0.48],
  ['pulse-starboard', 0.85, 0.2, 0.48],
  ['approach-port', -0.23, -0.12, -0.94],
  ['approach-starboard', 0.23, -0.12, -0.94],
] as const;

/** Snap running lights to actual hull vertices, with a small outward bezel clearance. */
export function createHullLighting(geometry: BufferGeometry, color: string): HullLighting {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  if (!bounds || !positions || !normals || positions.count === 0) {
    throw new Error('Hull lighting needs a nonempty surface with vertex normals.');
  }
  const extent = bounds.getSize(new Vector3()).multiplyScalar(0.5);
  const center = bounds.getCenter(new Vector3());
  const point = new Vector3();
  const markers: HullMarker[] = [];
  for (const [name, x, y, z] of markerTargets) {
    const target = new Vector3(x * extent.x, y * extent.y, z * extent.z).add(center);
    let nearest = 0;
    let distance = Infinity;
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index);
      const candidate = point.distanceToSquared(target);
      if (
        candidate < distance &&
        markers.every((m) => m.position.distanceToSquared(point) > 0.06)
      ) {
        nearest = index;
        distance = candidate;
      }
    }
    const normal = new Vector3().fromBufferAttribute(normals, nearest).normalize();
    const position = new Vector3()
      .fromBufferAttribute(positions, nearest)
      .addScaledVector(normal, 0.035);
    markers.push({ name, position, normal });
  }
  return { color: new Color(color), markers };
}

/** Local light spill and a quiet rim keep ships readable without adding global scene lights. */
export function illuminateHull(
  material: MeshStandardMaterial,
  lighting: HullLighting,
  field?: FlightLighting | null,
) {
  const positions = lighting.markers.slice(0, 3).map(({ position, normal, name }) => {
    const source = position.clone().addScaledVector(normal, 0.12);
    return new Vector4(source.x, source.y, source.z, lampRadius[name] * 0.56);
  });
  const count = positions.length;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHullLamps = { value: positions };
    shader.uniforms.uRunningColors = {
      value: lighting.markers.slice(0, 3).map((m) => lampColors[m.name]),
    };
    shader.uniforms.uHullTint = { value: lighting.color };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHullPosition;
        varying vec3 vHullNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHullPosition = position;
        vHullNormal = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uHullLamps[${count}];
        uniform vec3 uHullTint, uRunningColors[${count}];
        varying vec3 vHullPosition;
        varying vec3 vHullNormal;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float hullRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.5);
        vec3 hullSpill = vec3(0.0);
        for (int lamp = 0; lamp < ${count}; lamp++) {
          vec3 toLamp = uHullLamps[lamp].xyz - vHullPosition;
          float range = max(uHullLamps[lamp].w, 0.1);
          float falloff = exp(-dot(toLamp, toLamp) / (range * range) * 2.0);
          float facing = max(0.12, dot(normalize(vHullNormal),
            toLamp / max(length(toLamp), 0.001)));
          hullSpill += uRunningColors[lamp] * falloff * facing;
        }
        ${field ? 'surfaceSpill += hullSpill * 0.65;' : 'totalEmissiveRadiance += uHullTint * hullRim * 0.13 + hullSpill * 0.65;'}`,
      );
    if (!field)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `outgoingLight+=diffuseColor.rgb * (0.28 + hullRim * 0.18);
      #include <opaque_fragment>`,
      );
    finishHull(shader, false);
    if (field) shadeFlightHull(shader, field);
  };
  material.customProgramCacheKey = () => `spacecraft-lighting-v2-${count}-${Boolean(field)}`;
  material.needsUpdate = true;
}
