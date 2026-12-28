import { Color, type Vector3 } from 'three';
import { ENVIRONMENT_ART, environmentArt } from '@/engine/planetary/environmentArt';
import { smoothLod } from '@/engine/rendering/renderLod';
import type { SurfaceLight } from '@/engine/rendering/surfaceLighting';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

function palette(body: CelestialDefinition) {
  const art = ENVIRONMENT_ART[environmentArt(body)];
  const sky = new Color(art.shade);
  if (body.atmosphere) sky.lerp(new Color(body.atmosphere.color), 0.32);
  const ground = new Color()
    .fromArray(art.ground.stone)
    .lerp(new Color(body.surface.palette[1]), 0.32);
  const disc = new Color(body.surface.palette[0]).lerp(new Color(body.surface.palette[1]), 0.48);
  if (body.atmosphere) disc.lerp(new Color(body.atmosphere.color), 0.48);
  disc.multiplyScalar(0.82 / Math.max(0.06, disc.r, disc.g, disc.b)).addScalar(0.18);
  return { sky, ground, disc };
}
const palettes = new WeakMap<CelestialDefinition, ReturnType<typeof palette>>();
export function indirectPalette(body: CelestialDefinition) {
  let colors = palettes.get(body);
  if (!colors) {
    colors = palette(body);
    palettes.set(body, colors);
  }
  return colors;
}

// All three inputs use linear radiance. Ground return survives on bare rock.
// The sky has no source in vacuum, even when the previous body had air.
export function sampleHemisphere(
  light: SurfaceLight,
  body: CelestialDefinition | undefined,
  up: Vector3,
  altitude: number,
  density: number,
  weather: number,
  district: number,
) {
  const sky = light.uSkyFill.value,
    ground = light.uGroundFill.value;
  light.uFillUp.value.set(up.x, up.y, up.z, 1);
  sky.setScalar(0);
  ground.setScalar(0);
  if (!body) return;
  const colors = indirectPalette(body);
  const elevation = up.dot(light.uStarDirection.value);
  const day = smoothLod(-0.15, 0.42, elevation);
  const flux = Math.min(1.42, light.uStarIntensity.value / 2.1);
  const air = body.atmosphere ? Math.sqrt(Math.min(1, Math.max(0, density))) : 0;
  const storm = Math.min(1, Math.max(0, weather));
  const dusk = 1 - smoothLod(0, 0.27, Math.abs(elevation));
  const local = 1 - smoothLod(0.012, 0.085, altitude / body.radius);
  const moon = light.uReflector.value;
  const lunar = moon.w * Math.max(0, moon.x * up.x + moon.y * up.y + moon.z * up.z);
  sky
    .copy(colors.sky)
    .lerp(light.uStarColor.value, storm * 0.42)
    .multiplyScalar(air * (0.012 + day * (0.07 + 0.31 * flux) * (1 - 0.48 * storm) + lunar * 0.32));
  sky.r += air * dusk * 0.077;
  sky.g += air * dusk * 0.021;
  ground
    .copy(colors.ground)
    .multiplyScalar(local * (0.014 + 0.47 * flux * Math.max(0, elevation) + lunar * 0.25));
  ground.r += sky.r * 0.14;
  ground.g += sky.g * 0.14;
  ground.b += sky.b * 0.14;
  const glow = local * Math.max(0, Math.min(1, district));
  ground.r += glow * 0.105;
  ground.g += glow * 0.039;
  ground.b += glow * 0.009;
}
