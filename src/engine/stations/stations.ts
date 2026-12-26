import type { Position3 } from '@/engine/world/worldTypes';
import {
  type DockingPortDefinition,
  STATION_SERVICES,
  type StationBox,
  type StationDefinition,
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
function sideBerths(offset: number, z: number): DockingPortDefinition[] {
  return [-offset, offset].map((x) => ({
    id: x < 0 ? 'port-west' : 'port-east',
    name: x < 0 ? 'West Berth' : 'East Berth',
    kind: 'external',
    position: [x, 0, z],
    approach: [x, 0, z + 330],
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
  const berth = {
    orbital: 'Transfer',
    industrial: 'Freight',
    research: 'Survey',
    trading: 'Visitor',
  }[site.type];
  return {
    id,
    ...site,
    orientation: [0, 0, 0, 1],
    ports: [
      {
        id: 'berth-1',
        name: `${berth} Berth`,
        kind: 'external',
        position: [0, 0, 110],
        approach: [0, 0, 440],
        orientation: [0, 0, 0, 1],
      },
      ...sideBerths(140, 110),
    ],
    boxes: [
      ...apron(140, 110),
      ...orbitalLayouts[site.type],
      { center: [0, -18, 54], size: [62, 18, 148], role: 'arm' },
    ],
    services: STATION_SERVICES,
  };
}

export const SOLARA_STATION: StationDefinition = {
  id: 'solara-orbital',
  name: 'Solara Orbital',
  type: 'orbital',
  parentId: 'pelagos',
  position: [-124800, 0, 164000],
  orientation: [0, 0, 0, 1],
  ports: [
    {
      id: 'hangar-1',
      name: 'Survey Hangar 1',
      kind: 'hangar',
      position: [0, -34, 70],
      orientation: [0, 0, 0, 1],
      approach: [0, -34, 440],
    },
    {
      id: 'port-east',
      name: 'East Berth',
      kind: 'external',
      position: [290, 0, 80],
      orientation: [0, 0, 0, 1],
      approach: [290, 0, 410],
    },
    {
      id: 'port-west',
      name: 'West Berth',
      kind: 'external',
      position: [-290, 0, 80],
      orientation: [0, 0, 0, 1],
      approach: [-290, 0, 410],
    },
  ],
  boxes: [
    ...Array.from({ length: 16 }, (_, i): StationBox => {
      const a = (i * Math.PI) / 8;
      return {
        center: [260 * Math.cos(a), 110, -230 + 260 * Math.sin(a)],
        size: [24, 24, 102],
        orientation: [0, -Math.sin(a / 2), 0, Math.cos(a / 2)],
        role: 'hull',
      };
    }),
    { center: [0, 20, -230], size: [260, 240, 240], role: 'hull' },
    { center: [0, -48, 70], size: [180, 16, 340], role: 'hangar' },
    { center: [0, 78, 70], size: [180, 16, 340], role: 'hangar' },
    { center: [-95, 15, 70], size: [20, 110, 340], role: 'hangar' },
    { center: [95, 15, 70], size: [20, 110, 340], role: 'hangar' },
    { center: [0, 15, -100], size: [180, 110, 20], role: 'hangar' },
    { center: [-225, 0, -40], size: [220, 30, 35], role: 'arm' },
    { center: [225, 0, -40], size: [220, 30, 35], role: 'arm' },
    { center: [-290, 0, 25], size: [45, 45, 50], role: 'arm' },
    { center: [290, 0, 25], size: [45, 45, 50], role: 'arm' },
    ...[-290, 290].map(
      (x): StationBox => ({
        center: [x, -18, 83],
        size: [58, 18, 72],
        role: 'hangar',
      }),
    ),
    { center: [0, 240, -230], size: [45, 220, 45], role: 'hull' },
  ],
  services: STATION_SERVICES,
};
export const VESPER_STATION: StationDefinition = {
  id: 'vesper-outpost',
  name: 'Vesper Outpost',
  type: 'industrial',
  parentId: 'nacre',
  position: [0, 20000, 737000],
  orientation: [0, 0, 0, 1],
  ports: [
    {
      id: 'freight-1',
      name: 'Freight Berth',
      kind: 'external',
      position: [0, 0, 100],
      orientation: [0, 0, 0, 1],
      approach: [0, 0, 430],
    },
    ...sideBerths(140, 100),
  ],
  boxes: [
    ...apron(140, 100),
    { center: [0, -18, 93], size: [64, 18, 90], role: 'hangar' },
    { center: [0, 0, -75], size: [150, 120, 150], role: 'hull' },
    { center: [0, -45, 45], size: [100, 20, 180], role: 'arm' },
    { center: [-140, 0, -70], size: [40, 200, 100], role: 'hull' },
    { center: [140, 0, -70], size: [40, 200, 100], role: 'hull' },
    { center: [0, 0, 25], size: [40, 40, 50], role: 'arm' },
  ],
  services: STATION_SERVICES,
};
