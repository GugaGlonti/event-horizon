import { Color, type MeshStandardMaterial, ShaderChunk, Vector3, Vector4 } from 'three';
import { applyViewAir, viewAirUniforms } from '@/engine/rendering/airPath';

import { fixtureInputs } from './fixtureLighting';
import { fixtureShader } from './fixtureShader';
import { deckOcclusion, indirectShader } from './indirectShader';
import { shadowInputs, starShadowGLSL } from './starShadow';

export const lightViews = [
  'Final',
  'Direct',
  'Indirect',
  'Local',
  'Emission',
  'Visibility',
] as const;

/** One mutable sample per viewer or remote anchor. Intensity already includes disc coverage. */
export function createSurfaceLight(viewer?: SurfaceLightSource) {
  const lamps = viewer
    ? {
        uDeck: viewer.uDeck,
        uDisc: viewer.uDisc,
        uCeiling: viewer.uCeiling,
        uCoverFrame: viewer.uCoverFrame,
        uCover: viewer.uCover,
        uOpenings: viewer.uOpenings,
        uSuites: viewer.uSuites,
        uSuiteSize: viewer.uSuiteSize,
        uLampFrame: viewer.uLampFrame,
        uFieldLow: viewer.uFieldLow,
        uFieldHigh: viewer.uFieldHigh,
        uSharedLampFrame: viewer.uSharedLampFrame,
        uPointGroup: viewer.uPointGroup,
        uLampCount: viewer.uLampCount,
        uLampPosition: viewer.uLampPosition,
        uLampPower: viewer.uLampPower,
        uLampAxis: viewer.uLampAxis,
        uLampMin: viewer.uLampMin,
        uLampMax: viewer.uLampMax,
        uLampRooms: viewer.uLampRooms,
        uLampSize: viewer.uLampSize,
      }
    : fixtureInputs();
  return {
    ...lamps,
    ...viewAirUniforms(),
    ...shadowInputs(viewer),
    uStarDirection: { value: new Vector3(1, 0, 0) },
    uStarColor: { value: new Color() },
    uStarIntensity: { value: 0 },
    uStarVisibility: { value: 1 },
    uFillUp: { value: new Vector4(0, 1, 0, 0) },
    uSkyFill: { value: new Color(0) },
    uGroundFill: { value: new Color(0) },
    uReflectorTint: { value: new Color() },
    uReflector: { value: new Vector4(0, 0, 0, 0) },
    uLightView: { value: 0 },
  };
}

type SurfaceLightSource = ReturnType<typeof shadowInputs> & ReturnType<typeof fixtureInputs>;
export type SurfaceLight = ReturnType<typeof createSurfaceLight>;
type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

// Three r182 accumulates points and spots before directional lights. Keep its BRDF,
// normal maps, shadow tests and logarithmic camera depth. Only replace the incident ray.
const directional = ShaderChunk.lights_fragment_begin
  // Navigation lamps retain their slots as intensity passes through zero.
  // Three has already evaluated the range, cone and colour here. A light
  // with zero incident energy contributes neither diffuse nor specular.
  .replace(
    /((?:getPointLightInfo|getSpotLightInfo)\([\s\S]*?)(RE_Direct\( directLight,)/g,
    '$1if (directLight.visible) $2',
  )
  .replace(
    'directionalLight = directionalLights[ i ];',
    `
    directionalLight.direction = mat3(viewMatrix) * uStarDirection;
    directionalLight.color = uStarColor * (uStarIntensity * starMask.x);`,
  )
  .replace(
    'DirectionalLight directionalLight;',
    `
    localResponse = reflectedLight.directDiffuse + reflectedLight.directSpecular;
    // The standard BRDF multiplies direct irradiance by max(N.L, 0).
    // Only the visibility inspector needs shadow taps on the unlit side.
    float incidence=dot(normal,mat3(viewMatrix)*uStarDirection);
    if ((uStarIntensity > 0. && incidence > 0.) || uLightView == 5.) {
    starMask=starShadow(cameraPosition-vViewPosition*mat3(viewMatrix),incidence);
    DirectionalLight directionalLight;`,
  )
  .replace(/DirectionalLight directionalLight;[\s\S]*?#pragma unroll_loop_end/, '$&\n    }');

export function lightSurface(
  shader: Pick<Shader, 'fragmentShader' | 'vertexShader' | 'uniforms'>,
  light: SurfaceLight,
) {
  Object.assign(shader.uniforms, light);
  applyViewAir(shader, light);
  shader.fragmentShader =
    `
    ${starShadowGLSL}
    ${fixtureShader}
    vec2 starMask=vec2(1.,0.);
    uniform vec3 uStarDirection, uStarColor;
    uniform float uStarIntensity, uStarVisibility, uLightView;
    ${deckOcclusion}
    ${indirectShader}
    vec3 surfaceSpill = vec3(0.);
    vec3 localResponse = vec3(0.);
  ` +
    shader.fragmentShader
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (uDeck.x>0. && behindDeck(-vViewPosition*mat3(viewMatrix))) discard;`,
      )
      .replace('#include <lights_fragment_begin>', directional)
      // Fully opaque LODs cannot fail Three's clamped alpha threshold.
      .replace(
        '#include <alphahash_fragment>',
        `
        #if defined(USE_ALPHAHASH) && !defined(USE_MAP) && !defined(USE_ALPHAMAP) && !defined(USE_COLOR_ALPHA)
          if(opacity<1.){
            #include <alphahash_fragment>
          }
        #else
          #include <alphahash_fragment>
        #endif
      `,
      )
      .replace(
        '#include <lights_fragment_end>',
        `
      #include <lights_fragment_end>
      if(uFillUp.w>0.){
        float access=skyAccess(cameraPosition-vViewPosition*mat3(viewMatrix));
        vec3 received=environmentFill(normal*mat3(viewMatrix))*access;
        // Replace Three's constant ambient + hemisphere response on managed finishes.
        reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,
          diffuseColor.rgb*(1.-.55*metalnessFactor)*received,uFillUp.w);
        reflectedLight.indirectSpecular*=mix(1.,access,uFillUp.w);
      }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      if(uLampCount>0){
        vec3 received=fixtureLight(cameraPosition-vViewPosition*mat3(viewMatrix),normal*mat3(viewMatrix));
        surfaceSpill+=received*(diffuseColor.rgb*(1.-.55*metalnessFactor)+.019);
      }
      outgoingLight += surfaceSpill;
      ${
        import.meta.env.DEV
          ? `
        if(uLightView==1.) outgoingLight=reflectedLight.directDiffuse+reflectedLight.directSpecular-localResponse;
        if(uLightView==2.) outgoingLight=reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular;
        if(uLightView==3.) outgoingLight=localResponse+surfaceSpill;
        if(uLightView==4.) outgoingLight=totalEmissiveRadiance;
        if(uLightView==5.) outgoingLight=vec3(uStarVisibility*starMask.x);
      `
          : ''
      }
      #include <opaque_fragment>`,
      );
}
