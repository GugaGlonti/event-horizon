import { portFits, type ShipModelId } from '@/engine/fleet/definitions';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt } from '@/engine/planetary/environment';
import { SOLARA_STATION } from '@/engine/stations/stations';
import type { DockingPortDefinition, StationDefinition } from '@/engine/stations/stationTypes';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3 } from '@/engine/world/worldTypes';
import type { RealmDefinition, RealmScenario } from './realmTypes';
import { scenarioPose } from './scenarioPose';
import { type Site, type SiteLight, sites } from './structureSites';

export const blankStation: StationDefinition = {
  id: 'landing-studio',
  name: 'Empty spot',
  type: 'orbital',
  parentId: 'pelagos',
  position: SOLARA_STATION.position,
  orientation: [0, 0, 0, 1],
  // The range has a lower collision limit, well below the inspection grid.
  boxes: [{ center: [0, -100, 0], size: [100, 1, 100], role: 'arm', access: true }],
  services: [],
  ports: [
    {
      id: 'spot-1',
      name: 'Spot 01',
      kind: 'external',
      position: [0, 0, 0],
      orientation: [0, 0, 0, 1],
      approach: [0, 60, 220],
    },
  ],
};

const solara = SYSTEMS.find((s) => s.id === 'solara');
if (!solara) throw Error('Missing Solara');
const studio: Site = {
  id: blankStation.id,
  category: 'Space Stations',
  name: blankStation.name,
  system: solara,
  station: blankStation,
  views: [],
  times: { Day: 30, Twilight: 30, Night: 30, Emergency: 30 },
};
// Smaller ports have no bookmarks. Sample a local day against the same
// moving sun as flight, choosing the closest available twilight and night.
function lightingTimes(system: Site['system'], station: StationDefinition) {
  const anchor = station.surfaceAnchor;
  const body = system.bodies.find((b) => b.id === station.parentId);
  if (!anchor || !body?.rotation.speed) return { Day: 0, Twilight: 0, Night: 0, Emergency: 0 };
  const normal = surfaceDirection(anchor.latitude, anchor.longitude);
  const world = new SystemRuntime(system);
  const period = Math.min(1000000, (2 * Math.PI) / Math.abs(body.rotation.speed));
  const samples = Array.from({ length: 48 }, (_, index) => {
    const time = Math.round((index * period) / 48);
    world.update(time);
    return { time, light: daylightAt(world, body, normal) };
  });
  const closest = (target: number) =>
    samples.reduce((a, b) => (Math.abs(a.light - target) < Math.abs(b.light - target) ? a : b))
      .time;
  const night = closest(-1);
  return { Day: closest(1), Twilight: closest(0), Night: night, Emergency: night };
}

// Include the smaller generated cities even when they have no district bookmarks.
const known = new Set(sites.map((s) => s.station.id));
export const landingSites: readonly Site[] = [
  studio,
  ...sites,
  ...SYSTEMS.flatMap((system) =>
    (system.stations ?? [])
      .filter((s) => !known.has(s.id))
      .map(
        (station): Site => ({
          id: station.id,
          system,
          station,
          name: station.name,
          category: station.surfaceAnchor ? 'Cities' : 'Space Stations',
          times: lightingTimes(system, station),
          views: [],
        }),
      ),
  ),
];

export type LandingMode = 'Inspect' | 'Boarding' | 'Approach';
export function placeSpot(
  original: DockingPortDefinition,
  position: Position3,
  yaw: number,
  approach: Position3,
): DockingPortDefinition {
  if (
    ![...position, ...approach, yaw].every(Number.isFinite) ||
    Math.hypot(...position) > 10000 ||
    Math.hypot(...approach) > 10000 ||
    Math.hypot(...position.map((n, i) => n - (approach[i] ?? 0))) < 1
  )
    throw Error('Use finite coordinates within 10 km and a distinct approach point.');
  const orientation = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0),
    (yaw * Math.PI) / 180,
  );
  return { ...original, position, orientation: orientation.toArray(), approach };
}

export function landingRun(
  lab: RealmDefinition,
  site: Site,
  port: DockingPortDefinition,
  model: ShipModelId,
  mode: LandingMode,
  light: SiteLight,
) {
  if (
    lab.metadata.id !== 'structure-lab' ||
    lab.metadata.multiplayer ||
    !lab.systems.includes(site.system) ||
    !site.station.ports.some((p) => p.id === port.id)
  )
    throw Error('Invalid inspection scope.');
  if (!portFits(model, port.kind, port.clearance))
    throw Error('Hull exceeds the available clearance.');
  // The selected guide is drawn by the lab so individual switches never reset the session.
  const station: StationDefinition = {
    ...site.station,
    ports: site.station.ports.map((p) => (p.id === port.id ? port : p)),
    guidance: site.station.guidance?.filter((g) => g.portId !== port.id) ?? [],
  };
  const replaced = site === studio ? SOLARA_STATION.id : station.id;
  const system = {
    ...site.system,
    stations: (site.system.stations ?? []).map((s) => (s.id === replaced ? station : s)),
  };
  const realm = { ...lab, systems: lab.systems.map((s) => (s === site.system ? system : s)) };
  const scenario: RealmScenario = {
    id: `landing-${mode.toLowerCase()}`,
    name: `${station.name} / ${port.name}`,
    systemId: system.id,
    location: { kind: 'berth', station: station.id, port: port.id },
    time: site.times[light],
    fleetModel: model,
    ...(mode === 'Approach' ? {} : { parked: true }),
    ...(mode === 'Inspect' ? {} : { structureFlight: true }),
    reserveLights: light === 'Emergency',
    ...(site.category === 'Space Stations'
      ? { orbitalShade: light === 'Day' ? 0 : light === 'Twilight' ? 0.65 : 0.96 }
      : {}),
  };
  // Reject unsafe drafts before creating a renderer, fleet or keyboard listeners.
  scenarioPose(new SystemRuntime(system, scenario.time), scenario.location);
  return { realm, scenario, station, port, mode };
}
export type LandingRun = ReturnType<typeof landingRun>;
