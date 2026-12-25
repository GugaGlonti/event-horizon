import { WEATHER_CELL } from '@/engine/planetary/environment';
import { raySphere } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';
import { cloudNoise } from './cloudNoise';

export const cloudField = /* glsl */ `
  ${cloudNoise}
  float cloudFront(vec3 p,float phase) {
    float broad = sin(phase+dot(p,vec3(${WEATHER_CELL.prevailing.map((v) => v.toFixed(1))})));
    float front = sin(phase*2.+dot(p,vec3(${WEATHER_CELL.fronts.map((v) => v.toFixed(1))})));
    return clamp((broad+front*(1.-broad*broad)*${WEATHER_CELL.frontWeight}-${WEATHER_CELL.threshold})
      /(1.-${WEATHER_CELL.threshold}),0.,1.);
  }
  float cloudMacro(vec3 p, float seed, float time) {
    p = axialDrift(p, time + .18 * p.y);
    float weather = cloudNoiseAt(p * 4.7 + seed);
    vec3 warp = vec3(cloudNoiseAt(p * 7. + seed), weather, cloudNoiseAt(p * 7. + seed + 17.)) - .5;
    return .69 * cloudNoiseAt(p * 15. + warp * 1.8 + seed) + .31 * weather;
  }
  float cloudShadowAt(vec3 p, float seed, vec2 clock, float cover) {
    float storm = cloudFront(p,clock.y);
    float field = cloudMacro(p, seed+5.2, clock.x*.00066);
    float edge = .68-cover*.23-storm*.15;
    return smoothstep(edge,edge+.18,field) * (.79+.21*storm);
  }
`;

