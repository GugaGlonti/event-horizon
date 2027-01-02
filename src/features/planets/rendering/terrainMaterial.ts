import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  type ShaderMaterial,
} from 'three';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { surfaceNoise } from '@/engine/planetary/surfaceNoise';
import { planetOcclusion } from '@/engine/rendering/planetCover';
import { lodDither } from '@/engine/rendering/renderLod';
import { starShadowGLSL } from '@/engine/rendering/starShadow';
import { aerialMaterial } from './aerialMaterial';
import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { urbanIrradiance } from './cityGlow';
import { snowShader } from './snowCover';
import { stellarShadow } from './stellarLighting';
import { stormField } from './stormField';

// Three refreshes uniforms on the first draw and on every material switch.
// For consecutive patches, force a second upload only when a per-draw
// value changes. Depth is only consumed by the LOD inspection view.
export function setTerrainDraw(
  material: ShaderMaterial,
  morph: number,
  weight: number,
  depth: number,
  inlay = 0,
) {
  const { uMorph, uTerrainWeight, uPatchDepth, uEnvironmentDebug, uInlay } = material.uniforms;
  if (uMorph && uMorph.value !== morph) {
    uMorph.value = morph;
    material.uniformsNeedUpdate = true;
  }
  if (uTerrainWeight && uTerrainWeight.value !== weight) {
    uTerrainWeight.value = weight;
    material.uniformsNeedUpdate = true;
  }
  if (uPatchDepth && uEnvironmentDebug?.value > 2.5 && uPatchDepth.value !== depth) {
    uPatchDepth.value = depth;
    material.uniformsNeedUpdate = true;
  }
  if (uInlay && uInlay.value !== inlay) {
    uInlay.value = inlay;
    material.uniformsNeedUpdate = true;
  }
}

// The seed and dimensions are independent of the planet. Bake the 64 KiB
// fallback once when flight code loads, outside a live system handoff.
// Only CPU data is shared. Each terrain still owns its mutable GPU texture.
const detailSize = 128;
const detailPixels = bakeTerrainDetail(detailSize);

function bakeTerrainDetail(size: number) {
  const pixels = new Uint8Array(size * size * 4);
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
      pixels[i + 1] = Math.round(alternate * 255);
      pixels[i + 2] = 128;
    }

  // Pack a seamless, top-lit crown relief into BA of the existing fallback map.
  // Max-height compositing keeps overlapping crowns distinct even at full density.
  const random = seededRandom(94725);
  for (let tree = 0; tree < 235; tree++) {
    const cx = random() * size,
      cy = random() * size;
    const spread = 2.2 + random() * 5.6;
    const height = 0.52 + random() * 0.48;
    const extent = Math.ceil(spread);
    for (let y = -extent; y <= extent; y++)
      for (let x = -extent; x <= extent; x++) {
        const px = Math.floor(cx) + x,
          py = Math.floor(cy) + y;
        const dx = (px - cx) / spread,
          dy = (py - cy) / spread;
        const r = dx * dx + dy * dy;
        if (r >= 1) continue;
        const i = (((py + size) % size) * size + ((px + size) % size)) * 4;
        const z = height * Math.sqrt(1 - r) * (0.79 + 0.21 * random());
        if (z * 255 <= (pixels[i + 3] ?? 0)) continue;
        pixels[i + 2] = Math.round(128 + dx * 125);
        pixels[i + 3] = Math.round(z * 255);
      }
  }
  return pixels;
}

