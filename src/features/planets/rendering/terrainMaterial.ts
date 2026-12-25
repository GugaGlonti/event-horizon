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
attribute vec4 aClimate;
attribute float aElevation,aEdgeLock;
uniform float uMorph,uRadius;
varying vec3 vNormal,vPosition,vBody,vRadial;
varying vec4 vCover;
varying vec4 vClimate;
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
varying vec4 vClimate;
varying float vElevation;
${atmosphereScattering}
${celestialNoise}
${cloudField}
${stellarShadow}

vec4 materialSample(vec3 p, vec3 w, vec3 dx, vec3 dy, float scale) {
  p *= scale; dx *= scale; dy *= scale;
  // Avoid sampling projections that contribute almost nothing. Pass stable derivatives
  // through the branch so mip selection stays continuous near a projection boundary.
  w *= smoothstep(vec3(.004),vec3(.026),w);
  vec4 value = vec4(0.);
  if(w.x > 0.) value += w.x*textureGrad(uDetail,p.yz,dx.yz,dy.yz);
  if(w.y > 0.) value += w.y*textureGrad(uDetail,p.zx,dx.zx,dy.zx);
  if(w.z > 0.) value += w.z*textureGrad(uDetail,p.xy,dx.xy,dy.xy);
  return value / dot(w,vec3(1.));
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

vec3 microNormal(vec3 normal, float height, vec3 dx, vec3 dy) {
  vec3 right = cross(dy, normal);
  vec3 up = cross(normal, dx);
  float determinant = dot(dx, right);
  if (abs(determinant) < 1e-8) return normal;
  vec3 gradient = (right*dFdx(height) + up*dFdy(height))/determinant;
  return normalize(normal-gradient*min(1.,.24/max(1e-5,length(gradient))));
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
  vec3 localDx=dFdx(local), localDy=dFdy(local);
  vec4 regional = materialSample(local,axes,localDx,localDy,.00072);
  float snow = cover.w;
  float sediment = cover.z;
  float cliff = smoothstep(.037,.21,slope);
  float shore = (1.-smoothstep(3.,52.,vElevation-uWaterLevel))*(1.-cliff);
  float wet = shore*smoothstep(.35,.68,regional.g);
  float forest = smoothstep(.055,.52,vClimate.x);
  float canopy = mix(.76,1.04,smoothstep(.26,.75,regional.r*.64+regional.b*.36));
  vec3 vegetation = uVegetation*(.86+.28*vClimate.z) * mix(vec3(.84,.90,.98),vec3(1.11,1.045,.84),
    smoothstep(.18,.79,regional.g));
  vegetation = mix(vegetation,uForestTone*canopy,forest*.85);
  // The field cover comes from body-local parcels. Rows fade into that cover without aliasing.
  if(vClimate.w>.001) {
    vec3 rows = vec3(.24,.065,-.14);
    float width = abs(dot(localDx,rows))+abs(dot(localDy,rows));
    float row = .5;
    if(width<1.25) row += .5*sin(dot(local,rows))*(1.-smoothstep(.32,1.25,width));
    vegetation = mix(vegetation, mix(uVegetation*.61,uSediment*.88,row),vClimate.w*.79);
  }

  // Broad folds follow elevation. Their warm worn strata fade into cool rock faces.
  float strataPhase = vElevation*(uType>.5&&uType<1.5 ? .075 : .041) + regional.r*4. + regional.g*3.;
  float strata = sin(strataPhase);
  float seam = smoothstep(.21,.93,strata) * (1.-smoothstep(.32,2.1,fwidth(strataPhase)));
  vec3 stone = mix(uStone*vec3(.61,.71,.89),uStone*vec3(1.22,1.01,.76),
    clamp(.16+vClimate.z*.54+regional.g*.25+seam*cliff*.30,0.,1.));
  stone *= mix(1.,.78+seam*.25,cliff*(.59+.27*regional.r));
  vec3 deposits = uSediment*mix(.92,.56,wet);
  if(uType > .5 && uType < 1.5){
    float dunes=sin(dot(local,vec3(.007,.002,.003))+regional.g*6.);
    deposits *= .94 + .13*smoothstep(-.73,.85,dunes);
  }
  vec3 frost = mix(uFrozen*vec3(.68,.82,1.03),uFrozen*vec3(1.03,1.01,.95),
    smoothstep(.16,.76,regional.r));
  if(uType>1.5&&uType<2.5) {
    float glacialIce = smoothstep(.49,.71,vClimate.z)*smoothstep(.20,.65,regional.g);
    frost = mix(frost,uFrozen*vec3(.29,.70,.99),glacialIce*.69);
  }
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
  float close=1.-smoothstep(65.,740.,distance);
  float roughness = dot(cover,vec4(.90,.77,.94,.62)) - wet*.25;
  float microHeight=0.;
  if(close>.004){
    vec3 dominant = abs(localUp);
    vec2 uv=dominant.y>dominant.x&&dominant.y>dominant.z?local.xz:dominant.x>dominant.z?local.yz:local.xy;
    vec4 brush;
    if (uDetailQuality >= 1.) brush=materialSample(local,axes,localDx,localDy,.022);
    else {
      brush=texture2D(uDetail,uv*.022);
      if(uDetailQuality>.001) brush=mix(brush,materialSample(local,axes,localDx,localDy,.022),uDetailQuality);
    }
    float field=smoothstep(.28,.72,brush.r) - .5;
    float fleck=smoothstep(.74,.90,brush.g)*smoothstep(.24,.66,brush.a);
    color *= 1.+(field*dot(cover,vec4(.32,.33,.16,.13))-fleck*.13*cliff)*close;
    float moss = smoothstep(.47,.78,brush.g) * cover.x * close;
    color = mix(color,color*vec3(.64,.87,.62),moss*.56);
    roughness += field*.16*close;
    float grain = 1.-smoothstep(70.,215.,distance);
    microHeight = (brush.r*.75+brush.a*.25)*grain*dot(cover,vec4(.10,.18,.07,.05));
  }
  if(distance<215. && uDetailQuality>.45) normal=microNormal(normal,microHeight,dFdx(vPosition),dFdy(vPosition));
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
  float skyExposure = .48 + .52*max(0.,dot(normal,up));
  vec3 fill=(vec3(.041) + uShade*(.065+skyLight*.22) + uRayleigh*.17)*skyExposure*(1.-shade*.35);
  vec3 sunColor = mix(vec3(1.24,.57,.30),vec3(1.035,1.03,.96),smoothstep(-.025,.42,sunHeight));
  day *= (1.-shade)*(1.-cloud*.34);
  color=color*(fill+day*uStarlight*sunColor*1.26) + specular*day*uStarlight;
  if(uType>2.5&&uType<3.5){
    float molten = smoothstep(.42,.86,vClimate.y)*smoothstep(.22,.68,regional.r*.55+regional.g*.45);
    color+=mix(vec3(.26,.021,.003),vec3(.92,.24,.028),molten)*vClimate.y*(.66+.23*regional.g);
  }
  color=aerialPerspective(color,viewDelta/uRadius,uLight);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
