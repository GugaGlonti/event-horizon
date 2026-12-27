import { type OrbitalSite, walkingPorts } from '@/engine/characters/walkingPorts';
import type { RealmScenario } from './realmTypes';

// Deck-local points shared by the inspection cameras and the disposable pilot
// starts. The negative pitches look up through the lounges' panoramic glazing.
function visit(
  site: OrbitalSite,
  id: string,
  label: string,
  x: number,
  z: number,
  yaw: number,
  pitch: number,
) {
  const port = walkingPorts[site];
  return {
    id,
    name: `${port.name} · ${label}`,
    systemId: port.system,
    parked: true,
    fleetModel: 'peregrine',
    time: 30,
    location: { kind: 'berth', station: port.station, port: port.ports[0] },
    walkingStart: { x, z, yaw, orbit: yaw, pitch },
  } as const satisfies RealmScenario;
}

export const stationVisits = {
  orbital: visit('orbital', 'orbital-lounge', 'Gate 01', 18.8, -62, -0.25, -0.06),
  eclipse: visit('eclipse', 'eclipse-orrery', 'Orrery', 24.8, -67.85, -Math.PI / 2, -0.12),
  foundry: visit('foundry', 'foundry-canteen', 'Shift canteen', 19.87, -58, -0.18, -0.02),
};

export const stationStarts: readonly RealmScenario[] = [
  ...(['eclipse', 'foundry'] as const).map((id): RealmScenario => {
    const port = walkingPorts[id];
    return {
      id: `${id}-berth`,
      name: `${port.name} · Berth 1`,
      systemId: port.system,
      time: 30,
      parked: true,
      fleetModel: 'peregrine',
      location: stationVisits[id].location,
    };
  }),
  ...Object.values(stationVisits),
  ...(['orbital', 'eclipse', 'foundry'] as const).flatMap((id) =>
    (['east', 'west'] as const).map(
      (side): RealmScenario => ({
        id: `${id}-${side}`,
        name: `${walkingPorts[id].name} · ${side === 'east' ? 'East' : 'West'} Berth`,
        systemId: walkingPorts[id].system,
        time: 30,
        parked: true,
        fleetModel: 'peregrine',
        location: { kind: 'berth', station: walkingPorts[id].station, port: `port-${side}` },
      }),
    ),
  ),
  {
    id: 'vesper-west',
    name: 'Vesper Outpost · West Berth',
    systemId: 'vesper',
    time: 30,
    parked: true,
    fleetModel: 'peregrine',
    location: { kind: 'berth', station: 'vesper-outpost', port: 'port-west' },
  },
  {
    id: 'lyra-pad',
    name: 'Lyra outpost · Pad 1',
    systemId: 'solara',
    time: 30,
    parked: true,
    fleetModel: 'peregrine',
    location: { kind: 'berth', station: 'lyra-outpost-0-spaceport', port: 'pad-1' },
  },
];
