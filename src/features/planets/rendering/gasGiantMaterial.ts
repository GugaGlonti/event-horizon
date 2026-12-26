import { atmosphereScattering } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { cloudNoise } from './cloudNoise';
import { ringProfile } from './ringMaterial';
import { stellarShadow } from './stellarLighting';

export const gasGiantBelts = /* glsl */ `
  vec3 vortex(vec3 p, vec3 axis, float spin, float stretch) {
    vec3 east = normalize(cross(vec3(0.,1.,0.),axis));
    vec3 north = cross(axis,east);
    vec2 offset = vec2(dot(p,east),dot(p,north)*stretch);
    float strength = exp(-dot(offset,offset)*spin)*smoothstep(.72,.93,dot(axis,p));
    float angle = strength * 2.9;
    vec2 spiral = mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*offset;
    return p + (spiral.x-offset.x)*east + (spiral.y-offset.y)*north/stretch;
  }
  vec3 gasGiantBelts(vec3 p, float time, out float jet, out vec3 warped,
                     out float filaments, out float oval, out float wall) {
    float lat = asin(clamp(p.y,-1.,1.));
    jet = sin(lat*23.+sin(lat*9.)*1.6);
    vec3 flow = axialDrift(p, time*(.00036*jet+.00015));
    float phase = uSeed * .91;
    vec3 storm = normalize(vec3(sin(phase),.34,cos(phase)));
    vec3 minor = normalize(vec3(cos(phase*1.6),-.55,sin(phase*1.6)));
    warped = vortex(vortex(flow,storm,38.,1.9),minor,110.,1.3);
    vec3 turbulence = vec3(warped.x*7.,warped.y*29.,warped.z*7.) + uSeed;
    filaments = fbm(turbulence + vec3(0.,fbm(warped*10.+uSeed)*2.,0.));
    float belt = sin(lat*29. + sin(lat*7.4)*1.8 + warped.y*6. + filaments*2.7);
    float wisps = noise3(turbulence * 3.2);
    vec3 color = mix(uA,uB,smoothstep(-.83,.78,belt)*(.70 + filaments*.30));
    color = mix(color,uC,smoothstep(.57,.94,filaments) * (.45+.40*wisps));
    vec3 east = normalize(cross(vec3(0.,1.,0.),storm));
    vec3 north = cross(storm,east);
    vec2 stormXY = vec2(dot(flow,east),dot(flow,north)*1.8);
    float radius = length(stormXY);
    oval = (1.-smoothstep(.14,.28,radius))*smoothstep(.80,.95,dot(flow,storm));
    float whirl = .5+.5*sin(radius*99. + atan(stormXY.y,stormXY.x)*2. + filaments*4.
      - time*.022);
    wall = smoothstep(.026,.078,radius) * whirl;
    color = mix(color, mix(uA*vec3(1.28,.72,.49),uC,wall*.78), oval*.91);
    float poles = smoothstep(.80,.98,abs(p.y));
    color = mix(color,mix(uA*.55,uB,fbm(flow*27.+uSeed)),poles*.78);
    return color;
  }
`;

export const gasGiantFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform vec3 uA,uB,uC,uLight,uStarlight,uRingNormal,uLocalSun;
  uniform vec2 uRingRange;
  uniform float uSeed,uRadius;
  ${cloudNoise}
  varying vec3 vLocal,vWorld,vBody,vNormalWorld;
  ${celestialNoise}
  ${ringProfile}
  ${stellarShadow}
  ${atmosphereScattering}
  ${gasGiantBelts}
  void main() {
    #include <logdepthbuf_fragment>
    vec3 p = normalize(vLocal);
    float jet, filaments, oval, wall;
    vec3 warped;
    vec3 color = gasGiantBelts(p, uAnimation.x, jet, warped, filaments, oval, wall);
    // Resolve the existing jet field into banks of high cloud as a pilot approaches.
    float height=(length(uAirEye)-1.)*uRadius;
    float aerial=smoothstep(500.,3400.,height)*(1.-smoothstep(64000.,93000.,height));
    if(aerial>0.) {
      vec3 jetPoint=warped*vec3(89.,286.,89.)+filaments*3.2;
      float plume=cloudNoiseAt(jetPoint);
      float cap=cloudNoiseAt(jetPoint*3.9+plume*1.6);
      float curl=cloudNoiseAt(jetPoint*10.6+cap*1.28);
      float billow=smoothstep(.22,.80,plume*.42+cap*.36+curl*.22);
      // Grazing light separates the high, faster streamers from the belts.
      vec3 shear=jetPoint*vec3(.72,1.28,.72)+vec3(uAnimation.x*.011,0.,0.);
      float tuft=textureLod(uCloudNoise,(shear+cap)*.09375,0.).g;
      vec3 offset=axialDrift(uLocalSun,uAnimation.x*(.00036*jet+.00015));
      float shelter=textureLod(uCloudNoise,(shear+cap+offset*.47)*.09375,0.).g;
      float crest=smoothstep(.40,.81,tuft*.64+cap*.36);
      color*=mix(1.,.53+billow*.75+.42*(tuft-shelter),aerial);
      color=mix(color,uC,aerial*crest*.32);
      color=mix(color,uC,aerial*billow*billow*(.21+oval*.28));
    }
    vec3 normal = normalize(vNormalWorld);
    float day = smoothstep(-.065,.97,dot(normal,uLight));
    float ringShadow = ringTransmission(vBody,uLight,uRingNormal,uRingRange);
    color *= .046 + uLightData.x * day * ringShadow * eclipseAt(vBody,uLight) * uStarlight * 1.22;
    float stormLight=pow(max(0.,sin(uAnimation.x*.51+uSeed)),18.);
    color+=vec3(.21,.32,.56)*stormLight*oval*wall*(1.-day);
    color = aerialPerspective(color,vBody-uAirEye,uLight);
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
