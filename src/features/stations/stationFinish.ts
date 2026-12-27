import { MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const orbitalStructureSource = 'StationScene/Orbital structure';

export function stationBoxGeometry(surface: boolean) {
  return new RoundedBoxGeometry(1, 1, 1, 1, surface ? 0.018 : 0.074);
}

// Project in panel metres so the concourse, towers and deck share one instanced
// material. Keep a little planet fill on the side facing away from the star.
export function stationFinish() {
  const material = new MeshStandardMaterial({
    metalness: 0.42,
    roughness: 0.56,
    alphaHash: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBayPoint, vBayNormal, vBaySize;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBaySize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vBayPoint=position*vBaySize;
        vBayNormal=normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBayPoint, vBayNormal, vBaySize;
        float bayBand(float value,float halfWidth,float aa){
          return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(value));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 n=abs(vBayNormal);
        bool deck=n.y>max(n.x,n.z);
        vec2 face=deck?vBayPoint.xz:(n.z>n.x?vBayPoint.xy:vBayPoint.zy);
        vec2 span=deck?vBaySize.xz:(n.z>n.x?vBaySize.xy:vBaySize.zy);
        vec2 uv=face+.5*span;
        vec2 edge=span*.5-abs(face);
        float border=min(edge.x,edge.y);
        float px=max(.04,max(fwidth(face.x),fwidth(face.y))*.57);
        vec2 scale=span/max(vec2(1.),round(span/vec2(23.,14.)));
        vec2 cell=abs(fract(uv/scale+.5)-.5)*scale;
        float hash=fract(sin(dot(floor(uv/scale),vec2(31.1,17.4)))*1459.3);
        float closeUp=1.-smoothstep(.75,3.8,px);
        float seams=bayBand(min(cell.x,cell.y),.24,px)*closeUp;
        float frame=bayBand(border-1.6,1.3,px);
        float collar=bayBand(edge.y-5.8,1.45,px)*smoothstep(19.,34.,span.y);
        float rib=bayBand(cell.x-.9,.53,px)*closeUp;
        vec3 hull=diffuseColor.rgb*mix(.83,1.18,hash);
        hull=mix(hull,vec3(.039,.070,.103),.78*frame);
        hull=mix(hull,vec3(.88,.365,.058),collar*.86);
        hull*=1.-.56*seams;
        hull+=rib*vec3(.07,.08,.09);
        float service=step(.62,hash)*step(7.,border);
        float row=deck?0.:bayBand(fract(uv.y/scale.y)*scale.y-4.1,1.02,px)*service;
        float vent=bayBand(cell.x-6.,3.8,px)*bayBand(cell.y-4.,1.9,px)*step(hash,.27);
        float louver=bayBand(fract(uv.y)-.5,.18,min(.49,px));
        hull*=1.-vent*(.38+.44*louver)*closeUp;
        hull=mix(hull,vec3(.012,.036,.058),row*.94);
        float window=bayBand(abs(fract(uv.x/5.)-.5)*5.,1.4,px);
        float lit=row*mix(.36,window,closeUp);
        diffuseColor.rgb=hull;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 fill=vec3(.39,.54,.73)*(.54+.24*vBayNormal.y+.14*vBayNormal.x);
        totalEmissiveRadiance+=diffuseColor.rgb*fill;
        totalEmissiveRadiance+=mix(vec3(.32,1.14,1.63),vec3(1.48,.76,.26),step(.89,hash))*lit;
        totalEmissiveRadiance+=vec3(.09,.44,.68)*bayBand(edge.x-3.,.57,px)*step(30.,span.x)*step(8.,edge.y);`,
      );
  };
  return material;
}
