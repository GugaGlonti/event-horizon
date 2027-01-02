import { clearAirScattering } from '@/engine/rendering/airPath';
import { planetOcclusion } from '@/engine/rendering/planetCover';
import { stellarShadow } from './stellarLighting';
import { valleyMist } from './valleyMist';

export { atmosphereUniforms, raySphere } from '@/engine/rendering/airPath';

export const atmosphereScattering = /* glsl */ `
  ${clearAirScattering}
  ${valleyMist}

  void airTransfer(vec3 delta, vec3 sun, out vec3 transmission, out vec3 inscatter) {
    if (!clearAirTransfer(delta, sun, transmission, inscatter)) return;
    float distance = length(delta);
    vec3 ray = delta / max(1e-8, distance);
    vec4 mist = valleyInscatter(uAirEye,ray,distance,sun);
    transmission *= 1.-mist.a;
    inscatter = inscatter * (1.-mist.a) + mist.rgb;
  }

  vec3 aerialPerspective(vec3 color, vec3 delta, vec3 sun) {
    vec3 transmission, inscatter;
    airTransfer(delta,sun,transmission,inscatter);
    return color * transmission + inscatter;
  }
`;

export const skyDepthFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(0.);
  }
`;

export const atmosphereFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uLight, uStarlight;
  varying vec3 vLocal,vWorld;
  ${planetOcclusion}
  uniform float uAirSamples,uAurora,uOpaqueOcean;
  uniform mat3 uBodyFromWorld;
  ${stellarShadow}
  uniform vec2 uAnimation;
  ${atmosphereScattering}
  float airDistance(float u,float midpoint,float span) {
    float x=2.*u-1.;
    return u<.5 ? midpoint*(1.-x*x) : midpoint+(span-midpoint)*x*x;
  }
  void main() {
    #ifndef SKY_COVERAGE
      #include <logdepthbuf_fragment>
    #endif
    if (behindPlanetCover(vWorld-cameraPosition)) discard;
    vec3 ray = normalize(vLocal * (1. + uAirHeight) - uAirEye);
    // This pass shades the far side of the atmosphere. A ray crossing
    // the opaque ocean cannot see it. Keep the limb, small distant discs
    // and near-water views on the original logarithmic depth path.
    if(uOpaqueOcean>0. && dot(uAirEye,ray)<0. && length(uAirEye)>uOpaqueOcean+.001
       && length(uAirEye)<5. && length(cross(uAirEye,ray))<uOpaqueOcean*.98) discard;
    vec2 interval = sphereInterval(uAirEye, ray, 1. + uAirHeight);
    float start = max(0., interval.x);
    float span = interval.y - start;
    if (span <= 0.) discard;
    vec2 ground = sphereInterval(uAirEye, ray, 1.);
    if (ground.x > 0.) span = min(span, ground.x - start);
    if (span <= 0.) discard;
    float cosine = dot(ray, uLight);
    vec2 phaseWeights = scatteringPhase(cosine);
    vec2 optical = vec2(0.);
    vec3 radiance = vec3(0.);
    // Concentrate samples at the dense end of an outward/inward ray and at the tangent.
    float midpoint = clamp(-dot(uAirEye, ray) - start, 0., span);
    // Approximate eclipse coverage at the densest point along this sky ray.
    float transmission=eclipseAt(uAirEye+ray*(start+midpoint),uLight);
    float stepSize=1./uAirSamples;
    float previous=0.;
    for (int i = 0; i < 8; i++) {
      if(float(i)>=uAirSamples) break;
      // A new endpoint starts with zero length while the sample pattern adjusts.
      float next=airDistance(min(1.,float(i+1)*stepSize),midpoint,span);
      // Inward and outward rays collapse one half of the integration
      // interval. A zero-length step adds no scattering or optical depth.
      if(next==previous) continue;
      float dl=(next-previous)/uAirScale;
      vec3 point=uAirEye+ray*(start+.5*(previous+next));
      float radius=length(point);
      vec2 density=densityAt(radius-1.);
      vec2 stepOptical=density*dl;
      float solarAltitude = dot(normalize(point),uLight);
      vec3 incoming=airLighting(radius,solarAltitude,density)*uStarlight*transmission;
      float day = smoothstep(-.10,.28,solarAltitude);
      vec3 diffuse = uRayleigh * vec3(.061,.168,.42) * day * transmission;
      radiance+=exp(-extinction(optical+stepOptical*.5))
        *(scatterSource(phaseWeights,density)*incoming*.92+density.x*(vec3(.003,.008,.019)+diffuse))*dl;
      optical+=stepOptical;
      previous=next;
    }
    float alpha = 1. - exp(-dot(extinction(optical), vec3(.25,.55,.20)));
    // A sunlit sky masks the star field even on short vertical sightlines. Fade
    // this multiple-scattering fill out of the thinning upper atmosphere.
    float mu=dot(normalize(uAirEye),uLight);
    float daylight = smoothstep(-.095,.39,mu);
    float lowAir=1.-smoothstep(.06,.89,(length(uAirEye)-1.)/uAirHeight);
    float blueSky=transmission*daylight*lowAir*smoothstep(.03,.24,uRayleigh.b);
    float zenith=smoothstep(-.04,.61,dot(ray,normalize(uAirEye)));
    vec3 canopy=mix(vec3(.64,.805,.85),vec3(.085,.344,.64),sqrt(zenith));
    float bloom=pow(max(0.,cosine),13.);
    canopy=mix(canopy,vec3(1.,.865,.63),bloom*.55);
    radiance=mix(radiance,canopy+min(radiance,vec3(.46))*.19,blueSky*.84);
    alpha=mix(alpha,1.,blueSky);
    // A warm band along the solar horizon grades into violet on the anti-solar side.
    float tangent=dot(ray,normalize(uAirEye));
    float evening=transmission*(1.-smoothstep(.025,.25,abs(mu)))*lowAir;
    float facing=pow(max(0.,cosine),6.);
    float belt=exp(-abs(tangent+.045)*6.);
    vec3 twilight=mix(vec3(.12,.044,.184),vec3(.98,.242,.079),belt);
    twilight=mix(twilight,vec3(1.65,.76,.26),belt*facing);
    radiance+=twilight*evening*(.16+.74*facing)*(.22+.78*belt);
    alpha=mix(alpha,1.,evening*(.25+belt*.48));

    // Thin emitting layer. Sample in the same frame at the limb and from below.
    vec2 high=sphereInterval(uAirEye,ray,1.+uAirHeight*.71);
    float t=high.x>0.?high.x:high.y;
    if(t>=start && t<=start+span){
      vec3 cap=normalize(uAirEye+ray*t);
      float dark=1.-smoothstep(-.39,.02,dot(cap,uLight));
      float slant=1.-smoothstep(.02,.42,abs(dot(cap,ray)));
      vec3 glow=vec3(.002,.021,.044)*dark*(.11+slant);
      cap=uBodyFromWorld*cap;
      if(uAurora>0. && abs(cap.y)>.48 && dark>0.){
        float lon=atan(cap.z,cap.x);
        float phase=uAnimation.x*.083;
        float fold=sin(7.*lon+phase)*.043+sin(21.*lon-phase*.7)*.014;
        float lat=abs(cap.y)-.793-fold;
        float curtain=exp(-abs(lat)*49.)*(.54+.46*sin(87.*lon+fold*42.+phase));
        glow+=mix(vec3(.024,.44,.28),vec3(.29,.08,.51),smoothstep(-.004,.044,lat))*curtain*dark*uAurora;
      }
      radiance+=glow;
      alpha=min(1.,alpha+max(glow.g,glow.b)*1.42);
    }
    vec4 mist=valleyInscatter(uAirEye,ray,start+span,uLight);
    radiance=radiance*(1.-mist.a)+mist.rgb;
    alpha=alpha+mist.a*(1.-alpha);
    gl_FragColor = vec4(radiance / max(.001, alpha), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
