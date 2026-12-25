import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { cloudField } from './cloudMaterial';
import { stellarShadow } from './stellarLighting';

const vertex = (solid: boolean) => /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float uRadius;
  ${solid ? 'uniform samplerCube uSurfaceMap; uniform float uUseSurfaceMap,uReliefRatio;' : ''}
  varying vec3 vLocal, vBody, vWorld, vNormalWorld;
  varying float vViewDepth;
  void main() {
    vLocal = position;
    vec3 p = position;
    ${solid ? 'if (uUseSurfaceMap > .5) p *= 1. + texture(uSurfaceMap, normalize(position)).a * uReliefRatio;' : ''}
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
  uniform float uSeed,uUseSurfaceMap,uReliefRatio,uClouds,uPattern;
  uniform samplerCube uSurfaceMap;
  varying vec3 vLocal,vWorld,vNormalWorld,vBody;
  ${celestialNoise}
  ${cloudField}
  ${atmosphereScattering}
  ${stellarShadow}
  void main() {
    #include <logdepthbuf_fragment>
    vec3 p = normalize(vLocal);
    vec3 radial = normalize(vNormalWorld);
    vec3 normal = radial;
    vec3 color;
    float volcanic = 0.;
    if (uUseSurfaceMap > .5) {
      vec4 texel = textureCube(uSurfaceMap,p);
      color = texel.rgb;
      // Recover macro-slope from the same elevation used by the globe geometry.
      vec3 east = normalize(cross(abs(p.y) > .95 ? vec3(1.,0.,0.) : vec3(0.,1.,0.),p));
      vec3 north = cross(p,east);
      float stepSize = max(.007,length(fwidth(p))*1.5);
      float dx = textureCube(uSurfaceMap,normalize(p + east*stepSize)).a
        - textureCube(uSurfaceMap,normalize(p - east*stepSize)).a;
      float dy = textureCube(uSurfaceMap,normalize(p + north*stepSize)).a
        - textureCube(uSurfaceMap,normalize(p - north*stepSize)).a;
      // Convert local directions using the radial-to-world frame reconstructed by derivatives.
      vec3 dp1 = dFdx(vBody), dp2 = dFdy(vBody);
      vec3 g1 = dFdx(p), g2 = dFdy(p);
      vec3 tangent = (dot(g1,east)*dp1 + dot(g2,east)*dp2) /
        max(1e-10, dot(g1,g1)+dot(g2,g2));
      vec3 bitangent = (dot(g1,north)*dp1 + dot(g2,north)*dp2) /
        max(1e-10, dot(g1,g1)+dot(g2,g2));
      normal = normalize(radial - (tangent*dx+bitangent*dy) * uReliefRatio / stepSize);
      if (uPattern > 2.5 && uPattern < 3.5) volcanic = max(0.,color.r - color.g*2.7)*.4;
    } else {
      float coarse = fbm(p*6.+uSeed);
      color = mix(uA,uB,smoothstep(.22,.80,coarse));
      color = mix(color,uC,smoothstep(.74,.97,abs(p.y))*.65);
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
  uniform float uRadius, uWaterRadius, uUseSurfaceMap, uReliefRatio;
  uniform samplerCube uSurfaceMap;
  uniform mat3 uBodyFromWorld;
  varying vec3 vBody;
  varying float vViewDepth;
  ${atmosphereScattering}
  ${stellarShadow}
  void main() {
    vec3 delta = vBody-uAirEye;
    vec3 ray = normalize(delta);
    vec2 hit = sphereInterval(uAirEye,ray,uWaterRadius);
    float t = hit.x > 0. ? hit.x : hit.y;
    if (hit.y <= hit.x || t <= 0.) discard;
    #if defined(USE_LOGDEPTHBUF)
      gl_FragDepth = log2(1. + vViewDepth * t / length(delta)) * logDepthBufFC * .5;
    #endif
    vec3 point = uAirEye + t*ray;
    vec3 radial = normalize(point);
    vec3 view = -ray;
    float distance = t*uRadius;
    vec3 q = radial * uRadius;
    vec3 swell = vec3(
      sin(dot(q,vec3(.091,.123,.082)) + uAnimation.x*.74),
      sin(dot(q,vec3(.213,-.082,.141)) - uAnimation.x*1.1),
      sin(dot(q,vec3(-.302,.086,.232)) + uAnimation.x*1.46));
    float detail = 1.-smoothstep(450.,4800.,distance);
    float grain = sin(dot(q,vec3(.59,.43,-.39)) + uAnimation.x*2.2);
    vec3 normal = normalize(radial + (swell + grain*.31)*detail*.049);
    float day = max(0.,dot(radial,uLight))*eclipseAt(point,uLight)*uLightData.x;
    float fresnel = .0204 + .9796*pow(1.-clamp(dot(normal,view),0.,1.),5.);
    float sun = pow(max(0.,dot(reflect(-uLight,normal),view)),mix(410.,160.,detail));
    vec3 reflected = mix(vec3(.008,.028,.052), vec3(.038,.125,.23)+uRayleigh*.32, clamp(day,0.,1.));
    float shallows = 0.;
    if (uUseSurfaceMap > .5) {
      float floorHeight = textureCube(uSurfaceMap,uBodyFromWorld*radial).a * uReliefRatio;
      shallows = 1.-smoothstep(.0,90./uRadius,max(0.,uWaterRadius-1.-floorHeight));
    }
    vec3 water = mix(uWater,uWater*vec3(1.45,1.56,1.24),shallows*.62)
      * (.07 + day*.77) * (.93 + swell.x*.07*detail);
    vec3 color = mix(water,reflected,fresnel) + sun * day * uStarlight * 1.25;
    color = aerialPerspective(color,t*ray,uLight);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
