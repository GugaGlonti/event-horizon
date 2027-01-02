import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { navigationContacts } from '@/engine/navigation/contacts';
import {
  departureObstruction,
  routeArrival,
  travelDirection,
} from '@/engine/navigation/hyperspaceRoute';
import { NavigationComputer } from '@/engine/navigation/NavigationComputer';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import {
  actionSchema,
  joinSchema,
  PROTOCOL_VERSION,
  snapshotSchema,
} from '@/engine/network/protocol';
import {
  generateCityLayout,
  generateSettlements,
  generateTransportRoutes,
  settlementSuitability,
} from '@/engine/planetary/cities';
import {
  bodyRotation,
  surfaceArc,
  surfaceCircle,
  surfaceDirection,
  tangentFrame,
} from '@/engine/planetary/coordinates';
import {
  daylightAt,
  restrictedAirspace,
  surfaceBiome,
  weatherAt,
} from '@/engine/planetary/environment';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight, terrainHeight } from '@/engine/planetary/terrain';
import { urbanFlight } from '@/engine/planetary/urbanFlight';
import { FLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { havenCity, havenSolids } from '@/engine/stations/haven';
import { heliosCity, heliosSolids } from '@/engine/stations/helios';
import { rime, rimeFlight } from '@/engine/stations/rime';
import { portPose, stationPose, traceStation } from '@/engine/stations/stationGeometry';
import { configurePlanet, populateSystem } from '@/engine/world/planetProfiles';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SETTLEMENT_ANCHORS } from '@/engine/world/settlementAnchors';
import { SYSTEMS } from '@/engine/world/systems';
import { validateSystem } from '@/engine/world/validateSystem';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

function required<T>(value: T | null | undefined): T {
  if (value === undefined || value === null) throw new Error('Missing fixture');
  return value;
}
const solara = required(SYSTEMS[0]),
  pelagos = required(solara.bodies.find((b) => b.id === 'pelagos'));

