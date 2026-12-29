import {
  type BufferGeometry,
  DataTexture,
  LinearFilter,
  type MeshStandardMaterial,
  Vector2,
} from 'three';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { lightSurface } from '@/engine/rendering/surfaceLighting';
import type { GridLighting } from './CityLights';
import { maskSize, streetIrradiance } from './streetIrradiance';

export function streetFinish(
  plan: UrbanPlan,
  geometry: BufferGeometry[],
  grid: GridLighting,
  data = streetIrradiance(plan, geometry),
) {
  const [cx, , cz] = plan.street;
  const map = new DataTexture(data, maskSize, maskSize);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const finish: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    lightSurface(shader, grid.incident);
    shader.uniforms.uStreet = { value: map };
    shader.uniforms.uWalkOrigin = { value: new Vector2(cx, cz) };
    shader.uniforms.uNight = grid.night;
    shader.uniforms.uGrid = grid.supply;
    shader.vertexShader =
      'varying vec3 vStreet; uniform vec2 uWalkOrigin;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
     vStreet=vec3(position.xz-uWalkOrigin,position.y-.4);`,
      );
    shader.fragmentShader =
      'varying vec3 vStreet; uniform sampler2D uStreet;uniform float uNight,uGrid;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
     vec2 ground=vStreet.xy;
     vec2 tile=fract(ground*vec2(.55,.82));
     float grit=fract(52.982*fract(dot(floor(ground*45.),vec2(.06711,.005837))));
     float foot=1.-smoothstep(.01,.12,abs(vStreet.z));
     float joint=1.-smoothstep(.0,.015,min(abs(tile.x-.5),abs(tile.y-.5)));
     float fade=1.-smoothstep(24.,31.,max(abs(ground.x),abs(ground.y)));
     vec4 bounce=texture2D(uStreet,ground/64.+.5)*fade;
     float contact=1.-smoothstep(.04,1.7,vStreet.z);
     diffuseColor.rgb*=1.-.55*bounce.a*contact-.06*contact;
     diffuseColor.rgb*=1.+foot*((grit-.5)*.084-.095*joint);
     surfaceSpill+=bounce.rgb*uGrid*(.068+uNight*.22)*contact;

   `,
      );
  };
  return { finish, map };
}
