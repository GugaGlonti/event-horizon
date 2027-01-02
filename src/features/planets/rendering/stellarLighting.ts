import { Color, Vector3, Vector4 } from 'three';
import type { Vector3 as LogicalVector } from '@/engine/math/linear';
import { atmosphericDensity } from '@/engine/planetary/terrain';
import { smoothLod } from '@/engine/rendering/renderLod';
import { createSurfaceLight, type SurfaceLight } from '@/engine/rendering/surfaceLighting';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { indirectPalette, sampleHemisphere } from './indirectLighting';
import { LocalAtmosphere } from './localAtmosphere';

// Only environmental inputs enter the meter. Even in deep shadow a bright
// local source reduces eye gain, preserving the contrast of the unlit areas.
export function exposureDarkness(
  sun: number,
  night: number,
  sky: number,
  reflector: number,
  shelter: number,
  lamps: number,
  district: number,
) {
  const outdoor =
    (1 - night) * Math.min(1, sun / 2.1) * 0.92 + Math.min(0.25, sky * 0.64) + reflector * 0.35;
  const local = (0.42 * lamps) / (lamps + 0.65) + 0.18 * district;
  return 1 - Math.min(1, Math.max(0, outdoor * (1 - 0.89 * shelter) + local));
}

/** Adapt slowly into darkness and quickly out of it. Do not meter the HUD, a
 * bright nozzle, or the hyperspace mask into the next frame. */
export function adaptExposure(current: number, night: number, dt: number) {
  const target = 1 + Math.min(1, Math.max(0, night)) * 0.32;
  current = Math.max(1, Math.min(1.32, current));
  return (
    current + (target - current) * -Math.expm1(-Math.max(0, dt) * (target > current ? 0.85 : 2.7))
  );
}

export function stellarIrradiance(star: CelestialDefinition, distance: number) {
  // The compressed system scale needs a bounded falloff across the playable orbital lanes.
  const orbit = Math.max(1, distance / (star.radius * 5));
  return Math.min(1.42, Math.max(0.29, star.surface.brightness / orbit ** 0.65));
}

export function apparentDiscVisibility(sun: number, occulter: number, separation: number) {
  if (sun <= 0 || occulter <= 0 || separation >= sun + occulter) return 1;
  if (separation <= Math.abs(sun - occulter)) return Math.max(0, 1 - (occulter / sun) ** 2);
  const a = sun ** 2,
    b = occulter ** 2,
    c = separation ** 2;
  const inside = (a + c - b) / (2 * sun * separation);
  const outside = (b + c - a) / (2 * occulter * separation);
  const area =
    a * Math.acos(Math.max(-1, Math.min(1, inside))) +
    b * Math.acos(Math.max(-1, Math.min(1, outside))) -
    0.5 * Math.sqrt(Math.max(0, 4 * a * c - (a + c - b) ** 2));
  return 1 - area / (Math.PI * a);
}

export function stellarColor(star?: CelestialDefinition) {
  return new Color('#ffffff').lerp(new Color(star?.surface.palette[0] ?? '#ffffff'), 0.46);
}

export function stellarUniforms(star?: CelestialDefinition) {
  return {
    uLight: { value: new Vector3(1, 0, 0) },
    uStarlight: { value: stellarColor(star) },
    uLightData: { value: new Vector3(1, 0.001, 0) },
    uBounceTint: { value: new Color() },
    uBounce: { value: new Vector4(0, 0, 0, 0) },
    uOcculter: { value: new Vector4() },
  };
}

