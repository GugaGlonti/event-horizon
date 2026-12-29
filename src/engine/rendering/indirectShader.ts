import { Matrix4, Vector4 } from 'three';

// The nearest loaded enclosure uses its own rigid coordinates. Supply and
// fixture selection cannot change the room's visibility of the outside.
export function enclosureInputs() {
  return {
    uDisc: { value: new Vector4() },
    uCeiling: { value: new Vector4() },
    uDeck: { value: new Vector4(0, 0, 0, 0) },
    uCoverFrame: { value: new Matrix4() },
    uCover: { value: new Vector4(0, 0, 0, 0) },
    uOpenings: { value: new Vector4(0, 0, 0, 0) },
    uSuites: { value: new Vector4(0, 0, 0, 0) },
    uSuiteSize: { value: new Vector4(0, 0, 0, 0) },
  };
}

// Only enabled over a guaranteed solid rectangle. Transform the ray delta
// separately to preserve precision after origin shifts. Never clip a point
// between the camera and the slab, or rays passing its edge.
export const deckOcclusion = /*glsl*/ `
uniform vec4 uDeck,uCeiling,uDisc;
uniform mat4 uCoverFrame;
bool behindDeck(vec3 delta){
  if(uDeck.x<=0.)return false;
  vec3 eye=(uCoverFrame*vec4(cameraPosition,1.)).xyz;
  vec3 ray=mat3(uCoverFrame)*delta;
  // Test the plane in the ray's direction. Both are inset into opaque
  // slabs, with clearance for the camera near plane and raster edges.
  if(uDisc.w>0. && ray.y<uDisc.y-eye.y){
    vec2 deltaXZ=eye.xz+ray.xz*((uDisc.y-eye.y)/ray.y)-uDisc.xz;
    if(dot(deltaXZ,deltaXZ)<uDisc.w*uDisc.w)return true;
  }
  vec4 slab=ray.y>0.?uCeiling:uDeck;
  float travel=slab.y-eye.y;
  if(slab.x<=0.||abs(travel)<=.4||travel*ray.y<=travel*travel)return false;
  vec2 hit=eye.xz+ray.xz*(travel/ray.y);
  return abs(hit.x)<slab.x-.5 && hit.y>slab.z+.5 && hit.y<slab.w-.5;
}
`;

export function deckInputs(source = enclosureInputs()) {
  const { uDeck, uCeiling, uDisc, uCoverFrame } = source;
  return { uDeck, uCeiling, uDisc, uCoverFrame };
}

export const indirectShader = /*glsl*/ `
uniform vec4 uFillUp,uReflector,uCover,uOpenings,uSuites,uSuiteSize;
uniform vec3 uSkyFill,uGroundFill,uReflectorTint;

// A diffuse aperture, brightest near the opening and weaker in the corners.
// p is relative to the centre of the front threshold, with -Z into the room.
float suiteSky(vec3 p,float height){
  float side=uSuiteSize.y-abs(p.x),rear=uSuiteSize.z+p.z;
  if(side<0.||rear<0.||p.z>0.||p.y<-.04||p.y>4.)return 1.;
  float edge=smoothstep(0.,.85,min(side,rear));
  float window=1.-smoothstep(uSuiteSize.w-.2,uSuiteSize.w+1.-p.z*.5,abs(p.x));
  float opening=clamp(height/3.7,0.,1.);
  float depth=1./(1.+.22*p.z*p.z);
  return opening*mix(.36,1.,edge)*mix(.08,1.,window*depth);
}

float skyAccess(vec3 world){
  if(uCover.x<=0.)return 1.;
  vec3 p=(uCoverFrame*vec4(world,1.)).xyz;
  float floorY=p.y-uCover.y;
  float end=min(p.z-uCover.z,uCover.w-p.z);
  float side=uCover.x-abs(p.x);
  if(side<0.||floorY<-.08||end<0.||p.y>uOpenings.x)return 1.;
  if(uOpenings.y>0.){
    // Barrel vault open at both ends. Keep the exterior shell in full sky.
    float inside=uCover.x-length(p.xy);
    float mouth=1.-smoothstep(uOpenings.y-8.,uOpenings.y+5.,length(p.xy));
    float reach=mouth*(1.-smoothstep(0.,uCover.x*1.12,end));
    float access=(.13+.84*reach)*mix(.58,1.,smoothstep(0.,6.,side));
    return mix(1.,access,smoothstep(0.,2.,inside));
  }
  // Glazed hall. The front and rear walls admit more sky than the deep aisle.
  float glazing=1.-smoothstep(0.,16.,min(side,end));
  float hall=.23+.59*glazing;
  if(uSuiteSize.y>0.){
    vec3 room=vec3(p.x,p.y-uSuiteSize.x,p.z-uSuites.z);
    hall*=suiteSky(room-vec3(uSuites.x,0.,0.),uSuites.w);
    hall*=suiteSky(room-vec3(uSuites.y,0.,0.),3.7);
  }
  return mix(hall,1.,smoothstep(uOpenings.x-1.6,uOpenings.x,p.y));
}
vec3 environmentFill(vec3 n){
  float facing=dot(n,uReflector.xyz);
  vec3 disc=uReflectorTint*uReflector.w*max(0.,.18+.72*facing);
  vec3 hemisphere=mix(uGroundFill,uSkyFill,clamp(.5+.5*dot(n,uFillUp.xyz),0.,1.));
  return vec3(.009,.012,.019)+disc+hemisphere;
}
`;