describe('expanded galaxy and shared cities', () => {
  it('admits and routes every system through the actual validated travel protocol', () => {
    expect(SYSTEMS).toHaveLength(10);
    expect(new Set(SYSTEMS.map((s) => s.environment.seed)).size).toBe(10);
    expect(
      new Set(SYSTEMS.flatMap((s) => s.bodies.map((b) => b.archetype)).filter(Boolean)).size,
    ).toBe(7);
    for (const system of SYSTEMS) {
      expect(
        joinSchema.safeParse({
          v: PROTOCOL_VERSION,
          name: 'Survey',
          systemId: system.id,
          realmId: 'event-horizon',
          instanceId: 'public',
        }).success,
      ).toBe(true);
      expect(actionSchema.safeParse({ kind: 'travel', destination: system.id }).success).toBe(true);
      const world = new MultiplayerWorld(system.id);
      world.addPlayer('survey', 'Survey');
      expect(snapshotSchema.safeParse(world.snapshot('survey', 12000)).success).toBe(true);
      const runtime = new SystemRuntime(system, 9000);
      for (const source of SYSTEMS.filter((s) => s.id !== system.id)) {
        const direction = travelDirection(source, system),
          arrival = routeArrival(runtime, direction, 4800);
        expect(departureObstruction(runtime, arrival.position, direction, 5800)).toBeNull();
      }
      const contacts = navigationContacts(system);
      expect(new Set(contacts.map((c) => c.id)).size).toBe(contacts.length);
      for (const city of system.bodies.flatMap((b) => b.settlements ?? []))
        expect(contacts.some((c) => c.id === city.id)).toBe(true);
    }
    expect(
      joinSchema.safeParse({ v: PROTOCOL_VERSION, name: 'Survey', systemId: 'unlisted' }).success,
    ).toBe(false);
  });

  it('keeps every capital and regional city dry, separated and reproducible from its seed', () => {
    for (const system of SYSTEMS)
      for (const body of system.bodies.filter((b) => b.landable)) {
        const cities = body.settlements ?? [];
        if (cities.some((city) => city.authored))
          expect(
            cities.map(({ survey, ...anchor }) => ({
              ...anchor,
              elevation: survey?.design.historic ?? anchor.elevation,
            })),
          ).toEqual(SETTLEMENT_ANCHORS[body.id]);
        else expect(generateSettlements(body, body.civilization ?? 'UNINHABITED')).toEqual(cities);
        for (const city of cities) {
          if (!city.authored)
            expect(settlementSuitability(body, city.latitude, city.longitude).suitable).toBe(true);
          const up = surfaceDirection(city.latitude, city.longitude);
          expect(terrainHeight(body, up)).toBeCloseTo(city.elevation, 6);
          const a = generateCityLayout(city),
            b = generateCityLayout(JSON.parse(JSON.stringify(city)));
          expect(a).toEqual(b);
          expect(a.buildings.length).toBeLessThanOrEqual(512);
          expect(a.buildings.length).toBeGreaterThan(5);
          const station = required(system.stations?.find((s) => s.id === `${city.id}-spaceport`));
          const facilities =
            city.id === heliosCity
              ? heliosSolids(city.radius * 0.64)
              : city.id === havenCity
                ? havenSolids(city.radius * 0.64)
                : station.id === rime.id
                  ? rimeFlight(city.radius * 0.64)
                  : [];
          expect(station.boxes.slice(0, -1)).toEqual([
            ...a.collisionBoxes,
            ...urbanFlight(city),
            ...facilities,
          ]);
          expect(station.ports.length).toBeGreaterThan(0);
        }
        if (body.civilization === 'DEVELOPED' || body.civilization === 'HIGHLY_URBANIZED') {
          expect(cities.filter((c) => c.kind === 'capital')).toHaveLength(1);
          expect(cities.filter((c) => c.kind === 'regional').length).toBeGreaterThanOrEqual(3);
        }
      }
  });

  it('rejects malformed oceans, climates, capitals, overlaps and surface anchors', () => {
    const city = required(pelagos.settlements?.[0]);
    for (const body of [
      { ...pelagos, ocean: { level: Number.NaN, color: '#ffffff' } },
      { ...pelagos, climate: { ...required(pelagos.climate), windSpeed: Infinity } },
      { ...pelagos, settlements: (pelagos.settlements ?? []).filter((s) => s.kind !== 'capital') },
      {
        ...pelagos,
        settlements: [
          ...(pelagos.settlements ?? []),
          { ...city, id: 'overlap', kind: 'outpost' as const },
        ],
      },
      { ...pelagos, settlements: (pelagos.settlements ?? []).map((s) => ({ ...s, elevation: 0 })) },
    ])
      expect(() =>
        validateSystem({
          ...solara,
          bodies: solara.bodies.map((b) => (b.id === body.id ? body : b)),
        }),
      ).toThrow();
    expect(() =>
      validateSystem({
        ...solara,
        stations: (solara.stations ?? []).map((s) =>
          s.surfaceAnchor ? { ...s, surfaceAnchor: { ...s.surfaceAnchor, latitude: 100 } } : s,
        ),
      }),
    ).toThrow(/surface station/);
  });
});

