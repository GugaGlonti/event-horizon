import type { MeshStandardMaterial } from 'three';
import { havenChannels } from '@/engine/planetary/urbanWater';

import type { GridLighting } from './CityLights';
// Districts share the existing instanced pavement and road batches. Distances
// are in metres, so the road markings hold their scale across settlements.
export function finishCityGround(
  road: boolean,
  grid: GridLighting,
  havenPad?: number,
): MeshStandardMaterial['onBeforeCompile'] {
  return (shader) => {
    if (havenPad !== undefined) {
      shader.vertexShader =
        'varying vec2 vBasin;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        vBasin=${road ? '(instanceMatrix*vec4(position,1.)).xz' : 'position.xz'}-vec2(0.,${havenPad.toFixed(5)});
        #include <project_vertex>`,
        );
      const canals = havenChannels
        .map(
          ([l, r, t, b]) =>
            `if(vBasin.x>=${l.toFixed(2)}&&vBasin.x<${r.toFixed(2)}&&vBasin.y>=${t.toFixed(2)}&&vBasin.y<${b.toFixed(2)}) discard;`,
        )
        .join('\n');
      shader.fragmentShader =
        'varying vec2 vBasin;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>\n${canals}`,
        );
    }
    shader.uniforms.uNight = grid.night;
    shader.uniforms.uSupply = grid.supply;
    shader.uniforms.uClock = grid.time;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      ${road ? '' : 'attribute vec2 lotSpan;'}
      varying vec2 vLot,vExtent;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      ${
        road
          ? `
      vExtent=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));
      vLot=position.xz*vExtent;`
          : `
      vExtent=lotSpan;
      vLot=uv;
`
      }`,
      );
    if (!road)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal=vec3(0.,1.,0.);',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec2 vLot,vExtent;
      uniform float uNight,uSupply,uClock;
      float paintLine(float d, float width, float footprint){
        return 1.-smoothstep(width-footprint,width+footprint,abs(d));
      }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 p=abs(vLot),edge=.5*vExtent-p;
      float px=clamp(.5*length(fwidth(vLot)),.03,45.);
      float stripe=0.,lights=0.,runway=0.;
      ${
        road
          ? `
      vec2 lane=p.yx;
      float curb=min(edge.x,edge.y);
      float dash=1.-smoothstep(3.,4.,abs(mod(lane.y,12.)-6.));
      stripe=paintLine(lane.x, .45,px)*dash+paintLine(curb-1.,.36,px);
      lights=paintLine(curb-1.,.8,px)*mix(.4,dash,.6);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.64,.34),min(1.,stripe));
      `
          : `
      float edgeDist=min(edge.x,edge.y);
      float axis=min(p.x,p.y);
      float park=smoothstep(8.-px,11.+px,edgeDist)*(1.-smoothstep(24.-px,30.+px,edgeDist));
      float court=paintLine(axis,6.,px);
      vec2 cell=abs(fract(vLot/26.+.5)-.5)*26.;
      float joints=paintLine(min(cell.x,cell.y),.46,px);
      float bed=park*(1.-paintLine(axis,12.,px));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.163,.08),bed*.88);
      diffuseColor.rgb*=1.-.56*court-.32*joints;
      stripe=paintLine(edgeDist-4.,1.,px)+paintLine(axis-7.,.7,px);
      lights=stripe*(.42+.58*step(8.,max(cell.x,cell.y)));
      diffuseColor.rgb+=vec3(.35,.34,.25)*stripe;
      // Surface approaches use the surveyed pad separation in metres.
      if(vExtent.x<0.){
        float x=p.x;
        bool paired=vExtent.y<0.;
        float guide=abs(x-(paired?50.:100.));
        float range=p.y;
        float lane=paintLine(guide-36.,1.4,px);
        float side=paintLine(x+vExtent.x*.5+26.,7.,px);
        float bars=step(9.,mod(range+x,18.))*(1.-smoothstep(4.,14.,px));
        float arrow=paintLine(mod(range,85.)-guide*.7-20.,3.,px)*(1.-smoothstep(20.,26.,guide));
        float lead=paintLine(guide,1.1,px)+(paired?0.:paintLine(x-21.,1.,px));
        float mark=clamp(side*bars+arrow+lead,0.,1.);
        diffuseColor.rgb=mix(vec3(.067,.098,.132)*(1.-.33*joints),vec3(.95,.56,.11),mark);
        diffuseColor.rgb+=vec3(.09,.69,.74)*lane;
        lights=0.;
        runway=lead*.7+lane+arrow*(.35+.65*max(0.,cos(range*.045+uClock*4.)));
      }
      `
      }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      float dark=uNight*uSupply;
      totalEmissiveRadiance+=diffuseColor.rgb*(.14-.125*uNight)+vec3(1.,.47,.128)*lights*(.08*uSupply+dark*1.1)
        +vec3(.07,.55,1.)*runway*(.2+uNight);`,
      );
  };
}

// Project the building footprint onto the graded city plane. One inexpensive
// instanced pass, independent of the number of active high-detail districts.
export const cityShadowVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uLocalSun;
varying vec2 vOffset,vRay,vHalf;
void main(){
  vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vec2 shift=-uLocalSun.xz*min(550.,size.y/max(.4,uLocalSun.y));
  vHalf=size.xz*.51;
  vec2 axis=normalize(instanceMatrix[0].xz);
  mat2 yaw=mat2(axis,vec2(-axis.y,axis.x));
  vRay=shift*yaw;
  vOffset=vRay*.5+vec2(position.x,-position.y)*(2.*vHalf+abs(vRay)+24.);
  vec2 spot=instanceMatrix[3].xz+yaw*vOffset;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(spot.x,.39,spot.y,1.);
  #include <logdepthbuf_vertex>
}`;
export const cityShadowFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
uniform vec3 uLocalSun;
uniform float uFade;
varying vec2 vOffset,vRay,vHalf;
void main(){
  #include <logdepthbuf_fragment>
  vec2 delta=abs(vOffset-vRay*.5);
  vec2 axial=delta-vHalf-abs(vRay)*.5;
  vec2 tangent=vec2(-vRay.y,vRay.x)/max(.01,length(vRay));
  float slant=abs(dot(tangent,vOffset))-dot(abs(tangent),vHalf);
  float outside=max(max(axial.x,axial.y),slant);
  float shade=1.-smoothstep(-3.,9.,outside);
  float contact=1.-smoothstep(-4.,11.,max(abs(vOffset.x)-vHalf.x,abs(vOffset.y)-vHalf.y));
  gl_FragColor=vec4(.013,.029,.053,uFade*max(.48*contact,shade*.46*smoothstep(.03,.34,uLocalSun.y)));
  #include <colorspace_fragment>
}`;
