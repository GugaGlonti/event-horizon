import type { MeshStandardMaterial } from 'three';

// One bit per existing placement. Both the underlay and streamed upgrade
// look up the same stable IDs despite using different instance indices.
export function instanceSelection(ids: string[]) {
  if (ids.length > 2048) throw Error('Inspection batch exceeds 2048 placements');
  const bits = { value: new Int32Array(64) },
    enabled = { value: 0 };
  const compile = (shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) => {
    shader.uniforms.uInspectionBits = bits;
    shader.uniforms.uInspectionMask = enabled;
    shader.vertexShader =
      'uniform int uInspectionBits[64]; uniform int uInspectionMask;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
 if(uInspectionMask==1 && (uInspectionBits[gl_InstanceID>>5] & (1<<(gl_InstanceID & 31)))==0) gl_Position=vec4(2.,2.,2.,1.);`,
      );
  };
  return { ids, bits, enabled, compile };
}
export type InstanceSelection = ReturnType<typeof instanceSelection>;
