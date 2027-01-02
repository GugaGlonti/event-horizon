import { settlementSuitability } from '@/engine/planetary/cities';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { ENVIRONMENT_ART } from '@/engine/planetary/environmentArt';
import { inlandLakes, waterLevel } from '@/engine/planetary/inlandWater';
import { riverAt } from '@/engine/planetary/rivers';
import { terrainHeight, terrainNormal } from '@/engine/planetary/terrain';
import type { CelestialDefinition } from './worldTypes';

const archetypes = ['temperate', 'desert', 'oceanic', 'frozen', 'volcanic', 'barren', 'gas-giant'];
export const civilizations = ['UNINHABITED', 'OUTPOST', 'COLONY', 'DEVELOPED', 'HIGHLY_URBANIZED'];
export function validatePlanet(body: CelestialDefinition, fail: (message: string) => never) {
  const finite = Number.isFinite;
  const geographic = (p: { latitude: number; longitude: number }) =>
    finite(p.latitude) &&
    Math.abs(p.latitude) <= Math.PI / 2 &&
    finite(p.longitude) &&
    Math.abs(p.longitude) <= Math.PI;
  if (
    body.archetype &&
    (!archetypes.includes(body.archetype) ||
      (body.archetype === 'gas-giant') !== (body.kind === 'gas-giant'))
  )
    fail(`Invalid archetype for ${body.id}.`);
  if (body.artProfile !== undefined && !Object.hasOwn(ENVIRONMENT_ART, body.artProfile))
    fail(`Invalid environment art profile for ${body.id}.`);
  if (body.civilization && !civilizations.includes(body.civilization))
    fail('Invalid civilization.');
  if (
    body.ocean &&
    (!finite(body.ocean.level) ||
      body.ocean.level < 0 ||
      !/^#[\da-f]{6}$/i.test(body.ocean.color) ||
      !body.terrain ||
      body.ocean.level >= body.terrain.relief)
  )
    fail('Invalid ocean.');
  const mist = body.atmosphere?.valleyMist ?? [];
  if (
    mist.length > 2 ||
    mist.some(
      (zone) =>
        !body.terrain ||
        !geographic(zone) ||
        !finite(zone.elevation) ||
        zone.elevation < 0 ||
        zone.elevation > body.terrain.relief ||
        !finite(zone.bearing) ||
        !finite(zone.radius) ||
        zone.radius < 150 ||
        zone.radius > body.radius * 0.08 ||
        !finite(zone.width) ||
        zone.width < 100 ||
        zone.width > zone.radius ||
        !finite(zone.thickness) ||
        zone.thickness < 15 ||
        zone.thickness > zone.width ||
        !finite(zone.strength) ||
        zone.strength < 0 ||
        zone.strength > 2,
    )
  )
    fail('Invalid valley mist volume.');
  const climate = body.climate;
  if (
    climate &&
    (!finite(climate.temperature) ||
      climate.temperature < 0 ||
      !finite(climate.moisture) ||
      climate.moisture < 0 ||
      climate.moisture > 1 ||
      !finite(climate.period) ||
      climate.period <= 0 ||
      (climate.year !== undefined && (!finite(climate.year) || climate.year <= climate.period)) ||
      !finite(climate.windSpeed) ||
      climate.windSpeed < 0 ||
      climate.windSpeed > 100 ||
      !finite(climate.cloudCover) ||
      climate.cloudCover < 0 ||
      climate.cloudCover > 1 ||
      climate.weather.length > 8 ||
      climate.weather.some(
        (w) => !['clear', 'rain', 'snow', 'dust', 'sandstorm', 'ash'].includes(w),
      ))
  )
    fail('Invalid climate.');
  const cities = body.settlements ?? [];
  if (
    cities.length > 8 ||
    (cities.length && (!body.landable || body.civilization === 'UNINHABITED'))
  )
    fail('Invalid settlement eligibility.');
  const developed = body.civilization === 'DEVELOPED' || body.civilization === 'HIGHLY_URBANIZED';
  if (cities.filter((s) => s.kind === 'capital').length !== (developed ? 1 : 0))
    fail('Developed worlds require exactly one capital.');
  const regions = cities.filter((s) => s.kind === 'regional').length;
  if (developed && (regions < 3 || regions > 6))
    fail('Developed worlds require three to six regional cities.');
  for (const city of cities) {
    const up = surfaceDirection(city.latitude, city.longitude);
    const suitable = city.authored
      ? body.landable &&
        terrainHeight(body, up) >
          waterLevel(body, up) +
            (city.survey?.design.projects.some((p) => p.treatment === 'channel') ? 1.5 : 60) &&
        terrainNormal(body, up).dot(up) > 0.98
      : settlementSuitability(body, city.latitude, city.longitude).suitable;
    if (!suitable) fail('Unsuitable settlement terrain.');
    if (
      !city.id ||
      !city.name.trim() ||
      !geographic(city) ||
      !finite(city.radius) ||
      city.radius < 100 ||
      city.radius > body.radius * 0.05 ||
      !finite(city.elevation) ||
      city.elevation <= waterLevel(body, up) ||
      (city.authored !== undefined && typeof city.authored !== 'boolean') ||
      !Number.isInteger(city.seed) ||
      !Number.isInteger(city.population) ||
      city.population < 0 ||
      !['capital', 'regional', 'outpost'].includes(city.kind) ||
      !['towers', 'domes', 'habitats', 'industrial', 'modules'].includes(city.style) ||
      ![
        'administration',
        'trade',
        'mining',
        'research',
        'agriculture',
        'industry',
        'military',
      ].includes(city.purpose)
    )
      fail('Invalid settlement metadata.');
    for (const other of cities)
      if (
        other !== city &&
        surfaceDirection(city.latitude, city.longitude).distanceTo(
          surfaceDirection(other.latitude, other.longitude),
        ) *
          body.radius <
          (city.radius + other.radius) * 2
      )
        fail('Settlements overlap.');
  }
  for (const point of body.pointsOfInterest ?? [])
    if (
      point.landform &&
      !['canyon', 'mountain', 'caldera', 'crater', 'archipelago', 'fracture', 'glacier'].includes(
        point.landform,
      )
    )
      fail('Invalid landmark landform.');
  const lakes = inlandLakes(body);
  if (lakes.length > 4) fail('Too many inland basins.');
  for (const { point, direction } of lakes) {
    const { level, radius, depth, outlet, bearing = 0, aspect = 1 } = point.lake;
    if (
      !body.terrain ||
      !geographic(point) ||
      !finite(radius) ||
      radius < 200 ||
      radius > body.radius * 0.025 ||
      !finite(depth) ||
      depth <= 0 ||
      !finite(level) ||
      !finite(bearing) ||
      !finite(aspect) ||
      aspect < 0.45 ||
      aspect > 1 ||
      level - depth <= (body.ocean?.level ?? 0) ||
      level + depth >= body.terrain.relief ||
      point.landform ||
      lakes.some(
        (other) =>
          other.point !== point &&
          other.direction.distanceTo(direction) * body.radius <
            (other.point.lake.radius + radius) * 1.7,
      )
    )
      fail('Invalid inland basin.');
    if (
      outlet &&
      (!finite(outlet.heading) ||
        !finite(outlet.width) ||
        outlet.width <= 2 ||
        outlet.width >= radius * 0.25 ||
        !finite(outlet.drop) ||
        outlet.drop <= 0 ||
        level - outlet.drop <= (body.ocean?.level ?? 0) ||
        !finite(outlet.run) ||
        outlet.run <= outlet.width ||
        outlet.run >= radius * 0.3)
    )
      fail('Invalid inland basin outlet.');
  }
  const rivers = body.rivers ?? [];
  if (rivers.length > 3) fail('Too many named rivers.');
  const riverIds = new Set<string>();
  for (const { id, nodes } of rivers) {
    if (!body.terrain || !id || riverIds.has(id) || nodes.length < 2 || nodes.length > 16)
      fail('Invalid river definition.');
    riverIds.add(id);
    for (const [i, node] of nodes.entries()) {
      const previous = nodes[i - 1];
      if (
        !geographic(node) ||
        !finite(node.width) ||
        node.width < 5 ||
        node.width > 350 ||
        !finite(node.level) ||
        node.level < 0 ||
        node.level >= body.terrain.relief ||
        (previous &&
          (previous.level < node.level ||
            surfaceDirection(previous.latitude, previous.longitude).distanceTo(
              surfaceDirection(node.latitude, node.longitude),
            ) *
              body.radius <
              (previous.width + node.width) * 0.5))
      )
        fail('Invalid river grade or channel width.');
    }
  }
  for (const foundation of [...(body.settlements ?? []), ...(body.landingZones ?? [])]) {
    const river = riverAt(body, surfaceDirection(foundation.latitude, foundation.longitude));
    if (river && river.distance < foundation.radius + river.halfWidth)
      fail('River crosses an engineered foundation.');
  }
  const zoneIds = new Set<string>();
  for (const zone of body.restrictedZones ?? []) {
    if (
      !zone.id ||
      zoneIds.has(zone.id) ||
      !zone.name.trim() ||
      !geographic(zone) ||
      !finite(zone.radius) ||
      zone.radius <= 0 ||
      zone.radius >= Math.PI * body.radius ||
      !finite(zone.ceiling) ||
      zone.ceiling <= 0
    )
      fail('Invalid restricted airspace.');
    zoneIds.add(zone.id);
  }
}