describe('physical environment consistency', () => {
  it('prepares explicit oceans, empty warnings and an ineligible solid body with terrain collision', () => {
    const base = required(SYSTEMS.find((system) => system.id === 'umbra-system'));
    const hush = required(base.bodies.find((body) => body.id === 'hush'));
    const ocean = { level: 90, color: '#183456' };
    const configured = populateSystem({
      ...base,
      bodies: base.bodies.map((body) =>
        body === hush
          ? { ...hush, landable: false, ocean, hazards: [], restrictedZones: [] }
          : body,
      ),
    });
    const world = new SystemRuntime(JSON.parse(JSON.stringify(configured)));
    const body = required(world.definition.bodies.find((body) => body.id === hush.id));
    expect(body).toMatchObject({
      landable: false,
      ocean,
      hazards: [],
      restrictedZones: [],
      terrain: hush.terrain,
    });
    const temperate = configurePlanet({ ...pelagos, ocean, restrictedZones: [] });
    expect(temperate.ocean).toEqual(ocean);
    expect(temperate.restrictedZones).toEqual([]);
    expect(configurePlanet({ ...pelagos, ocean: null }).ocean).toBeNull();
    for (const other of base.bodies.filter(
      (body) => body.kind === 'star' || body.kind === 'gas-giant',
    ))
      expect(configurePlanet({ ...other, landable: true }).landable).toBe(false);
    const environment = new PlanetaryEnvironment(world);
    const local = surfaceDirection(0.1, 0.3);
    const up = local.clone().applyQuaternion(bodyRotation(body, world.time));
    const center = required(world.positions.get(body.id));
    const position = center
      .clone()
      .addScaledVector(up, body.radius + surfaceHeight(body, local) + 5.01);
    expect(
      environment.trace(position, position.clone().addScaledVector(up, -30), 5),
    ).not.toBeNull();
    const controller = new FlightController(FLIGHT_CONFIG);
    controller.environment = environment;
    controller.relocate(position, tangentFrame(up));
    controller.resolveMotion(position, up.clone().negate());
    for (let i = 0; i < 10; i++) controller.step(createFlightInput(), 1 / 120);
    expect(controller.surface.phase).not.toMatch(/landed|landing/);
    const actual = new Vector3();
    controller.copyTransform(actual, new Quaternion());
    const sample = environment.sample(actual, new SurfaceSample());
    expect(sample.body?.id).toBe(body.id);
    expect(sample.altitude).toBeGreaterThanOrEqual(4.99);
  });

  it('shares authored chart boundaries and warning ceilings across the longitude seam', () => {
    const zone = {
      id: 'test-zone',
      name: 'Research Airspace',
      latitude: 0.83,
      longitude: Math.PI - 0.001,
      radius: 3000,
      ceiling: 725,
    };
    const body = configurePlanet({ ...pelagos, restrictedZones: [zone] });
    expect(body.restrictedZones).toEqual([zone]);
    const center = surfaceDirection(zone.latitude, zone.longitude);
    const angle = zone.radius / body.radius;
    const boundary = surfaceCircle(zone.latitude, zone.longitude, angle);
    expect(boundary.some((point) => point.z < 0)).toBe(true);
    for (const point of boundary)
      expect(surfaceArc(center, point) * body.radius).toBeCloseTo(zone.radius, 6);
    for (const point of surfaceCircle(zone.latitude, zone.longitude, angle * 0.999)) {
      expect(restrictedAirspace(body, point, 724)).toBe(zone);
      expect(restrictedAirspace(body, point, 725)).toBeNull();
    }
    for (const point of surfaceCircle(zone.latitude, zone.longitude, angle * 1.001))
      expect(restrictedAirspace(body, point, 0)).toBeNull();
  });

  it('keeps ground range, grid bearing and approach elevation fixed in a rotating moon frame', () => {
    const world = new SystemRuntime(solara);
    const lyra = required(solara.bodies.find((body) => body.id === 'lyra'));
    const station = required(solara.stations?.find((station) => station.parentId === lyra.id));
    const navigation = new NavigationComputer();
    const sample = (time: number) => {
      world.update(time);
      const location = surfaceDirection(-0.2, -1.1)
        .multiplyScalar(lyra.radius + 3200)
        .applyQuaternion(bodyRotation(lyra, time))
        .add(required(world.positions.get(lyra.id)));
      return required(navigation.sample(world, location, new Quaternion()).groundTrack);
    };
    expect(navigation.select(station.id, world)).toBe(true);
    const from = sample(0);
    const later = sample(2400);
    expect(from.range).toBeGreaterThan(6000);
    expect(from.bearing).toBeGreaterThan(85);
    expect(from.bearing).toBeLessThan(100);
    expect(from.elevation).toBeGreaterThan(required(station.surfaceAnchor).elevation + 175);
    expect(later.range).toBeCloseTo(from.range, 6);
    expect(later.bearing).toBeCloseTo(required(from.bearing), 6);
    expect(later.elevation).toBeCloseTo(from.elevation, 6);
    const moons = SYSTEMS.flatMap((s) => s.bodies).filter((body) => body.kind === 'moon');
    const surveys = moons.map((moon) => required(moon.pointsOfInterest?.[0]));
    expect(new Set(surveys.map((point) => point.latitude)).size).toBe(moons.length);
    expect(new Set(surveys.map((point) => point.landform)).size).toBe(4);
  });
  it('classifies coast, ocean and archetype biomes using deterministic shared heights', () => {
    const seen = new Set<string>();
    for (const body of SYSTEMS.flatMap((s) => s.bodies).filter((b) => b.terrain))
      for (let i = 0; i < 64; i++) {
        const up = surfaceDirection(Math.asin((i + 0.5) / 32 - 1), i * 2.39996323);
        const biome = surfaceBiome(body, up);
        seen.add(biome);
        expect(surfaceBiome(structuredClone(body), up)).toBe(biome);
        if (biome === 'ocean')
          expect(terrainHeight(body, up)).toBeLessThanOrEqual(required(body.ocean).level);
      }
    for (const biome of ['ocean', 'forest', 'ice', 'dunes', 'basalt', 'rock'])
      expect(seen.has(biome)).toBe(true);
  });
  it('synchronizes changing weather, bounds wind and never produces wind in vacuum', () => {
    const up = surfaceDirection(0.3, 0.4),
      clone = structuredClone(pelagos);
    const states = new Set<string>();
    for (let time = 0; time < 3000; time += 11) {
      const a = weatherAt(pelagos, time, up);
      expect(a).toEqual(weatherAt(clone, time, up));
      expect(a.intensity).toBeGreaterThanOrEqual(0);
      expect(a.intensity).toBeLessThanOrEqual(1);
      expect(a.visibility).toBeGreaterThan(500);
      states.add(a.intensity.toFixed(2));
    }
    expect(states.size).toBeGreaterThan(10);
    const barren = required(SYSTEMS.flatMap((s) => s.bodies).find((b) => b.archetype === 'barren'));
    expect(weatherAt(barren, 2000, up).windEast).toBe(0);
  });
  it.each(['rime', 'boreal', 'hoarfrost', 'hush'])(
    'builds and clears deterministic low-altitude blizzards on %s',
    (id) => {
      const body = required(SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === id));
      const local = surfaceDirection(0.3, 0.4);
      const kinds = new Set<string>();
      const period = required(body.climate).period;
      let peak = 0;
      let minimum = Infinity;
      for (let time = 0; time < 6 * period; time += 2) {
        const weather = weatherAt(body, time, local);
        kinds.add(weather.kind);
        if (weather.kind === 'heavy snow') {
          expect(weather.visibility).toBeGreaterThanOrEqual(100);
          expect(weather.visibility).toBeLessThanOrEqual(500);
        }
        if (weather.visibility < minimum) {
          minimum = weather.visibility;
          peak = time;
        }
      }
      expect(kinds).toEqual(new Set(['clear', 'snow', 'heavy snow', 'blizzard']));
      const storm = weatherAt(body, peak, local);
      expect(storm.kind).toBe('blizzard');
      expect(storm.visibility).toBeCloseTo(20, 0);
      expect(Math.hypot(storm.windEast, storm.windNorth)).toBeGreaterThan(20);
      const higher = weatherAt(body, peak, local, 100);
      expect(weatherAt(structuredClone(body), peak, local, 100)).toEqual(higher);
      expect(higher).toMatchObject({
        kind: storm.kind,
        visibility: storm.visibility,
        intensity: storm.intensity,
      });
      // Another moving cell can keep snow falling after the regional front passes.
      // Check for full clearance on both sides within two periods.
      for (const direction of [-1, 1]) {
        let clear = false;
        for (let offset = 2; offset <= 2 * period; offset += 2) {
          const sample = weatherAt(body, peak + direction * offset, local);
          if (sample.intensity === 0 && sample.visibility === 100000) {
            clear = true;
            break;
          }
        }
        expect(clear).toBe(true);
      }
      const above = weatherAt(body, peak, local, 5000);
      expect(above.intensity).toBe(0);
      expect(above.visibility).toBe(100000);
      expect(weatherAt(body, peak, local, 2800).visibility).toBeGreaterThan(storm.visibility);
    },
  );
  it('rotates day/night and surface facilities together without rotating moon orbits', () => {
    const body = { ...pelagos, rotation: { tilt: 0.2, speed: 0.00005 } };
    const world = new SystemRuntime({
      ...solara,
      bodies: solara.bodies.map((b) => (b.id === body.id ? body : b)),
    });
    const up = surfaceDirection(0, 0),
      day = daylightAt(world, body, up),
      moon = required(world.positions.get('lyra')).clone();
    world.update(Math.PI / body.rotation.speed);
    expect(daylightAt(world, body, up)).toBeCloseTo(-day);
    const station = required(world.definition.stations?.find((s) => s.surfaceAnchor));
    const pose = stationPose(world, station);
    expect(
      portPose(world, station, required(station.ports[0])).approach.distanceTo(
        required(world.positions.get(station.id)),
      ),
    ).toBeLessThan(1e-8);
    expect(pose.velocity.length()).toBeGreaterThan(1);
    expect(required(world.positions.get('lyra')).distanceTo(moon)).toBeGreaterThan(100);
    const city = required(body.settlements?.[0]);
    expect(
      restrictedAirspace(body, surfaceDirection(city.latitude, city.longitude), 100)?.id,
    ).toContain(city.id);
    expect(
      restrictedAirspace(body, surfaceDirection(city.latitude, city.longitude), 3000),
    ).toBeNull();
  });
  it('blocks ocean penetration while rejecting ocean touchdown', () => {
    let up = surfaceDirection(0, 0);
    for (let i = 0; i < 512; i++) {
      up = surfaceDirection(Math.asin((i + 0.5) / 256 - 1), i * 2.39996323);
      if (surfaceBiome(pelagos, up) === 'ocean') break;
    }
    expect(surfaceBiome(pelagos, up)).toBe('ocean');
    const world = new SystemRuntime(solara),
      controller = new FlightController(FLIGHT_CONFIG);
    controller.environment = new PlanetaryEnvironment(world);
    const point = required(world.positions.get(pelagos.id))
      .clone()
      .addScaledVector(up, pelagos.radius + surfaceHeight(pelagos, up) + 5.01);
    controller.relocate(point, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up));
    controller.resolveMotion(point, up.clone().negate());
    controller.step(createFlightInput(), 1 / 120);
    expect(controller.surface.phase).not.toBe('landed');
    expect(controller.surface.phase).not.toBe('landing');
    const sample = controller.environment.sample(point, new SurfaceSample());
    expect(sample.liquid).toBe(true);
    expect(sample.normal.dot(sample.up)).toBeCloseTo(1);
  });
});