/** Pick the most relevant caster, allowing for parallax across the target body. */
export function sampleStarlight(
  world: SystemRuntime,
  star: CelestialDefinition,
  point: Pick<LogicalVector, 'x' | 'y' | 'z'>,
  target: CelestialDefinition | null,
  uniforms: ReturnType<typeof stellarUniforms>,
  reflectorFor = target,
) {
  const center = world.positions.get(star.id);
  if (!center) return;
  const direction = uniforms.uLight.value;
  direction.set(center.x - point.x, center.y - point.y, center.z - point.z);
  const distance = Math.max(1, direction.length());
  direction.divideScalar(distance);
  const sun = Math.min(0.95, star.radius / distance);
  uniforms.uLightData.value.set(stellarIrradiance(star, distance), sun, 0);
  const caster = uniforms.uOcculter.value;
  caster.set(0, 0, 0, 0);
  // Average the first angular moment near a tie. Directions can cancel
  // without a sudden switch or a normalization of a near-zero vector.
  const bounce = uniforms.uBounce.value;
  bounce.set(0, 0, 0, 0);
  const tint = uniforms.uBounceTint.value.setScalar(0);
  let weight = 0;
  const parent = !target && reflectorFor ? world.positions.get(reflectorFor.id) : undefined;
  const px = point.x - (parent?.x ?? 0),
    py = point.y - (parent?.y ?? 0),
    pz = point.z - (parent?.z ?? 0);
  const height = Math.max(1, Math.hypot(px, py, pz));
  const horizon =
    parent && reflectorFor ? -Math.sqrt(Math.max(0, 1 - (reflectorFor.radius / height) ** 2)) : -1;
  let nearest = Infinity,
    visible = 1;
  for (const body of world.definition.bodies) {
    if (body === star || body === target) continue;
    const position = world.positions.get(body.id);
    if (!position) continue;
    const x = position.x - point.x,
      y = position.y - point.y,
      z = position.z - point.z;
    const along = x * direction.x + y * direction.y + z * direction.z;
    if (!target || body.parentId === target.id || target.parentId === body.id) {
      const range = Math.max(1, Math.hypot(x, y, z));
      // Phase is the angle at the reflector, not at the observer. They
      // diverge appreciably in the compressed orbital lanes.
      const sx = center.x - position.x,
        sy = center.y - position.y,
        sz = center.z - position.z;
      const solarRange = Math.max(1, Math.hypot(sx, sy, sz));
      const phase = Math.min(
        1,
        Math.max(0, 0.5 - (0.5 * (sx * x + sy * y + sz * z)) / (range * solarRange)),
      );
      // Crossfade local ground return into the disc above the surface.
      const orbit = smoothLod(1.012, 1.085, range / body.radius);
      const elevation = (x * px + y * py + z * pz) / (range * height);
      const above =
        parent && body !== reflectorFor ? smoothLod(horizon - 0.05, horizon + 0.14, elevation) : 1;
      const light = Math.min(0.29, 14 * (body.radius / range) ** 2) * phase * orbit * above;
      if (light > 0) {
        const w = light ** 4;
        const color = indirectPalette(body).disc;
        weight += w;
        bounce.x += (x / range) * w;
        bounce.y += (y / range) * w;
        bounce.z += (z / range) * w;
        bounce.w += light * w;
        tint.r += color.r * w;
        tint.g += color.g * w;
        tint.b += color.b * w;
      }
    }
    if (along <= 0 || along >= distance) continue;
    const cross = Math.hypot(
      y * direction.z - z * direction.y,
      z * direction.x - x * direction.z,
      x * direction.y - y * direction.x,
    );
    if (target) {
      const miss = cross - body.radius - along * sun;
      if (miss <= target.radius && miss < nearest) {
        nearest = miss;
        caster.set(
          x / target.radius,
          y / target.radius,
          z / target.radius,
          body.radius / target.radius,
        );
      }
    } else {
      visible = Math.min(visible, apparentDiscVisibility(sun, body.radius / along, cross / along));
    }
  }
  if (weight > 0) {
    bounce.multiplyScalar(1 / weight);
    bounce.w = Math.min(0.29, bounce.w);
    tint.multiplyScalar(1 / weight);
  }
  if (!target) {
    uniforms.uLightData.value.x *= visible;
    uniforms.uLightData.value.z = 1 - visible;
  }
}

