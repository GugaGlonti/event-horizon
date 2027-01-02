import { Color, type Material, Vector3, type Vector3Like } from 'three';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export function atmosphereUniforms(body: CelestialDefinition) {
  const atmosphere = body.atmosphere;
  const height = atmosphere?.height ?? ((atmosphere?.scale ?? 1) - 1) * body.radius;
  const dusty = body.archetype === 'desert' || body.archetype === 'volcanic';
  const tint = new Color(atmosphere?.color ?? '#8bb9df');
  const aerosol = atmosphere?.scattering?.aerosol ?? (dusty ? 0.48 : 0.036);
  const molecular = atmosphere?.scattering?.rayleigh ?? (dusty ? 0.54 : 0.53);
  // Normalize optical lengths by radius. Coefficients describe relative optical depth at sea level.
  return {
    uAurora: {
      value:
        body.id === 'elysium'
          ? 1
          : body.archetype === 'frozen'
            ? 0.84
            : body.kind === 'gas-giant'
              ? 0.6
              : 0,
    },
    uAirEye: { value: new Vector3() },
    uHorizonTint: { value: new Color(ENVIRONMENT_ART[environmentArt(body)].shade) },
    uAirHeight: { value: height / body.radius },
    uAirScale: { value: (atmosphere?.scaleHeight ?? (height || 1) / 4) / body.radius },
    uRayleigh: {
      value: new Vector3(tint.r * 0.76, tint.g * 0.91, tint.b * 1.16).multiplyScalar(
        (atmosphere?.strength ?? 0) * molecular * (atmosphere?.density ?? 1),
      ),
    },
    uAerosol: { value: (atmosphere?.strength ?? 0) * aerosol * (atmosphere?.density ?? 1) },
    uAerosolTint: {
      value: new Color(
        atmosphere?.scattering?.aerosolColor ??
          (dusty ? (atmosphere?.color ?? '#be9d7e') : '#f8ead8'),
      ),
    },
  };
}

export const raySphere = /* glsl */ `
  vec2 sphereInterval(vec3 eye, vec3 ray, float radius) {
    float b = dot(eye, ray);
    // Perpendicular distance avoids subtracting two large squared distances at orbital range.
    vec3 offset = cross(eye, ray);
    float h = radius * radius - dot(offset, offset);
    if (h <= 0.) return vec2(1., -1.);
    float span = sqrt(h);
    return vec2(-b - span, -b + span);
  }
`;

export const clearAirScattering = /* glsl */ `
  uniform vec3 uAirEye, uRayleigh, uAerosolTint, uHorizonTint;
  uniform float uAirHeight, uAirScale, uAerosol;
  ${raySphere}

  vec2 densityAt(float height) {
    float edge = 1. - smoothstep(uAirHeight * .74, uAirHeight, height);
    return exp(-max(0., height) / uAirScale * vec2(1., 2.25)) * edge;
  }

  vec3 extinction(vec2 optical) {
    return uRayleigh * optical.x + vec3(uAerosol * 1.2 * optical.y);
  }

  vec3 airLighting(float radius, float zenith, vec2 density) {
    // Curvature limits the slant column even for a tangent ray.
    float limit = sqrt(uAirScale * .65);
    vec2 column = density / max(limit, zenith + limit);
    float horizon = -sqrt(max(0., 1. - 1. / pow(max(1., radius), 2.)));
    float sunlight = smoothstep(horizon - .012, horizon + .035, zenith);
    return exp(-extinction(column) * .72) * sunlight;
  }

  // The viewing angle is fixed along the entire ray, including at the limb.
  vec2 scatteringPhase(float cosine) {
    float rayleigh = .74 * (1. + cosine * cosine);
    const float g = .76;
    float mie = (1. - g * g) / pow(max(.055, 1. + g * g - 2. * g * cosine), 1.5);
    return vec2(rayleigh, mie);
  }

  vec3 scatterSource(vec2 phase, vec2 density) {
    float rayleigh = phase.x, mie = phase.y;
    return uRayleigh * (density.x * rayleigh)
      + uAerosolTint * (uAerosol * density.y * mie * .32);
  }

  // Analytic endpoint density approximation for opaque geometry. The sky integrates the full ray.
  bool clearAirTransfer(vec3 delta, vec3 sun, out vec3 transmission, out vec3 inscatter) {
    transmission = vec3(1.);
    inscatter = vec3(0.);
    if (uAirHeight <= 0.) return false;
    float distance = length(delta);
    vec3 ray = delta / max(1e-8, distance);
    vec2 interval = sphereInterval(uAirEye, ray, 1. + uAirHeight);
    float start = max(0., interval.x);
    float lengthInAir = min(distance, interval.y) - start;
    if (lengthInAir <= 0.) return false;
    vec3 end = uAirEye + ray * (start + lengthInAir);
    vec3 mid = uAirEye + ray * (start + lengthInAir * .5);
    float midRadius = length(mid);
    vec2 midDensity = densityAt(midRadius - 1.);
    vec2 density = (densityAt(length(end) - 1.) + midDensity * 2.
      + densityAt(length(uAirEye + ray * start) - 1.)) * .25;
    float airDistance = lengthInAir / uAirScale;
    // Keep contrast in nearby terrain while still accumulating extinction over the horizon.
    vec3 optical = extinction(density * airDistance) * mix(.62,1.,smoothstep(.18,2.7,airDistance));
    vec3 transmittance = exp(-optical);
    vec3 highlight = scatterSource(scatteringPhase(dot(ray, sun)), density) / max(extinction(density), vec3(.0001));
    vec3 haze = highlight * airLighting(midRadius, dot(normalize(mid), sun), midDensity) * .45
      + uHorizonTint*.048 + uRayleigh * .063;
    transmission = transmittance;
    inscatter = haze * (1. - transmittance);
    return true;
  }
`;

