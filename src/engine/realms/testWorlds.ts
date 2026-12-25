import { ENCOUNTER_CONFIG } from '@/engine/combat/config';
import { SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { bodyRotation, surfaceCoordinates, surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { FLEET_LAB_ID, type RealmId } from './realmDirectory';
import type { RealmScenario } from './realmTypes';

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
  if (!lunarSystem) throw new Error('The planetary laboratory needs Lyra.');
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
  if (!survey) throw new Error('The planetary laboratory needs the Pelagos survey site.');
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
  ] as const;
  return {
    systems: [pelagos, ...nearbyWorlds],
    startSystemId: pelagos.id,
    scenarios: [
      ...stages.map(([id, name, altitude]): RealmScenario => {
        const surveyApproach = id === 'low-orbit' || id === 'entry' || id === 'surface';
        return {
          id,
          name,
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
        id: 'ridge',
        name: 'Western Ridge · LOD reversals',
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

function capitalLab() {
  const pelagos = bodySystem('solara', 'pelagos', 0);
  const serein = bodySystem('aether', 'serein', 1);
  const station = (system: StarSystemDefinition) => {
    const port = system.stations?.find((entry) => entry.type === 'surface');
    if (!port) throw new Error('Capital laboratory needs a spaceport.');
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
  return {
    systems: [pelagos, serein],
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
    case 'flight-range': {
      const system = range('flight-range', 'Kepler Flight Range');
      return {
        systems: [system],
        startSystemId: system.id,
        scenarios: [
          {
            id: 'course',
            name: 'Marked acceleration course',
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
    case 'asset-lab': {
      const system = range('asset-lab', 'Production Asset Range');
      return { systems: [system], startSystemId: system.id, scenarios: [] };
    }
    case 'planetary-lab':
      return planetaryLab();
    case 'capital-lab':
      return capitalLab();
    case FLEET_LAB_ID: {
      const solara = source('solara');
      const course = {
        ...range('fleet-course', 'Spacecraft Trials'),
        galacticPosition: [12, 0, 0] as Position3,
      };
      const survey = solara.bodies.find((body) => body.id === 'pelagos')?.landingZones?.[0];
      if (!survey) throw new Error('Missing Pelagos survey landing zone.');
      const models = Object.keys(SHIP_MODELS) as ShipModelId[];
      const time = 30;
      return {
        systems: [solara, course],
        startSystemId: solara.id,
        scenarios: [
          {
            id: 'shipyard',
            name: 'Solara Orbital · shipyard and multiplayer',
            systemId: solara.id,
            time,
            location: { kind: 'berth', station: 'solara-orbital' },
            trajectory: 'dock',
            benchmark: true,
          },
          {
            id: 'shipyard-service',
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
            name: 'Lost P-8 Peregrine · emergency recovery',
            systemId: course.id,
            fleetModel: 'peregrine',
            fleetCondition: 'destroyed',
            location: { kind: 'arrival' },
          },
          {
            id: 'touchdown-mule',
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
          ...models.map(
            (fleetModel): RealmScenario => ({
              id: `space-${fleetModel}`,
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
            id: 'arena',
            name: 'Open space · configurable encounter',
            systemId: arena.id,
            location: { kind: 'arrival' },
            benchmark: true,
          },
          {
            id: 'debris',
            name: 'Fixed asteroid field · fly-through',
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
