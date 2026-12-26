import type { StationDefinition } from '@/engine/stations/stationTypes';
import type { BodyKind, StarSystemDefinition } from '@/engine/world/worldTypes';
export interface NavigationContact {
  id: string;
  name: string;
  kind: BodyKind | 'station' | 'landing-zone' | 'surface-poi' | 'capital' | 'city' | 'outpost';
  radius: number;
  parentId?: string;
  surface?: boolean;
  landable?: boolean;
  stationType?: StationDefinition['type'];
}
export function navigationContacts(system: StarSystemDefinition): NavigationContact[] {
  return [
    ...system.bodies.map((body) => ({
      id: body.id,
      name: body.name,
      kind: body.kind,
      radius: body.radius,
      landable: !!body.landable,
      ...(body.parentId ? { parentId: body.parentId } : {}),
    })),
    ...(system.stations ?? []).map((station) => ({
      id: station.id,
      name: station.name,
      kind: 'station' as const,
      stationType: station.type,
      surface: Boolean(station.surfaceAnchor),
      radius: 0,
      ...(station.parentId ? { parentId: station.parentId } : {}),
    })),
    ...system.bodies.flatMap((body) => [
      ...(body.settlements ?? []).map((city) => ({
        id: city.id,
        name: city.name,
        kind:
          city.kind === 'capital'
            ? ('capital' as const)
            : city.kind === 'regional'
              ? ('city' as const)
              : ('outpost' as const),
        radius: 0,
        surface: true,
        parentId: body.id,
      })),
      ...(body.landingZones ?? []).map((zone) => ({
        id: zone.id,
        name: zone.name,
        kind: 'landing-zone' as const,
        landable: !!body.landable,
        radius: 0,
        surface: true,
        parentId: body.id,
      })),
      ...(body.pointsOfInterest ?? []).map((poi) => ({
        id: poi.id,
        name: poi.name,
        kind: 'surface-poi' as const,
        radius: 0,
        surface: true,
        parentId: body.id,
      })),
    ]),
  ];
}

/** Only catalogue contacts with a planetary approach can extend a jump into local flight. */
export function arrivalTarget(system: StarSystemDefinition, id: string) {
  const contact = navigationContacts(system).find((candidate) => candidate.id === id);
  if (!contact) return null;
  const bodyId = contact.surface || contact.kind === 'station' ? contact.parentId : id;
  const body = system.bodies.find(
    (candidate) => candidate.id === bodyId && candidate.kind !== 'star',
  );
  return body ? { body, contact } : null;
}
