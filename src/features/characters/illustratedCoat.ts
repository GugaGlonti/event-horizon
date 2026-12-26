import { BackSide, MeshBasicMaterial } from 'three';
import type { AssetSurfaceEffect } from '@/features/assets/ProductionAsset';

// The portraits use large warm colour shapes and a thin, dark contour. Retain the
// stage lights and shadow maps, but compress the lighting into broad painted values.
export const illustratedCoat: AssetSurfaceEffect = {
  key: 'illustrated-coat',
  apply(shader) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `
      vec3 lightOnCoat = totalDiffuse / max(diffuseColor.rgb, vec3(0.001));
      float exposure = dot(lightOnCoat, vec3(0.299, 0.587, 0.114));
      float band = smoothstep(0.48, 0.57, exposure);
      float sun = smoothstep(0.9, 1.04, exposure);
      vec3 tone = mix(vec3(0.53, 0.42, 0.43), vec3(0.95, 0.87, 0.81), band);
      tone = mix(tone, vec3(1.18, 1.03, 0.93), sun);
      vec3 tint = clamp(lightOnCoat / max(exposure, 0.12), 0.4, 1.7);
      vec3 pigment = diffuseColor.rgb * tone * mix(vec3(1.0), tint, 0.31);
      float facing = abs(dot(normal, normalize(vViewPosition)));
      float contour = clamp(fwidth(facing) * 1.42, 0.026, 0.26);
      float paper = smoothstep(contour * 0.62, contour * 1.65, facing);
      gl_FragColor.rgb = mix(vec3(0.012, 0.006, 0.008), pigment + 0.065 * totalSpecular, paper);
      `,
    );
  },
};

// The ink pass uses the same skinned vertices as the colour pass. Move only
// the back faces in screen space, leaving depth and the shadow silhouette alone.
export function createInkOutline() {
  const ink = new MeshBasicMaterial({
    color: '#23151c',
    side: BackSide,
    toneMapped: false,
  });
  ink.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      // Three flips the normals for back faces.
      vec2 pen = -normalize(transformedNormal).xy;
      vec2 lens = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
      gl_Position.xy += pen * lens * gl_Position.w * 0.0027;`,
    );
  };
  return ink;
}
