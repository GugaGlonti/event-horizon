import { raySphere } from './atmosphereMaterial';
import { celestialNoise } from './celestialNoise';

export const cloudField = /* glsl */ `
  float cloudMacro(vec3 p, float seed, float time) {
    p = axialDrift(p, time + .18 * p.y);
    float weather = noise3(p * 4.7 + seed);
    vec3 warp = vec3(noise3(p * 7. + seed), weather, noise3(p * 7. + seed + 17.)) - .5;
    return .69 * noise3(p * 15. + warp * 1.8 + seed) + .31 * weather;
  }
`;

export const cloudFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform vec3 uCloudWeather;
  uniform vec3 uCloudEye, uLocalSun, uStarlight, uColor, uCloudPaint;
  uniform float uCloudTop, uClouds, uSeed, uGroundRadius, uDust, uCloudStyle;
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
    for (int layer = 0; layer < CLOUD_LAYERS; layer++) {
      float upper = layer == 0 ? 1. : .79;
      float lower = layer == 0 ? .88 : mix(.47,.63,step(.5,uCloudStyle));
      if (CLOUD_LAYERS == 1) lower = .52;
      // Sort altitude layers from the observer's side of the stack.
      bool underside = length(uCloudEye) < 1. + uCloudTop * .85;
      bool highLayer = layer == 0;
      if (underside && CLOUD_LAYERS > 1) {
        upper = layer == 0 ? .79 : 1.;
        lower = layer == 0 ? mix(.47,.63,step(.5,uCloudStyle)) : .88;
        highLayer = !highLayer;
      }
      vec2 top = sphereInterval(uCloudEye, ray, 1. + uCloudTop * upper);
      vec2 base = sphereInterval(uCloudEye, ray, 1. + uCloudTop * lower);
      if (top.y <= max(0., top.x)) continue;
      // Air below the base divides the ray into two intervals. The far side is visible off-limb.
      for (int side = 0; side < 2; side++) {
        float a = side == 0 ? max(0., top.x) : max(0., base.y);
        float b = min(limit, top.y);
        if (base.y > base.x && side == 0) b = min(b, base.x);
        if (base.y <= base.x && side == 1) continue;
        if (b <= a || opacity > .97) continue;
        float ds = (b-a) / float(CLOUD_SAMPLES);
        float drift = uAnimation.x * (layer == 0 ? .00034 : .00066);
        float seed = uSeed+float(layer)*5.2;
        #if CLOUD_SAMPLES < 7
          float startField = cloudMacro(normalize(uCloudEye + (a+.24*(b-a))*ray),seed,drift);
          float endField = cloudMacro(normalize(uCloudEye + (a+.76*(b-a))*ray),seed,drift);
        #endif
        for (int i = 0; i < CLOUD_SAMPLES; i++) {
          float fraction = (float(i)+.5)/float(CLOUD_SAMPLES);
          float t = a + fraction * (b-a);
          vec3 point = uCloudEye + t * ray;
          vec3 p = normalize(point);
          float middle = (length(point)-1.)/uCloudTop;
          vec3 wind = axialDrift(point, drift);
          vec3 volume = wind * (highLayer ? 133. : 106.) + seed;
          if (highLayer || uCloudStyle > .5) volume.y *= .44;
          #if CLOUD_SAMPLES >= 7
            float field = cloudMacro(p, seed, drift);
            float wisps = fbm(volume);
          #else
            float field = mix(startField,endField,smoothstep(.15,.85,fraction));
            float wisps = noise3(volume);
          #endif
          float height01 = (middle - lower) / (upper - lower);
          float billow = clamp(height01 + (wisps-.5)*.22,0.,1.);
          float profile = smoothstep(.02,.23,billow) * (1.-smoothstep(.54,.99,billow));
          float weatherPhase = uCloudWeather.x + p.x*3. + p.z*2.;
          float storm = smoothstep(.16,.97,sin(weatherPhase)) * uCloudWeather.y;
          float cover = min(1.,uClouds + storm*.27);
          float basis = field*.75 + wisps*.25;
          float threshold = (highLayer ? .83 : .79) - cover*.285 - storm*.082;
          float condensate = smoothstep(threshold,threshold+.10,basis);
          float alpha = 1. - exp(-condensate * profile * ds / uCloudTop * (highLayer ? 4.1 : 8.6));
          if (alpha < .001) continue;
          depth = min(depth, t);
          float daylight = smoothstep(-.13, .52, dot(p, uLocalSun));
          float silver = pow(max(0., dot(ray, uLocalSun)), 12.) * (1. - condensate);
          float sunUp = max(.13,dot(p,uLocalSun));
          float shelter = (1.-height01) * condensate / (sunUp+.3);
          #if CLOUD_SAMPLES >= 7
            vec3 localLight = axialDrift(uLocalSun,drift);
            shelter += max(0.,noise3(volume+localLight*1.28)-wisps)*1.8;
          #endif
          float light = exp(-shelter * (highLayer ? 1.1 : 2.45));
          vec3 shade = mix(vec3(.39,.50,.66),uCloudPaint*.55,.39);
          vec3 diffuse = mix(shade,uCloudPaint,light);
          diffuse = mix(diffuse,uColor,uDust*.60);
          vec3 lit = diffuse*(.09 + daylight*.90)*uStarlight + daylight*silver*.32;
          float farHaze = 1. - exp(-t * 1.12);
          lit = mix(lit, mix(vec3(.16,.27,.39),uColor,uDust*.75)*daylight, farHaze*.25);
          color += lit * (1. - opacity) * alpha;
          opacity += (1. - opacity) * alpha;
          if (opacity > .97) break;
        }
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
