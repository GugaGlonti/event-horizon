import type { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { cityParkCover } from './cityParks';
import { ENVIRONMENT_ART, environmentArt, type LinearRgb, linearRgb } from './environmentArt';
import type { Biome } from './environmentTypes';
import { havenPlanting, waterLevel } from './inlandWater';
import { riverAt } from './rivers';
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
  pigment: number;
  cultivation: number;
  park: number;
  wetness: number;
}

/** Contiguous fields are confined to suitable dry outskirts of a developed settlement. */
function cultivatedCover(body: CelestialDefinition, local: Readonly<Vector3>, fertile: number) {
  if (fertile <= 0.001) return 0;
  let cover = 0;
  for (const city of body.settlements ?? []) {
    if (city.purpose !== 'agriculture' && city.kind !== 'capital') continue;
    const cosLatitude = Math.cos(city.latitude);
    const sinLatitude = Math.sin(city.latitude);
    const cosLongitude = Math.cos(city.longitude);
    const sinLongitude = Math.sin(city.longitude);
    const horizontal = local.x * cosLongitude + local.z * sinLongitude;
    const dot = local.y * sinLatitude + horizontal * cosLatitude;
    const distanceSquared = Math.max(0, 2 - 2 * dot) * body.radius ** 2;
    if (distanceSquared > (city.radius * 3.3) ** 2) continue;
    const distance = Math.sqrt(distanceSquared) / city.radius;
    const east = (-local.x * sinLongitude + local.z * cosLongitude) * body.radius;
    const north = (local.y * cosLatitude - horizontal * sinLatitude) * body.radius;
    // At the district scale a common orientation reads as land use. Margins break up the grid.
    const x = (east * 0.88 - north * 0.47) / 370;
    const y = (east * 0.47 + north * 0.88) / 230;
    const border = Math.min(Math.abs(x - Math.round(x)), Math.abs(y - Math.round(y)));
    const parcel = surfaceNoise(Math.floor(x), Math.floor(y), 0, city.seed);
    const belt = range(1.38, 1.65, distance) * (1 - range(2.2, 3.3, distance));
    cover = Math.max(cover, belt * range(0.055, 0.13, border) * range(0.24, 0.61, parcel));
  }
  return cover * fertile;
}

/** Local climate baseline in kelvin, shared with the pilot's exposure model. */
export function surfaceTemperature(
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  elevation: number,
) {
  const sea = body.ocean?.level ?? 0;
  return (
    (body.climate?.temperature ?? 180) -
    Math.abs(local.y) ** 1.4 * 48 -
    Math.max(0, elevation - Math.max(0, sea)) * 0.006
  );
}

