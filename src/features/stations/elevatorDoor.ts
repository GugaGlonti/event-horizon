import type { Material, Vector4 } from 'three';

type Finish = Material['onBeforeCompile'];

// A rigid leaf disappears into its pocket at the lintel or jamb. Clip in
// door-local metres so room turns, world rebasing and reflections agree.
// Instanced Solara leaves share a draw, each with its own shaft centre.
export function doorPocket(plane: Vector4, finish?: Finish): Finish {
  return function (this: Material, shader, renderer) {
    finish?.call(this, shader, renderer);
    shader.uniforms.pocket = { value: plane };
    shader.vertexShader =
      `
      uniform vec4 pocket;
      varying float pocketDepth;
      #ifdef USE_INSTANCING
        attribute float shaftZ;
      #endif
    ` +
      shader.vertexShader.replace(
        '#include <logdepthbuf_vertex>',
        `#include <logdepthbuf_vertex>
      #ifdef USE_INSTANCING
        pocketDepth=abs(position.z+instanceMatrix[3].z-shaftZ)-pocket.w;
      #else
        pocketDepth=dot(position, pocket.xyz)-pocket.w;
      #endif`,
      );
    shader.fragmentShader =
      'varying float pocketDepth;\n' +
      shader.fragmentShader.replace(
        '#include <logdepthbuf_fragment>',
        '#include <logdepthbuf_fragment>\n if (pocketDepth>0.) discard;',
      );
  };
}
