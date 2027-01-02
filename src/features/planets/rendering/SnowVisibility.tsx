import { useFrame } from '@react-three/fiber';
import { useContext, useMemo, useRef } from 'react';
import { Matrix3, type ShaderMaterial, Vector2, Vector3 } from 'three';
import { isSnow } from '@/engine/planetary/environment';
import { FlightLightingContext } from '@/engine/rendering/flightLighting';
import { lodDither, smoothLod } from '@/engine/rendering/renderLod';
import type { FlightSession } from '@/features/flight/FlightSession';
import { CloudNoise, cloudNoise } from './cloudNoise';
import { SurfaceInspectionContext } from './surfaceInspection';

// Terrain, custom sky shaders and station meshes don't share a fog material. Sample
// the same logarithmic depth buffer in one transparent draw, without a colour/depth copy.
// Six strata approximate exp(-4 * (distance / visibility)^2), leaving 2% contrast at range.
const layers = 6;
const triangles = new Float32Array(layers * 9);
for (let i = 0; i < layers; i++) {
  const end = (layers - i) / layers;
  triangles.set([-1, -1, end, 3, -1, end, -1, 3, end], i * 9);
}

export function SnowVisibility({ session, drift }: { session: FlightSession; drift: Vector2 }) {
  const material = useRef<ShaderMaterial>(null);
  const field = useContext(FlightLightingContext);
  const inspection = useContext(SurfaceInspectionContext);
  const noise = useContext(CloudNoise);
  const uniforms = useMemo(
    () => ({
      uRange: { value: 0 },
      uEnclosure: { value: new Matrix3() },
      uEye: { value: new Vector3() },
      uHalf: { value: new Vector3() },
      uOpacity: { value: 0 },
      uOffset: { value: 0 },
      uDay: { value: 0 },
      uDrift: { value: new Vector2() },
      uCloudNoise: { value: noise },
    }),
    [noise],
  );

  useFrame(({ camera }) => {
    const shader = material.current;
    if (!shader) return;
    const readout = session.planetaryReadout;
    const sky = inspection?.sky ?? session.viewerSky;
    const weather = sky.weather;
    const density = inspection?.density ?? readout.density;
    shader.visible = false;
    if (!noise || !weather || !isSnow(weather.kind) || !density) return;
    const strength =
      (1 - smoothLod(850, 3200, weather.visibility)) *
      (1 - (field?.fixtures.shelter ?? 0)) *
      (1 - session.exploration.jump.coverage);
    if (strength < 0.001) return;
    shader.visible = true;
    const u = shader.uniforms as typeof uniforms;
    const shelter = field?.snowShelter;
    if (shelter) {
      u.uEnclosure.value.setFromMatrix4(shelter.inverse);
      u.uEye.value.copy(shelter.offset);
      u.uHalf.value.copy(shelter.half);
    } else u.uHalf.value.setScalar(0);
    u.uRange.value = weather.visibility;
    u.uOpacity.value = strength;
    // The chase camera sits behind the pilot. Keep the range measured from the ship.
    u.uOffset.value = inspection
      ? 0
      : Math.max(0, camera.position.distanceTo(session.renderViewer) - 3);
    u.uDay.value = smoothLod(-14, 18, sky.solarElevation ?? 0);
    u.uDrift.value.copy(drift);
  });

  return (
    <mesh frustumCulled={false} renderOrder={2.5}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[triangles, 3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`#include <common>
          #include <logdepthbuf_pars_vertex>
          uniform float uOffset, uRange, uOpacity;
          uniform mat3 uEnclosure;
          varying vec3 vRay, vStationRay;
          varying float vAlpha;
          void main(){
            float end = position.z, start = end - 1. / ${layers}.;
            vAlpha = 1. - exp(-4. * uOpacity * (end * end - start * start));
            vRay = vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
            vStationRay = uEnclosure * (vRay * mat3(viewMatrix));
            vRay = vRay * mat3(modelViewMatrix);
            float depth = uOffset + uRange * end;
            gl_Position = vec4(position.xy * depth, 0., depth);
            #include <logdepthbuf_vertex>
          }`}
        fragmentShader={`#include <logdepthbuf_pars_fragment>
          ${lodDither}
          ${cloudNoise}
          uniform vec2 uDrift;
          uniform float uDay, uRange;
          uniform vec3 uEye, uHalf;
          varying vec3 vRay, vStationRay;
          varying float vAlpha;
          void main(){
            #include <logdepthbuf_fragment>
            #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
              // Stable sub-layer sampling avoids hard stripes across the ground.
              float d = (vFragDepth - 1. - lodNoise() * uRange / ${layers}.) / length(vRay);
              if (uHalf.x > 0.) {
                vec3 exitDepth = (uHalf - sign(vStationRay) * uEye) / max(abs(vStationRay), vec3(.00001));
                d += min(exitDepth.x, min(exitDepth.y, exitDepth.z));
              }
              gl_FragDepth = log2(1. + d) * logDepthBufFC * .5;
            #endif
            vec3 ray = normalize(vRay);
            vec3 tint = mix(vec3(.012,.026,.057),vec3(.42,.55,.72),uDay);
            // Advect wisps along the same east/south axes as the snow. The 100 m
            // drift wrap spans exactly one period of the shared cloud lattice.
            vec3 p = ray * vec3(4.,8.,4.);
            p.xz -= uDrift * .64;
            float wisp = cloudNoiseAt(p) + .4 * cloudNoiseAt(2.*p);
            float light = .76 + .31*smoothstep(-.5,.4,ray.y) + .38*(wisp-.7);
            gl_FragColor = vec4(tint * light,vAlpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`}
      />
    </mesh>
  );
}
