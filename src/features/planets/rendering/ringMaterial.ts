// The same optical density is used by the ring and by the shadow it casts.
export const ringProfile = /* glsl */ `
  float ringDensity(float r, float inner, float outer, float width) {
    float x = (r - inner) / max(.001, outer - inner);
    float edge = smoothstep(0., .045, x) * (1. - smoothstep(.88, 1., x));
    float divisions = smoothstep(.017, .044, abs(x-.62)) * mix(.26, 1., smoothstep(.004, .028, abs(x-.28)));
    float belts = .43 + .26 * sin(31.*x + 2.8*sin(x*17.)) + .15*cos(x*68.+sin(x*25.));
    float threads = 1. + .28*sin(x*409.+4.*sin(x*29.))*(1.-smoothstep(.001,.012,width))
      + .16*sin(x*1337.+7.*sin(x*112.))*(1.-smoothstep(.0003,.003,width));
    return max(0., belts * threads * edge * divisions);
  }
  float ringTransmission(vec3 p, vec3 sun, vec3 plane, vec2 range) {
    if (range.y <= range.x) return 1.;
    float incidence = dot(plane, sun);
    if (abs(incidence) < .003) return 1.;
    float t = -dot(plane, p) / incidence;
    if (t <= 0.) return 1.;
    float optical = ringDensity(length(p + sun*t), range.x, range.y, .02);
    return exp(-optical * .72 / max(.20, abs(incidence)));
  }
`;

export const ringFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 uRingColor, uLight, uStarlight, uLightData;
  uniform vec2 uRingRange;
  varying vec3 vLocal, vNormalWorld, vWorld, vBody;
  ${ringProfile}
  void main() {
    #include <logdepthbuf_fragment>
    float r = length(vLocal.xy);
    float width = fwidth(r) / max(.001, uRingRange.y - uRingRange.x);
    float optical = ringDensity(r, uRingRange.x, uRingRange.y, width);
    vec3 view = normalize(cameraPosition - vWorld);
    float viewAngle = abs(dot(view, vNormalWorld));
    float opacity = 1. - exp(-optical / max(.18,viewAngle));
    float behind = max(0., -dot(vBody, uLight));
    float penumbra = max(.008, behind * uLightData.y);
    float shadow = behind > 0.
      ? smoothstep(1.-penumbra, 1.+penumbra, length(cross(vBody,uLight))) : 1.;
    float angle = dot(view, uLight);
    float scatter = .32 + .43 * pow(max(0., -angle), 5.) + .3 * pow(max(0., angle), 3.);
    float face = dot(view, vNormalWorld) * dot(uLight, vNormalWorld);
    vec3 composition = mix(uRingColor * vec3(1.04,.80,.62), uRingColor * vec3(.91,1.05,1.18),
      .5+.5*sin(r*19.+sin(r*9.)));
    float reflectedPlanet = .16 / max(1., r*r);
    float illumination = .041 + reflectedPlanet
      + shadow * scatter * (.63 + .37 * smoothstep(-.05,.05,face));
    gl_FragColor = vec4(composition * illumination * uStarlight * (.76 + .24 * sqrt(uLightData.x)), opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