it('shares rotating planetary port occupancy, services, building collision and continuous release', () => {
  const world = new MultiplayerWorld('meridian'),
    a = world.addPlayer('a', 'Alpha'),
    b = world.addPlayer('b', 'Bravo');
  const station = required(world.system.definition.stations?.find((s) => s.type === 'surface')),
    port = required(station.ports[0]),
    ops = required(world.simulation.stations);
  const pose = portPose(world.system, station, port),
    side = new Vector3(100, 0, 0).applyQuaternion(pose.orientation);
  a.ship.controller.relocate(pose.approach, pose.orientation);
  a.ship.sync();
  b.ship.controller.relocate(pose.approach.clone().add(side), pose.orientation);
  b.ship.sync();
  expect(ops.request('a', station.id, port.id)).toBeNull();
  expect(ops.request('b', station.id, port.id)).toMatch(/occupied/);
  ops.step(0.01);
  const point = pose.position.clone().add(new Vector3(0, 20, 0).applyQuaternion(pose.orientation));
  a.ship.controller.relocate(point, pose.orientation);
  a.ship.controller.resolveMotion(point, pose.velocity);
  a.ship.sync();
  expect(ops.assist('a')).toBeNull();
  for (let i = 0; i < 120 * 11; i++) ops.step(1 / 120);
  expect(ops.state('a').phase).toBe('landed');
  a.ship.health.hull = 35;
  expect(ops.service('a', 'repair')).toBeNull();
  expect(a.ship.health.hull).toBe(100);
  const before = a.ship.position.clone();
  expect(ops.takeoff('a')).toBeNull();
  ops.step(0.01);
  expect(a.ship.position.distanceTo(before)).toBeLessThan(1);
  ops.step(4.1);
  expect(ops.occupancy.size).toBe(0);
  expect(a.ship.controller.flightLocked).toBe(false);
  const base = stationPose(world.system, station),
    building = required(station.boxes[0]);
  const wall = new Vector3()
    .fromArray(building.center)
    .applyQuaternion(base.orientation)
    .add(base.position);
  expect(
    traceStation(world.system, wall.clone().add(new Vector3(0, 1000, 0)), wall, 5),
  ).not.toBeNull();
});

