// The same IDs bind the local save, station lease and the isolated flight starts.
export const walkingPorts = {
  orbital: {
    station: 'solara-orbital',
    name: 'Solara Orbital',
    system: 'solara',
    body: 'pelagos',
    ports: ['hangar-1'],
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
export type WalkablePad = (typeof walkingPorts)[PortSite]['ports'][number];
export function walkingBerth(station: string, port: string) {
  for (const key of Object.keys(walkingPorts) as PortSite[]) {
    const site = walkingPorts[key];
    if (site.station !== station) continue;
    const pad = site.ports.find((id) => id === port);
    if (pad) return { key, site, pad };
  }
  return null;
}
