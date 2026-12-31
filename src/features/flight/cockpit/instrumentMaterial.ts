import { type CanvasTexture, type Color, MeshStandardMaterial, type Vector4 } from 'three';
import type { FlightLighting } from '@/engine/rendering/flightLighting';
import { lightSurface } from '@/engine/rendering/surfaceLighting';

export function instrumentMaterial(
  atlas: CanvasTexture,
  field: FlightLighting,
  cabin: { lamps: Vector4; ink: Color; warning: { value: number } },
) {
  const material = new MeshStandardMaterial({
    color: 0x11212a,
    emissive: 0xffffff,
    emissiveMap: atlas,
    roughness: 0.96,
    toneMapped: false,
  });
  material.customProgramCacheKey = () => 'flight-deck-matte';
  material.onBeforeCompile = (shader) => {
    lightSurface(shader, field);
    shader.uniforms.uCabinLamp = { value: cabin.lamps };
    shader.uniforms.uCabinTint = { value: cabin.ink };
    shader.uniforms.uCabinAlert = cabin.warning;
    shader.vertexShader = `attribute vec3 lens;
      varying vec3 vLens;
      ${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvLens = lens;',
    );
    shader.fragmentShader = `
      varying vec3 vLens;
      uniform vec4 uCabinLamp, uTunnelKey;
      uniform vec3 uCabinTint;
      uniform float uCabinAlert;
      ${shader.fragmentShader}`.replace('#include <opaque_fragment>', matteFinish);
  };
  return material;
}

// Powder-coated wells, painted scales and luminous phosphor. Only the housing
// takes diffuse light. No reflected canopy, sky glint, glass normals or wear map.
const matteFinish = /* glsl */ `
  vec2 edge = (1.-abs(vLens.xy))*vec2(abs(vLens.z),1.);
  float inset = vLens.z > 0. ? 1.-length(vLens.xy) : min(edge.x,edge.y);
  float occlusion = smoothstep(.0,.085,inset);
  float day = min(1.,uStarIntensity*.47)*starMask.x*(1.-uTunnelKey.w);
  vec3 diffuse = max(vec3(0.),outgoingLight-totalEmissiveRadiance);
  vec3 lamps = vec3(1.,.04,.012)*(.018*uCabinLamp.x+.015*uCabinAlert)
             + vec3(.61,.8,1.)*.012*uCabinLamp.y;
  vec3 pigment = totalEmissiveRadiance;
  float brightness = max(pigment.r,max(pigment.g,pigment.b));
  float lit = smoothstep(.15,.55,brightness);
  float illumination = mix(.38+.45*day,.95,lit);
  outgoingLight = (.54+.46*occlusion)*(pigment*illumination
                + (1.-lit)*(.24*diffuse+lamps+uCabinTint*.002));
  #include <opaque_fragment>
`;
