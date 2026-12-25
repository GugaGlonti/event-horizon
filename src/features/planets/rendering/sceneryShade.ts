import { Color, PlaneGeometry, ShaderMaterial } from 'three';
import { ENVIRONMENT_ART, type EnvironmentArt } from '@/engine/planetary/environmentArt';

export const SCENERY_SHADE_LIMIT = 96;

export function createSceneryShade(style: EnvironmentArt) {
  const geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTint: { value: new Color(ENVIRONMENT_ART[style].shade).multiplyScalar(0.13) },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv;
      void main(){
        vUv = uv-.5;
        gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uTint;
      varying vec2 vUv;
      void main(){
        #include <logdepthbuf_fragment>
        float shade = 1.-smoothstep(.06,.49,length(vUv));
        gl_FragColor = vec4(uTint,shade*shade*.44);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return { geometry, material };
}