it('streams at most three authoritative non-firing traffic ships near cities and cleans them on departure', () => {
  const world = new MultiplayerWorld('solara'),
    pilot = world.addPlayer('observer', 'Observer');
  world.step();
  expect(world.simulation.ships.size).toBe(1);
  const station = required(world.system.definition.stations?.find((s) => s.type === 'surface'));
  const pose = stationPose(world.system, station);
  pilot.ship.controller.relocate(
    pose.position.clone().add(new Vector3(0, 100, 200).applyQuaternion(pose.orientation)),
    pose.orientation,
  );
  pilot.ship.sync();
  world.step();
  const traffic = [...world.simulation.ships.values()].filter((s) => s.id.startsWith('traffic-'));
  expect(traffic).toHaveLength(3);
  const positions = traffic.map((s) => s.position.clone());
  for (let tick = 0; tick < 150; tick++) world.step();
  traffic.forEach((ship, i) => {
    expect(ship.command.fire).toBe(false);
    expect(ship.position.distanceTo(required(positions[i]))).toBeGreaterThan(0.1);
    expect(ship.health.destroyed).toBe(false);
  });
  expect(
    world.snapshot('observer', 12000).ships.filter((s) => s.id.startsWith('traffic-')),
  ).toHaveLength(3);
  expect(snapshotSchema.safeParse(world.snapshot('observer', 12000)).success).toBe(true);
  pilot.ship.controller.relocate(new Vector3(0, 2400000, 0), new Quaternion());
  pilot.ship.sync();
  world.step();
  expect([...world.simulation.ships.keys()].some((id) => id.startsWith('traffic-'))).toBe(false);
});

