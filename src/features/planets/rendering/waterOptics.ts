import { regionalSampling } from './regionalSampling';
/** Shared orbital and local bathymetry for the sea, inland lakes and moving water. */
export const waterOptics = /* glsl */ `
  uniform samplerCube uSurfaceMap,uFineSurfaceMap;
  uniform mat3 uBodyFromWorld;
  ${regionalSampling}
  vec4 surfaceTexel(vec3 p) {
    if(uFineSurface>=1.) return textureCube(uFineSurfaceMap,p);
    vec4 texel=textureCube(uSurfaceMap,p);
    if(uFineSurface>0.) texel=mix(texel,textureCube(uFineSurfaceMap,p),uFineSurface);
    return texel;
  }
  float regionalDepth(sampler2D source, vec4 east, vec3 north, vec3 p, float fallback) {
    vec2 uv;
    float mask=regionalUV(east,north,p,uv);
    if(mask<=0.)return fallback;
    vec2 channels=texture2D(source,uv).rg;
    float depth = dot(channels,vec2(65280.,255.))*.125-4096.;
    return mix(fallback,depth,mask);
  }
  float waterDepthAt(vec3 local, float fromAtlas) {
    float depth = regionalDepth(uRegionTexture,uRegionEast,uRegionNorth,local,fromAtlas);
    if (uRegionBlend < 1.) {
      float oldDepth = regionalDepth(uRegionPrevious,uRegionOldEast,uRegionOldNorth,local,fromAtlas);
      return mix(oldDepth,depth,uRegionBlend);
    }
    return depth;
  }

  vec3 reflectedLandscape(vec3 origin, vec3 ray, vec3 sky, float daylight) {
    vec3 bounced = vec3(0.);
    float coverage = 0.;
    float travel = 125.;
    for (int step=0; step<5; ++step) {
      vec3 point = origin + ray*(travel/uRadius);
      float radiusAt = length(point);
      vec3 direction = point/max(1e-8,radiusAt);
      vec4 source = surfaceTexel(direction);
      float seaDepth = (uSeaRadius-1.-source.a*uReliefRatio)*uRadius;
      float height = uSeaRadius-waterDepthAt(direction,seaDepth)/uRadius;
      float woods = smoothstep(.009,.058,source.g-max(source.r,source.b));
      float ridge = (height-radiusAt)*uRadius+woods*15.;
      float shape = smoothstep(-21.-travel*.011,15.+travel*.0075,ridge)*(1.-coverage);
      if (shape > .002) {
        vec3 pigment = mix(source.rgb,source.rgb*vec3(.50,.67,.67),woods*.64);
        float fade = 1.-exp(-travel*.00029);
        vec3 color = mix(pigment*(.085+.54*daylight),sky,fade*.56);
        bounced+=shape*color;
        coverage+=shape;
        if (coverage >= .98) break;
      }
      travel *= 2.45;
    }
    return bounced+sky*(1.-coverage);
  }
`;
