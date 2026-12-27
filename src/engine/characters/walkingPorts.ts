import type { StarSystemDefinition } from '@/engine/world/worldTypes';

// The same IDs bind the local save, station lease and the isolated flight starts.
export const walkingPorts = {
  orbital: {
    station: 'solara-orbital',
    name: 'Solara Orbital',
    system: 'solara',
    body: 'pelagos',
    ports: ['hangar-1', 'port-east', 'port-west'],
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
export function orbitalSite(site: PortSite): site is OrbitalSite {
  return site === 'orbital' || site === 'eclipse' || site === 'foundry';
}
export type WalkablePad = (typeof walkingPorts)[PortSite]['ports'][number] | 'freight-1';
export interface BoardingPort {
  station: string;
  body: string;
  name: string;
  system: string;
  ports: readonly string[];
  standard?: 'surface' | 'orbital';
}
export const padIds = [
  'hangar-1',
  'berth-1',
  'freight-1',
  'port-east',
  'port-west',
  'pad-1',
  'pad-2',
  'pad-3',
] as const;
export function walkingBerth(
  station: string,
  port: string,
  system?: StarSystemDefinition,
): { key: PortSite; site: BoardingPort; pad: WalkablePad } | null {
  const facility = system?.stations?.find((s) => s.id === station);
  if (system && !facility?.ports.some((p) => p.id === port)) return null;
  for (const key of Object.keys(walkingPorts) as PortSite[]) {
    const site = walkingPorts[key];
    if (site.station !== station) continue;
    const pad = site.ports.find((id) => id === port);
    if (pad) return { key, site, pad };
  }
  const pad = padIds.find((id) => id === port);
  if (!facility?.parentId || !system || !pad) return null;
  const surface = !!facility.surfaceAnchor;
  // Reuse a finish for standard reception modules. The actual catalogue
  // entry owns identity, available berths, surface gravity and services.
  return {
    key: surface ? 'helios' : 'orbital',
    pad,
    site: {
      station,
      system: system.id,
      body: facility.parentId,
      name: facility.name,
      ports: facility.ports.map((p) => p.id),
      standard: surface ? 'surface' : 'orbital',
    },
  };
}
