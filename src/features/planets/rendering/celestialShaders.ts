import { planetOcclusion } from '@/engine/rendering/planetCover';
import { lodDither } from '@/engine/rendering/renderLod';
import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { fallbackSurface } from './celestialPalette';
import { urbanIrradiance } from './cityGlow';
import { cloudField } from './cloudMaterial';
import { stellarShadow } from './stellarLighting';
import { stormField } from './stormField';
import { waterOptics } from './waterOptics';

const vertex = (solid: boolean) => /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uRadius;
  ${solid ? 'uniform samplerCube uSurfaceMap,uFineSurfaceMap; uniform float uUseSurfaceMap,uFineSurface,uReliefRatio;' : ''}
  varying vec3 vLocal, vBody, vWorld, vNormalWorld;
  varying float vViewDepth;
  void main() {
    vLocal = position;
    vec3 p = position;
    ${solid ? 'if (uUseSurfaceMap > 0.) { vec3 direction = normalize(position); float h = texture(uSurfaceMap,direction).a; if(uFineSurface > 0.) h=mix(h,texture(uFineSurfaceMap,direction).a,uFineSurface); p *= 1. + h * uReliefRatio * uUseSurfaceMap; }' : ''}
    vBody = mat3(modelMatrix) * p / uRadius;
    vec4 world = modelMatrix * vec4(p, 1.);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
    vViewDepth = gl_Position.w;
    #include <logdepthbuf_vertex>
  }
