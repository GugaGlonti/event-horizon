import { cloudNoise } from './cloudNoise';
import { regionalSampling } from './regionalSampling';

// The local frame rotates when a new map becomes resident. Resolve its gradient
// against the body-local sun before blending, especially at the poles.
export const aerialMaterial = /* glsl */ `
${regionalSampling}
${cloudNoise}
uniform float uAerial,uLandRelief;
vec3 regionalSample(sampler2D source,vec4 east,vec3 north,vec3 radial,vec3 fallback) {
  vec2 uv;
  float weight=regionalUV(east,north,radial,uv);
  if(weight<=0.)return fallback;
  vec4 texel=textureLod(source,uv,0.);
  vec2 slope=(texel.rg-.5)/1.6;
  vec3 gradient=east.xyz*slope.x+north*slope.y;
  gradient-=radial*dot(gradient,radial);
  return mix(fallback,vec3(-dot(gradient,uLocalLight),texel.b-.5,texel.a),weight);
}
vec3 regionalRelief(vec3 radial,float forest) {
  vec3 fallback=vec3(dot(vBodyNormal-radial,uLocalLight),0.,forest);
  vec3 field=regionalSample(uRegionTexture,uRegionEast,uRegionNorth,radial,fallback);
  if(uRegionBlend>=1.)return field;
  vec3 old=regionalSample(uRegionPrevious,uRegionOldEast,uRegionOldNorth,radial,fallback);
  return mix(old,field,uRegionBlend);
}

// Pick three different, rotated frequencies in body metres. Warp the short
// wavelengths with the long ones so neither an atlas repeat nor a cube grid
// can be picked out from orbit. Suppress subpixel octaves on grazing rays.
vec3 landscapeField(vec3 p,float footprint,out vec3 bent) {
  vec3 q=vec3(dot(p,vec3(.8,.36,-.48)),dot(p,vec3(-.6,.48,-.64)),dot(p,vec3(0.,.8,.6)));
  float basin=cloudNoiseAt(q/9130.);
  float ridge=cloudNoiseAt(p/3560.+basin*2.7);
  float branch=cloudNoiseAt(q/982.+vec3(basin,ridge,basin)*1.6);
  bent=p+vec3(ridge-branch,branch-basin,basin-ridge)*460.;
  float grove=cloudNoiseAt(bent/194.);
  float stand=cloudNoiseAt(bent.zxy/61.+grove*1.35);
  stand=mix(stand,.5,smoothstep(20.,75.,footprint));
  bent+=vec3(grove,stand,grove-stand)*18.;
  return vec3(basin*.42+ridge*.58,branch,grove*.59+stand*.41);
}

vec3 iceSheet(vec3 base,vec3 p,vec3 field,float valley,float footprint,out float lift){
  // Blue, fractured troughs below the snow line. Moraine and ice follow
  // the actual valleys. Warped ridges break up long expanses of snow.
  vec3 flow=p*vec3(.00021,.00035,.00027)+field.y*.78;
  float fold=cloudNoiseAt(flow);
  float relief=vElevation/max(1.,uLandRelief);
  float basin=1.-smoothstep(.38,.60,relief+.16*(field.x-.5));
  float splinter=cloudNoiseAt(flow.zxy*3.71+field.z*.48);
  float stress=abs(fold-.54+(splinter-.5)*.42+(field.y-.5)*.17);
  float ribbon=1.-smoothstep(.013,.19,stress);
  float crack=1.-smoothstep(.004,.023+footprint*.00022,stress);
  float shelf=smoothstep(.34,.79,field.x*.21+basin*.51+valley*.34+splinter*.17);
  float fractures=smoothstep(.24,.77,field.y*.6+splinter*.4);
  float scour=clamp(shelf*(.16+ribbon*.53)+valley*.22+basin*.18,0.,1.);
  vec3 snow=mix(vec3(.48,.65,.82),vec3(1.09,1.08,1.02),smoothstep(.18,.83,field.y*.56+field.z*.44));
  vec3 ice=mix(vec3(.028,.155,.34),vec3(.29,.72,.92),splinter);
  float strata=abs(field.y*.68+splinter*.32-.53);
  float ridge=1.-smoothstep(.0,.32,strata);
  lift=(1.-basin)*ridge*137.+field.z*12.-shelf*(ribbon*74.+crack*16.);
  return base*mix(snow,ice,scour)*(1.-.74*crack*shelf*fractures);
}
`;
