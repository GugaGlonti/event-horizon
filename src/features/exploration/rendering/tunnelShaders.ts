import { TUNNEL_STORM } from '../hyperspaceTunnelMotion';

// Project concentric cross-sections along the chart tangent. Keep the angular coordinate
// unwrapped across each triangle so texture derivatives never jump across the polar seam.
const projection = /* glsl */ `
  uniform vec2 uLens, uDrift, uBend;
  vec4 projectWall(vec2 direction, float radius) {
    float bend = mix(uBend.x, uBend.y, smoothstep(0., .86, radius));
    bend *= 1. - smoothstep(.86, 1.9, radius);
    vec2 ray = direction * radius + vec2(bend, 0.);
    return vec4(ray / uLens - uDrift, 0., 1.);
  }
`;

export const wallVertex = /* glsl */ `
  ${projection}
  varying vec2 vPolar, vSide;
  void main() {
    float angle = uv.x * 6.28318530718;
    vec2 side = vec2(cos(angle), sin(angle));
    float reach = length(uLens * (1. + abs(uDrift))) + .55;
    float radius = uv.y * uv.y * reach;
    vPolar = vec2(uv.x, radius);
    vSide = side;
    gl_Position = projectWall(side, radius);
  }
`;

export const wallFragment = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uFlowTime, uFlare, uHue;
  uniform vec2 uSpin, uPulse, uLightDirection;
  varying vec2 vPolar, vSide;
  // Display-referred palette in an RGBA8 intermediate. Leave headroom for the passing veils.
  void main() {
    float r = vPolar.y;
    float z = 9. / (.16 + r);
    float inward = 1. - smoothstep(.025, .48, r);
    // Rotate the shaft field more slowly than the eddies in the throat.
    float spin = uFlowTime * .044;
    float turn = vPolar.x + spin + .029 * log2(.19 + r) + .065 * inward;
    float bankZ = (z - uFlowTime * ${TUNNEL_STORM.cloudSpeed}.) * .004;
    float mistZ = (z - uFlowTime * ${TUNNEL_STORM.wispSpeed}.) * .0035;
    vec4 eddy = texture2D(uNoise, vec2(turn * 2., bankZ)) - .5;
    float swirl = turn + (.023 + .041 * inward) * eddy.x + .017 * eddy.z;
    vec2 uv = vec2(swirl * 3., mistZ + .104 * eddy.y);
    vec4 folds = texture2D(uNoise, uv);
    vec4 wisps = texture2D(uNoise, vec2(7. * swirl + .21 * folds.r, bankZ * 2. + .17 * eddy.w));
    vec4 fine = texture2D(uNoise, vec2(19. * swirl + .24 * wisps.g, mistZ * 3.));
    float key = max(dot(vSide, uLightDirection), 0.);
    float light = 1.03 + key * key * (.32 + .38 * uPulse.x) + .13 * uPulse.y;
    float bands = .55 + eddy.y * .57 + eddy.x * .28 + (folds.g - .5) * .62;
    float shafts = smoothstep(.24, .81, bands + (wisps.b - .5) * .28);
    float threads = (wisps.a - .5) * .29 + (fine.r - .5) * .22;
    float flame = smoothstep(.46, .95, bands + threads + .32 * (folds.r - .5));
    float energy = light * (shafts * (.73 + threads) + .54 * flame);
    vec3 shadow = mix(vec3(.016,.043,.15), vec3(.034,.035,.19), uHue);
    vec3 blue = mix(vec3(.005,.315,.74), vec3(.05,.21,.69), uHue);
    vec3 cyan = mix(vec3(.09,.86,1.), vec3(.22,.74,1.), uHue);
    vec3 color = mix(shadow, blue, smoothstep(-.16, .69, energy));
    color = mix(color, cyan, smoothstep(.48, 1.28, energy));
    color += vec3(.78,.32,.2) * smoothstep(1.05, 1.7, energy);
    // Turbulent throat. A second, Cartesian field curls across the polar flow near
    // the eye. Its angular gradient breaks up the rim without exposing a hard disc.
    float arc = 2.6 * inward + 1.2 * eddy.r;
    vec2 p = mat2(cos(arc), sin(arc), -sin(arc), cos(arc)) * vSide * r;
    p = mat2(uSpin.x, uSpin.y, -uSpin.y, uSpin.x) * p;
    vec4 curl = texture2D(uNoise, p * 1.85 + .15 * folds.ba + uFlowTime * .06);
    vec4 lace = texture2D(uNoise, p * 4.7 + .31 * curl.rg - uFlowTime * .08);
    float foldsLight = .52 * curl.a + .31 * lace.r + .17 * wisps.g;
    float coreR = r / (1. + uFlare * 8.);
    float d = coreR * max(.43, 1. + 1.55 * (.5 - foldsLight) + .49 * eddy.z);
    float scatter = exp2(-coreR * 6.);
    float corona = exp2(-d * 14.);
    float hot = exp2(-d * d * 570.);
    color += vec3(.065,.4,.47) * scatter * (.32 + foldsLight * 1.1);
    color += vec3(.32,.85,.85) * corona * (.48 + foldsLight * 1.5);
    color += vec3(1.,.92,.8) * (hot * 1.38 + .29 * exp2(-d * 19.));
    gl_FragColor = vec4(color, 1.);
  }
`;

export const veilVertex = /* glsl */ `
  ${projection}
  uniform float uStreakTime;
  varying vec2 vUv;
  varying float vLight;
  float hash(float seed) {return fract(sin(seed) * 4375.137);}
  void main() {
    float id = float(gl_InstanceID) + .37;
    float nearLayer = step(13., id);
    float speed = mix(${TUNNEL_STORM.streamSpeed}., ${TUNNEL_STORM.streakSpeed}., nearLayer);
    float lane = speed * uStreakTime / 244. + hash(id);
    float seed = id + floor(lane) * 19.31;
    float age = fract(lane);
    float theta = 6.2831853 * hash(seed * 3.7);
    float width = mix(.43, .106, nearLayer) * (.28 + hash(seed + 8.));
    float radius = (.14 + uv.y * .41) / (1.1 - age);
    float angle = theta + width * (uv.x * 2. - 1.) - .083 * radius;
    gl_Position = projectWall(vec2(cos(angle), sin(angle)), radius);
    vUv = uv;
    vLight = smoothstep(0.,.39,age) * (1. - smoothstep(.85,1.,age)) *
      (.18 + .62 * hash(seed + 1.6)) * mix(.65, 1., nearLayer);
  }
`;

export const veilFragment = /* glsl */ `
  varying vec2 vUv;
  varying float vLight;
  void main() {
    vec2 q = vUv * 2. - 1.;
    float glow = exp2(-7. * q.x * q.x) * (1. - q.y * q.y);
    gl_FragColor = vec4(vec3(.47,.91,1.) * glow * glow * vLight, 1.);
  }
`;

export const maskFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uTunnelImage;
  uniform float uOpacity, uMotion, uExposure;
  void main() {
    if (uOpacity <= 0.) discard;
    float r = min(1., length(vUv * 2. - 1.) * .70710678);
    float mask = uOpacity >= 1. ? 1. : mix(uOpacity, smoothstep(.76*r, .76*r+.24, uOpacity), uMotion);
    vec3 color = texture2D(uTunnelImage, vUv).rgb;
    gl_FragColor = vec4(mix(color, vec3(1.), uExposure * .65), mask);
  }
`;
