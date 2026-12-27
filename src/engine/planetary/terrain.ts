import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { inMarina } from './cityPlan';
import { surfaceDirection } from './coordinates';
import { gradeAt } from './earthworks';
import { foundationRadius } from './foundations';
import { impactRelief, ridgeRange, surveyRegionHeight } from './geology';
import { shapeInlandBasins, waterLevel } from './inlandWater';
import { carveRiverValleys } from './rivers';
import { clamp01, surfaceNoise as noise, range, smooth } from './surfaceNoise';
import { urbanWater } from './urbanWater';

function anchorFrame({ latitude, longitude }: { latitude: number; longitude: number }) {
  return {
    direction: surfaceDirection(latitude, longitude),
    cosineLatitude: Math.cos(latitude),
    sineLatitude: Math.sin(latitude),
    cosineLongitude: Math.cos(longitude),
    sineLongitude: Math.sin(longitude),
  };
}

function createTerrainAnchors(body: CelestialDefinition) {
  return {
    landforms: (body.pointsOfInterest ?? []).flatMap((point) =>
      point.landform ? [{ ...anchorFrame(point), kind: point.landform }] : [],
    ),
    cities: (body.settlements ?? []).map((city) => ({ ...anchorFrame(city), city })),
    landingZones: (body.landingZones ?? []).map((zone) => ({
      direction: surfaceDirection(zone.latitude, zone.longitude),
      zone,
    })),
  };
}

const terrainAnchors = new WeakMap<CelestialDefinition, ReturnType<typeof createTerrainAnchors>>();

function anchorsFor(body: CelestialDefinition) {
  let anchors = terrainAnchors.get(body);
  if (!anchors) {
    anchors = createTerrainAnchors(body);
    terrainAnchors.set(body, anchors);
  }
  return anchors;
}

