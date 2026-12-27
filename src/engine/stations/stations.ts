import type { Position3 } from '@/engine/world/worldTypes';
import { linkSolids, sideOffsets } from './berthLinks';
import { eclipseId, eclipsePorts, eclipseSolids } from './eclipse';
import { dockZ, foundryId, foundrySolids } from './foundry';
import { mantaPads, mantaSolids } from './mantaHangar';
import { solaraId } from './solara';
import {
  type DockingPortDefinition,
  STATION_SERVICES,
  type StationBox,
  type StationDefinition,
  stationWalkways,
} from './stationTypes';

type OrbitalType = Exclude<StationDefinition['type'], 'surface'>;
const orbitalLayouts: Record<OrbitalType, readonly StationBox[]> = {
  // Open-frame gateway with a pair of tall towers and a transverse span.
  orbital: [
    { center: [0, -75, -80], size: [400, 50, 130], role: 'arm' },
    { center: [-170, 35, -80], size: [62, 250, 125], role: 'hull' },
    { center: [170, 35, -80], size: [62, 250, 125], role: 'hull' },
    { center: [0, 153, -80], size: [310, 24, 72], role: 'arm' },
  ],
  // Wide process deck with storage columns and staggered exhaust stacks.
  industrial: [
    { center: [0, -36, -105], size: [430, 66, 200], role: 'hull' },
    ...[-156, -66, 28, 122].map(
      (x, i): StationBox => ({
        center: [x, 38 + i * 19, -160],
        size: [i < 2 ? 72 : 40, 100 + i * 38, 72],
        role: i < 2 ? 'hull' : 'arm',
      }),
    ),
    { center: [158, 30, -55], size: [110, 75, 110], role: 'hull' },
  ],
  // A narrow instrument spine and unequal detector wings.
  research: [
    { center: [0, 0, -175], size: [65, 75, 310], role: 'hull' },
    { center: [-125, 8, -200], size: [220, 22, 38], role: 'arm' },
    { center: [151, 8, -200], size: [260, 22, 38], role: 'arm' },
    { center: [-221, 12, -203], size: [22, 145, 137], role: 'hangar' },
    { center: [266, 12, -203], size: [26, 220, 165], role: 'hangar' },
    { center: [0, 88, -286], size: [44, 140, 44], role: 'arm' },
  ],
  // A central concourse flanked by stacked cargo halls.
  trading: [
    { center: [0, 0, -82], size: [128, 100, 145], role: 'hull' },
    { center: [0, -33, -72], size: [300, 30, 95], role: 'arm' },
    ...[-141, 141].flatMap((x): StationBox[] => [
      { center: [x, -17, -84], size: [128, 88, 207], role: 'hangar' },
      { center: [x, 53, -111], size: [102, 47, 150], role: 'hull' },
      { center: [x, 88, -120], size: [75, 22, 112], role: 'hangar' },
    ]),
  ],
};

// All external decks face local +Z, leaving a separate final corridor for each lease.
function sideBerths(
  offsets: readonly [number, number],
  z: number,
  y = 0,
  centerX = 0,
): DockingPortDefinition[] {
  return offsets.map((x) => ({
    id: x < 0 ? 'port-west' : 'port-east',
    name: x < 0 ? 'West Berth' : 'East Berth',
    kind: 'external',
    position: [centerX + x, y, z],
    approach: [centerX + x, y, z + 330],
    orientation: [0, 0, 0, 1],
  }));
}

function apron(offset: number, z: number): StationBox[] {
  return [
    { center: [0, -26, 22], size: [offset * 2, 14, 28], role: 'arm' },
    ...[-offset, offset].map(
      (x): StationBox => ({
        center: [x, -18, z / 2 + 15],
        size: [64, 18, z + 58],
        role: 'hangar',
      }),
    ),
  ];
}

export function createOrbitalFacility(
  id: string,
  site: { name: string; type: OrbitalType; parentId: string; position: Position3 },
): StationDefinition {
  if (id === eclipseId)
    return {
      id,
      ...site,
      orientation: [0, 0, 0, 1],
      walkways: stationWalkways('eclipse', eclipsePorts),
      guidance: eclipsePorts.map(({ id }) => ({
        portId: id,
        marks: true,
        approach: true,
        signal: true,
      })),
      ports: eclipsePorts,
      boxes: eclipseSolids(),
      services: STATION_SERVICES,
    };
  const z = id === foundryId ? dockZ : 110;
  const berth = {
    orbital: 'Transfer',
    industrial: 'Freight',
    research: 'Survey',
    trading: 'Visitor',
  }[site.type];
  const ports: DockingPortDefinition[] = [
    {
      id: 'berth-1',
      name: `${berth} Berth`,
      kind: 'external',
      position: [0, 0, z],
      approach: [0, 0, z + 330],
      orientation: [0, 0, 0, 1],
    },
    ...sideBerths(sideOffsets(id), z),
  ];
  return {
    id,
    ...site,
    orientation: [0, 0, 0, 1],
    ports,
    walkways: stationWalkways(id === foundryId ? 'foundry' : 'exchange', ports),
    ...(id === foundryId
      ? {
          guidance: ports.map(({ id }, index) => ({
            portId: id,
            marks: true,
            number: index + 1,
            signal: true,
          })),
        }
      : {}),
    boxes: [
      ...linkSolids(id, 0, z),
      ...(id === foundryId
        ? foundrySolids()
        : ([
            ...apron(140, 110),
            ...orbitalLayouts[site.type],
            { center: [0, -18, 54], size: [62, 18, 148], role: 'arm' },
          ] satisfies StationBox[])),
    ],
    services: STATION_SERVICES,
  };
}

export const SOLARA_STATION: StationDefinition = {
  id: solaraId,
  name: 'Solara Orbital',
  type: 'orbital',
  parentId: 'pelagos',
  position: [-124800, 0, 164000],
  orientation: [0, 0, 0, 1],
  walkways: stationWalkways('orbital', mantaPads),
  guidance: mantaPads.map(({ id }) => ({ portId: id, marks: true, signal: true })),
  ports: mantaPads,
  boxes: mantaSolids(),
  services: STATION_SERVICES,
};
const vesperPorts: DockingPortDefinition[] = [
  {
    id: 'freight-1',
    name: 'Freight Berth',
    kind: 'external',
    position: [0, 0, 100],
    orientation: [0, 0, 0, 1],
    approach: [0, 0, 430],
  },
  ...sideBerths([-140, 140], 100),
];
export const VESPER_STATION: StationDefinition = {
  id: 'vesper-outpost',
  name: 'Vesper Outpost',
  type: 'industrial',
  parentId: 'nacre',
  position: [0, 20000, 737000],
  orientation: [0, 0, 0, 1],
  ports: vesperPorts,
  walkways: stationWalkways('exchange', vesperPorts),
  boxes: [
    ...apron(140, 100),
    ...linkSolids('vesper-outpost', 0, 100),
    { center: [0, -18, 93], size: [64, 18, 90], role: 'hangar' },
    { center: [0, 0, -75], size: [150, 120, 150], role: 'hull' },
    { center: [0, -45, 45], size: [100, 20, 180], role: 'arm' },
    { center: [-140, 0, -70], size: [40, 200, 100], role: 'hull' },
    { center: [140, 0, -70], size: [40, 200, 100], role: 'hull' },
    { center: [0, 0, 25], size: [40, 40, 50], role: 'arm' },
  ],
  services: STATION_SERVICES,
};
