import { Vector3 } from '@/engine/math/linear';
import { havenCity, havenSolids } from '@/engine/stations/haven';
import { heliosCity, heliosSolids } from '@/engine/stations/helios';
import { rime, rimeFlight, rimePorts } from '@/engine/stations/rime';
import { type StationDefinition, stationWalkways } from '@/engine/stations/stationTypes';
import { padSpacing } from '@/engine/stations/terminalApron';
import type { CelestialDefinition, Position3 } from '@/engine/world/worldTypes';
import { generateCityLayout } from './cityLayout';
import { streetEnd } from './cityPlan';
import { type CityState, readCityState, survivingStructures } from './cityState';
import { surfaceArc, surfaceDirection, tangentFrame } from './coordinates';
import type { Civilization, SettlementDefinition } from './environmentTypes';
import { waterLevel } from './inlandWater';
import { seededRandom } from './seededRandom';
import { naturalTerrainHeight, terrainHeight, terrainNormal } from './terrain';
import { urbanFlight } from './urbanFlight';

export { type CityLayout, generateCityLayout } from './cityLayout';
export { seededRandom } from './seededRandom';
export function settlementSuitability(
  body: CelestialDefinition,
  latitude: number,
  longitude: number,
) {
  const up = surfaceDirection(latitude, longitude);
  const height = naturalTerrainHeight(body, up);
  const slope = terrainNormal({ ...body, settlements: [], landingZones: [] }, up).dot(up);
  return {
    height,
    slope,
    suitable: Boolean(body.landable && height > waterLevel(body, up) + 60 && slope > 0.98),
  };
}

/** Bounded search of deterministic geographic candidates; unsuitable worlds fail preparation. */
export function generateSettlements(
  body: CelestialDefinition,
  civilization: Civilization,
  capitalName?: string,
): SettlementDefinition[] {
  if (civilization === 'UNINHABITED' || !body.landable) return [];
  const count =
    civilization === 'HIGHLY_URBANIZED'
      ? 7
      : civilization === 'DEVELOPED'
        ? 6
        : civilization === 'COLONY'
          ? 3
          : 1;
  const random = seededRandom((body.terrain?.seed ?? 1) + 7919);
  const settlements: SettlementDefinition[] = [];
  const purposes = ['trade', 'mining', 'research', 'agriculture', 'industry', 'military'] as const;
  for (let i = 0; i < count; i++) {
    const kind =
      i === 0 && (civilization === 'DEVELOPED' || civilization === 'HIGHLY_URBANIZED')
        ? 'capital'
        : i === count - 1 || civilization === 'OUTPOST' || (civilization === 'COLONY' && i > 0)
          ? 'outpost'
          : 'regional';
    const radius =
      kind === 'capital'
        ? civilization === 'HIGHLY_URBANIZED'
          ? 3400
          : 2400
        : kind === 'regional'
          ? 1100 + random() * 500
          : 340;
    let placed = false;
    for (let attempt = 0; attempt < 768; attempt++) {
      // Pelagos' reference capital is within a short atmospheric flight of the existing survey zone.
      const preferred = body.id === 'pelagos' && i === 0 && attempt < 96;
      const latitude = preferred
        ? attempt === 0
          ? 0.045
          : random() * 0.16 - 0.08
        : Math.asin(random() * 1.7 - 0.85);
      const longitude = preferred
        ? attempt === 0
          ? 2.29
          : 2.21 + random() * 0.18 - 0.09
        : random() * Math.PI * 2 - Math.PI;
      const up = surfaceDirection(latitude, longitude),
        site = settlementSuitability(body, latitude, longitude);
      if (
        !site.suitable ||
        settlements.some(
          (other) =>
            surfaceDirection(other.latitude, other.longitude).distanceTo(up) * body.radius <
            (other.radius + radius) * 3,
        )
      )
        continue;
      settlements.push({
        id: `${body.id}-${kind}-${i}`,
        name:
          kind === 'capital'
            ? (capitalName ?? `${body.name} Prime`)
            : `${body.name} ${['Reach', 'Haven', 'Heights', 'Fields', 'Works', 'Watch'][i - 1] ?? 'Survey'}`,
        kind,
        purpose:
          kind === 'capital'
            ? 'administration'
            : body.kind === 'moon' && i === 0
              ? 'research'
              : (purposes[i % purposes.length] ?? 'research'),
        latitude,
        longitude,
        elevation: Math.max(site.height, (body.ocean?.level ?? 0) + 100),
        radius,
        seed: (body.terrain?.seed ?? 1) + i * 104729,
        population:
          kind === 'capital'
            ? civilization === 'HIGHLY_URBANIZED'
              ? 12000000
              : 2400000
            : kind === 'regional'
              ? 180000 + Math.floor(random() * 500000)
              : 1200,
        style:
          body.archetype === 'desert'
            ? 'domes'
            : body.archetype === 'frozen'
              ? 'habitats'
              : body.archetype === 'volcanic'
                ? 'industrial'
                : body.archetype === 'barren'
                  ? 'modules'
                  : 'towers',
      });
      placed = true;
      break;
    }
    if (!placed) throw new Error(`${body.id}: no suitable site for settlement ${i}.`);
  }
  return settlements;
}

