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
    // Perspective compresses each new bank near the eye. Keep the angular
    // coordinate continuous and use whole turns for every repeating noise field.
    float r = vPolar.y;
    float depth = 30. / (.16 + r);
    float inward = 1. - smoothstep(.025, .58, r);
    float turn = vPolar.x + uFlowTime * ${TUNNEL_STORM.bankTurnsPerSecond} - .054 * log2(.16 + r);
    float bankZ = (depth - uFlowTime * ${TUNNEL_STORM.cloudSpeed}.) * .013;
    float mistZ = (depth - uFlowTime * ${TUNNEL_STORM.wispSpeed}.) * .013;

    // Bend the cloud fronts first, then erode their edges with finer billows.
    vec2 uv = vec2(turn, bankZ);
    vec4 eddy = texture2D(uNoise, uv) - .5;
    vec2 bent = uv + eddy.xy * vec2(.085, .16);
    vec2 front = bent * vec2(2., 1.48) + eddy.zw * .09;
    vec4 bank = texture2D(uNoise, front);
    vec2 folds = bent * vec2(4., 3.2) + .24 * bank.bg;
    vec4 billows = texture2D(uNoise, folds);
    vec4 lace = texture2D(uNoise, 2. * folds + .23 * billows.rg);
    vec4 mist = texture2D(uNoise, vec2(turn * 4., mistZ * .67) + .16 * eddy.zw);
    float body = .5 + eddy.z * .42 + (bank.r - .5) * .59
      + (billows.b - .5) * .26 + (lace.a - .5) * .14;
    float density = smoothstep(.26, .84, body);

    // Compare density toward the luminous core to pick out backlit rims.
    float behind = texture2D(uNoise, front + vec2(0., .078)).r;
    float rim = max(0., bank.r - behind + .35 * (billows.g - .5));
    // The bright cloud and its dim opposite fill orbit with the lamps on the hull.
    float facing = dot(vSide, uLightDirection);
    float key = smoothstep(.44, 1., facing) * (.44 + .56 * uPulse.x);
    float fill = smoothstep(.38, 1., -facing) * uPulse.y;
    float light = .84 + .56 * key + .22 * fill;
    float vapor = smoothstep(.38, .89, mist.g + .3 * eddy.x + .14 * (mist.a - .5));
    float energy = light * (density * (.61 + .81 * rim + .28 * eddy.y)
      + mix(.4, .18, inward) * vapor) + key * (.075 + .16 * billows.b);

    // The inner clouds turn around the vanishing point independently of
    // the passing banks. Cartesian sampling keeps the very center seamless.
    float arc = 3.8 * inward + .72 * eddy.r;
    vec2 p = mat2(cos(arc), sin(arc), -sin(arc), cos(arc)) * vSide * r;
    p = mat2(uSpin.x, uSpin.y, -uSpin.y, uSpin.x) * p;
    vec4 curl = texture2D(uNoise, p * 1.63 + uFlowTime * .035);
    vec4 whirl = texture2D(uNoise, p * 3.8 + .23 * curl.rg - uFlowTime * .047);
    float coreR = r / (1. + uFlare * 8.);
    float d = coreR * max(.45, 1. + .94 * (.5 - curl.g) + .49 * (.5 - whirl.a));
    float scatter = exp2(-coreR * 5.);
    energy += scatter * (.1 + .99 * curl.b + .48 * (whirl.g - .5));

    vec3 shadow = mix(vec3(.016,.043,.115), vec3(.034,.04,.14), uHue);
    vec3 blue = mix(vec3(.044,.27,.54), vec3(.085,.225,.53), uHue);
    vec3 cyan = mix(vec3(.27,.85,.96), vec3(.36,.78,1.), uHue);
    vec3 color = mix(shadow, blue, smoothstep(.015, .68, energy));
    color = mix(color, cyan, smoothstep(.48, 1.24, energy));
    color += vec3(.68,.27,.17) * smoothstep(1.02, 1.65, energy);
    color += vec3(.35,.91,.94) * exp2(-d * 16.) * (.24 + whirl.r);
    color += vec3(.96,.97,.88) * exp2(-d * d * 755.);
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
    float nearLayer = step(6., id);
    float speed = mix(${TUNNEL_STORM.streamSpeed}., ${TUNNEL_STORM.streakSpeed}., nearLayer);
    float lane = speed * uStreakTime / 244. + hash(id);
    float seed = id + floor(lane) * 19.31;
    float age = fract(lane);
    float theta = 6.2831853 * hash(seed * 3.7);
    float width = mix(.43, .15, nearLayer) * (.28 + hash(seed + 8.));
    float radius = (.14 + uv.y * .41) / (1.1 - age);
    float angle = theta + width * (uv.x * 2. - 1.) + .18 * radius;
    gl_Position = projectWall(vec2(cos(angle), sin(angle)), radius);
    vUv = uv;
    vLight = smoothstep(0.,.39,age) * (1. - smoothstep(.85,1.,age)) *
      (.055 + .19 * hash(seed + 1.6)) * mix(1., .62, nearLayer);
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
