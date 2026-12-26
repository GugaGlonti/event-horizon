import { Color, Vector3, Vector4 } from 'three';
import type { Vector3 as LogicalVector } from '@/engine/math/linear';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

/** Adapt slowly into darkness and quickly out of it. Do not meter the HUD, a
 * bright nozzle, or the hyperspace mask into the next frame. */
export function adaptExposure(current: number, night: number, dt: number) {
  const target = 1 + Math.min(1, Math.max(0, night)) * 0.32;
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
    uBounce: { value: new Vector4(0, 0, 0, 0) },
    uOcculter: { value: new Vector4() },
  };
}

/** Pick the most relevant caster, allowing for parallax across the target body. */
export function sampleStarlight(
  world: SystemRuntime,
  star: CelestialDefinition,
  point: Readonly<LogicalVector>,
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
  // Dominant reflector only. A moon sees planetshine, a planet sees its
  // satellites. Angular area and illuminated phase bound the reflected flux.
  const bounce = uniforms.uBounce.value;
  bounce.set(0, 0, 0, 0);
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
    if (reflectorFor && (body.parentId === reflectorFor.id || reflectorFor.parentId === body.id)) {
      const range = Math.max(1, Math.hypot(x, y, z));
      const phase = Math.min(1, Math.max(0, 0.5 - (0.5 * along) / range));
      const light = Math.min(0.29, 14 * (body.radius / range) ** 2) * phase;
      if (light > bounce.w) bounce.set(x / range, y / range, z / range, light);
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
  if (!target) {
    uniforms.uLightData.value.x *= visible;
    uniforms.uLightData.value.z = 1 - visible;
  }
}

export const stellarShadow = /* glsl */ `
  uniform vec4 uOcculter,uBounce;
  vec3 reflectedLight(vec3 radial,vec3 normal){
    float above=smoothstep(-.05,.14,dot(radial,uBounce.xyz));
    return vec3(.45,.71,1.)*above*uBounce.w*(.14+max(0.,dot(normal,uBounce.xyz)));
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