export const cloudFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform vec3 uCloudEye, uLocalSun, uStarlight, uColor, uCloudPaint;
  uniform float uCloudTop, uClouds, uSeed, uGroundRadius, uDust, uCloudStyle, uCloudQuality;
  varying vec3 vLocal;
  varying float vViewDepth;
  ${raySphere}
  ${celestialNoise}
  ${cloudField}
  void main() {
    vec3 delta = vLocal * (1. + uCloudTop) - uCloudEye;
    vec3 ray = normalize(delta);
    vec2 outer = sphereInterval(uCloudEye, ray, 1. + uCloudTop);
    if (outer.y <= max(0., outer.x)) discard;
    vec2 ground = sphereInterval(uCloudEye, ray, uGroundRadius);
    float limit = ground.x > 0. && ground.x < ground.y ? ground.x : outer.y;
    float depth = outer.y;
    float opacity = 0.;
    vec3 color = vec3(0.);
    vec2 upperBase = sphereInterval(uCloudEye, ray, 1. + uCloudTop * .88);
    vec2 lowerTop = sphereInterval(uCloudEye, ray, 1. + uCloudTop * .79);
    vec2 lowerBase = sphereInterval(uCloudEye, ray, 1. + uCloudTop * mix(.47,.63,step(.5,uCloudStyle)));
    // Concentric layers share a ray midpoint. Near intervals run from outer to
    // inner and far intervals run from inner to outer, even when starting inside.
    for (int layer = 0; layer < 4; layer++) {
      if(opacity>.97) break;
      bool highLayer=layer==0||layer==3;
      bool nearSide=layer<2;
      vec2 top=highLayer?outer:lowerTop;
      vec2 base=highLayer?upperBase:lowerBase;
      bool hitsBase=base.y>base.x;
      if(!nearSide && !hitsBase) continue;
      float a=max(0.,nearSide?top.x:base.y);
      float stop=min(limit,top.y);
      float b=nearSide && hitsBase?min(stop,base.x):stop;
      if(b<=a) continue;
      float upper=highLayer?1.:.79;
      float lower=highLayer?.88:mix(.47,.63,step(.5,uCloudStyle));
      float drift=uAnimation.x*(highLayer?.00034:.00066);
      float seed=uSeed+(highLayer?0.:5.2);
      float startField=cloudMacro(normalize(uCloudEye+(a+.24*(b-a))*ray),seed,drift);
      float endField=cloudMacro(normalize(uCloudEye+(a+.76*(b-a))*ray),seed,drift);
      // At zero refinement the two samples within each pair coincide. Expanding
      // their separation introduces more shape without changing the coverage field.
      float spread=smoothstep(.38,.87,uCloudQuality);
      int sampleCount=spread>0.?4:2;
      float ds=(b-a)/float(sampleCount);
      for(int i=0;i<4;i++) {
          if(i>=sampleCount) break;
          float fraction=sampleCount==2 ? (float(i)+.5)*.5
            : (float(i/2)+.5+(i%2==0?-.25:.25)*spread)*.5;
          float t=a+fraction*(b-a);
          vec3 point=uCloudEye+t*ray;
          vec3 p=normalize(point);
          float middle=(length(point)-1.)/uCloudTop;
          vec3 wind=axialDrift(point,drift);
          vec3 volume=wind*(highLayer?93.:76.)+seed;
          if(highLayer||uCloudStyle>.5) volume.y*=.44;
          float field=mix(startField,endField,smoothstep(.15,.85,fraction));
          float billows=cloudNoiseAt(volume);
          float wisps=mix(billows,cloudNoiseAt(volume*3.93+billows*1.7),.29);
          if(uCloudQuality>.68) {
            float threads=cloudNoiseAt(volume*2.03+5.17);
            wisps=mix(wisps,threads,smoothstep(.68,1.,uCloudQuality)*.22);
          }
          float height01 = (middle - lower) / (upper - lower);
          float billow = clamp(height01 + (wisps-.5)*(highLayer?.24:.43),0.,1.);
          float profile = smoothstep(.01,.17,billow) * (1.-smoothstep(.46,.975,billow));
          float storm = cloudFront(p,uAnimation.y);
          float cover = min(1.,uClouds + storm*.27);
          float basis = field*(highLayer?.73:.66) + wisps*(highLayer?.27:.34);
          float threshold = (highLayer ? .81 : .74) - cover*.27 - storm*.087;
          float condensate = smoothstep(threshold-.026,threshold+.16,basis);
          float alpha = 1. - exp(-condensate * profile * ds / uCloudTop * (highLayer ? 2.7 : 6.7));
          if (alpha < .001) continue;
          depth = min(depth, t);
          float sunAngle = dot(p,uLocalSun);
          float daylight = smoothstep(-.10, .45, sunAngle);
          float silver = pow(max(0., dot(ray, uLocalSun)), 12.) * (1. - condensate);
          float sunUp = max(.13,dot(p,uLocalSun));
          float shelter = (1.-height01) * condensate / (sunUp+.3);
          float light = exp(-shelter * (highLayer ? 1.1 : 2.45));
          vec3 shade = mix(vec3(.32,.47,.68),uCloudPaint*.64,.30);
          vec3 diffuse = mix(shade,uCloudPaint,light);
          diffuse = mix(diffuse,uColor,uDust*.60);
          vec3 sunlight = mix(vec3(1.10,.48,.28),vec3(1.04,1.05,1.06),smoothstep(-.02,.37,sunAngle));
          vec3 lit = diffuse*(.09 + daylight*.93*sunlight)*uStarlight + daylight*silver*.39;
          float farHaze = 1. - exp(-t * 5.2);
          lit = mix(lit, mix(vec3(.52,.72,.84),uColor,uDust*.75)*daylight, farHaze*.64);
          color += lit * (1. - opacity) * alpha;
          opacity += (1. - opacity) * alpha;
          if (opacity > .97) break;
      }
    }
    if (opacity < .005) discard;
    #if defined(USE_LOGARITHMIC_DEPTH_BUFFER)
      // Depth-test condensate, rather than the volume proxy, against opaque scenery and ships.
      float w = vViewDepth * depth / length(delta);
      gl_FragDepth = log2(1. + w) * logDepthBufFC * .5;
    #endif
    gl_FragColor = vec4(color / opacity, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
