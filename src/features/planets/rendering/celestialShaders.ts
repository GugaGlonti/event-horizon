import { lodDither } from '@/engine/rendering/renderLod';
import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { cloudField } from './cloudMaterial';
import { stellarShadow } from './stellarLighting';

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
    if(uUseSurfaceMap<1.) {
      float coarse = fbm(p*6.+uSeed);
      color = mix(uA,uB,smoothstep(.22,.80,coarse));
      color = mix(color,uC,smoothstep(.74,.97,abs(p.y))*.65);
    }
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
    float direct = max(0.,dot(normal,uLight))*eclipseAt(vBody,uLight);
    float day = max(0.,dot(radial,uLight));
    float shadow = uClouds > .05 ? smoothstep(.60-uClouds*.25,.85-uClouds*.25,cloudMacro(p,uSeed,uAnimation.x*.00066)) : 0.;
    vec3 ambient = vec3(.034) + uRayleigh*(.055 + day*.13);
    color *= ambient + direct * uLightData.x * uStarlight * (1.-.40*shadow) * 1.30;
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
  uniform vec3 uWater, uLight, uStarlight;
  uniform float uRadius, uWaterRadius, uUseSurfaceMap, uFineSurface, uReliefRatio, uWaterDetail;
  uniform samplerCube uSurfaceMap,uFineSurfaceMap;
  uniform mat3 uBodyFromWorld;
  varying vec3 vBody;
  varying float vViewDepth;
  ${atmosphereScattering}
  ${stellarShadow}
  vec4 surfaceTexel(vec3 p) {
    if(uFineSurface>=1.) return textureCube(uFineSurfaceMap,p);
    vec4 texel=textureCube(uSurfaceMap,p);
    if(uFineSurface>0.) texel=mix(texel,textureCube(uFineSurfaceMap,p),uFineSurface);
    return texel;
  }
  void main() {
    vec3 delta = vBody-uAirEye;
    vec3 ray = normalize(delta);
    vec2 hit = sphereInterval(uAirEye,ray,uWaterRadius);
    float t = hit.x > 0. ? hit.x : hit.y;
    if (hit.y <= hit.x || t <= 0.) discard;
    #if defined(USE_LOGARITHMIC_DEPTH_BUFFER)
      // Match the r182 camera-depth branch used by the terrain shader.
      gl_FragDepth = log2(1. + vViewDepth * t / length(delta)) * logDepthBufFC * .5;
    #endif
    vec3 point = uAirEye + t*ray;
    vec3 radial = normalize(point);
    vec3 view = -ray;
    float distance = t*uRadius;
    vec3 local = uBodyFromWorld * radial;
    vec3 q = local * uRadius;
    vec3 d1 = vec3(.082,.045,.128), d2 = vec3(-.263,.132,.178), d3 = vec3(.487,.612,-.558);
    float phase = uAnimation.x;
    float group = sin(dot(q,vec3(.014,-.023,.011)) - phase*.14);
    float swell = sin(dot(q,d1) + phase*.79 + group*.81);
    float cap = .5 + .5*sin(dot(q,d2) - phase*1.14 + swell*.62 - group*.52);
    float detail = 1.-smoothstep(220.,5800.,distance);
    float ripple = sin(dot(q,d3) + phase*2.7 + cap);
    vec3 gradients = d1*swell*.32 + d2*(cap-.5)*.24 + d3*ripple*.036*uWaterDetail;
    gradients -= local*dot(gradients,local);
    vec3 normal = normalize(radial + transpose(uBodyFromWorld)*gradients*detail);
    float day = max(0.,dot(radial,uLight))*eclipseAt(point,uLight)*uLightData.x;
    float fresnel = .0204 + .9796*pow(1.-clamp(dot(normal,view),0.,1.),5.);
    float reflection = max(0.,dot(reflect(-uLight,normal),view));
    float sun = pow(reflection,mix(204.,91.,detail)) +
      pow(reflection,31.)*(.06 + .055*detail);
    vec3 reflected = mix(vec3(.008,.025,.048), vec3(.026,.096,.16)+uRayleigh*.34, clamp(day,0.,1.));
    float shallows = 0.;
    float foam = 0.;
    if (uUseSurfaceMap > 0.) {
      float floorHeight = surfaceTexel(local).a * uReliefRatio;
      float depth = (uWaterRadius-1.-floorHeight)*uRadius;
      shallows = (1.-smoothstep(2.,86.,depth))*smoothstep(-6.,1.,depth);
      float surf = (1.-smoothstep(2.,11.,depth))*smoothstep(-.5,2.,depth);
      foam = surf * uUseSurfaceMap * smoothstep(.53,.87,cap+.07*ripple) * (1.-smoothstep(680.,6400.,distance));
    }
    vec3 shallowColor = mix(uWater*vec3(1.05,1.70,1.35), vec3(.055,.20,.14),.34);
    vec3 water = mix(uWater,shallowColor,shallows*.83)
      * (.075 + day*.85) * (.93 + swell*.072*detail);
    vec3 color = mix(water,reflected,fresnel) + sun * day * uStarlight * .93;
    color = mix(color,vec3(.69,.78,.76)*(.21+.60*day),foam*.40);
    color = aerialPerspective(color,t*ray,uLight);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