/** Bounded spherical field: continental shelves, warped ridge belts and regional detail. */
export function naturalTerrainHeight(body: CelestialDefinition, direction: Readonly<Vector3>) {
  const terrain = body.terrain;
  if (!terrain) return 0;
  const { x, y, z } = direction,
    seed = terrain.seed,
    relief = terrain.baseRelief ?? terrain.relief;
  const warp = terrain.octaves >= 2 ? noise(x * 5, y * 5, z * 5, seed + 37) - 0.5 : 0;
  // The regional field bends continental edges without moving the authored survey region.
  const continent = noise(
    x * 2.4 + warp * 0.38,
    y * 2.4 - warp * 0.19,
    z * 2.4 + warp * 0.28,
    seed + 901,
  );
  const regional =
    terrain.octaves >= 3 ? noise(x * 13 + warp, y * 13, z * 13 - warp, seed + 71) : continent;
  const ridge =
    terrain.octaves >= 4
      ? 1 - Math.abs(noise(x * 24 + warp * 2, y * 19, z * 24, seed + 107) * 2 - 1)
      : 1 - Math.abs(regional * 2 - 1);
  const detail =
    terrain.octaves >= 5
      ? noise(
          x * terrain.frequency * 4,
          y * terrain.frequency * 4,
          z * terrain.frequency * 4,
          seed + 211,
        ) - 0.5
      : 0;
  const fine =
    terrain.octaves >= 6
      ? noise(
          x * terrain.frequency * 12,
          y * terrain.frequency * 12,
          z * terrain.frequency * 12,
          seed + 503,
        ) - 0.5
      : 0;
  const belt = range(0.48, 0.76, regional);
  const dissected =
    terrain.octaves >= 5 ? ridgeRange(x * 29, y * 24, z * 29, seed, warp) : ridge ** 4;
  const shelf = range(0.18, 0.43, continent);
  let value =
    0.08 +
    continent * 0.38 +
    shelf * 0.07 +
    belt * dissected * 0.34 +
    detail * (0.046 + belt * 0.068) +
    fine * (0.018 + belt * 0.022);
  const localRelief =
    terrain.octaves >= 6
      ? (noise(
          (x * body.radius) / 180,
          (y * body.radius) / 180,
          (z * body.radius) / 180,
          seed + 701,
        ) -
          0.5) *
        Math.min(7, relief * 0.004)
      : 0;
  for (let octave = 6; octave < terrain.octaves; octave++) {
    const frequency = terrain.frequency * 12 * 2 ** (octave - 5);
    value +=
      (noise(x * frequency, y * frequency, z * frequency, seed + octave * 1013) - 0.5) *
      0.008 *
      0.5 ** (octave - 6);
  }
  switch (body.archetype) {
    case 'temperate':
      value += 0.026 * range(0.35, 0.71, continent) * range(0.4, 0.68, regional) - 0.12;
      break;
    case 'oceanic': {
      const islands = range(0.37, 0.65, continent) * range(0.45, 0.73, regional);
      const shelf = range(0.31, 0.53, continent) * (1 - range(0.6, 0.83, continent));
      value += islands * 0.135 + shelf * 0.04 - 0.25;
      break;
    }
    case 'desert': {
      const crosswind = x * 180 + z * 105 + warp * 14 + (regional - 0.5) * 9;
      const dune = Math.sin(crosswind) + 0.24 * Math.sin(crosswind * 2.0 - 0.85);
      const mesaTop = range(0.48, 0.57, regional) * range(0.36, 0.58, continent);
      value += dune * (1 - belt) * 0.04 + mesaTop * 0.105;
      value -= Math.exp(-Math.abs(regional - 0.48) * 58) * (0.11 + 0.08 * dissected);
      value += 0.07 * belt * range(0.47, 0.52, regional);
      break;
    }
    case 'frozen': {
      const trough = Math.abs(regional - 0.49 + warp * 0.08);
      value += 0.09 - (1 - range(0.012, 0.095, trough)) * (0.08 + 0.08 * belt);
      value -= Math.exp(-Math.abs(trough - 0.012 + detail * 0.065) * 95) * 0.065;
      break;
    }
    case 'volcanic':
      value += 0.2 * ridge ** 6 + 0.08 * dissected ** 2;
      break;
    case 'barren':
      value += terrain.octaves >= 4 ? impactRelief(x * 8, y * 8, z * 8, seed) : 0;
      break;
  }
  let height = relief * value + localRelief;
  if (body.id === 'pelagos') height = surveyRegionHeight(body, direction, height, localRelief);
  for (const anchor of anchorsFor(body).landforms) {
    const distance2 = Math.max(0, 2 - 2 * anchor.direction.dot(direction)) * body.radius ** 2;
    if (distance2 > 18000 ** 2) continue;
    const east = (-anchor.sineLongitude * x + anchor.cosineLongitude * z) * body.radius;
    const north =
      (y * anchor.cosineLatitude -
        (x * anchor.cosineLongitude + z * anchor.sineLongitude) * anchor.sineLatitude) *
      body.radius;
    const footprint = 1 - range(14000 ** 2, 18000 ** 2, distance2);
    const spine = east + north * 0.25 + 370 * Math.sin(north / 1900);
    const elongated = Math.exp(-((spine / 1800) ** 2) - (north / 10000) ** 4);
    const distance = Math.sqrt(distance2) / 6500;
    let landform = 0;
    switch (anchor.kind) {
      case 'mountain':
        landform = elongated * (0.24 + 0.38 * dissected);
        break;
      case 'canyon': {
        const walls = Math.abs(spine) / (1350 + 500 * ridge);
        const valley = (1 - range(0.24, 1.05, walls)) * Math.exp(-((north / 10000) ** 4));
        const benches =
          range(0.54, 1.04, walls) *
          (1 - range(1.3, 2.4, walls)) *
          Math.exp(-((north / 7600) ** 4));
        landform = -valley * (0.22 + 0.14 * ridge) + benches * (0.12 + 0.12 * dissected);
        break;
      }
      case 'fracture':
        landform = -elongated * (0.26 + 0.15 * ridge);
        break;
      case 'crater':
        landform =
          Math.exp(-((distance - 0.8) ** 2) * 35) * 0.3 - Math.exp(-distance * distance * 3) * 0.25;
        break;
      case 'caldera': {
        const angle = Math.atan2(north, east);
        const radius = distance * (1 + 0.16 * Math.sin(angle * 3 + warp));
        const breach = range(0.63, 0.92, Math.cos(angle + 0.69));
        const rampart = Math.exp(-((radius - 0.79) ** 2) * 30) * (0.37 - breach * 0.28);
        const inside = (1 - range(0.45, 0.72, radius)) * (0.33 - detail * 0.15);
        landform = rampart + dissected * Math.exp(-(radius ** 2)) * 0.15 - inside;
        break;
      }
      case 'archipelago': {
        const chain = east * 0.78 + north * 0.63;
        const cross = north * 0.78 - east * 0.63;
        const islands = Math.max(
          Math.exp(-((chain / 2600) ** 2) - ((cross - 460) / 1650) ** 2),
          0.87 * Math.exp(-(((chain + 5800) / 1760) ** 2) - ((cross + 980) / 1350) ** 2),
          0.69 * Math.exp(-(((chain - 6400) / 1720) ** 2) - ((cross - 550) / 1690) ** 2),
          0.58 * Math.exp(-(((chain - 9400) / 1100) ** 2) - ((cross + 1550) / 1110) ** 2),
        );
        landform =
          Math.exp(-((cross / 3200) ** 2)) * 0.041 +
          islands * (0.23 + 0.2 * dissected) -
          Math.exp(-((cross / 9000) ** 2)) * 0.046 +
          warp * 0.07 * islands;
        break;
      }
      case 'glacier': {
        const axis = east + 600 * Math.sin(north / 2700) + north * 0.19;
        const basin = Math.exp(-((axis / 2350) ** 4) - (north / 8100) ** 4);
        const wall = Math.exp(-(((Math.abs(axis) - 3250) / 1340) ** 2) - (north / 9200) ** 4);
        const fractures = Math.sin(north / 132 + Math.sin(axis / 390) * 3.2);
        const floor = relief * 0.29 + north * 0.012 - Math.max(0, fractures) ** 4 * 18;
        landform = ((floor - height) / relief) * basin * 0.94 + wall * (0.27 + dissected * 0.29);
        break;
      }
    }
    height += landform * relief * footprint;
  }
  height = shapeInlandBasins(body, direction, height);
  return Math.max(0, Math.min(terrain.relief, carveRiverValleys(body, direction, height)));
}
/** Authority and terrain workers share the same engineered foundations and shorelines. */
export function terrainHeight(body: CelestialDefinition, direction: Readonly<Vector3>) {
  let height = naturalTerrainHeight(body, direction);
  const { cities, landingZones } = anchorsFor(body);
  for (const { city, cosineLatitude, sineLatitude, cosineLongitude, sineLongitude } of cities) {
    const cosine = Math.max(
      0.01,
      direction.x * cosineLatitude * cosineLongitude +
        direction.y * sineLatitude +
        direction.z * cosineLatitude * sineLongitude,
    );
    const distance = Math.sqrt(Math.max(0, 2 - 2 * cosine)) * body.radius;
    if (distance > city.radius * (city.id === 'pelagos-regional-2' ? 1.4 : 1.3)) continue;
    const east = -sineLongitude * direction.x + cosineLongitude * direction.z;
    const south =
      sineLatitude * (cosineLongitude * direction.x + sineLongitude * direction.z) -
      cosineLatitude * direction.y;
    if (city.survey) {
      const r = body.radius + city.elevation;
      const scale = r / cosine;
      const grade = gradeAt(
        city,
        -east * scale,
        south * scale,
        (body.radius + height) * cosine - r,
      );
      if (grade !== undefined) height = (r + grade) / cosine - body.radius;
      continue;
    }
    const radius = foundationRadius(city, Math.atan2(south, -east));
    const blend = smooth(clamp01((distance - radius) / (radius * 0.28)));
    const foundation = (body.radius + city.elevation) / cosine - body.radius;
    height = foundation + (height - foundation) * blend;
    const planeRadius = body.radius + foundation;
    if (
      inMarina(city, -east * planeRadius, south * planeRadius) ||
      urbanWater(city, -east * planeRadius, south * planeRadius)
    )
      height -= 4;
  }
  for (const { zone, direction: center } of landingZones) {
    const distance = center.distanceTo(direction) * body.radius;
    const blend = smooth(Math.max(0, Math.min(1, (distance - zone.radius) / zone.radius)));
    height = zone.elevation + (height - zone.elevation) * blend;
  }
  return height;
}
export function terrainPoint(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  out = new Vector3(),
) {
  return out.copy(direction).multiplyScalar(body.radius + terrainHeight(body, direction));
}
/** Central differences sample the same field across face and patch boundaries. */
export function terrainNormal(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  out = new Vector3(),
) {
  const tangent = new Vector3().crossVectors(new Vector3(0, 1, 0), direction);
  if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0);
  tangent.normalize();
  const bitangent = new Vector3().crossVectors(direction, tangent).normalize();
  const epsilon = 2 / body.radius;
  const a = terrainPoint(
    body,
    new Vector3().copy(direction).addScaledVector(tangent, epsilon).normalize(),
  );
  const b = terrainPoint(
    body,
    new Vector3().copy(direction).addScaledVector(tangent, -epsilon).normalize(),
  );
  const c = terrainPoint(
    body,
    new Vector3().copy(direction).addScaledVector(bitangent, epsilon).normalize(),
  );
  const d = terrainPoint(
    body,
    new Vector3().copy(direction).addScaledVector(bitangent, -epsilon).normalize(),
  );
  out.crossVectors(a.sub(b), c.sub(d)).normalize();
  if (out.dot(direction) < 0) out.negate();
  return out;
}
export function atmosphericDensity(body: CelestialDefinition, altitude: number) {
  const atmosphere = body.atmosphere;
  if (!atmosphere?.height || altitude >= atmosphere.height) return 0;
  const h = Math.max(0, altitude);
  const edge = Math.max(0, Math.min(1, (atmosphere.height - h) / (atmosphere.height * 0.15)));
  return (
    (atmosphere.density ?? 1) *
    Math.exp(-h / (atmosphere.scaleHeight ?? atmosphere.height / 4)) *
    smooth(edge)
  );
}
export function gravityAcceleration(body: CelestialDefinition, distance: number) {
  const gravity = body.gravity;
  if (!gravity || distance >= gravity.influenceRadius) return 0;
  const fade = Math.max(
    0,
    Math.min(1, (gravity.influenceRadius - distance) / (gravity.influenceRadius * 0.2)),
  );
  return (
    gravity.surfaceAcceleration *
    (body.radius / Math.max(body.radius, distance)) ** 2 *
    smooth(fade)
  );
}

/** Liquids block penetration but never permit conventional landing. */
export function surfaceHeight(body: CelestialDefinition, direction: Readonly<Vector3>) {
  return Math.max(waterLevel(body, direction), terrainHeight(body, direction));
}

/** Conservative radial bound, including engineered tangent foundations and landing-zone overrides. */
export function maximumTerrainHeight(body: CelestialDefinition) {
  let height = body.terrain?.relief ?? 0;
  for (const zone of body.landingZones ?? []) height = Math.max(height, zone.elevation);
  for (const city of body.settlements ?? []) {
    const cosine =
      1 - ((city.radius * (city.id === 'pelagos-regional-2' ? 1.4 : 1.3)) / body.radius) ** 2 / 2;
    height = Math.max(
      height,
      (body.radius + city.elevation) / Math.max(0.01, cosine) - body.radius,
    );
  }
  return Math.max(height, body.ocean?.level ?? 0);
}
