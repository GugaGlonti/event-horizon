import { standardBerths } from '@/engine/fleet/definitions';
import { mantaPadIds } from '@/engine/stations/mantaHangar';
import type { StationWalkways } from '@/engine/stations/stationTypes';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';

// Named architecture and isolated lab starts. Live leases use the current system catalogue.
export const walkingPorts = {
  orbital: {
    station: 'solara-orbital',
    name: 'Solara Orbital',
    system: 'solara',
    body: 'pelagos',
    ports: mantaPadIds,
  },
  eclipse: {
    station: 'nivalis-orbital',
    name: 'Nivalis Observatory',
    system: 'nivalis',
    body: 'boreal',
    ports: ['berth-1', 'port-west', 'port-east'],
  },
  foundry: {
    station: 'kharon-orbital',
    name: 'Kharon Refinery',
    system: 'kharon',
    body: 'slag',
    ports: ['berth-1', 'port-west', 'port-east'],
  },
  helios: {
    station: 'pelagos-capital-0-spaceport',
    name: 'Port Helios',
    system: 'solara',
    body: 'pelagos',
    ports: ['pad-1', 'pad-2', 'pad-3'],
  },
  haven: {
    station: 'pelagos-regional-2-spaceport',
    name: 'Pelagos Haven',
    system: 'solara',
    body: 'pelagos',
    ports: ['pad-1', 'pad-2'],
  },
  rime: {
    station: 'rime-regional-0-spaceport',
    name: 'Rime Survey',
    system: 'vesper',
    body: 'rime',
    ports: ['pad-1', 'pad-2'],
  },
} as const;
export type PortSite = keyof typeof walkingPorts;
export type OrbitalSite = 'orbital' | 'eclipse' | 'foundry';
export function orbitalSite(site: string): site is OrbitalSite {
  return site === 'orbital' || site === 'eclipse' || site === 'foundry';
}
export type WalkingDesign = StationWalkways['design'] | 'bare';
export function namedSite(design: WalkingDesign): design is PortSite {
  return Object.hasOwn(walkingPorts, design);
}
export type WalkablePad = string;
export interface BoardingPort {
  station: string;
  body: string;
  name: string;
  system: string;
  ports: readonly string[];
  surface?: boolean;
  entrance?: string;
  spotName?: string;
  clearance?: Position3;
}

export function walkingBerth(
  station: string,
  port: string,
  system?: StarSystemDefinition,
): { key: WalkingDesign; site: BoardingPort; pad: WalkablePad } | null {
  if (!system) {
    // Characters & Interiors starts can be resolved before a world is mounted.
    for (const key of Object.keys(walkingPorts) as PortSite[]) {
      const site = walkingPorts[key];
      if (site.station === station && site.ports.some((id) => id === port))
        return { key, site, pad: port };
    }
    return null;
  }
  const facility = system.stations?.find((s) => s.id === station);
  const spot = facility?.ports.find((p) => p.id === port);
  if (!facility || !spot) return null;
  // Non-orbiting stations use the system origin for protocol 34's relative actor positions.
  const body = facility.parentId ?? system.bodies.find((b) => b.kind === 'star')?.id;
  if (!body) return null;
  const { walkways } = facility;
  // Match a physical entrance, never infer a building or staff from the lease ID.
  const entrance = walkways?.entrances.find(
    (e) =>
      e.position.every((n, i) => n === spot.position[i]) &&
      Math.abs(e.orientation.reduce((dot, n, i) => dot + n * (spot.orientation[i] ?? 0), 0)) >
        1 - 1e-8,
  );
  return {
    key: entrance && walkways ? walkways.design : 'bare',
    pad: port,
    site: {
      station,
      system: system.id,
      body,
      name: facility.name,
      ports: facility.ports.map((p) => p.id),
      surface: !!facility.surfaceAnchor,
      spotName: spot.name,
      clearance: spot.clearance ?? standardBerths[spot.kind],
      ...(entrance ? { entrance: entrance.id } : {}),
    },
  };
}