`;

export const celestialVertex = vertex(false);
export const solidSurfaceVertex = vertex(true);

export const surfaceFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform vec3 uA,uB,uC,uLight,uStarlight;
  uniform float uSeed,uUseSurfaceMap,uFineSurface,uReliefRatio,uClouds,uPattern,uTerrainWeight;
  uniform samplerCube uSurfaceMap,uFineSurfaceMap;
  varying vec3 vLocal,vWorld,vNormalWorld,vBody;
  ${lodDither}
  ${celestialNoise}
  ${fallbackSurface}
  ${cloudField}
  ${atmosphereScattering}
  ${stellarShadow}
  vec4 surfaceTexel(vec3 p) {
    if(uFineSurface>=1.) return textureCube(uFineSurfaceMap,p);
    vec4 texel=textureCube(uSurfaceMap,p);
    if(uFineSurface>0.) texel=mix(texel,textureCube(uFineSurfaceMap,p),uFineSurface);
    return texel;
  }
  void main() {
    #include <logdepthbuf_fragment>
    if (uTerrainWeight > 0. && lodNoise() < uTerrainWeight) discard;
    vec3 p = normalize(vLocal);
    vec3 radial = normalize(vNormalWorld);
    vec3 normal = radial;
    vec3 color = vec3(0.);
    if(uUseSurfaceMap<1.) color = fallbackSurface(p);
    float volcanic = 0.;
    if (uUseSurfaceMap > 0.) {
      vec4 texel = surfaceTexel(p);
      color = mix(color,texel.rgb,uUseSurfaceMap);
      // Recover macro-slope from the same elevation used by the globe geometry.
      vec3 east = normalize(cross(abs(p.y) > .95 ? vec3(1.,0.,0.) : vec3(0.,1.,0.),p));
      vec3 north = cross(p,east);
      float stepSize = max(.007,length(fwidth(p))*1.5);
      float dx = surfaceTexel(normalize(p + east*stepSize)).a
        - surfaceTexel(normalize(p - east*stepSize)).a;
      float dy = surfaceTexel(normalize(p + north*stepSize)).a
        - surfaceTexel(normalize(p - north*stepSize)).a;
      // Convert local directions using the radial-to-world frame reconstructed by derivatives.
      vec3 dp1 = dFdx(vBody), dp2 = dFdy(vBody);
      vec3 g1 = dFdx(p), g2 = dFdy(p);
      vec3 tangent = (dot(g1,east)*dp1 + dot(g2,east)*dp2) /
        max(1e-10, dot(g1,g1)+dot(g2,g2));
      vec3 bitangent = (dot(g1,north)*dp1 + dot(g2,north)*dp2) /
        max(1e-10, dot(g1,g1)+dot(g2,g2));
      normal = normalize(radial - (tangent*dx+bitangent*dy) * uReliefRatio / stepSize * uUseSurfaceMap);
      if (uPattern > 2.5 && uPattern < 3.5) volcanic = max(0.,color.r - color.g*2.7)*.4*uUseSurfaceMap;
    }
    float mu=dot(radial,uLight);
    float direct = max(0.,dot(normal,uLight))*eclipseAt(vBody,uLight)*solarDisc(mu,length(vBody)-1.);
    float day = max(0.,dot(radial,uLight));
    float shadow = uClouds > .05 ? cloudShadowAt(p,uSeed,uAnimation,uClouds) : 0.;
    vec3 ambient = vec3(.034) + uRayleigh*(.055 + day*.13);
    vec3 tint=mix(vec3(1.7,.54,.22),vec3(1.),smoothstep(-.015,.25,mu));
    color *= ambient + reflectedLight(radial,normal)*(1.-smoothstep(.0,.32,mu))
      + direct * uLightData.x * uStarlight * tint * (1.-.40*shadow) * 1.30;
    color += uC * volcanic;
    color = aerialPerspective(color,vBody-uAirEye,uLight);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const oceanFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  ${planetOcclusion}
  uniform vec3 uWater, uShallows, uLight, uStarlight;
  ${urbanIrradiance}
  uniform float uRadius, uWaterRadius, uSeaRadius, uUseSurfaceMap, uFineSurface, uReliefRatio, uWaterDetail;
  uniform vec4 uLakeShape;
  uniform vec3 uLakeLong;
  uniform vec4 uLakeCross;
  uniform float uLakeDepth, uTerrainWeight,uAerial;
  ${waterOptics}
  ${celestialNoise}
  ${stormField}
  uniform float uClouds,uSeed;
  varying vec3 vBody;
  varying float vViewDepth;
  ${atmosphereScattering}
  ${stellarShadow}
  ${lodDither}
  // Same cross-section as basinFloor in the shared geographic sampler.
  float basinDepth(vec3 local) {
    float along = dot(local,uLakeLong)*uRadius/uLakeShape.w;
    float across = dot(local,uLakeCross.xyz)*uRadius/uLakeShape.w;
    float azimuth = atan(across,along);
    float phase = uLakeCross.w;
    float rim = 1.+.17*sin(azimuth*3.+phase)+.105*cos(azimuth*5.-phase)+.048*sin(azimuth*8.+phase*.7);
    float bed = length(vec2(along,across))/rim;
    return uLakeDepth*(1.-smoothstep(.14,.89,bed))-min(uLakeDepth,64.)*smoothstep(.7,1.12,bed);
  }
  void main() {
    // At low altitude the cap must have resolved banks beneath it during a cold handoff.
    if(uLakeDepth>0. && uTerrainWeight<1.) {
      float distant = smoothstep(.026,.12,length(uAirEye)-1.);
      if(lodNoise()>=mix(uTerrainWeight,1.,distant)) discard;
    }
    vec3 delta = vBody-uAirEye;
    vec3 ray = normalize(delta);
    vec2 hit = sphereInterval(uAirEye,ray,uWaterRadius);
    float t = hit.x > 0. ? hit.x : hit.y;
    if (hit.y <= hit.x || t <= 0. || behindPlanetCover(ray*(t*uRadius))) discard;
    #if defined(USE_LOGARITHMIC_DEPTH_BUFFER) && !defined(WATER_SHADE)
      // Match the r182 camera-depth branch used by the terrain shader.
      gl_FragDepth = log2(1. + vViewDepth * t / length(delta)) * logDepthBufFC * .5;
    #endif
    #ifdef SYNTHETIC_VISION
      gl_FragColor=visionGrid(cameraPosition+ray*(t*uRadius),true);
    #elif defined(WATER_DEPTH)
      gl_FragColor = vec4(0.);
    #else
    vec3 point = uAirEye + t*ray;
    vec3 radial = normalize(point);
    vec3 view = -ray;
    float distance = t*uRadius;
    vec3 local = uBodyFromWorld * radial;
    vec3 q = local * uRadius;
    vec3 d1 = vec3(.061,.041,.073), d2 = vec3(-.192,.114,.131), d3 = vec3(.389,.565,-.442);
    float phase = uAnimation.x;
    float group = sin(dot(q,vec3(.009,-.017,.006)) - phase*.14);
    float swellPhase = dot(q,d1) + phase*.79 + group*1.64;
    float capPhase = dot(q,d2) - phase*1.14 + sin(swellPhase)*.97 - group*1.3;
    float swell = sin(swellPhase) * (1.-smoothstep(.42,1.8,fwidth(swellPhase)));
    float cap = .5 + .5*sin(capPhase) * (1.-smoothstep(.38,1.55,fwidth(capPhase)));
    float detail = 1.-smoothstep(220.,5800.,distance);
    float ripplePhase = dot(q,d3) + phase*2.7 + cap;
    float ripple = sin(ripplePhase) * (1.-smoothstep(.58,2.1,fwidth(ripplePhase)));
    vec3 crossSea=vec3(.119,-.161,.173);
    float crossPhase=dot(q,crossSea)-phase*.62+group*1.1;
    float crossWave=sin(crossPhase)*(1.-smoothstep(.52,1.92,fwidth(crossPhase)));
    vec3 gradients = d1*swell*.18 + d2*(cap-.5)*.115 +
      (d3*ripple*.029 + crossSea*crossWave*.13)*uWaterDetail;
    if(uLakeDepth>0.) gradients *= .53;
    gradients -= local*dot(gradients,local);
    vec3 normal = normalize(radial + transpose(uBodyFromWorld)*gradients*detail);
    float day = max(0.,dot(radial,uLight))*eclipseAt(point,uLight)*uLightData.x;
    float fresnel = .0204 + .9796*pow(1.-clamp(dot(normal,view),0.,1.),5.);
    float reflection = max(0.,dot(reflect(-uLight,normal),view));
    float sun = pow(reflection,mix(204.,91.,detail)) +
      pow(reflection,31.)*(.06 + .055*detail);
    float daylight = smoothstep(-.06,.35,dot(radial,uLight));
    vec3 mirrorRay = reflect(ray,normal);
    float horizon = 1.-smoothstep(.0,.68,max(0.,dot(mirrorRay,radial)));
    vec3 reflected = mix(vec3(.006,.016,.034),
      mix(vec3(.043,.16,.265),vec3(.385,.576,.658),horizon)+uRayleigh*.28, daylight);
    float mirrorWeight = smoothstep(.14,.68,uWaterDetail)*uUseSurfaceMap
      *(1.-smoothstep(1450.,4700.,distance))*smoothstep(.064,.35,fresnel);
    if(mirrorWeight>.012)
      reflected = mix(reflected,reflectedLandscape(local*uWaterRadius,uBodyFromWorld*mirrorRay,
        reflected,daylight),mirrorWeight*.95);
    float shallows = 0.;
    float foam = 0.;
    float depth = 1e4;
    if (uLakeDepth > 0.) {
      depth = basinDepth(local);
      if (depth < -1.6) discard;
    } else if (uUseSurfaceMap > 0.) {
      float floorHeight = surfaceTexel(local).a * uReliefRatio;
      depth = (uWaterRadius-1.-floorHeight)*uRadius;
    }
    float height=(length(uAirEye)-uSeaRadius)*uRadius;
    float aerial=uAerial*(1.-smoothstep(16000.,29000.,height));
    if (uLakeDepth <= 0.) {
      depth = waterDepthAt(local,depth);
      // A filtered atlas can read dry over a visible sea fragment at an island.
      // Keep that overlap shallow until the finer bathymetry is resident.
      depth=mix(depth,max(0.,depth),aerial);
    }
    shallows = exp(-max(0., depth) * .023) * smoothstep(-18.,5.,depth);
    float surf = (1.-smoothstep(2.,13.,depth))*smoothstep(-2.,2.,depth);
    foam = surf * smoothstep(.55,.88,cap+.07*ripple) * (1.-smoothstep(680.,4600.,distance));
    if(uLakeDepth>0.) foam *= .09;
    float bedLight = .94 + .13 * smoothstep(.15,.86,swell*.27+cap*.66+crossWave*.23) * detail;
    vec3 shallowColor = mix(uShallows * bedLight, uShallows * vec3(1.09,1.08,.88),surf * .40);
    vec3 water = mix(uWater*.71,shallowColor,shallows*.92)
      * (.073 + day*.88) * (.96 + swell*.065*detail);
    vec3 glint = mix(vec3(1.,.51,.23),vec3(1.,.95,.85),daylight);
    vec3 color = mix(water,reflected,fresnel) + sun * day * uStarlight * glint * .93;
    if(daylight<.98 && uCityCount>0)color+=vec3(.22,.072,.012)*urbanLight(local,uRadius)*(1.-daylight)*(.62+.31*swell);
    float lunar=pow(max(0.,dot(reflect(normalize(point-uAirEye),normal),uBounce.xyz)),85.);
    color+=reflectedLight(radial,normal)*(.08+lunar*2.1)*(1.-daylight);
    color = mix(color,vec3(.71,.85,.82)*(.26+.58*day),foam*.62);
    if(aerial>0. && uLakeDepth<=0.) {
      float current=cloudNoiseAt(q/1460.);
      float shoal=cloudNoiseAt(q/305.+current*1.14);
      float chop=cloudNoiseAt(q/69.+shoal*1.38);
      float shelf=exp(-max(0.,depth)*.016)*smoothstep(-16.,3.,depth);
      float breaker=1.-smoothstep(1.,7.+chop*5.,abs(depth-3.-shoal*3.));
      float rippleBand=.5+.5*cos(depth*1.51+shoal*4.+chop*6.-phase*.58);
      rippleBand=mix(rippleBand,.5,smoothstep(.45,1.85,fwidth(depth)));
      vec3 lagoon=mix(uWater*.62,uShallows*vec3(.69,1.22,1.18),shelf);
      lagoon*=.79+current*.2+shoal*.18+chop*.13;
      lagoon*=vec3(.038,.107,.196)+day*.92;
      vec3 whitecap=vec3(.61,.93,.91)*(.042+.68*day);
      lagoon=mix(lagoon,whitecap,breaker*(.19+.76*rippleBand)*smoothstep(.12,.75,chop+.18));
      lagoon+=vec3(.011,.06,.085)*breaker*(1.-daylight);
      color=mix(color,lagoon,aerial*(1.-fresnel)*.76);
      color+=aerial*vec3(.009,.022,.038)*(1.-daylight)*(.35+current);
    }
    if(daylight>0. && uClouds>0. && height<95000.) {
      vec3 caster=normalize(local+uBodyFromWorld*uLight*(2200./uRadius)/max(.26,dot(radial,uLight)));
      float shade=bankShadow(caster,uRadius,uSeed,uAnimation,uClouds);
      color*=1.-.41*daylight*shade*(1.-smoothstep(53000.,95000.,height));
    }
    color = aerialPerspective(color,t*ray,uLight);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #endif
  }
`;
