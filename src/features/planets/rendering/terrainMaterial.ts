import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three';
import { surfaceNoise } from '@/engine/planetary/surfaceNoise';
import { lodDither } from '@/engine/rendering/renderLod';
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
    return surfaceNoise(
      Math.sin(a) * 2.4,
      Math.cos(a) * 3.2 + Math.sin(b) * 2.4,
      Math.cos(b) * 3.6,
      1217,
    );
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const local = value(x, y);
      pixels[i] = Math.round(local * 255);
      const alternate = value(x + 33, y - 61);
      const ribs = Math.abs(local - 0.53);
      pixels[i + 1] = Math.round(alternate * 255);
      pixels[i + 2] = Math.round(Math.min(1, ribs * 9) * 255);
      pixels[i + 3] = Math.round(value(x * 3, y * 3) * 255);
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
uniform float uEnvironmentDebug,uTerrainWeight,uPatchDepth;
${lodDither}
uniform vec3 uLight,uVegetation,uForestTone,uShade,uStone,uSediment,uFrozen,uStarlight;
uniform float uRadius,uType,uSeed,uClouds,uDetailQuality,uWaterLevel;
uniform vec3 uShipCenter,uShipRight,uShipForward;
uniform float uShipContact;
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

vec4 materialSample(vec3 p, vec3 w, float scale) {
  return w.x*texture2D(uDetail,p.yz*scale)
    + w.y*texture2D(uDetail,p.zx*scale)
    + w.z*texture2D(uDetail,p.xy*scale);
}