export function settlementPorts(city: SettlementDefinition): StationDefinition['ports'] {
  // Keep the entire descent above the graded foundation. At small outposts
  // a fixed 380 m run can put the entry point inside a surrounding mountain.
  const approachRun = city.kind === 'outpost' ? city.radius * 0.14 : 380;
  const pads = city.kind === 'capital' ? 3 : city.kind === 'regional' ? 2 : 1;
  return rime.id === `${city.id}-spaceport`
    ? rimePorts(city.radius * 0.64)
    : Array.from({ length: pads }, (_, i) => ({
        id: `pad-${i + 1}`,
        name: `Pad ${i + 1}`,
        clearance: [24, 12, 32],
        position: [(i - (pads - 1) / 2) * padSpacing, 8, city.radius * 0.64],
        approach: [(i - (pads - 1) / 2) * padSpacing, 180, city.radius * 0.64 + approachRun],
        orientation: [0, 0, 0, 1],
      }));
}

export function settlementSpaceport(
  body: CelestialDefinition,
  city: SettlementDefinition,
  state?: CityState,
): StationDefinition {
  const layout = generateCityLayout(city);
  const cityState = state ? readCityState(layout, state) : undefined;
  const structures = cityState ? survivingStructures(layout, cityState) : layout;
  const ports = settlementPorts(city);
  const design =
    city.id === heliosCity
      ? 'helios'
      : city.id === havenCity
        ? 'haven'
        : rime.id === `${city.id}-spaceport`
          ? 'rime'
          : 'city';
  return {
    ...(cityState ? { cityState } : {}),
    id: `${city.id}-spaceport`,
    name: `${city.name} Spaceport`,
    type: 'surface',
    parentId: body.id,
    surfaceAnchor: {
      latitude: city.latitude,
      longitude: city.longitude,
      elevation: city.elevation,
    },
    position: [0, 0, 0],
    orientation: [0, 0, 0, 1],
    ports,
    walkways: stationWalkways(design, ports),
    ...(design === 'city'
      ? {}
      : { guidance: ports.map(({ id }) => ({ portId: id, marks: true, signal: true })) }),
    boxes: [
      ...structures.collisionBoxes,
      ...urbanFlight(city),
      ...(rime.id === `${city.id}-spaceport` ? rimeFlight(city.radius * 0.64) : []),
      ...(city.id === heliosCity
        ? heliosSolids(city.radius * 0.64)
        : city.id === havenCity
          ? havenSolids(city.radius * 0.64)
          : []),
      { center: [0, 0, city.radius * 0.64], size: [ports.length * 110, 4, 100], role: 'hangar' },
    ],
    services: ['repair', 'shields'],
  };
}

export interface TransportRoute {
  readonly id: string;
  readonly points: readonly Position3[];
  readonly bridges: number;
}
/** Join the end of a main street, clear of the civic center and the pad apron. */
function streetExit(body: CelestialDefinition, city: SettlementDefinition, toward: Vector3) {
  const up = surfaceDirection(city.latitude, city.longitude);
  const frame = tangentFrame(up);
  const local = toward.clone().applyQuaternion(frame.clone().invert());
  const x = Math.abs(local.x) >= Math.abs(local.z) ? Math.sign(local.x) : 0;
  const z = x ? 0 : Math.sign(local.z);
  const extent = streetEnd(city, Math.atan2(z, x));
  return up
    .multiplyScalar(body.radius + city.elevation)
    .add(new Vector3(x * extent, 0, z * extent).applyQuaternion(frame))
    .normalize();
}