export function describeSurface(
  body: CelestialDefinition,
  local: Readonly<Vector3>,
  elevation = terrainHeight(body, local),
  slope = 1 - terrainNormal(body, local).dot(local),
): SurfaceDescription {
  const relief = body.terrain?.relief ?? 1;
  const alpineRelief = relief * 0.37 + (body.terrain?.baseRelief ?? relief) * 0.63;
  const river = riverAt(body, local);
  const level = waterLevel(body, local, river ?? null);
  const sea = Math.max(-10000, body.ocean?.level ?? -10000);
  const riparian = river ? 1 - range(river.halfWidth, river.halfWidth + 230, river.distance) : 0;
  const shoreline = Math.max(sea, level);
  const shore = shoreline + riparian * Math.max(0, (river?.level ?? shoreline) - shoreline);
  const temperature = surfaceTemperature(body, local, elevation);
  const variation = surfaceNoise(
    local.x * 9,
    local.y * 9,
    local.z * 9,
    (body.terrain?.seed ?? 1) + 1709,
  );
  const seed = body.terrain?.seed ?? 1;
  const metres = body.radius / 1800;
  const drainage = surfaceNoise(local.x * metres, local.y * metres, local.z * metres, seed + 601);
  // Windward coastal shelves stay green. High rocky slopes and the lee lose moisture gradually.
  const rainShadow = range(relief * 0.44, relief * 0.84, elevation) * range(0.32, 0.74, drainage);
  const moisture = clamp01(
    (body.climate?.moisture ?? 0) +
      (variation - 0.5) * 0.59 +
      (drainage - 0.5) * 0.2 +
      (1 - range(shore, shore + 500, elevation)) * 0.095 +
      riparian * 0.23 -
      rainShadow * 0.14 -
      Math.abs(local.y) * 0.12,
  );
  const pigment = clamp01(variation * 0.52 + drainage * 0.48);
  let rock = range(0.017, 0.145, slope),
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
        range(alpineRelief * (0.69 + pigment * 0.12), alpineRelief * 0.96, elevation) *
          (0.64 + Math.abs(local.y) * 0.36),
      );
      sand = Math.max(
        (1 - range(sea + 4, sea + (body.archetype === 'oceanic' ? 42 : 75), elevation)) *
          (1 - rock),
        (1 - range(0.12, 0.38, moisture)) * 0.7,
      );
      rock = Math.max(
        rock,
        range(alpineRelief * 0.57, alpineRelief * 0.85, elevation) * (1 - snow),
      );
      wetland =
        range(0.54, 0.78, moisture) *
        (1 - range(shore + 10, shore + 115, elevation)) *
        (1 - range(0.01, 0.08, slope));
      const planting =
        elevation > level && elevation < sea + 80 && body.id === 'pelagos'
          ? havenPlanting(body, local) * (1 - range(0.06, 0.16, slope))
          : 0;
      sand *= 1 - planting * 0.94;
      wetland *= 1 - planting * 0.85;
      green = (1 - wetland * (0.28 - riparian * 0.19)) * range(250, 266, temperature);
      forest =
        range(0.41, 0.69, moisture) *
        (0.67 + range(0.19, 0.76, drainage) * 0.33) *
        (1 - wetland * 0.7) *
        (1 - range(alpineRelief * 0.46, alpineRelief * 0.68, elevation)) *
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
      forest *= (0.17 + 0.83 * range(0.23, 0.64, grove)) * (1 - range(0.065, 0.19, slope));
      forest = Math.max(
        forest,
        riparian *
          (0.48 + 0.52 * range(0.012, 0.13, slope)) *
          (1 - range(0.18, 0.32, slope)) *
          (0.22 + 0.78 * range(0.19, 0.54, grove)) *
          (1 - snow) *
          0.94,
      );
      if (snow > 0.65) biome = 'polar';
      else if (rock > 0.45) biome = 'mountain';
      else if (wetland > 0.42) biome = 'wetland';
      else if (temperature < 268) biome = 'tundra';
      else if (forest > 0.33)
        biome =
          body.artProfile === 'bloom'
            ? 'alien grove'
            : temperature < 277
              ? 'taiga'
              : temperature > 291
                ? 'tropical forest'
                : 'forest';
      else if (elevation > alpineRelief * 0.52 && temperature < 283) biome = 'alpine meadow';
      else if (moisture < 0.32) biome = 'scrub';
      else biome = 'plains';
      break;
    }
    case 'desert':
      sand = 1;
      snow = 0;
      rock = Math.max(rock, range(relief * 0.43, relief * 0.72, elevation));
      biome =
        rock > 0.5
          ? 'sandstone'
          : elevation < relief * 0.22 && slope < 0.018
            ? 'salt flat'
            : 'dunes';
      break;
    case 'frozen':
      snow = (0.64 + variation * 0.36) * (1 - rock * 0.76);
      biome = slope < 0.038 && pigment > 0.6 && elevation < relief * 0.56 ? 'glacier' : 'ice';
      break;
    case 'volcanic':
      snow = 0;
      rock = 0.72 + range(0.31, 0.64, pigment) * 0.22 + slope * 0.06;
      sand = 1;
      // Narrow, warped drainage follows low basin floors, with a crust before emissive channels.
      lava =
        (1 - range(0.012, 0.064, Math.abs(drainage + (variation - 0.5) * 0.28 - 0.51))) *
        (1 - range(relief * 0.16, relief * 0.43, elevation)) *
        (1 - range(0.03, 0.18, slope));
      biome = lava > 0.3 ? 'lava' : rock < 0.79 ? 'ash' : 'basalt';
      break;
    default:
      rock = 1;
      snow = 0;
      break;
  }
  const cultivation =
    body.archetype === 'temperate' && elevation > sea + 26
      ? cultivatedCover(body, local, (1 - range(0.018, 0.067, slope)) * green * (1 - snow))
      : 0;
  forest *= 1 - cultivation * 0.98;
  const park = elevation > level + 8 && green > 0.25 ? cityParkCover(body, local) : 0;
  forest = Math.max(forest, park * 0.39);
  if (elevation <= level) {
    biome =
      level > sea
        ? river && river.distance < river.halfWidth && level === river.level
          ? 'river'
          : 'lake'
        : body.archetype === 'oceanic' && level - elevation < 54
          ? 'lagoon'
          : 'ocean';
    forest = 0;
  } else if (cultivation > 0.38) biome = 'farmland';
  else if (level > -Infinity && elevation < sea + 24 && rock < 0.5 && biome !== 'wetland')
    biome = 'coast';
  const frozen = clamp01(snow * (1 - range(0.018, 0.18, slope) * 0.95)),
    stone = clamp01(rock) * (1 - frozen),
    sediment =
      clamp01(sand + wetland * (0.42 - riparian * 0.26)) * (1 - frozen) * (1 - clamp01(rock));
  const vegetation = green * Math.max(0, 1 - frozen - stone - sediment);
  const remainder = Math.max(0, 1 - frozen - stone - sediment - vegetation);
  const bank = (1 - range(1, 21, elevation - shore)) * (1 - range(0.035, 0.19, slope));
  const wetness = clamp01(Math.max(bank, wetland * 0.84, riparian * 0.46) * (1 - frozen));
  return {
    elevation,
    slope,
    temperature,
    moisture,
    biome,
    cover: [vegetation, stone + remainder, sediment, frozen],
    forest,
    lava,
    pigment,
    cultivation,
    park,
    wetness,
  };
}