// Flight and facility materials share the same clear-air transfer as the globe.
// Keep the wrappers stable across origin changes, model reuse and system handoffs.
export function viewAirUniforms() {
  return {
    uPathRadius: { value: 0 },
    uAirEye: { value: new Vector3() },
    uAirHeight: { value: 0 },
    uAirScale: { value: 1 },
    uRayleigh: { value: new Vector3() },
    uAerosol: { value: 0 },
    uAerosolTint: { value: new Color() },
    uHorizonTint: { value: new Color() },
  };
}
type Air = ReturnType<typeof viewAirUniforms>;
const airKeys = Object.keys(viewAirUniforms()) as (keyof Air)[];
const profiles = new WeakMap<CelestialDefinition, ReturnType<typeof atmosphereUniforms>>();

export function updateViewAir(
  air: Air,
  body: CelestialDefinition | undefined,
  center: Vector3Like | null | undefined,
  origin: Vector3Like,
  camera: Vector3Like,
) {
  air.uPathRadius.value = 0;
  if (!body?.atmosphere || !center) return;
  let profile = profiles.get(body);
  if (!profile) {
    profile = atmosphereUniforms(body);
    profiles.set(body, profile);
  }
  const eye = air.uAirEye.value.copy(camera).add(origin).sub(center).divideScalar(body.radius);
  // Local fog takes over below the upper atmosphere.
  if (eye.length() <= 1 + 0.5 * profile.uAirHeight.value) return;
  air.uPathRadius.value = body.radius;
  air.uAirHeight.value = profile.uAirHeight.value;
  air.uAirScale.value = profile.uAirScale.value;
  air.uRayleigh.value.copy(profile.uRayleigh.value);
  air.uAerosol.value = profile.uAerosol.value;
  air.uAerosolTint.value.copy(profile.uAerosolTint.value);
  air.uHorizonTint.value.copy(profile.uHorizonTint.value);
}

type Shader = Parameters<Material['onBeforeCompile']>[0];

// Use the final projected vertex, including instancing, billboarding and GPU
// animation. In the perspective flight camera clip.w is the forward distance.
// Outside endpoints already composite through the back of the sky sphere.
export function applyViewAir(
  shader: Pick<Shader, 'uniforms' | 'vertexShader' | 'fragmentShader'>,
  light: (Air & { uStarDirection: { value: Vector3 } }) | null,
  additive = false,
) {
  if (!light) return;
  const marker = '#include <logdepthbuf_vertex>';
  const last = shader.vertexShader.lastIndexOf(marker);
  if (last < 0) return;
  for (const name of airKeys) shader.uniforms[name] = light[name];
  // The host vertex shader (e.g. Eclipse's shield) can already declare uStarDirection.
  shader.uniforms.uAirStarDirection = light.uStarDirection;
  const varyings = 'varying vec3 vAirThrough, vAirHaze;\n';
  shader.vertexShader =
    varyings +
    clearAirScattering +
    `
    uniform float uPathRadius;
    uniform vec3 uAirStarDirection;
    void sampleViewAir(vec4 clip) {
      vAirThrough=vec3(1.);
      vAirHaze=vec3(0.);
      if(uPathRadius<=0. || clip.w<=0.) return;
      vec3 view=vec3(clip.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]), -clip.w);
      vec3 delta=(view*mat3(viewMatrix))/uPathRadius;
      if(length(uAirEye+delta)>1.+uAirHeight) return;
      clearAirTransfer(delta,uAirStarDirection,vAirThrough,vAirHaze);
      float strength=smoothstep(.5,.95,(length(uAirEye)-1.)/uAirHeight);
      vAirThrough=mix(vec3(1.),vAirThrough,strength);
      vAirHaze*=strength;
    }
  ` +
    shader.vertexShader.slice(0, last) +
    'sampleViewAir(gl_Position);\n' +
    shader.vertexShader.slice(last);
  // An additive light contributes only its transmitted radiance. Its
  // background already contains the haze, which must be added just once.
  const tone = '#include <tonemapping_fragment>';
  const color = '#include <colorspace_fragment>';
  const fragment = shader.fragmentShader;
  // City lamps write directly to the display. Other lights use Three's
  // colour conversion first. In both paths attenuate the final contribution.
  if (additive) {
    const end = fragment.includes(color)
      ? fragment.indexOf(color) + color.length
      : fragment.lastIndexOf('}');
    shader.fragmentShader = `${varyings}${fragment.slice(0, end)}
      gl_FragColor.rgb *= vAirThrough;
      ${fragment.slice(end)}`;
  } else {
    const insertion = fragment.includes(tone) ? tone : color;
    shader.fragmentShader =
      varyings +
      fragment.replace(
        insertion,
        `gl_FragColor.rgb = gl_FragColor.rgb*vAirThrough + vAirHaze;
      ${insertion}`,
      );
  }
}
