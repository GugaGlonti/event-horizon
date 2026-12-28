import type { MeshBasicMaterial } from 'three';
import { eclipseCupola } from '@/engine/stations/eclipse';
import { windows } from './eclipsePod';

export const podFinish: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  const varyings = 'varying vec3 vPod, vNormalPod;\n';
  shader.vertexShader =
    varyings +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    vPod = position - vec3(${eclipseCupola.join(',')});
    vNormalPod = normal;
`,
    );
  shader.fragmentShader =
    varyings +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>

    vec3 p = vPod;
    vec3 n = normalize(vNormalPod)*(gl_FrontFacing ? 1. : -1.);
    float sector = atan(p.z,p.x)*(${windows}./PI2);
    float pixel = max(.01,length(fwidth(p)));
    vec3 paint = diffuseColor.rgb;
    {
      float joints = 1.;
      if (p.x>43. && paint.r>.52) {
        float seam = abs(fract((p.x+2.)/5.33+.5)-.5)*5.33;
        float lat = atan(n.y,n.z);
        joints = .37+.63*smoothstep(.02,.14+.28*pixel,seam);
        paint *= vec3(.84,.9,1.)*(.92+.08*cos(12.*lat));
      } else if (paint.r>.62 && abs(p.y)>4.8 && abs(p.y)<13.4) {
        n = normalize(p*vec3(1.,3.55,1.));
        float seam = abs(fract(sector)-.5)*length(p.xz)*PI2/${windows}.;
        float hoop = min(abs(abs(p.y)-9.52),abs(abs(p.y)-5.6))*1.6;
        float line = min(seam,hoop);
        joints = .16+.84*smoothstep(.035,.14+.33*pixel,line);
        float fastener = length(vec2(seam-.32,hoop-.5));
        joints *= .37+.63*smoothstep(.054,.125+.08*pixel,fastener);
        paint *= vec3(.74,.82,.97)*(.87+.07*cos(sector*PI2));
      }
      diffuseColor.rgb = paint*vec3(1.,.94,.91)*joints;
    }`,
    );
};