type SurfacePalette = (typeof ENVIRONMENT_ART)[keyof typeof ENVIRONMENT_ART]['ground'] & {
  woodland: LinearRgb;
};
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
    woodland: linearRgb(ENVIRONMENT_ART[environmentArt(body)].canopy),
  };
  bodyPalettes.set(body, palette);
  return palette;
}
/** Unlit surface color, shared by orbital baking and terrain-material inputs. */
export function surfaceColor(body: CelestialDefinition, sample: SurfaceDescription): LinearRgb {
  if (sample.biome === 'lake' || sample.biome === 'river') return inlandWaterTint;
  const p = surfacePalette(body),
    w = sample.cover;
  const forest = range(0.055, 0.52, sample.forest) * 0.82;
  const fertile = 0.86 + sample.pigment * 0.28;
  const channel = (i: 0 | 1 | 2) => {
    const vegetation = p.vegetation[i] * fertile * (1 - forest) + p.woodland[i] * forest * 0.8;
    const fields = p.sediment[i] * sample.cultivation * 0.4;
    return (
      (vegetation * (1 - sample.cultivation * 0.4) + fields) * w[0] +
      p.stone[i] * w[1] * (0.7 + sample.pigment * 0.46) +
      p.sediment[i] * w[2] +
      p.frozen[i] * w[3] * (0.87 + sample.pigment * 0.16) +
      sample.lava * (i === 0 ? 0.18 : i === 1 ? 0.019 : 0.003)
    );
  };
  return [channel(0), channel(1), channel(2)];
}

const inlandWaterTint = linearRgb('#2a7483');
