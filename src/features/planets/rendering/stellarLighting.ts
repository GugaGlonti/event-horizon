import { Color, Vector3, Vector4 } from 'three';
import type { Vector3 as LogicalVector } from '@/engine/math/linear';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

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
  if (!target) uniforms.uLightData.value.x *= visible;
}

export const stellarShadow = /* glsl */ `
  uniform vec4 uOcculter;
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
