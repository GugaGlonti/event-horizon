import type { MeshStandardMaterial } from 'three';
import { lightSurface } from '@/engine/rendering/surfaceLighting';

import type { GridLighting } from './CityLights';
import { clipHaven } from './havenWater';
// Districts share the existing instanced pavement and road batches. Distances
// are in metres, so the road markings hold their scale across settlements.
export function finishCityGround(
  road: boolean,
  grid: GridLighting,
  havenPad?: number,
  surveyed = false,
): MeshStandardMaterial['onBeforeCompile'] {
  return (shader) => {
    lightSurface(shader, grid.incident);
    if (havenPad !== undefined) clipHaven(shader, road, havenPad, surveyed);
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
      vExtent=lotSpan.x>0.?abs(lotSpan):lotSpan;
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
        road && surveyed
          ? `
      // Kerbs and drains are geometry. Keep the centre line and narrow
      // reflective studs clear of intersections and taper out at distance.
      float run=smoothstep(0.,min(vExtent.x*.18,vExtent.y*.68),edge.x);
      float dash=1.-smoothstep(1.35-px,1.35+px,abs(mod(vLot.x+3.,6.)-3.));
      float shoulder=paintLine(edge.y-.914,.054,px);
      float centre=paintLine(abs(p.y-.103),.043,px)*dash;
      float fine=1.-smoothstep(.07,.55,px);
      float gutter=paintLine(edge.y-.504,.184,px);
      diffuseColor.rgb*=1.-run*.26*gutter;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.64,.48),shoulder*run*fine);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.47,.12),centre*run*fine);
      lights=shoulder*run*dash*fine;
      `
          : road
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
      float joints;
      ${
        surveyed
          ? `
      // Expansion joints and a brass edging strip, both in physical metres.
      vec2 seams=abs(fract(vLot/3.2+.5)-.5)*3.2;
      joints=paintLine(min(seams.x,seams.y),.021,px)*(1.-smoothstep(.034,.32,px));
      float edgeBand=paintLine(edgeDist-.314,.035,px)*(1.-smoothstep(.045,.41,px));
      vec2 panel=fract(vLot/12.8+.5);
      vec2 bay=abs(panel-.5)*12.8;
      float joint=paintLine(min(bay.x,bay.y),.086,px)*(1.-smoothstep(.15,1.98,px));
      float coat=fract(dot(floor(vLot/12.8+.5),vec2(.352,.635)));
      float border=1.-smoothstep(.95-px,1.2+px,edgeDist);
      diffuseColor.rgb*=(.912+.146*coat)*(1.-.33*joints-.19*joint-.32*border);
      float brass=paintLine(edgeDist-1.42,.155,px)*(1.-smoothstep(.15,1.7,px));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.44,.185),brass*.75);
      lights=brass*step(.82,max(panel.x,panel.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.33,.15),edgeBand*.77);
      `
          : `
      float axis=min(p.x,p.y);
      float park=smoothstep(8.-px,11.+px,edgeDist)*(1.-smoothstep(24.-px,30.+px,edgeDist));
      float court=paintLine(axis,6.,px);
      vec2 cell=abs(fract(vLot/26.+.5)-.5)*26.;
      joints=paintLine(min(cell.x,cell.y),.46,px);
      float bed=park*(1.-paintLine(axis,12.,px));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.163,.08),bed*.88);
      diffuseColor.rgb*=1.-.56*court-.32*joints;
      stripe=paintLine(edgeDist-4.,1.,px)+paintLine(axis-7.,.7,px);
      lights=stripe*(.42+.58*step(8.,max(cell.x,cell.y)));
      diffuseColor.rgb+=vec3(.35,.34,.25)*stripe;
      `
      }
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
      surfaceSpill+=vec3(1.,.47,.128)*lights*(.08*uSupply+dark*1.1)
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
uniform float uSurveyed;
uniform mat4 uStarProjection;
varying vec3 vShadowClip;
varying vec2 vOffset,vRay,vHalf;
void main(){
  vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vec2 shift=-uLocalSun.xz*min(550.,size.y/max(.4,uLocalSun.y));
  // Long projections are only valid on the legacy flat settlements.
  // Limit contact shade to the immediate plinth on stepped lots.
  shift*=1.-uSurveyed;
  vHalf=size.xz*mix(.51,.42,uSurveyed);
  vec2 axis=normalize(instanceMatrix[0].xz);
  mat2 yaw=mat2(axis,vec2(-axis.y,axis.x));
  vRay=shift*yaw;
  vOffset=vRay*.5+vec2(position.x,-position.y)*(2.*vHalf+abs(vRay)+24.);
  vec2 spot=instanceMatrix[3].xz+yaw*vOffset;
  float datum=mix(.39,instanceMatrix[3].y-size.y*.5+.034,uSurveyed);
  vShadowClip=(uStarProjection*modelMatrix*vec4(spot.x,datum,spot.y,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(spot.x,datum,spot.y,1.);
  #include <logdepthbuf_vertex>
}`;
export const cityShadowFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
uniform vec3 uLocalSun;
uniform float uFade;
uniform vec4 uStarMap;
varying vec3 vShadowClip;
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
  float fallback=uStarMap.x==0.?1.:smoothstep(.76,.985,max(max(abs(vShadowClip.x),abs(vShadowClip.y)),2.*abs(vShadowClip.z)));
  gl_FragColor=vec4(.013,.029,.053,uFade*max(mix(.12,.48,fallback)*contact,shade*fallback*.46*smoothstep(.03,.34,uLocalSun.y)));
  #include <colorspace_fragment>
}`;