float shipOcclusion(vec3 p, vec3 up) {
  if (uShipContact <= 0.) return 0.;
  float sunHeight = dot(up,uLight);
  vec3 fromShip = p-uShipCenter;
  float along = dot(fromShip,uLight);
  if (along > 3. || along < -580.) return 0.;
  vec3 silhouette = fromShip - uLight*along;
  float blur = .22 + length(silhouette)*.035 + abs(along)*uLightData.y*.46;
  vec2 shipUV = vec2(dot(silhouette,uShipRight),dot(silhouette,uShipForward));
  float fuselage = length(shipUV/vec2(2.5+blur,5.6+blur));
  float wings = length((shipUV-vec2(0.,-1.6))/vec2(6.7+blur,2.1+blur));
  float mask = 1.-smoothstep(.64,1.08,min(wings,fuselage));
  float contact = exp(-dot(fromShip,fromShip)*.012);
  return max(mask*smoothstep(.03,.24,sunHeight)*.74, contact*.36)*uShipContact;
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
  if (uTerrainWeight < 1. && lodNoise() >= uTerrainWeight) discard;
  vec3 normal=normalize(vNormal),up=normalize(vRadial);
  vec3 viewDelta=vPosition-cameraPosition;
  float distance=length(viewDelta);
  float slope=1.-max(0.,dot(normal,up));
  vec4 cover=vCover/max(.001,dot(vCover,vec4(1.)));
  vec3 localUp=normalize(vBody);
  vec3 axes=pow(abs(localUp),vec3(6.));
  axes/=dot(axes,vec3(1.));
  vec3 local = vBody + vec3(uSeed*43.,uSeed*17.,-uSeed*27.);
  vec4 regional = materialSample(local,axes,.00072);
  float snow = cover.w;
  float sediment = cover.z;
  float cliff = smoothstep(.035,.25,slope);
  float shore = (1.-smoothstep(3.,52.,vElevation-uWaterLevel))*(1.-cliff);
  float wet = shore*smoothstep(.35,.68,regional.g);
  float forest = smoothstep(.07,.53,vClimate.x)*cover.x;
  vec3 vegetation = mix(uVegetation*vec3(.87,.86,.96),uVegetation*vec3(1.14,1.10,.85),
    smoothstep(.23,.74,regional.g));
  vegetation = mix(vegetation,uForestTone*.85,forest*(.58+.30*smoothstep(.29,.79,regional.r)));

  // Broad folds follow elevation. Their warm worn strata fade into cool rock faces.
  float strata = sin(vElevation*.040 + regional.r*5. + regional.g*2.9);
  float seam = smoothstep(.20,.90,strata) * (1.-smoothstep(.17,.61,fwidth(strata)));
  vec3 stone = mix(uStone*vec3(.72,.76,1.01),uStone*vec3(1.04,.92,.87),
    clamp(.25+regional.g*.47+seam*cliff*.35,0.,1.));
  vec3 deposits = uSediment*mix(.92,.56,wet);
  if(uType > .5 && uType < 1.5){
    float dunes=sin(dot(local,vec3(.007,.002,.003))+regional.g*6.);
    deposits *= .94 + .13*smoothstep(-.73,.85,dunes);
  }
  vec3 frost = mix(uFrozen*vec3(.71,.81,1.04),uFrozen*vec3(1.05,1.02,.92),
    smoothstep(.20,.76,regional.r));
  vec3 color=vegetation*cover.x+stone*cover.y+deposits*sediment+frost*snow;
  if(uEnvironmentDebug>.5) {
    vec3 density=mix(vec3(.51,.21,.08),vec3(.07,.69,.34),smoothstep(.0,.63,vClimate.x));
    vec3 biome=vec3(.09,.65,.25)*cover.x+vec3(.56,.36,.78)*cover.y+
      vec3(.91,.67,.23)*cover.z+vec3(.76,.91,.98)*cover.w;
    vec3 lod=.55+.35*cos(uPatchDepth*.95+vec3(0.,2.094,4.189));
    gl_FragColor=vec4(uEnvironmentDebug>2.5 ? lod : uEnvironmentDebug>1.5 ? biome : density,1.0);
    #include <colorspace_fragment>
    return;
  }
  float close=1.-smoothstep(78.,760.,distance);
  float roughness = dot(cover,vec4(.90,.77,.94,.62)) - wet*.25;
  if(close>.004){
    vec3 dominant = abs(localUp);
    vec2 uv=dominant.y>dominant.x&&dominant.y>dominant.z?local.xz:dominant.x>dominant.z?local.yz:local.xy;
    vec4 brush;
    if (uDetailQuality >= 1.) brush=materialSample(local,axes,.022);
    else {
      brush=texture2D(uDetail,uv*.022);
      if(uDetailQuality>.001) brush=mix(brush,materialSample(local,axes,.022),uDetailQuality);
    }
    float field=smoothstep(.28,.72,brush.r) - .5;
    float fleck=smoothstep(.74,.90,brush.g)*smoothstep(.24,.66,brush.a);
    color *= 1.+(field*dot(cover,vec4(.22,.22,.11,.08))-fleck*.09*cliff)*close;
    float moss = smoothstep(.47,.78,brush.g) * cover.x * close;
    color = mix(color,color*vec3(.75,.91,.76),moss*.42);
    roughness += field*.16*close;
  }
  float eclipse=eclipseAt(vRadial*(length(vBody)/uRadius),uLight);
  float sunHeight=dot(up,uLight);
  float facing = dot(normal,uLight);
  float day = smoothstep(-.10,.93,facing)*smoothstep(-.033,.085,sunHeight)*eclipse*uLightData.x;
  if(day>.001 && sunHeight<.68) day *= terrainShadow(vBody/uRadius);
  float skyLight = max(0.,sunHeight);
  float cloud = uClouds>.05
    ? smoothstep(.60-uClouds*.25,.85-uClouds*.25,cloudMacro(localUp,uSeed,uAnimation.x*.00066))
    : 0.;
  roughness = clamp(roughness + (regional.r-.5)*.15,.18,.97);
  vec3 halfway=normalize(uLight-normalize(viewDelta));
  float specular=pow(max(0.,dot(normal,halfway)), mix(116.,9.,roughness))*(1.-roughness)*.22;
  float shade = shipOcclusion(vPosition,up);
  vec3 fill=(vec3(.048) + uShade*(.08+skyLight*.22) + uRayleigh*.09)*(1.-shade*.35);
  vec3 sunColor = mix(vec3(1.16,.65,.42),vec3(1.08,1.01,.92),smoothstep(-.02,.40,sunHeight));
  day *= (1.-shade)*(1.-cloud*.34);
  color=color*(fill+day*uStarlight*sunColor*1.26) + specular*day*uStarlight;
  if(uType>2.5&&uType<3.5)color+=vec3(1.,.16,.025)*vClimate.y*(.54 + .32*regional.g);
  color=aerialPerspective(color,viewDelta/uRadius,uLight);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