function transportLink(
  body: CelestialDefinition,
  from: SettlementDefinition,
  to: SettlementDefinition,
): TransportRoute | null {
  const start = streetExit(body, from, surfaceDirection(to.latitude, to.longitude));
  const end = streetExit(body, to, surfaceDirection(from.latitude, from.longitude));
  const angle = surfaceArc(start, end);
  if (angle > 1.4) return null;
  const across = new Vector3().crossVectors(start, end).normalize();
  const segments = Math.min(256, Math.max(32, Math.ceil((angle * body.radius) / 350)));
  // Bounded detours on either side of the direct link keep short connections on dry ground.
  for (const bend of [
    0, 0.065, -0.065, 0.14, -0.14, 0.23, -0.23, 0.32, -0.32, 0.45, -0.45, 0.55, -0.55,
  ]) {
    const points: Position3[] = [];
    let bridges = 0;
    let wetRun = 0;
    let previous: Vector3 | null = null;
    let previousHeight = 0;
    let previousWet = false;
    for (let i = 0; i <= segments; i++) {
      const progress = i / segments;
      const direction = start
        .clone()
        .lerp(end, progress)
        .addScaledVector(across, Math.sin(Math.PI * progress) * angle * bend)
        .normalize();
      const height = terrainHeight(body, direction);
      const sea = waterLevel(body, direction);
      const wet = height <= sea;
      const deck = Math.max(height, sea + 6) + 2;
      const length = previous ? surfaceArc(previous, direction) * body.radius : 0;
      if (wet || previousWet) wetRun += length * (wet && previousWet ? 1 : 0.5);
      // Sampled relief can be steep near surveyed plateaus. Reject cliff faces and long water runs.
      if (wetRun > 1000 || (previous && Math.abs(deck - previousHeight) > length * 0.65)) break;
      if (wet && !previousWet) bridges++;
      if (!wet) wetRun = 0;
      points.push(
        direction
          .clone()
          .multiplyScalar(body.radius + deck)
          .toArray(),
      );
      previous = direction;
      previousHeight = deck;
      previousWet = wet;
    }
    if (points.length === segments + 1) return { id: `${from.id}-to-${to.id}`, points, bridges };
  }
  return null;
}

/** Prefer direct capital links; try regional connections if water or grade blocks them. */
export function generateTransportRoutes(body: CelestialDefinition): TransportRoute[] {
  const cities = body.settlements ?? [];
  const hub = cities.find((c) => c.kind === 'capital') ?? cities[0];
  if (!hub) return [];
  const routes: TransportRoute[] = [];
  const connected = [hub];
  const destinations = cities
    .filter((city) => city !== hub)
    .sort((a, b) => Number(a.kind === 'outpost') - Number(b.kind === 'outpost'));
  for (const city of destinations) {
    const route = transportLink(body, hub, city);
    if (!route) continue;
    routes.push(route);
    connected.push(city);
    if (routes.length === 5) return routes;
  }
  for (const city of destinations) {
    if (connected.includes(city)) continue;
    const target = surfaceDirection(city.latitude, city.longitude);
    const candidates = connected
      .slice(1)
      .map((from) => ({
        from,
        distance: target.distanceTo(surfaceDirection(from.latitude, from.longitude)),
      }))
      .sort((a, b) => a.distance - b.distance);
    for (const { from } of candidates) {
      const route = transportLink(body, from, city);
      if (!route) continue;
      routes.push(route);
      connected.push(city);
      break;
    }
    if (routes.length === 5) return routes;
  }
  // Isolated regions may still share a landmass even when neither can reach the capital.
  const isolated = destinations.filter((city) => !connected.includes(city));
  for (const [index, city] of isolated.entries()) {
    for (const neighbor of isolated.slice(index + 1)) {
      const route = transportLink(body, city, neighbor);
      if (route) routes.push(route);
      if (routes.length === 5) return routes;
    }
  }
  return routes;
}