export function createTerrainDetail() {
  const texture = new DataTexture(detailPixels.slice(), detailSize, detailSize, RGBAFormat);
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
#ifdef WALKING_BANK
uniform vec3 uBankCenter,uBankX,uBankZ;
uniform vec4 uBankBounds;
uniform float uBank,uInlay;
#endif
attribute vec3 aCoarse,aDirection;
attribute vec4 aCover;
attribute vec4 aClimate;
attribute float aElevation,aEdgeLock,aWetness;
uniform vec3 uPatchOrigins[4];
uniform float uMorph,uRadius,uSeed,uClouds,uAerial;
${urbanIrradiance}
uniform samplerCube uTerrainMap;
uniform vec3 uLocalLight;
uniform float uReliefRatio,uShadowSamples,uMapStrength;
float terrainShadow(vec3 p) {
  if (uMapStrength <= 0. || uShadowSamples <= 0.) return 1.;
  float visibility = 1.;
  for(int i=0;i<4;i++) {
    if (i>=int(uShadowSamples)) break;
    float t=.006*pow(1.86,float(i));
    vec3 ray=p+uLocalLight*t;
    float height=textureLod(uTerrainMap,normalize(ray),0.).a*uReliefRatio;
    float separation=length(ray)-1.-height;
    visibility=min(visibility,smoothstep(-.00027,.00055,separation));
  }
  return mix(1.,.26+.74*visibility,uMapStrength);
}


uniform vec3 uLight;
uniform vec2 uAnimation;
${atmosphereScattering}
${celestialNoise}
${stormField}
varying vec3 vNormal,vPosition,vBody,vRadial,vBodyNormal;
varying float vUrban;
varying vec4 vCover;
varying vec4 vClimate;
varying float vElevation,vWetness;
varying vec3 vTransmission;
varying vec4 vSky;
void main(){
  vec3 p=mix(aCoarse,position,max(uMorph,aEdgeLock));
  mat4 patchModel=modelMatrix;
  #ifdef WALKING_BANK
  if (uInlay < .5)
  #endif
    patchModel[3].xyz=uPatchOrigins[gl_VertexID / PATCH_VERTICES];
  vec4 world=patchModel*vec4(p,1.0);
  vPosition=world.xyz;vNormal=normalize(mat3(modelMatrix)*normal);
  vRadial=normalize(mat3(modelMatrix)*aDirection);vBody=aDirection*(uRadius+aElevation);
  #ifdef WALKING_BANK
  // Only yield the coarse surface where the resident foot grid covers it.
  vec3 offset=vBody-uBankCenter;
  float x=dot(offset,uBankX),z=dot(offset,uBankZ);
  float inset=min(min(x-uBankBounds.x,uBankBounds.y-x),min(z-uBankBounds.z,uBankBounds.w-z));
  world.xyz-=vRadial*.58*uBank*(1.-uInlay)*smoothstep(1.,5.,inset);
  vPosition=world.xyz;
  #endif
  vBodyNormal=normal;
  vUrban=urbanLight(aDirection,uRadius);
  vCover=aCover;vClimate=aClimate;vElevation=aElevation;vWetness=aWetness;
  // These fields vary on kilometre scales. Interpolate across the same
  // morphing vertices as the ground, including mixed-resolution edges.
  airTransfer((vPosition-cameraPosition)/uRadius,uLight,vTransmission,vSky.rgb);
  vSky.rgb+=lightningLight(vBody)*.18;
  // Offset cloud shadows toward the sun at the lower deck's representative height.
  float storm=stormAt(aDirection,uAnimation.y);
  float drift=max(0.,(2100.+storm*980.-aElevation)/uRadius)/max(.26,dot(aDirection,uLocalLight));
  vec3 cloudPoint=normalize(aDirection+uLocalLight*drift);
  float cloud = uClouds>.05 ? bankShadow(cloudPoint,uRadius,uSeed,uAnimation,uClouds) : 0.;
  if(TERRAIN_TYPE<.5) {
    vWetness=max(vWetness,storm*(.53+.47*cloud));
  }
  float horizon=dot(vRadial,uLight);
  float occlusion = horizon<.68 && horizon>-.18 ? terrainShadow(vBody/uRadius) : 1.;
  vSky.a = (1.-(.44+uAerial*.13)*cloud)*occlusion;
  gl_Position=projectionMatrix*viewMatrix*world;
  #include <logdepthbuf_vertex>
}`;

export const terrainFragment = /* glsl */ `
#include <logdepthbuf_pars_fragment>
${starShadowGLSL}
uniform float uEnvironmentDebug,uTerrainWeight,uPatchDepth;
${planetOcclusion}
uniform bool uApronActive;
uniform mat4 uApron;
${lodDither}
uniform vec3 uLight,uVegetation,uForestTone,uShade,uStone,uSediment,uFrozen,uStarlight;
uniform float uRadius,uSeed,uDetailQuality,uSeaLevel,uOceanRadius;
uniform vec3 uAirEye;
uniform vec3 uShipCenter,uShipRight,uShipForward;
uniform float uShipContact,uGlowForest;
uniform vec2 uFlightLamps;
uniform sampler2D uDetail,uPackedBrush;
uniform float uBrushWeight;
uniform vec3 uLocalLight;
varying vec3 vNormal,vPosition,vBody,vRadial,vBodyNormal;
varying float vUrban;
varying vec4 vCover;
varying vec4 vClimate;
varying float vElevation,vWetness;
varying vec3 vTransmission;
varying vec4 vSky;
uniform vec3 uRayleigh;
${stellarShadow}
${aerialMaterial}
${snowShader}

vec4 surfaceBrush(vec2 uv, vec2 dx, vec2 dy) {
  if(uBrushWeight>=1.) return textureGrad(uPackedBrush,uv,dx,dy);
  vec4 original=textureGrad(uDetail,uv,dx,dy);
  original.ba=vec2(min(1.,abs(original.r-.53)*9.),original.g);
  if(uBrushWeight<=0.) return original;
  return mix(original,textureGrad(uPackedBrush,uv,dx,dy),uBrushWeight);
}

vec4 materialSample(vec3 p, vec3 w, vec3 dx, vec3 dy, float scale) {
  p *= scale; dx *= scale; dy *= scale;
  // Avoid sampling projections that contribute almost nothing. Pass stable derivatives
  // through the branch so mip selection stays continuous near a projection boundary.
  w *= smoothstep(vec3(.004),vec3(.026),w);
  vec4 value = vec4(0.);
  if(w.x > 0.) value += w.x*surfaceBrush(p.yz,dx.yz,dy.yz);
  if(w.y > 0.) value += w.y*surfaceBrush(p.zx,dx.zx,dy.zx);
  if(w.z > 0.) value += w.z*surfaceBrush(p.xy,dx.xy,dy.xy);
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
  #ifdef SYNTHETIC_VISION
    gl_FragColor=visionGrid(vPosition,false);
    return;
  #endif
  if (behindPlanetCover(vPosition-cameraPosition)) discard;
  // Test actual interpolated positions, including morph and edge stitching.
  // The analytical ocean is opaque. Leave the shoreline and submerged eyes
  // to the normal depth test.
  if (uOceanRadius>0. && length(uAirEye)*uRadius>uOceanRadius+2.) {
    vec3 radialPosition=uAirEye*uRadius+(vPosition-cameraPosition);
    if(length(radialPosition)<uOceanRadius-2.) discard;
  }
  if (uApronActive && all(lessThan(abs((uApron * vec4(vPosition,1.)).xyz),vec3(1.)))) discard;
  if (uTerrainWeight < 1. && lodNoise() >= uTerrainWeight) discard;
  vec3 normal=normalize(vNormal),up=normalize(vRadial);
  vec3 viewDelta=vPosition-cameraPosition;
  float distance=length(viewDelta);
  float slope=1.-max(0.,dot(normal,up));
  vec4 cover=vCover/max(.001,dot(vCover,vec4(1.)));
  vec3 localUp=normalize(vBody);
  vec3 axes=pow(abs(normalize(mix(localUp,vBodyNormal,.78))),vec3(4.));
  axes/=dot(axes,vec3(1.));
  vec3 local = vBody + vec3(uSeed*43.,uSeed*17.,-uSeed*27.);
  vec3 localDx=dFdx(local), localDy=dFdy(local);
  float footprint=max(length(localDx),length(localDy));
  vec3 bent=local, field=vec3(.5), relief=vec3(0.,0.,vClimate.x);
  float aerialHeight=0.;
  if(uAerial>0.){
    field=landscapeField(local,footprint,bent);
    relief=regionalRelief(localUp,vClimate.x);
  }
  vec4 regional=vec4(field.y,field.x,field.z,field.x);
  vec4 marks=vec4(field.z,field.z,field.y,field.z);
  if(uAerial<1.){
    regional=mix(materialSample(local,axes,localDx,localDy,.00072),regional,uAerial);
    marks=mix(materialSample(local,axes,localDx,localDy,.0048),marks,uAerial);
  }
  float snow = cover.w;
  float sediment = cover.z;
  float cliff = smoothstep(.027,.23,slope);
  float wet = vWetness*(.63+.37*smoothstep(.35,.68,regional.g));
  float forest = smoothstep(.055,.52,vClimate.x);
  if (uAerial>0. && TERRAIN_TYPE<.5) {
    float coverField=mix(vClimate.x,relief.z,.31);
    float boundary=(field.z-.5)*.49+(field.y-.5)*.14;
    forest=mix(forest,smoothstep(.12,.48,coverField+boundary)*smoothstep(.0,.13,coverField),uAerial);
  }
  // Medium-scale marks bridge model silhouettes into the ground beyond
  // the mesh horizon. Same spherical projection on both sides of tile seams.

  float breakup = smoothstep(.25,.76,marks.a*.52+marks.g*.31+regional.b*.17);
  float canopy = mix(.45,1.22,smoothstep(.21,.79,regional.r*.55+marks.r*.45))
    * mix(.67,1.36,breakup);
  float grass = smoothstep(.18,.76,marks.g*.54+regional.g*.46);
  vec3 vegetation = uVegetation*(.81+.35*vClimate.z) * mix(vec3(.73,.86,1.07),vec3(1.21,1.125,.86),
    smoothstep(.14,.83,regional.g));
  vegetation *= mix(vec3(.58,.71,.83),vec3(1.43,1.23,.84),grass);
  vegetation = mix(vegetation,uForestTone*canopy,forest*.92);
  vegetation *= mix(1.,.72+breakup*.48,wet);
  // Individual crowns resolve into filtered clumps, then the continuous
  // biome field. Use the same body coordinates while the quadtree morphs.
  float belt=forest*smoothstep(430.,1250.,distance)*(1.-smoothstep(4700.,9800.,distance));
  if(uAerial<1. && belt>.002) {
    vec3 uvw=local*(1./312.);
    vec3 dx=localDx*(1./312.),dy=localDy*(1./312.);
    vec2 mass=vec2(0.);
    if(axes.x>.01) mass+=axes.x*textureGrad(uDetail,uvw.yz,dx.yz,dy.yz).ba;
    if(axes.y>.01) mass+=axes.y*textureGrad(uDetail,uvw.zx,dx.zx,dy.zx).ba;
    if(axes.z>.01) mass+=axes.z*textureGrad(uDetail,uvw.xy,dx.xy,dy.xy).ba;
    float rim=(mass.x-.5)*dot(axes,uLocalLight.yzx);
    float lit=smoothstep(.22,.81,mass.y+.57*rim);
    vec3 stroke=mix(vec3(.29,.42,.49),vec3(2.24,1.83,.98),lit);
    vegetation=mix(vegetation,vegetation*stroke,belt*(1.-uAerial));
  }
  if(uAerial>0. && TERRAIN_TYPE<.5) {
    // A continuous canopy height field catches side light and shades the gaps.
    // The projected footprint removes individual crowns before they alias.
    vec3 grovePoint=local+(bent-local)*.44;
    float clump=cloudNoiseAt(grovePoint/34.+field.z*.64);
    float tips=cloudNoiseAt(grovePoint.yzx/10.7+clump*.59);
    float shelter=cloudNoiseAt((grovePoint+uLocalLight*24.)/34.+field.z*.64);
    clump=mix(clump,.5,smoothstep(12.,44.,footprint));
    tips=mix(tips,.5,smoothstep(3.,12.,footprint));
    float tuft=smoothstep(.21,.76,clump*.51+tips*.49);
    float shadeGap=smoothstep(.05,.46,shelter-clump)*(1.-smoothstep(10.,45.,footprint));
    float canopyTop=forest*(10.+tuft*10.+(field.z-.5)*14.);
    aerialHeight=canopyTop+field.y*21.+field.z*4.;
    vec3 grove=mix(vec3(.32,.54,.66),vec3(1.65,1.37,.81),tuft);
    grove*=mix(vec3(.6,.83,1.),vec3(1.37,1.24,.75),smoothstep(.24,.79,field.y));
    vegetation*=mix(vec3(1.),grove*(1.-.47*shadeGap),uAerial*forest);
  }
  // The field cover comes from body-local parcels. Rows fade into that cover without aliasing.
  if(vClimate.w>.001) {
    vec3 rows = vec3(.24,.065,-.14);
    float width = abs(dot(localDx,rows))+abs(dot(localDy,rows));
    float row = .5;
    if(width<1.25) row += .5*sin(dot(local,rows))*(1.-smoothstep(.32,1.25,width));
    vegetation = mix(vegetation, mix(uVegetation*.61,uSediment*.88,row),vClimate.w*.79);
  }

  // Sandstone has bedding planes; granite takes its color from fractures and weathering.
  float fractures = smoothstep(.29,.72,regional.r*.73+regional.b*.27);
  vec3 stone = mix(uStone*vec3(.58,.68,.85),uStone*vec3(1.27,1.19,1.095),
    clamp(.10+vClimate.z*.26+fractures*.77,0.,1.));
  float seam = abs(marks.r-.55);
  float exposure = smoothstep(.018,.138,seam);
  stone *= mix(1.,.49+fractures*.22+breakup*.35+exposure*.29,cliff);
  stone *= mix(vec3(.73,.81,.97),vec3(1.28,1.13,.97),marks.g);
  vec3 deposits = uSediment*mix(.92,.47,wet)*(.78+.36*breakup);
  if(TERRAIN_TYPE > .5 && TERRAIN_TYPE < 1.5){
    float dunes=sin(dot(local,vec3(.007,.002,.003))+regional.g*6.);
    deposits *= mix(.94 + .13*smoothstep(-.73,.85,dunes),1.,uAerial);
    float bedding = vElevation*.030 + dot(local,vec3(.00089,.00147,.00063)) + regional.r*1.6;
    float seam = .5+.5*sin(bedding)*(1.-smoothstep(.62,2.1,fwidth(bedding)));
    stone *= mix(vec3(.76,.67,.67),vec3(1.21,1.095,.92),seam*cliff+.36*(1.-cliff));
  }
  vec3 frost = mix(uFrozen*vec3(.68,.82,1.03),uFrozen*vec3(1.03,1.01,.95),
    smoothstep(.16,.76,regional.r));
  if(uAerial<1. && TERRAIN_TYPE>1.5&&TERRAIN_TYPE<2.5) {
    float glacialIce = smoothstep(.49,.71,vClimate.z)*smoothstep(.20,.65,regional.g);
    frost = mix(frost,uFrozen*vec3(.12,.53,.88),glacialIce*.77);
  }
  if(uAerial>0.) {
    if(TERRAIN_TYPE>1.5 && TERRAIN_TYPE<2.5) {
      float valley=clamp(.43-relief.y*1.65+(1.-vClimate.z)*.2,0.,1.);
      vec3 ice=iceSheet(uFrozen,bent,field,valley,footprint,aerialHeight);
      frost=mix(frost,ice,uAerial);
    } else if(TERRAIN_TYPE>.5) {
      float stratum=field.y*.67+field.z*.33;
      float fissure=1.-smoothstep(.006,.068+footprint*.00023,abs(stratum-.49));
      aerialHeight=field.y*48.+field.z*8.-fissure*9.;
      stone*=1.+uAerial*((stratum-.5)*.68-fissure*.4);
      if(TERRAIN_TYPE<1.5) {
        float dunesPhase=dot(bent,vec3(.009,.001,.005))+field.y*8.+field.z*2.7;
        float dune=sin(dunesPhase)*smoothstep(.2,.8,field.x+field.y*.32);
        deposits*=1.+uAerial*(.19*dune+field.x*.41-.23);
        aerialHeight+=dune*8.;
      }
    } else {
      float grassEdge=smoothstep(.26,.66,field.z+.33*(field.y-.5));
      float margin=sediment*cover.x*3.1*grassEdge*uAerial;
      deposits=mix(deposits,uVegetation*.82,margin);
      float beach=1.-smoothstep(1.,10.+field.z*10.,vElevation-uSeaLevel);
      deposits=mix(deposits,uSediment*vec3(1.38,1.22,1.13),uAerial*beach*.88);
    }
  }
  vec3 color=vegetation*cover.x+stone*cover.y+deposits*sediment+frost*snow;
  color *= 1.-wet*.13;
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
  float roughness = dot(cover,vec4(.90,.77,.94,.62)) - wet*.28;
  float microHeight=0.;
  if(close>.004){
    vec3 dominant = abs(localUp);
    vec2 uv=dominant.y>dominant.x&&dominant.y>dominant.z?local.xz:dominant.x>dominant.z?local.yz:local.xy;
    vec4 brush;
    if (uDetailQuality >= 1.) brush=materialSample(local,axes,localDx,localDy,.022);
    else {
      brush=surfaceBrush(uv*.022,dFdx(uv)*.022,dFdy(uv)*.022);
      if(uDetailQuality>.001) brush=mix(brush,materialSample(local,axes,localDx,localDy,.022),uDetailQuality);
    }
    float brushTone=smoothstep(.21,.78,brush.r) - .5;
    float fleck=smoothstep(.74,.90,brush.g)*smoothstep(.24,.66,brush.a);
    color *= 1.+(brushTone*dot(cover,vec4(.37,.45,.21,.17))-fleck*.19*cliff)*close;
    float moss = smoothstep(.47,.78,brush.g) * cover.x * close;
    color = mix(color,color*vec3(.52,.75,.49),moss*.75);
    roughness += (brushTone*.16+(brush.b-.5)*.24*uBrushWeight)*close;
    float grain = 1.-smoothstep(70.,215.,distance);
    microHeight = (brush.r*.75+brush.a*.25)*grain*dot(cover,vec4(.10,.18,.07,.05));
  }
  #ifdef FRESH_SNOW
  // Only the dry ground material receives powder. Stone, vegetation and permanent
  // ice reappear as it thaws, without moving the surface or the collision mesh.
  float depth=snowDepth(localUp,normalize(vBodyNormal),distance);
  if(depth>.01 && vElevation>uSeaLevel){
    float fluting=marks.g*.6+regional.r*.4;
    float layer=smoothstep(.0,1.,depth*.16+fluting*.88-.54)*smoothstep(0.,1.,depth);
    vec3 powder=vec3(.76,.86,.98)*(.75+.46*fluting);
    color=mix(color,powder,layer*(.92-.32*cliff));
    roughness=mix(roughness,.89,layer);
    microHeight*=1.-.67*layer;
  }
  #endif
  if(distance<215. && uDetailQuality>.45) normal=microNormal(normal,microHeight,dFdx(vPosition),dFdy(vPosition));
  if(uAerial>0.) {
    normal=normalize(mix(normal,microNormal(normal,aerialHeight,dFdx(vPosition),dFdy(vPosition)),uAerial));
    color*=1.+uAerial*clamp(relief.y*.86,-.35,.27);
  }
  float eclipse=eclipseAt(vRadial*(length(vBody)/uRadius),uLight);
  float sunHeight=dot(up,uLight);
  float facing = dot(normal,uLight);
  float flank=clamp(relief.x*2.35,-.32,.32);
  facing+=uAerial*flank;
  float day = max(0.,facing)*solarDisc(sunHeight,vElevation/uRadius)*eclipse*uLightData.x;

  float skyLight = max(0.,sunHeight);

  roughness = clamp(roughness + (regional.r-.5)*.15,.18,.97);
  vec3 halfway=normalize(uLight-normalize(viewDelta));
  float specular=pow(max(0.,dot(normal,halfway)), mix(116.,9.,roughness))*(1.-roughness)*.22;
  vec2 localStar=starShadow(vPosition,facing);
  float shade = shipOcclusion(vPosition,up)*(1.-localStar.y*uStarMap.w);
  float skyExposure = .48 + .52*max(0.,dot(normal,up));
  // Only an atmosphere scatters sunlight. Airless terrain keeps its
  // neutral dark floor, contact occlusion and light from the parent disc.
  float air=step(.00001,dot(uRayleigh,vec3(1.)));
  vec3 fill=(vec3(.023)+air*(uShade*(.084+skyLight*.31)+uRayleigh*.17))*skyExposure*(1.-shade*.35);
  // Scattered night sky and warm grazing light retain contrast in shadow.
  float dusk=1.-smoothstep(.015,.23,abs(sunHeight));
  float dark=1.-smoothstep(-.05,.24,sunHeight);
  fill+=air*uAerial*dark*(vec3(.062,.119,.205)+vec3(.29,.084,.013)*dusk)
    *clamp(1.+flank*1.6+(facing-sunHeight)*.75,.45,1.6);
  vec3 sunColor = mix(vec3(1.23,.62,.40),vec3(.98,1.04,1.05),smoothstep(-.025,.40,sunHeight));
  float crest=solarDisc(sunHeight,vElevation/uRadius)*dusk;
  // Raking light reveals the high snowline while the lowland is still in shadow.
  fill=mix(fill,fill*vec3(.69,.78,1.08),air*dark);
  fill+=reflectedLight(up,normal)*(1.-shade*.35);
  day=(day+crest*max(0.,facing+.075)*.77*eclipse*uLightData.x)*(1.-shade)*vSky.a*localStar.x;
  sunColor=mix(sunColor,vec3(1.95,.58,.18),crest*.82);
  color=color*(fill+day*mix(uStarlight,vec3(1.),.35)*sunColor*1.20) + specular*day*uStarlight;
  if(TERRAIN_TYPE>2.5&&TERRAIN_TYPE<3.5){
    float molten = smoothstep(.42,.86,vClimate.y)*smoothstep(.22,.68,regional.r*.55+regional.g*.45);
    color+=mix(vec3(.26,.021,.003),vec3(.92,.24,.028),molten)*vClimate.y*(.66+.23*regional.g);
  }
  if(TERRAIN_TYPE>2.5&&TERRAIN_TYPE<3.5 && uAerial>0.) {
    float split=abs(field.y*.73+field.z*.27-.47);
    color+=vec3(1.36,.127,.013)*(1.-smoothstep(.008,.045,split))*uAerial*vClimate.y;
  }
  color+=vec3(.16,.05,.009)*vUrban*dark*(.25+max(0.,dot(normal,up)));
  if(dark>.01 && distance<285. && uFlightLamps.x>0.){
    vec3 beam=vPosition-uShipCenter;
    float range=max(.1,length(beam));
    vec3 axis=normalize(uShipForward-up*.31);
    float head=smoothstep(.88,.993,dot(beam/range,axis));
    float flood=smoothstep(.42,.93,-dot(beam/range,up));
    float exhaust=max(0.,-dot(beam/range,uShipForward));
    vec3 illumination=vec3(.82,.93,1.)*(head*2.9+flood*1.35)
       +vec3(.11,.52,1.)*exhaust*uFlightLamps.y*2.;
    color+=illumination*(color+vec3(.085,.096,.11))*dark*uFlightLamps.x
      *(1.-smoothstep(28.,260.,range))/(1.+range*range*.00032);
  }
  if(uGlowForest>.0 && dark>.0){
    float fringe=smoothstep(.53,.69,regional.g)*forest;
    color+=vec3(.006,.158,.131)*dark*fringe*uGlowForest;
  }
  color=color*vTransmission+vSky.rgb;
  if(uAerial>0. && dot(uRayleigh,vec3(1.))>.0){
    float low=1.-smoothstep(.0,1.2,vElevation/(uRadius*.006));
    float veil=(1.-exp(-distance*.000055))*(.13+.19*low);
    float blueHour=dark*(1.-dusk);
    float luminance=dot(color,vec3(.21,.72,.07));
    color=mix(color,luminance*vec3(.51,1.07,1.65),uAerial*blueHour*.47);
    vec3 sky=mix(vec3(.205,.46,.70),vec3(.052,.105,.203),dark);
    sky+=dusk*vec3(.29,.083,.01);
    color=mix(color,sky,uAerial*veil*vTransmission.g);
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
