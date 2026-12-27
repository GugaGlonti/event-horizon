import type { MeshBasicMaterial } from 'three';
import { haven } from '@/engine/stations/haven';

// Analytic sky reflection for the curved glass. Use apron-local coordinates
// so the highlights follow the roof across render-origin changes.
export const conservatoryGlass: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  const { spring, rise, radius, centre, width } = haven.vault;
  shader.vertexShader =
    'varying vec3 vPane;\nvarying vec3 vEye;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvPane=position;vEye=normalize((cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-position);',
    );
  shader.fragmentShader =
    'varying vec3 vPane;\nvarying vec3 vEye;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    if(vPane.y>${spring}.) {
      vec3 n=normalize(vec3(0.,(vPane.y-${spring}.)/${rise ** 2}.,(vPane.z+${-centre}.)/${radius ** 2}.));
      if(abs(vPane.x)>${width / 2 - 0.01})n=vec3(sign(vPane.x),0.,0.);
      vec3 eye=normalize(vEye);
      vec3 ray=reflect(-eye,n);
      float rim=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
      float stripe=sin(13.*ray.y+ray.x*2.)*.5+.5;
      float gleam=smoothstep(.86,1.,stripe)*smoothstep(.0,.5,ray.y);
      diffuseColor.rgb=mix(vec3(.05,.29,.32),vec3(.76,.94,1.),rim+.27*gleam);
      diffuseColor.a=.17+.66*rim+.3*gleam;
      // The narrow bars sit flush with the glazing between the load-bearing arches.
      float bar=abs(fract(vPane.x/6.5+.5)-.5);
      float ink=1.-smoothstep(.012,.024+min(.025,fwidth(vPane.x)*.04),bar);
      if(abs(vPane.x)<${width / 2 - 0.01})diffuseColor=mix(diffuseColor,vec4(.025,.068,.071,.86),ink);
    } else if(vPane.y>6.58 && abs(vPane.z+82.)<.1) {
      // Soft interior glow on the ground-floor glazing, clear at eye level.
      float hot=smoothstep(7.,13.8,vPane.y);
      float band=step(.97,fract(vPane.x*.48));
      diffuseColor.rgb=vec3(1.,.5,.095)*(.48+hot*1.5+band);
      diffuseColor.a=.22+.34*hot;
    }`,
    );
};