/** Use the same attenuated flux for Three lights, custom finishes and the lab readout. */
export function publishStarlight(
  light: SurfaceLight,
  sample: ReturnType<typeof stellarUniforms>,
  strength: number,
  shade = 0,
) {
  light.uStarDirection.value.copy(sample.uLight.value);
  light.uStarColor.value.copy(sample.uStarlight.value);
  light.uStarIntensity.value = strength * sample.uLightData.value.x * (1 - shade);
  light.uStarVisibility.value = (1 - sample.uLightData.value.z) * (1 - shade);
  light.uReflectorTint.value.copy(sample.uBounceTint.value);
  light.uReflector.value.copy(sample.uBounce.value);
  light.uReflector.value.w *= strength / 2.1;
}

/** Fixed-size scratch for a moving facility. Never sample relative to the render origin. */
export function createAnchorLighting(
  world: SystemRuntime,
  parentId?: string,
  viewerLight?: SurfaceLight | null,
) {
  const star = world.definition.bodies.find((body) => body.kind === 'star');
  const parent = world.definition.bodies.find((body) => body.id === parentId);
  const sample = stellarUniforms(star);
  const light = createSurfaceLight(viewerLight ?? undefined);
  const up = new Vector3();
  const air = new LocalAtmosphere();
  const sunlight = new Vector3();
  return {
    light,
    parent,
    update(
      runtime: SystemRuntime,
      point: Pick<LogicalVector, 'x' | 'y' | 'z'>,
      viewer: SurfaceLight | null,
      coverage: number,
      shade = 0,
      animate = true,
      district = 0,
    ) {
      if (star) sampleStarlight(runtime, star, point, null, sample, parent ?? null);
      publishStarlight(light, sample, 2.1 * (1 - coverage), shade);
      light.uLightView.value = viewer?.uLightView.value ?? 0;
      const center = parent && runtime.positions.get(parent.id);
      if (parent && center && star) {
        up.set(point.x - center.x, point.y - center.y, point.z - center.z);
        const altitude = up.length() - parent.radius;
        up.normalize();
        sunlight
          .copy(runtime.positions.get(star.id) ?? center)
          .sub(center)
          .normalize();
        air.sample(parent, runtime.time, up, sunlight, altitude, animate);
        light.uStarIntensity.value *= 1 - air.shade;
        sampleHemisphere(
          light,
          parent,
          up,
          altitude,
          atmosphericDensity(parent, altitude),
          air.storm,
          district,
        );
      } else if (star) sampleHemisphere(light, undefined, up.set(0, 1, 0), 0, 0, 0, 0);
      if (star) light.uFillUp.value.w = 1 - coverage;
      if (
        viewer &&
        parent &&
        center &&
        Math.hypot(point.x - center.x, point.y - center.y, point.z - center.z) <
          parent.radius + 1000
      )
        light.uStarColor.value.copy(viewer.uStarColor.value);
    },
  };
}

export const stellarShadow = /* glsl */ `
  uniform vec4 uOcculter,uBounce;
  uniform vec3 uBounceTint;
  vec3 reflectedLight(vec3 radial,vec3 normal){
    float above=smoothstep(-.05,.14,dot(radial,uBounce.xyz));
    return uBounceTint*above*uBounce.w*(.14+max(0.,dot(normal,uBounce.xyz)));
  }
  // Horizon depression at height h on a sphere, with h expressed in radii.
  float solarDisc(float cosine,float h){
    float dip=sqrt(max(0.,h*(2.+h)))/(1.+max(0.,h));
    return smoothstep(-.024,.033,cosine+dip);
  }
  uniform vec3 uLightData;
  float eclipseAt(vec3 p, vec3 sun) {
    if (uOcculter.w <= 0.) return 1.;
    vec3 toward = uOcculter.xyz-p;
    float along = dot(toward,sun);
    if (along <= 0.) return 1.;
    float separation = length(cross(toward,sun));
    float penumbra = max(.0001, along*uLightData.y);
    float cover = min(1.,pow(uOcculter.w/penumbra,2.));
    return 1.-cover*(1.-smoothstep(abs(uOcculter.w-penumbra),uOcculter.w+penumbra,separation));
  }
`;
