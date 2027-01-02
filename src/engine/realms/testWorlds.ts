import { capitalTypes, carrier } from '@/engine/combat/capital';
import { ENCOUNTER_CONFIG } from '@/engine/combat/config';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { scenarios as chapterStarts } from '@/engine/fleet/story/chapterOne/bindings';
import { generateCityLayout, settlementSpaceport } from '@/engine/planetary/cities';
import { applyCityChange, initialCityState } from '@/engine/planetary/cityState';
import { bodyRotation, surfaceCoordinates, surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import { havenStation } from '@/engine/stations/haven';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { characterStarts } from './characterLab';
import { groundCombat } from './groundCombat';
import { CHARACTER_LAB_ID, FLEET_LAB_ID, type RealmId } from './realmDirectory';
import type { RealmScenario } from './realmTypes';
import { weatherPasses } from './weatherPasses';

const source = (id: string) => {
  const system = SYSTEMS.find((entry) => entry.id === id);
  if (!system) throw new Error(`Unknown reference system ${id}.`);
  return system;
};

function range(id: string, name: string, withAsteroids = false): StarSystemDefinition {
  const reference = source('solara');
  return {
    id,
    name,
    description: 'A controlled flight volume with an inertial origin.',
    kind: 'range',
    chartPosition: [50, 50],
    galacticPosition: [withAsteroids ? 3 : 0, 0, 0],
    environment: { ...reference.environment, ambient: 0.77, seed: 479 },
    bodies: [],
    defaultTargetId: null,
    arrivalId: 'range-origin',
    spawns: [{ id: 'range-origin', offset: [0, 0, 0], orientation: [0, 0, 0, 1] }],
    referenceMarkers: [250, 500, 1000, 2000, 4000].map((distance) => ({
      label: `${distance} m`,
      position: [0, 0, -distance],
    })),
    ...(withAsteroids
      ? {
          fixedAsteroids: Array.from({ length: ENCOUNTER_CONFIG.asteroids }, (_, i) => ({
            position: [
              (i % 2 ? 1 : -1) * (110 + (i % 4) * 55),
              Math.sin(i * 2.4) * 55,
              -390 - i * 120,
            ] as Position3,
            radius: 18 + (i % 4) * 7,
          })),
        }
      : {}),
  };
}

function bodySystem(sourceId: string, bodyId: string, index: number): StarSystemDefinition {
  const template = source(sourceId);
  const body = template.bodies.find((entry) => entry.id === bodyId);
  if (!body) throw new Error(`Unknown laboratory body ${bodyId}.`);
  const ids = new Set([bodyId]);
  let current = body;
  while (current.parentId) {
    const parent = template.bodies.find((entry) => entry.id === current.parentId);
    if (!parent) throw new Error('Uncharted laboratory body hierarchy.');
    ids.add(parent.id);
    current = parent;
  }
  return {
    ...template,
    id: `${bodyId}-lab`,
    name: `${body.name} Laboratory`,
    galacticPosition: [index * 2, 0, 0],
    chartPosition: [20 + index * 6, 50],
    bodies: template.bodies.filter((entry) => ids.has(entry.id)),
    stations: (template.stations ?? []).filter(
      (entry) => entry.parentId && ids.has(entry.parentId),
    ),
    defaultTargetId: bodyId,
    arrivalId: 'lab-orbit',
    spawns: [
      { id: 'lab-orbit', bodyId, offset: [0, body.radius * 1.24, 0], orientation: [0, 0, 0, 1] },
    ],
  };
}

// Shared coast and heading let pilots compare the same ridges as lighting and altitude change.
const aerialPasses = [
  ['coast-orbit', 'Elysium · 440 km orbital control', 'elysium', 440000, -1.54, 30],
  ['coast-500', 'Elysium · 500 m', 'elysium', 500, -0.22, 30],
  ['coast-1000', 'Elysium · 1 km', 'elysium', 1000, -0.31, 30],
  ['coast-day', 'Elysium · 2.5 km daylight', 'elysium', 2500, -0.49, 30],
  ['coast-dusk', 'Elysium · 2.5 km sunset', 'elysium', 2500, -0.49, 23000],
  ['coast-night', 'Elysium · 2.5 km night', 'elysium', 2500, -0.49, 63000],
  ['coast-5000', 'Elysium · 5 km', 'elysium', 5000, -0.62, 30],
  ['coast-10000', 'Elysium · 10 km', 'elysium', 10000, -0.76, 30],
  ['ice-25000', 'Boreal · 25 km', 'boreal', 25000, -0.9, 30],
  ['ice-55000', 'Boreal · 55 km', 'boreal', 55000, -1.02, 30],
  ['aerial-ash', 'Pyra · 5 km caldera', 'pyra', 5000, -0.86, 135030, 0.298, -0.7],
  ['aerial-dunes', 'Cairn · 5 km sandstone', 'cairn', 5000, -0.78, 95430, 0.286, -0.7],
  ['aerial-reef', 'Thalassa · 5 km reefs', 'thalassa', 5000, -0.93, 49530, 0.31, -0.7],
  ['aerial-crater', 'Lyra · 5 km impact basin', 'lyra', 5000, -0.87, 30, 0.46, 1.385],
  ['aerial-bands', 'Nacre · 55 km cloud belts', 'nacre', 55000, -1.03, 30, -0.18, -0.68],
] as const;

function planetaryLab() {
  const archetypes = [
    ['meridian', 'concord', 'Temperate'],
    ['solara', 'cairn', 'Desert'],
    ['aether', 'serein', 'Oceanic'],
    ['vesper', 'rime', 'Frozen'],
    ['aether', 'pyra', 'Volcanic'],
    ['solara', 'lyra', 'Airless moon'],
    ['vesper', 'nacre', 'Ringed gas giant'],
    ['pelagia', 'thalassa', 'Oceanic · Thalassa'],
  ] as const;
  const pelagos = bodySystem('solara', 'pelagos', 0);
  const nearbyWorlds = archetypes.map(([system, body], i) => bodySystem(system, body, i + 1));
  const lunarSystem = nearbyWorlds.find((system) => system.id === 'lyra-lab');
  if (!lunarSystem) throw new Error('Planets & Terrain requires Lyra.');
  const time = 30;
  const runtime = new SystemRuntime(lunarSystem, time);
  const lyra = lunarSystem.bodies.find((body) => body.id === 'lyra');
  const moon = runtime.positions.get('lyra');
  const parent = runtime.positions.get('pelagos');
  if (!lyra || !moon || !parent) throw new Error('Missing lunar handoff anchors.');
  const parentFacing = surfaceCoordinates(
    parent.clone().sub(moon).applyQuaternion(bodyRotation(lyra, time).invert()),
  );
  const survey = pelagos.bodies.find((body) => body.id === 'pelagos')?.landingZones?.[0];
  if (!survey) throw new Error('Planets & Terrain requires the Pelagos survey site.');
  const stages = [
    ['deep', 'Interplanetary view', 440000],
    ['high-orbit', 'High orbit', 95000],
    ['low-orbit', 'Low orbit · descent', 22000],
    ['entry', 'Atmospheric entry', 14500],
    ['clouds', 'Cloud deck', 8500],
    ['low', 'Low altitude', 240],
    ['surface', 'Surface survey · ascent', 32],
  ] as const;
  const landscapes = [
    ['alpine-spine', 'Western Ridge · alpine approach', 'pelagos', 0.023, 2.234, 790, -1.32, -0.24],
    ['forest-corridor', 'Pelagos · forest to foothills', 'pelagos', 0.027, 2.252, 92, 1.1, -0.04],
    [
      'forest-fast',
      'Pelagos · high-speed biome traverse',
      'pelagos',
      -0.027,
      2.257,
      1850,
      -0.33,
      0,
    ],
    [
      'silverglass-lake',
      'Silverglass Tarn · alpine lake',
      'pelagos',
      0.044,
      2.245,
      355,
      -1.13,
      -0.36,
    ],
    ['silverfall', 'Silverfall · lake outflow', 'pelagos', 0.048, 2.248, 279, -1.77, -0.26],
    [
      'pelagos-estuary',
      'Southreach · estuary and coastal shelf',
      'pelagos',
      -0.029,
      2.244,
      330,
      -0.44,
      -0.25,
    ],
    [
      'tropical-shelf',
      'Thalassa · tropical shelf',
      'thalassa',
      0.352,
      -0.302,
      470,
      2.72,
      -0.24,
      49530,
    ],
    ['cairn-canyon', 'Cairn · sandstone canyon', 'cairn', 0.313, -0.722, 460, 0.84, -0.27, 95430],
    ['rime-glacier', 'Rime · Blue Glacier', 'rime', 0.36, 2.89, 360, 0.7, -0.22, 38730],
    ['pyra-caldera', 'Pyra · basalt caldera', 'pyra', 0.322, -0.675, 580, -1.3, -0.24, 135030],
    ['serein-grove', 'Serein · alien coastal woodland', 'serein', 0.226, 0.215, 72, -0.74, -0.08],
    ['pelagos-fields', 'Port Helios · farm belts', 'pelagos', 0.018, 2.285, 600, 0.08, -0.4],
    [
      'western-overlook',
      'Pelagos · Western Ridge overlook',
      'pelagos',
      0.041,
      2.266,
      1360,
      -0.97,
      -0.27,
    ],
    ['silver-run', 'Pelagos · Silver Run valley', 'pelagos', 0.034, 2.246, 165, -1.84, -0.14],
    [
      'alder-bend',
      'Pelagos · Alder Bend at water level',
      'pelagos',
      0.0105,
      2.2393,
      23,
      -0.17,
      -0.028,
    ],
    ['river-mist', 'Pelagos · Silver Run in the mist', 'pelagos', 0.0105, 2.2393, 92, 0.15, -0.07],
    [
      'barrier-islands',
      'Thalassa · barrier islands',
      'thalassa',
      0.309,
      -0.688,
      685,
      -1.1,
      -0.21,
      49530,
    ],
    ['glacial-wall', 'Rime · glacial headwall', 'rime', 0.381, 2.906, 235, 0.83, -0.12, 38730],
  ] as const;
  return {
    systems: [
      pelagos,
      ...nearbyWorlds,
      bodySystem('elysion', 'elysium', 9),
      bodySystem('nivalis', 'boreal', 10),
    ],
    startSystemId: pelagos.id,
    scenarios: [
      ...stages.map(([id, name, altitude]): RealmScenario => {
        const surveyApproach = id === 'low-orbit' || id === 'entry' || id === 'surface';
        return {
          id,
          name,
          group: 'Terrain and atmospheric approaches',
          systemId: pelagos.id,
          time: 30,
          location: {
            kind: 'surface',
            body: 'pelagos',
            latitude: surveyApproach ? survey.latitude : 0,
            longitude: surveyApproach ? survey.longitude : 2.18,
            altitude,
            pitch: 0,
          },
          ...(id === 'low-orbit' || id === 'entry'
            ? { trajectory: 'descent' }
            : id === 'surface'
              ? { trajectory: 'ascent' }
              : {}),
          benchmark: true,
        };
      }),
      {
        id: 'pelagos-eclipse',
        name: 'Pelagos · cross the planetary shadow',
        group: 'Terrain and atmospheric approaches',
        systemId: pelagos.id,
        time: 0,
        // Fly parallel to -Z at x ≈ 211 km from the centre. Both limbs are clear.
        location: {
          kind: 'surface',
          body: 'pelagos',
          latitude: 0,
          longitude: 0.9,
          altitude: 154000,
          yaw: -Math.PI / 2,
          pitch: -0.9,
        },
      },
      {
        id: 'ridge',
        name: 'Western Ridge · LOD reversals',
        group: 'Terrain and atmospheric approaches',
        systemId: pelagos.id,
        time: 30,
        location: {
          kind: 'surface',
          body: 'pelagos',
          latitude: 0.025,
          longitude: 2.22,
          altitude: 180,
        },
        trajectory: 'boundary',
        benchmark: true,
      },
      {
        id: 'lunar-handoff',
        name: 'Lyra → Pelagos · terrain handoff',
        systemId: lunarSystem.id,
        time,
        location: {
          kind: 'surface',
          body: 'lyra',
          ...parentFacing,
          altitude: lyra.radius * 0.75,
          pitch: Math.PI / 2,
        },
        trajectory: 'ascent',
        benchmark: true,
      },
      ...weatherPasses,
      ...aerialPasses.map(
        ([
          id,
          name,
          body,
          altitude,
          pitch,
          time,
          latitude = -0.015,
          longitude = 2.46,
        ]): RealmScenario => ({
          id,
          name,
          group: 'Aerial landscapes',
          systemId: `${body}-lab`,
          time,
          location: {
            kind: 'surface',
            body,
            latitude,
            longitude,
            altitude,
            yaw: 0,
            pitch,
          },
          trajectory: 'forward',
          benchmark: true,
        }),
      ),
      ...landscapes.map(
        ([
          id,
          name,
          body,
          latitude,
          longitude,
          altitude,
          yaw,
          pitch,
          worldTime = 30,
        ]): RealmScenario => ({
          id,
          name,
          group: ['forest-fast', 'forest-corridor', 'serein-grove'].includes(id)
            ? 'Vegetation and canopy'
            : [
                  'silverglass-lake',
                  'silverfall',
                  'silver-run',
                  'river-mist',
                  'alder-bend',
                  'tropical-shelf',
                  'barrier-islands',
                  'pelagos-estuary',
                  'glacial-wall',
                  'rime-glacier',
                  'cairn-canyon',
                  'pyra-caldera',
                ].includes(id)
              ? 'Water and geology'
              : 'Landscape showcase',
          systemId: `${body}-lab`,
          time: worldTime,
          location: { kind: 'surface', body, latitude, longitude, altitude, yaw, pitch },
          trajectory: 'forward',
          benchmark: true,
        }),
      ),
      ...(
        [
          ['thalassa-entry', 'Thalassa · oceanic descent', 'thalassa', 0.352, -0.302, 49530],
          ['rime-entry', 'Rime · glacial descent', 'rime', 0.36, 2.89, 38730],
        ] as const
      ).map(
        ([id, name, body, latitude, longitude, time]): RealmScenario => ({
          id,
          name,
          group: 'Terrain and atmospheric approaches',
          systemId: `${body}-lab`,
          time,
          location: { kind: 'surface', body, latitude, longitude, altitude: 19000, pitch: -0.12 },
          trajectory: 'descent',
          benchmark: true,
        }),
      ),
      ...archetypes.map(
        ([, body, name]): RealmScenario => ({
          id: body,
          name,
          group: 'Planetary archetypes',
          systemId: `${body}-lab`,
          benchmark: true,
          time: 30,
          location:
            body === 'nacre'
              ? { kind: 'ring', body }
              : { kind: 'surface', body, latitude: 0.36, longitude: 2.88, altitude: 350 },
        }),
      ),
    ] satisfies RealmScenario[],
  };
}

// Exercise the real snapshot and facility paths without mutating Main or
// teaching clients to send damage. The normal pad leases remain available.
function recoverySystem(pelagos: StarSystemDefinition): StarSystemDefinition {
  const body = pelagos.bodies.find((b) => b.id === 'pelagos');
  const city = body?.settlements?.find((c) => c.kind === 'capital');
  if (!body || !city) throw new Error('Missing Port Helios');
  const layout = generateCityLayout(city);
  let state = initialCityState(layout, 'Solara');
  for (const building of layout.buildings) {
    if (building.use === 'command' || (building.districtId === 'civic' && building.center[0] < 0))
      state = applyCityChange(layout, state, {
        type: 'damage',
        buildingId: building.id,
        points: 100,
      });
  }
  state = applyCityChange(layout, state, { type: 'capture', claimant: 'Vesper', points: 100 });
  const port = settlementSpaceport(body, city, state);
  return {
    ...pelagos,
    id: 'helios-recovery',
    name: 'Port Helios · recovery',
    galacticPosition: [4, 0, 0],
    chartPosition: [32, 50],
    stations: (pelagos.stations ?? []).map((station) =>
      station.id === port.id ? { ...port, name: `${port.name} · ${state.owner}` } : station,
    ),
  };
}

function capitalLab() {
  const pelagos = bodySystem('solara', 'pelagos', 0);
  const serein = bodySystem('aether', 'serein', 1);
  const station = (system: StarSystemDefinition) => {
    const port = system.stations?.find((entry) => entry.type === 'surface');
    if (!port) throw new Error('Cities & Weather requires a spaceport.');
    return port.id;
  };
  const local = surfaceDirection(
    pelagos.bodies.find((body) => body.id === 'pelagos')?.settlements?.[0]?.latitude ?? 0,
    pelagos.bodies.find((body) => body.id === 'pelagos')?.settlements?.[0]?.longitude ?? 0,
  );
  const wetBody = pelagos.bodies.find((entry) => entry.id === 'pelagos');
  let weatherTime = 30;
  if (wetBody?.climate) {
    let max = 0;
    for (let i = 0; i < 144; i++) {
      const time = (i * wetBody.climate.period) / 12;
      const strength = weatherAt(wetBody, time, local).intensity;
      if (strength > max) {
        weatherTime = time;
        max = strength;
      }
    }
  }
  const lightBody = serein.bodies.find((body) => body.id === 'serein');
  const city = lightBody?.settlements?.[0];
  const world = new SystemRuntime(serein);
  const daylightTime = (mode: 'day' | 'night' | 'dawn' | 'dusk') => {
    if (!lightBody || !city || !lightBody.rotation.speed) return 30;
    const normal = surfaceDirection(city.latitude, city.longitude);
    const period = (2 * Math.PI) / Math.abs(lightBody.rotation.speed);
    let result = 0;
    let best = Infinity;
    for (let i = 0; i < 128; i++) {
      const time = (period * i) / 128;
      world.update(time);
      const light = daylightAt(world, lightBody, normal);
      if (mode === 'dawn' || mode === 'dusk') {
        world.update(time + period / 512);
        if (daylightAt(world, lightBody, normal) > light !== (mode === 'dawn')) continue;
      }
      const score = mode === 'day' ? -light : mode === 'night' ? light : Math.abs(light);
      if (score < best) {
        result = time;
        best = score;
      }
    }
    return result;
  };
  const bodyPort = station(pelagos);
  const recovery = recoverySystem(pelagos);
  const lyra = bodySystem('solara', 'lyra', 3);
  const elysium = bodySystem('elysion', 'elysium', 4);
  return {
    systems: [pelagos, serein, recovery, lyra, elysium],
    startSystemId: pelagos.id,
    scenarios: [
      {
        id: 'capital-approach',
        name: 'Port Helios · capital approach',
        systemId: pelagos.id,
        time: 30,
        location: { kind: 'berth', station: bodyPort, approach: [0, 13500, 11500], pitch: -0.75 },
        trajectory: 'forward',
        benchmark: true,
      },
      {
        id: 'capital-moon',
        name: 'Pelagos Survey Base · moonlit landing',
        systemId: lyra.id,
        time: 23000,
        location: {
          kind: 'surface',
          body: 'pelagos',
          latitude: 0,
          longitude: Math.atan2(0.8, -0.6),
          altitude: 80,
          pitch: -0.19,
        },
        trajectory: 'descent',
        benchmark: true,
      },
      {
        id: 'capital-aurora',
        name: 'Elysium · northern lights',
        systemId: elysium.id,
        time: 63000,
        location: {
          kind: 'surface',
          body: 'elysium',
          latitude: 0.79,
          longitude: 2.46,
          altitude: 4300,
          pitch: 0.16,
        },
        benchmark: true,
      },
      {
        id: 'capital-sunrise',
        name: 'Western Ridge · first light',
        systemId: pelagos.id,
        time: 62700,
        location: {
          kind: 'surface',
          body: 'pelagos',
          latitude: 0.037,
          longitude: 2.26,
          altitude: 1470,
          yaw: -1.42,
          pitch: -0.12,
        },
        trajectory: 'forward',
        benchmark: true,
      },
      ...(
        [
          ['orbit', 'orbital descent', [0, 28800, 20500], -0.88, 38000],
          ['night', 'night skyline', [-550, 385, -330], -0.24, 38000],
          ['twilight', 'last light', [-550, 385, -330], -0.24, 11700],
          ['grid', 'night district survey', [100, 2350, 850], -0.75, 38000],
          ['blackout', 'grid failure at 9 seconds', [100, 2350, 850], -0.75, 38000],
          ['terminal', 'terminal and shipyard', [127, -111, -172], -0.185, 30],
          ['landing', 'night landing', [0, 110, 320], -0.18, 38000],
        ] as const
      ).map(
        ([id, title, offset, pitch, time]): RealmScenario => ({
          id: `capital-${id}`,
          name: `Port Helios · ${title}`,
          systemId: pelagos.id,
          time,
          location: { kind: 'berth', station: bodyPort, approach: [...offset], pitch },
          benchmark: true,
        }),
      ),
      ...(
        [
          ['haven', 'conservatory', 65800],
          ['haven-night', 'night arrival', 38000],
        ] as const
      ).map(
        ([id, title, time]): RealmScenario => ({
          id: `capital-${id}`,
          name: `Pelagos Haven · ${title}`,
          systemId: pelagos.id,
          time,
          location: {
            kind: 'berth',
            station: havenStation,
            approach: [81, -139, -280],
            pitch: -0.192,
          },
          benchmark: true,
        }),
      ),
      {
        id: 'capital-panorama',
        name: 'Port Helios · city plan',
        systemId: pelagos.id,
        time: 30,
        location: { kind: 'berth', station: bodyPort, approach: [100, 2350, 850], pitch: -0.75 },
        benchmark: true,
      },
      {
        id: 'capital-waterfront',
        name: 'Port Helios · waterfront and civic district',
        systemId: pelagos.id,
        time: 30,
        location: { kind: 'berth', station: bodyPort, approach: [-550, 385, -330], pitch: -0.24 },
        trajectory: 'forward',
        benchmark: true,
      },
      {
        id: 'capital-recovery',
        name: 'Port Helios · Vesper occupation after civic damage',
        systemId: recovery.id,
        time: 30,
        location: { kind: 'berth', station: bodyPort, approach: [-550, 385, -330], pitch: -0.24 },
        trajectory: 'forward',
        benchmark: true,
      },
      {
        id: 'capital-skyline',
        name: 'Port Helios · skyline over the basin',
        systemId: pelagos.id,
        time: 30,
        location: { kind: 'berth', station: bodyPort, approach: [-650, 975, 280], pitch: -0.51 },
        benchmark: true,
      },
      {
        id: 'capital-flyover',
        name: 'Port Helios · district streaming',
        systemId: pelagos.id,
        time: 30,
        location: { kind: 'berth', station: bodyPort, approach: [0, 540, 1300] },
        trajectory: 'forward',
        benchmark: true,
      },
      {
        id: 'weather',
        name: 'Port Helios · active weather',
        systemId: pelagos.id,
        time: weatherTime,
        location: { kind: 'berth', station: bodyPort },
        benchmark: true,
      },
      ...(['day', 'dusk', 'night', 'dawn'] as const).map(
        (mode): RealmScenario => ({
          id: mode,
          name: `Serein city · ${mode}`,
          systemId: serein.id,
          time: daylightTime(mode),
          location: { kind: 'berth', station: station(serein) },
          benchmark: true,
        }),
      ),
    ] satisfies RealmScenario[],
  };
}

export function testWorld(id: Exclude<RealmId, 'event-horizon'>): {
  systems: readonly StarSystemDefinition[];
  startSystemId: string;
  scenarios: readonly RealmScenario[];
} {
  switch (id) {
    case 'ground-combat':
      return groundCombat(bodySystem('solara', 'pelagos', 0));
    case 'flight-range': {
      const system = range('flight-range', 'Kepler Flight Range');
      const pelagos = bodySystem('solara', 'pelagos', 1);
      const solara = source('solara');
      const planet = solara.bodies.find((body) => body.id === 'pelagos');
      const survey = planet?.landingZones?.find((zone) => zone.id === 'pelagos-survey');
      if (!planet || !survey) throw new Error('Missing Pelagos survey landing zone.');
      const approachAltitude = 1_800_000;
      return {
        systems: [system, pelagos, solara],
        startSystemId: system.id,
        scenarios: [
          {
            id: 'continuous',
            name: 'Single throttle · marked course',
            systemId: system.id,
            location: { kind: 'arrival' },
            continuousStart: 0,
          },
          {
            id: 'braking',
            name: 'Single throttle · full-speed braking',
            systemId: system.id,
            location: { kind: 'arrival' },
            continuousStart: 'max',
          },
          {
            id: 'orbital',
            name: 'Pelagos · 2,000 m/s orbital pass',
            systemId: pelagos.id,
            time: 30,
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: -0.027,
              longitude: 2.257,
              altitude: 22_000,
              yaw: -0.33,
              pitch: -0.12,
            },
            continuousStart: 2_000,
          },
          {
            id: 'atmosphere',
            name: 'Pelagos · 300 m/s atmospheric pass',
            systemId: pelagos.id,
            time: 30,
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: -0.027,
              longitude: 2.257,
              altitude: 1_850,
              yaw: -0.33,
            },
            continuousStart: 300,
          },
          {
            id: 'solara',
            name: 'Solara · free flight to Cairn',
            systemId: solara.id,
            time: 30,
            // From this limb the direct bearing to Cairn clears the star by about 149 km.
            location: {
              kind: 'surface',
              body: planet.id,
              latitude: 0,
              longitude: -1.3,
              altitude: 30_000,
              yaw: -1.556385,
              pitch: 0.013575,
            },
            initialTarget: 'cairn',
            continuousStart: 0,
          },
          {
            id: 'solara-approach',
            name: 'Solara · full-speed Pelagos flyby',
            systemId: solara.id,
            time: 30,
            // Aim above the limb so an uninterrupted pass stays outside the atmosphere.
            location: {
              kind: 'surface',
              body: planet.id,
              latitude: 0,
              longitude: 1.55,
              altitude: approachAltitude,
              yaw: Math.PI / 2,
              pitch: -Math.acos((planet.radius + 22_000) / (planet.radius + approachAltitude)),
            },
            initialTarget: planet.id,
            continuousStart: 'max',
          },
          {
            id: 'solara-landing',
            name: 'Solara · Pelagos Survey landing',
            systemId: solara.id,
            time: 30,
            location: {
              kind: 'surface',
              body: planet.id,
              latitude: survey.latitude,
              longitude: survey.longitude,
              altitude: 250,
            },
            initialTarget: survey.id,
            continuousStart: 0,
          },
          {
            id: 'course',
            name: 'Original · marked acceleration course',
            systemId: system.id,
            location: { kind: 'arrival' },
            trajectory: 'forward',
            benchmark: true,
          },
          {
            id: 'inspection',
            name: 'Kestrel exterior and engine inspection',
            systemId: system.id,
            location: { kind: 'arrival' },
            inspection: true,
            benchmark: true,
          },
        ],
      };
    }
    case 'structure-lab': {
      return {
        systems: SYSTEMS,
        startSystemId: 'solara',
        scenarios: [],
      };
    }
    case 'planetary-lab':
      return planetaryLab();
    case 'capital-lab':
      return capitalLab();
    case 'story-lab':
      return {
        systems: [source('solara'), source('vesper')],
        startSystemId: 'solara',
        scenarios: [
          ...['resume', 'fresh'].map((id) => ({
            id,
            name:
              id === 'fresh'
                ? 'Calibration run · fresh fleet'
                : 'Calibration run · continue or start',
            systemId: 'solara',
            time: 30,
            location: { kind: 'berth' as const, station: 'solara-orbital', port: 'hangar-1' },
            parked: true as const,
            fleetModel: 'peregrine' as const,
          })),
          ...chapterStarts,
          {
            id: 'carrier-noise',
            name: 'Carrier noise · optional signal',
            systemId: 'solara',
            time: 30,
            location: {
              kind: 'berth',
              station: 'solara-orbital',
              approach: [0, 1000, 3600],
            },
            fleetModel: 'peregrine',
          },
          ...(['last-contact', 'last-contact-mule', 'studio'] as const).map((id) => ({
            id,
            name:
              id === 'studio'
                ? 'Cinematic Laboratory · preview only'
                : id === 'last-contact'
                  ? 'Last Contact · Peregrine'
                  : 'Last Contact · Mule',
            systemId: 'solara',
            time: 30,
            location: {
              kind: 'berth' as const,
              station: 'pelagos-capital-0-spaceport',
              port: 'pad-2',
            },
            parked: true as const,
            fleetModel: id === 'last-contact-mule' ? ('mule' as const) : ('peregrine' as const),
            castStart: 'socket' as const,
          })),
          {
            id: 'direction',
            name: 'Dead Air · directed relay test',
            systemId: 'solara',
            time: 30,
            location: { kind: 'berth', station: 'pelagos-capital-0-spaceport', port: 'pad-2' },
            parked: true,
            fleetModel: 'peregrine',
            castStart: 'socket',
          },
          ...(['pip', 'socket', 'juniper'] as const).map((id, i) => ({
            id: `cast-${id}`,
            name:
              ['Pip · occupied mark', 'Socket · relocated mechanic', 'Juniper · relay perch'][i] ??
              id,
            systemId: 'solara',
            time: 30,
            location: {
              kind: 'berth' as const,
              station: 'pelagos-capital-0-spaceport',
              port: `pad-${i + 1}`,
            },
            parked: true as const,
            fleetModel: 'peregrine' as const,
            castStart: id,
          })),
          {
            id: 'helios',
            name: 'Arrivals · walk-in briefing',
            systemId: 'solara',
            time: 30,
            location: { kind: 'berth', station: 'pelagos-capital-0-spaceport', port: 'pad-2' },
            parked: true,
            fleetModel: 'peregrine',
          },
          {
            id: 'approach',
            name: 'Port Helios · inbound',
            systemId: 'solara',
            time: 30,
            location: {
              kind: 'berth',
              station: 'pelagos-capital-0-spaceport',
              approach: [0, 540, 1300],
            },
            fleetModel: 'peregrine',
          },
        ],
      };
    case CHARACTER_LAB_ID:
      return {
        systems: [source('solara'), source('vesper'), source('nivalis'), source('kharon')],
        startSystemId: 'solara',
        scenarios: characterStarts,
      };
    case FLEET_LAB_ID: {
      const solara = source('solara');
      const course = {
        ...range('fleet-course', 'Spacecraft Trials'),
        galacticPosition: [12, 0, 0] as Position3,
      };
      const survey = solara.bodies.find((body) => body.id === 'pelagos')?.landingZones?.[0];
      if (!survey) throw new Error('Missing Pelagos survey landing zone.');
      const port = solara.stations?.find((station) => station.id === 'pelagos-capital-0-spaceport');
      if (!port) throw new Error('Missing Port Helios spaceport.');
      const models = Object.keys(SHIP_MODELS) as ShipModelId[];
      const time = 30;
      return {
        systems: [solara, course],
        startSystemId: solara.id,
        scenarios: [
          {
            id: 'shipyard',
            group: 'Fleet services',
            name: 'Solara Orbital · shipyard and multiplayer',
            systemId: solara.id,
            time,
            location: { kind: 'berth', station: 'solara-orbital' },
            trajectory: 'dock',
            benchmark: true,
          },
          {
            id: 'daybreak',
            group: capitalTypes[carrier].class,
            name: 'Daybreak vs Halberd · fleet call via Operations',
            systemId: solara.id,
            time: 30,
            fleetModel: 'peregrine',
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: 0.22,
              longitude: 2.86,
              altitude: 72000,
              pitch: -0.57,
            },
            benchmark: true,
          },
          {
            id: 'shipyard-service',
            group: 'Fleet services',
            name: 'Worn M-42 Mule · repair and rearm',
            systemId: solara.id,
            time,
            fleetModel: 'mule',
            fleetCondition: 'worn',
            location: { kind: 'berth', station: 'solara-orbital' },
            trajectory: 'dock',
          },
          {
            id: 'shipyard-recovery',
            group: 'Fleet services',
            name: 'Lost P-8 Peregrine · emergency recovery',
            systemId: course.id,
            fleetModel: 'peregrine',
            fleetCondition: 'destroyed',
            location: { kind: 'arrival' },
          },
          {
            id: 'touchdown-mule',
            group: SHIP_MODELS.mule.class,
            name: 'M-42 Mule · Pelagos survey touchdown',
            systemId: solara.id,
            time,
            fleetModel: 'mule',
            trajectory: 'descent',
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: survey.latitude,
              longitude: survey.longitude,
              altitude: 75,
            },
          },
          {
            id: 'touchdown-peregrine',
            group: SHIP_MODELS.peregrine.class,
            name: 'P-8 Peregrine · Pelagos survey touchdown',
            systemId: solara.id,
            time,
            fleetModel: 'peregrine',
            trajectory: 'descent',
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: survey.latitude,
              longitude: survey.longitude,
              altitude: 75,
            },
          },
          {
            id: 'planetary-stress',
            group: SHIP_MODELS.harrow.class,
            name: 'Port Helios · capital and traffic stress',
            systemId: solara.id,
            time,
            fleetModel: 'harrow',
            location: {
              kind: 'berth',
              station: port.id,
              approach: [1120, 770, 1600],
              pitch: -0.075,
            },
            trajectory: 'forward',
            benchmark: true,
          },
          {
            id: 'ridge-interceptor',
            group: SHIP_MODELS.peregrine.class,
            name: 'P-8 Peregrine · Western Ridge boost traverse',
            systemId: solara.id,
            time,
            fleetModel: 'peregrine',
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: -0.027,
              longitude: 2.257,
              altitude: 1850,
              yaw: -0.33,
            },
            trajectory: 'forward',
            benchmark: true,
          },
          ...models.map(
            (fleetModel): RealmScenario => ({
              id: `space-${fleetModel}`,
              group: SHIP_MODELS[fleetModel].class,
              name: `${SHIP_MODELS[fleetModel].name} · flight and weapons`,
              systemId: course.id,
              fleetModel,
              location: { kind: 'arrival' },
              trajectory: 'forward',
              benchmark: true,
            }),
          ),
          ...models.map(
            (fleetModel): RealmScenario => ({
              id: `pelagos-${fleetModel}`,
              group: SHIP_MODELS[fleetModel].class,
              name: `${SHIP_MODELS[fleetModel].name} · atmospheric approach`,
              systemId: solara.id,
              time,
              fleetModel,
              location: {
                kind: 'surface',
                body: 'pelagos',
                latitude: 0.16,
                longitude: 1.24,
                altitude: 19000,
                pitch: -0.11,
              },
              trajectory: 'descent',
            }),
          ),
        ],
      };
    }
    case 'docking-lab': {
      const solara = source('solara'),
        vesper = source('vesper');
      const outpost = vesper.stations?.find((site) => site.type !== 'surface');
      const spaceport = solara.stations?.find(
        (site) => site.type === 'surface' && site.parentId === 'pelagos',
      );
      if (!outpost || !spaceport) throw new Error('Missing reference facilities.');
      return {
        systems: [solara, vesper],
        startSystemId: solara.id,
        scenarios: [
          {
            id: 'hangar',
            name: 'Solara Orbital · hangar approach',
            systemId: solara.id,
            time: 30,
            location: { kind: 'berth', station: 'solara-orbital' },
            trajectory: 'dock',
            benchmark: true,
          },
          {
            id: 'solara-ring',
            name: 'Solara Orbital · Manta wings',
            systemId: solara.id,
            time: 30,
            location: {
              kind: 'berth',
              station: 'solara-orbital',
              approach: [0, 4, 370],
              pitch: -0.087,
            },
          },
          {
            id: 'survey-deck',
            name: 'Manta Pad 01 · flight deck',
            systemId: solara.id,
            time: 30,
            location: {
              kind: 'berth',
              station: 'solara-orbital',
              approach: [-4, -68, -214],
              pitch: -0.16,
            },
          },
          {
            id: 'orbital-gateway',
            name: 'Solara Orbital · gateway at 2.4 km',
            systemId: solara.id,
            time: 30,
            location: {
              kind: 'berth',
              station: 'solara-orbital',
              approach: [0, 29, 2090],
              pitch: -0.035,
            },
          },
          {
            id: 'port-apron',
            name: 'Port Helios · spaceport apron',
            systemId: solara.id,
            time: 30,
            location: {
              kind: 'berth',
              station: spaceport.id,
              approach: [100, 160, 290],
              pitch: -0.39,
            },
          },
          {
            id: 'external',
            name: 'Vesper Outpost · external berth',
            systemId: vesper.id,
            time: 30,
            location: { kind: 'berth', station: outpost.id },
            trajectory: 'dock',
          },
          {
            id: 'surface',
            name: 'Pelagos · surface berth',
            systemId: solara.id,
            time: 30,
            location: { kind: 'berth', station: spaceport.id },
            trajectory: 'dock',
          },
        ],
      };
    }
    case 'combat-arena': {
      const arena = range('combat-arena', 'Open Space Arena');
      const debris = range('debris-range', 'Kepler Debris Range', true);
      return {
        systems: [arena, debris],
        startSystemId: arena.id,
        scenarios: [
          {
            id: 'patrol',
            name: 'Patrol zones',
            group: 'Combat modes',
            systemId: arena.id,
            location: { kind: 'arrival' },
            encounter: {
              kind: 'zones',
              zones: [
                { id: 'scouts', name: 'Scouts · 2', position: [0, 0, -5400], count: 2 },
                {
                  id: 'interceptors',
                  name: 'Interceptors · 3',
                  position: [-4500, 450, -6800],
                  count: 3,
                },
                { id: 'squadron', name: 'Squadron · 5', position: [5100, -500, -7900], count: 5 },
              ],
            },
          },
          {
            id: 'practice',
            name: 'Target practice',
            group: 'Combat modes',
            systemId: arena.id,
            location: { kind: 'arrival' },
            encounter: { kind: 'practice' },
          },
          {
            id: 'duel',
            name: 'Duel · 1 fighter',
            group: 'Combat modes',
            systemId: arena.id,
            location: { kind: 'arrival' },
            encounter: { kind: 'waves', sizes: [1] },
          },
          {
            id: 'dogfight',
            name: 'Dogfight · 3 fighters',
            group: 'Combat modes',
            systemId: arena.id,
            location: { kind: 'arrival' },
            encounter: { kind: 'waves', sizes: [3] },
          },
          {
            id: 'survival',
            name: 'Survival · 5 waves',
            group: 'Combat modes',
            systemId: arena.id,
            location: { kind: 'arrival' },
            encounter: { kind: 'waves', sizes: [2, 3, 5, 7, 10] },
          },
          {
            id: 'arena',
            name: 'Custom · open space',
            group: 'Custom encounters',
            systemId: arena.id,
            location: { kind: 'arrival' },
            benchmark: true,
          },
          {
            id: 'debris',
            name: 'Asteroid field · fly-through',
            group: 'Custom encounters',
            systemId: debris.id,
            location: { kind: 'arrival' },
            trajectory: 'forward',
            benchmark: true,
          },
        ],
      };
    }
    case 'transition-range': {
      const systems = ['solara', 'vesper', 'aether'].map((id) => {
        const system = source(id);
        const [x, y, z] = system.galacticPosition;
        return { ...system, galacticPosition: [x * 0.3, y * 0.3, z * 0.3] as Position3 };
      });
      return {
        systems,
        startSystemId: 'solara',
        scenarios: [
          {
            id: 'network',
            name: 'Shared flight · Solara arrival',
            systemId: 'solara',
            location: { kind: 'arrival' },
            benchmark: true,
          },
          {
            id: 'jump',
            name: 'Solara departure corridor',
            systemId: 'solara',
            time: 38,
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: 0,
              longitude: 2.22,
              altitude: 400000,
            },
            trajectory: 'jump',
            benchmark: true,
          },
          {
            id: 'rings',
            name: 'Nacre · ring traversal',
            systemId: 'vesper',
            time: 30,
            location: { kind: 'ring', body: 'nacre' },
            benchmark: true,
          },
        ],
      };
    }
    case 'sandbox': {
      const field = range('sandbox-range', 'Kepler Experiment Volume', true);
      const solara = source('solara');
      return {
        systems: [field, solara],
        startSystemId: field.id,
        scenarios: [
          {
            id: 'field',
            name: 'Configurable debris field',
            systemId: field.id,
            location: { kind: 'arrival' },
            configurableAsteroids: true,
            trajectory: 'forward',
            benchmark: true,
          },
          {
            id: 'pelagos',
            name: 'Pelagos · custom altitude and heading',
            systemId: solara.id,
            time: 30,
            location: {
              kind: 'surface',
              body: 'pelagos',
              latitude: 0.025,
              longitude: 2.22,
              altitude: 800,
            },
            benchmark: true,
          },
          {
            id: 'orbital',
            name: 'Solara Orbital · station setup',
            systemId: solara.id,
            time: 30,
            location: { kind: 'berth', station: 'solara-orbital' },
            benchmark: true,
          },
        ],
      };
    }
  }
}
