import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three';
import { surfaceNoise } from '@/engine/planetary/surfaceNoise';
import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { cloudField } from './cloudMaterial';
import { stellarShadow } from './stellarLighting';
export function createTerrainDetail() {
  const size = 128,
    pixels = new Uint8Array(size * size * 4);
  const value = (x: number, y: number) => {
    const a = (x / size) * Math.PI * 2,
      b = (y / size) * Math.PI * 2;
    return surfaceNoise(Math.sin(a) * 5, Math.cos(a) * 5 + Math.sin(b) * 5, Math.cos(b) * 5, 1217);
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      pixels[i] = Math.round(value(x, y) * 255);
      pixels[i + 1] = Math.round(
        Math.max(0, Math.min(1, 0.5 + (value(x + 1, y) - value(x - 1, y)) * 2)) * 255,
      );
      pixels[i + 2] = Math.round(
        Math.max(0, Math.min(1, 0.5 + (value(x, y + 1) - value(x, y - 1)) * 2)) * 255,
      );
      pixels[i + 3] = 255;
    }
  const texture = new DataTexture(pixels, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
export const terrainVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aCoarse,aDirection;
attribute vec4 aCover;
attribute vec2 aClimate;
attribute float aElevation,aEdgeLock;
uniform float uMorph,uRadius;
varying vec3 vNormal,vPosition,vBody,vRadial;
varying vec4 vCover;
varying vec2 vClimate;
varying float vElevation;
void main(){
  vec3 p=mix(aCoarse,position,max(uMorph,aEdgeLock));
  vec4 world=modelMatrix*vec4(p,1.0);
  vPosition=world.xyz;vNormal=normalize(mat3(modelMatrix)*normal);
  vRadial=normalize(mat3(modelMatrix)*aDirection);vBody=aDirection*(uRadius+aElevation);
  vCover=aCover;vClimate=aClimate;vElevation=aElevation;
  gl_Position=projectionMatrix*viewMatrix*world;
  #include <logdepthbuf_vertex>
}`;

export const terrainFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
uniform vec3 uLight,uVegetation,uStone,uSediment,uFrozen,uStarlight;
uniform float uRadius,uType,uSeed,uClouds,uDetailQuality;
uniform vec2 uAnimation;
uniform sampler2D uDetail;
uniform samplerCube uTerrainMap;
uniform vec3 uLocalLight;
uniform float uReliefRatio,uShadowSamples,uMapStrength;
varying vec3 vNormal,vPosition,vBody,vRadial;
varying vec4 vCover;
varying vec2 vClimate;
varying float vElevation;
${atmosphereScattering}
${celestialNoise}
${cloudField}
${stellarShadow}

float triplanar(vec3 p, vec3 w, float scale) {
  return dot(w, vec3(texture2D(uDetail,p.yz*scale).r,
    texture2D(uDetail,p.zx*scale).r,texture2D(uDetail,p.xy*scale).r));
}

float terrainShadow(vec3 p) {
  if (uMapStrength <= 0. || uShadowSamples <= 0.) return 1.;
  float visibility = 1.;
  for(int i=0;i<4;i++) {
    if (i>=int(uShadowSamples)) break;
    float t=.006*pow(1.86,float(i));
    vec3 ray=p+uLocalLight*t;
    float height=textureCube(uTerrainMap,normalize(ray)).a*uReliefRatio;
    float separation=length(ray)-1.-height;
    visibility=min(visibility,smoothstep(-.00027,.00055,separation));
  }
  return mix(1.,.26+.74*visibility,uMapStrength);
}

void main(){
  #include <logdepthbuf_fragment>
  vec3 normal=normalize(vNormal),up=normalize(vRadial);
  vec3 viewDelta=vPosition-cameraPosition;
  float distance=length(viewDelta);
  float slope=1.-max(0.,dot(normal,up));
  vec4 cover=vCover/max(.001,dot(vCover,vec4(1.)));
  vec3 localUp=normalize(vBody);
  vec3 axes=pow(abs(localUp),vec3(6.));
  axes/=dot(axes,vec3(1.));
  vec3 vegetation=uVegetation*(1.-vClimate.x*.38);
  vec3 color=vegetation*cover.x+uStone*cover.y+uSediment*cover.z+uFrozen*cover.w;
  float macro=triplanar(vBody,axes,.00046);
  float strata=sin(vElevation*.092+macro*4.)*sin(vElevation*.027+macro*2.);
  float snow=cover.w;
  float sediment=cover.z;
  float eroded = smoothstep(.08,.39,slope);
  color *= 1. + (macro-.48)*.35 + (strata*.12-macro*.10)*eroded;
  vec3 axesAbs=abs(localUp);
  vec2 detailUV=axesAbs.y>axesAbs.x&&axesAbs.y>axesAbs.z?vBody.xz:axesAbs.x>axesAbs.z?vBody.yz:vBody.xy;
  float close=1.-smoothstep(110.,2100.,distance);
  float forest=vClimate.x*cover.x*(1.-smoothstep(3700.,15500.,distance));
  if(forest>.012) {
    float canopy=triplanar(vBody,axes,.034);
    color*=mix(1.,.51+smoothstep(.15,.80,canopy)*.62,forest);
  }
  if(close>.004){
    vec4 detail=texture2D(uDetail,detailUV*.079);
    float grains=uDetailQuality>.5?triplanar(vBody,axes,.28):detail.r;
    float cracks=smoothstep(.018,.085,abs(detail.r-.53));
    color*=1.+close*((detail.r-.5)*.24+(grains-.5)*.17+(cracks-1.)*snow*.12);
    // Perturb in the surface metric reconstructed from world position derivatives.
    vec3 dpdx=dFdx(vPosition),dpdy=dFdy(vPosition);
    vec3 nx=cross(dpdy,normal),ny=cross(normal,dpdx);
    float area=dot(dpdx,nx);
    float microHeight=(detail.r+.30*grains)*.18*close;
    normal=normalize(normal*max(abs(area),1e-10)
      - sign(area)*(nx*dFdx(microHeight)+ny*dFdy(microHeight)));
  }
  float eclipse=eclipseAt(vRadial*(length(vBody)/uRadius),uLight);
  float sunHeight=dot(up,uLight);
  float day = max(0.,dot(normal,uLight))*smoothstep(-.032,.042,sunHeight)*eclipse*uLightData.x;
  if(day>.001 && sunHeight<.68) day *= terrainShadow(vBody/uRadius);
  float skyLight = max(0.,sunHeight);
  float cloud = uClouds>.05
    ? smoothstep(.60-uClouds*.25,.85-uClouds*.25,cloudMacro(localUp,uSeed,uAnimation.x*.00066))
    : 0.;
  float roughness=clamp(.72 + sediment*.21 - snow*.35 + (macro-.5)*.18,.28,.96);
  vec3 halfway=normalize(uLight-normalize(viewDelta));
  float specular=pow(max(0.,dot(normal,halfway)), mix(116.,9.,roughness))*(1.-roughness)*.22;
  vec3 fill=vec3(.039)+uRayleigh*(.06 + skyLight*.17);
  color=color*(fill+day*(1.-cloud*.42)*uStarlight*1.28) + specular*day*uStarlight;
  if(uType>2.5&&uType<3.5)color+=vec3(1.,.16,.025)*vClimate.y*(.62 + .18*macro);
  color=aerialPerspective(color,viewDelta/uRadius,uLight);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
