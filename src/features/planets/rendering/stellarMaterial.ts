import { celestialNoise } from './celestialNoise';

export const stellarFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform vec3 uA,uB,uC;
  uniform float uSeed,uBrightness;
  varying vec3 vLocal,vWorld,vNormalWorld;
  ${celestialNoise}
  void main() {
    #include <logdepthbuf_fragment>
    vec3 p = normalize(vLocal);
    vec3 flow = p + (vec3(noise3(p*31.+uSeed),noise3(p*31.+uSeed+11.),noise3(p*31.+uSeed+23.))-.5)*.021;
    float convective = fbm(flow * 63. + uSeed + vec3(uAnimation.x*.005,0.,-uAnimation.x*.007));
    float resolved = 1. - smoothstep(.007,.03,length(fwidth(p)));
    float cells = mix(.54, smoothstep(.17,.79,convective), resolved);
    float regions = fbm(p*8.9 + uSeed);
    float spots = smoothstep(.65,.79,regions) * smoothstep(.41,.70,noise3(p*18.+uSeed+29.));
    float plages = smoothstep(.55,.78,regions) * (1.-spots);
    float mu = max(0., dot(normalize(vNormalWorld),normalize(cameraPosition-vWorld)));
    float limb = .34 + .66 * pow(mu,.5);
    vec3 temperature = mix(uB, uA, .48 + .42*cells);
    temperature = mix(temperature, uC * 1.12, plages*.42);
    vec3 color = temperature * limb * (.42 + cells*.65) * (1.-spots*.84);
    gl_FragColor = vec4(color * min(2.1, .84 + uBrightness*.4), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const coronaFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec2 uAnimation;
  uniform vec3 uA,uB;
  uniform float uSeed,uBrightness;
  varying vec3 vWorld,vBody;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 view = normalize(vWorld-cameraPosition);
    float radius = length(cross(vBody, view));
    float height = max(0.,radius - 1.);
    if (radius < .997 || radius > 1.52) discard;
    vec3 radial = normalize(vBody - view*dot(vBody,view));
    float streamers = .5 + .5*sin(dot(radial,vec3(19.2,41.7,30.1))+uSeed+sin(radial.y*24.)*2.);
    float ring = exp(-height*40.);
    float rays = exp(-height*(9.+streamers*16.)) * (.22 + streamers*streamers*.34);
    float arcs = pow(max(0.,sin(dot(radial,vec3(15.,26.,9.))+uAnimation.x*.013+uSeed)),18.);
    float arch = exp(-abs(height - (.025 + .075*arcs))*110.) * arcs * .34;
    float alpha = (ring*.6 + rays + arch) * (1.-smoothstep(.30,.52,height));
    gl_FragColor = vec4(mix(uA,uB,.28) * (.8 + uBrightness*.3), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