it('generates bounded deterministic transport links above the shared terrain', () => {
  let count = 0;
  for (const body of SYSTEMS.flatMap((system) => system.bodies)) {
    const routes = generateTransportRoutes(body);
    expect(routes).toEqual(generateTransportRoutes(structuredClone(body)));
    for (const route of routes) {
      count++;
      expect(route.points.length).toBeLessThanOrEqual(257);
      for (const point of route.points) {
        const position = new Vector3().fromArray(point),
          radius = position.length();
        expect(radius - body.radius).toBeGreaterThanOrEqual(
          terrainHeight(body, position.normalize()) + 0.99,
        );
      }
    }
  }
  expect(count).toBeGreaterThan(3);
  expect(generateTransportRoutes(pelagos).map((route) => route.id)).toContain(
    'pelagos-capital-0-to-pelagos-regional-2',
  );
});

it('bridges a short sampled inlet and keeps the deck over the ocean', () => {
  const body: CelestialDefinition = {
    ...pelagos,
    id: 'bridge-survey',
    radius: 15000,
    landingZones: [],
    pointsOfInterest: [],
    settlements: [],
  };
  const sample = required(pelagos.settlements?.[1]);
  const latitude = -1.03;
  const anchor = (id: string, longitude: number) => ({
    ...sample,
    id,
    latitude,
    longitude,
    radius: 180,
    elevation: terrainHeight(body, surfaceDirection(latitude, longitude)),
  });
  const route = required(
    generateTransportRoutes({
      ...body,
      settlements: [anchor('west', -1.88), anchor('east', -1.65)],
    })[0],
  );
  expect(route.bridges).toBe(1);
  const sea = required(body.ocean).level;
  const wetPoints = route.points
    .map((point) => new Vector3().fromArray(point))
    .filter((point) => terrainHeight(body, point.clone().normalize()) <= sea);
  expect(wetPoints.length).toBeGreaterThan(0);
  expect(wetPoints.every((point) => point.length() >= body.radius + sea + 7.99)).toBe(true);
});

it('flies each courier through local transit, departs near the area edge and releases the slot', () => {
  const world = new MultiplayerWorld('solara');
  const station = required(
    world.system.definition.stations?.find((s) => s.id === 'pelagos-capital-0-spaceport'),
  );
  const pose = stationPose(world.system, station);
  const dt = 1 / 120;
  const neutrals = { flight: createFlightInput(), fire: false };
  world.traffic.update(dt, [pose.position]);
  const couriers = [...world.simulation.ships.values()];
  expect(couriers).toHaveLength(3);
  const completed = new Set<string>();
  const transit = new Set<string>();
  const local = new Vector3();
  const inverse = pose.orientation.clone().invert();
  for (let tick = 0; tick < 120 * 225 && completed.size < couriers.length; tick++) {
    world.traffic.update(dt, [pose.position]);
    world.simulation.step(neutrals, dt);
    for (const ship of couriers) {
      if (completed.has(ship.id)) continue;
      local.copy(ship.position).sub(pose.position).applyQuaternion(inverse);
      if (Math.abs(local.x) < 200 && local.y > 900 && local.z < -1800) transit.add(ship.id);
      if (world.simulation.ships.get(ship.id) === ship) continue;
      expect(local.length()).toBeGreaterThan(11500);
      expect(local.length()).toBeLessThan(12000);
      expect(ship.health.hull).toBe(ship.config.defense.hull);
      expect(ship.command.fire).toBe(false);
      completed.add(ship.id);
    }
  }
  expect(completed.size).toBe(3);
  expect(transit.size).toBe(3);
  world.traffic.update(dt, []);
  expect(world.simulation.ships.size).toBe(0);
});
