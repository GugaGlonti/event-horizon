import type { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { ENVIRONMENT_ART, environmentArt, type LinearRgb, linearRgb } from './environmentArt';
import type { Biome } from './environmentTypes';
import { waterLevel } from './inlandWater';
import { clamp01, range, surfaceNoise } from './surfaceNoise';
import { terrainHeight, terrainNormal } from './terrain';

export interface SurfaceDescription {
  elevation: number;
  slope: number;
  temperature: number;
  moisture: number;
  biome: Biome;
  /** Physical cover fractions: vegetation, stone, sediment, frozen. Sum is one. */
  cover: [number, number, number, number];
  forest: number;
  lava: number;
}
export function describeSurface(
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  elevation = terrainHeight(body, local),
  slope = 1 - terrainNormal(body, local).dot(local),
): SurfaceDescription {
  const relief = body.terrain?.relief ?? 1;
  const level = waterLevel(body, local);
  const sea = Math.max(-10000, level);
  const temperature =
    (body.climate?.temperature ?? 180) -
    Math.abs(local.y) ** 1.4 * 48 -
    Math.max(0, elevation - Math.max(0, sea)) * 0.006;
  const variation = surfaceNoise(
    local.x * 9,
    local.y * 9,
    local.z * 9,
    (body.terrain?.seed ?? 1) + 1709,
  );
  const seed = body.terrain?.seed ?? 1;
  const metres = body.radius / 1800;
  const drainage = surfaceNoise(local.x * metres, local.y * metres, local.z * metres, seed + 601);
  const moisture = clamp01(
    (body.climate?.moisture ?? 0) +
      (variation - 0.5) * 0.59 +
      (drainage - 0.5) * 0.2 +
      (1 - range(sea, sea + 500, elevation)) * 0.08 -
      Math.abs(local.y) * 0.12,
  );
  let rock = range(0.025, 0.19, slope),
    sand = 0,
    snow = range(277, 264, temperature),
    green = 0,
    wetland = 0,
    forest = 0,
    lava = 0;
  let biome: Biome = 'rock';
  switch (body.archetype) {
    case 'temperate':
    case 'oceanic': {
      snow = Math.max(
        snow,
        range(relief * 0.72, relief * 0.94, elevation) * (0.6 + Math.abs(local.y) * 0.4),
      );
      sand = Math.max(
        1 - range(sea + 8, sea + 110, elevation),
        (1 - range(0.12, 0.38, moisture)) * 0.7,
      );
      rock = Math.max(rock, range(relief * 0.57, relief * 0.85, elevation) * (1 - snow));
      wetland =
        range(0.54, 0.78, moisture) *
        (1 - range(sea + 32, sea + 130, elevation)) *
        (1 - range(0.01, 0.08, slope));
      green = (1 - wetland * 0.36) * range(252, 268, temperature);
      forest =
        range(0.41, 0.69, moisture) *
        (0.57 + range(0.19, 0.76, drainage) * 0.43) *
        (1 - wetland * 0.7) *
        (1 - range(relief * 0.48, relief * 0.75, elevation)) *
        (1 - rock) *
        (1 - sand) *
        (1 - snow);
      const groveScale = body.radius / 225;
      const warp = (drainage - 0.5) * 3.2;
      const grove = surfaceNoise(
        local.x * groveScale + warp,
        local.y * groveScale - warp * 0.62,
        local.z * groveScale + warp * 0.34,
        seed + 311,
      );
      forest *= (0.16 + 0.84 * range(0.27, 0.64, grove)) * (1 - range(0.075, 0.16, slope));
      if (snow > 0.65) biome = 'polar';
      else if (rock > 0.45) biome = 'mountain';
      else if (wetland > 0.42) biome = 'wetland';
      else if (temperature < 268) biome = 'tundra';
      else if (forest > 0.33)
        biome = temperature < 277 ? 'taiga' : temperature > 294 ? 'tropical forest' : 'forest';
      else biome = 'plains';
      break;
    }
    case 'desert':
      sand = 1;
      snow = 0;
      rock = Math.max(rock, range(relief * 0.45, relief * 0.7, elevation));
      biome =
        rock > 0.5 ? 'rock' : elevation < relief * 0.2 && slope < 0.016 ? 'salt flat' : 'dunes';
      break;
    case 'frozen':
      snow = (0.74 + variation * 0.26) * (1 - rock * 0.65);
      biome = 'ice';
      break;
    case 'volcanic':
      snow = 0;
      rock = 0.86 + slope * 0.14;
      sand = 1;
      lava =
        (1 - range(0.017, 0.067, Math.abs(variation + (drainage - 0.5) * 0.27 - 0.5))) *
        (1 - range(relief * 0.2, relief * 0.5, elevation));
      biome = lava > 0.3 ? 'lava' : 'basalt';
      break;
    default:
      rock = 1;
      snow = 0;
      break;
  }
  if (elevation <= level) {
    biome = level > (body.ocean?.level ?? -Infinity) ? 'lake' : 'ocean';
    forest = 0;
  } else if (level > -Infinity && elevation < sea + 45) biome = 'coast';
  const frozen = clamp01(snow * (1 - range(0.045, 0.26, slope) * 0.79)),
    stone = clamp01(rock) * (1 - frozen),
    sediment = clamp01(sand + wetland * 0.42) * (1 - frozen) * (1 - clamp01(rock));
  const vegetation = green * Math.max(0, 1 - frozen - stone - sediment);
  const remainder = Math.max(0, 1 - frozen - stone - sediment - vegetation);
  return {
    elevation,
    slope,
    temperature,
    moisture,
    biome,
    cover: [vegetation, stone + remainder, sediment, frozen],
    forest,
    lava,
  };
}

type SurfacePalette = (typeof ENVIRONMENT_ART)[keyof typeof ENVIRONMENT_ART]['ground'];
const bodyPalettes = new WeakMap<CelestialDefinition, SurfacePalette>();

export function surfacePalette(body: CelestialDefinition): SurfacePalette {
  const cached = bodyPalettes.get(body);
  if (cached) return cached;
  const ground = ENVIRONMENT_ART[environmentArt(body)].ground;
  const companion = linearRgb(body.surface.palette[1]);
  const highlight = linearRgb(body.surface.palette[2]);
  const mix = (base: LinearRgb, tint: LinearRgb, weight: number): LinearRgb => [
    base[0] * (1 - weight) + tint[0] * weight,
    base[1] * (1 - weight) + tint[1] * weight,
    base[2] * (1 - weight) + tint[2] * weight,
  ];
  const palette = {
    vegetation: mix(ground.vegetation, companion, body.artProfile ? 0.04 : 0.1),
    stone: mix(ground.stone, companion, 0.16),
    sediment: mix(ground.sediment, highlight, 0.1),
    frozen: mix(ground.frozen, highlight, 0.08),
  };
  bodyPalettes.set(body, palette);
  return palette;
}
/** Unlit surface color, shared by orbital baking and terrain-material inputs. */
export function surfaceColor(body: CelestialDefinition, sample: SurfaceDescription): LinearRgb {
  if (sample.biome === 'lake') return inlandWaterTint;
  const p = surfacePalette(body),
    w = sample.cover;
  const forest = 1 - sample.forest * 0.72;
  const channel = (i: 0 | 1 | 2) =>
    p.vegetation[i] * w[0] * forest + p.stone[i] * w[1] + p.sediment[i] * w[2] + p.frozen[i] * w[3];
  return [channel(0), channel(1), channel(2)];
}

const inlandWaterTint = linearRgb('#2a7483');
