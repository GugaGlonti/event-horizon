import type { MeshStandardMaterial } from 'three';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

// The GLB exporter quantizes each material mesh separately. Recover metre
// spacing from its scale and keep the detailing attached to the local part.
export function finishHull(shader: Shader, preview: boolean) {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPlate, vPlateAxis;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vPlate=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
      vPlateAxis=normal;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPlate, vPlateAxis;`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 axis=abs(vPlateAxis);
      vec2 uvPlate=axis.z>max(axis.x,axis.y)?vPlate.xy:(axis.x>axis.y?vPlate.zy:vPlate.xz);
      vec2 pitch=vec2(.52,.38);
      vec2 plate=abs(fract(uvPlate/pitch)-.5)*pitch;
      vec2 inset=pitch*.5-plate;
      float aa=max(.001,length(fwidth(uvPlate))*.45);
      float nearPlate=1.-smoothstep(.012,.046,aa);
      float joint=1.-smoothstep(.008-aa,.008+aa,min(inset.x,inset.y));
      float screw=1.-smoothstep(.014-aa,.014+aa,length(inset-.041));
      vec2 part=floor(abs(uvPlate)/pitch);
      float access=step(.73,fract(dot(part,vec2(.61,.39))+.77));
      float vent=access*(1.-smoothstep(.094-aa,.094+aa,plate.x))
        *(1.-smoothstep(.070-aa,.070+aa,plate.y));
      float fin=smoothstep(.011-aa,.011+aa,abs(fract(uvPlate.y/.045)-.5)*.045);
      diffuseColor.rgb*=1.-nearPlate*max(max(joint*.56,screw*.75),vent*(.47+.4*fin));
      diffuseColor.rgb+=nearPlate*vec3(.09,.11,.13)*(1.-smoothstep(.002,.016,abs(inset.y-.021)));
    `,
    );
  if (preview)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 reflection=reflect(-normalize(vViewPosition),normal);
      float skylight=smoothstep(-.26,.66,reflection.y);
      outgoingLight+=mix(vec3(.016,.023,.042),vec3(.19,.28,.37),skylight)
        *(.16+.48*metalnessFactor+.25*diffuseColor.rgb);
      #include <opaque_fragment>`,
    );
}
