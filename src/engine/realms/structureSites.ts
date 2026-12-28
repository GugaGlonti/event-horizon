import { berthAccess } from '@/engine/characters/berthAccess';
import { type DeckAnchor, ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { type PortSite, walkingPorts } from '@/engine/characters/walkingPorts';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { eclipseDeck, eclipseRoom, eclipseShield } from '@/engine/stations/eclipse';
import { orbitalGates } from '@/engine/stations/orbitalTraffic';
import { stationExtent } from '@/engine/stations/stationGeometry';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { mantaViews } from './mantaViews';
import type { RealmScenario } from './realmTypes';
import { rimeSurveyStarts } from './rimeSurvey';
import { stationVisits } from './stationVisits';

export const siteLights = ['Day', 'Twilight', 'Night', 'Emergency'] as const;
export type SiteLight = (typeof siteLights)[number];
export type Viewpoint = {
  name: string;
  eventTime?: number;
  followGate?: { index: number; until: number };
} & (
  | { eye: Position3; target: Position3; fov: number }
  | {
      anchor: DeckAnchor;
      startId?: string;
      level: number;
      street?: true;
      departure?: { period: number; offset: number };
    }
);
interface SiteBookmarks {
  category: 'Cities' | 'Space Stations';
  times: Record<SiteLight, number>;
  views: readonly Viewpoint[];
}
export interface Site extends SiteBookmarks {
  id: string;
  name: string;
  system: StarSystemDefinition;
  station: StationDefinition;
}
// Local metres in the first berth frame, like the walking deck and the ship.
export function view(name: string, eye: Position3, target: Position3, fov = 46): Viewpoint {
  return { name, eye, target, fov };
}
// Start the disposable simulation at the next Foundry service.
function foundryOperation(
  name: string,
  eye: Position3,
  target: Position3,
  fov: number,
  lead: number,
) {
  const gate = orbitalGates(walkingPorts.foundry.station)[0];
  if (!gate) throw Error('Missing civilian gate');
  const contact = gate.offset + gate.period;
  return { ...view(name, eye, target, fov), eventTime: contact - lead };
}

function walk(name: string, x: number, z: number, yaw = 0, level = 0): Viewpoint {
  return { name, anchor: { x, z, yaw, orbit: yaw, pitch: 0.13 }, level };
}
function listeningPost(name: string, id: string, level = 0): Viewpoint {
  const start = rimeSurveyStarts.find((v) => v.id === `rime-survey-${id}`);
  if (!start?.walkingStart) throw Error(`Missing Rime anchor ${id}`);
  return { name, anchor: start.walkingStart, startId: start.id, level };
}
function interior(name: string, site: keyof typeof stationVisits): Viewpoint {
  const { id, walkingStart } = stationVisits[site];
  return { name, anchor: walkingStart, startId: id, level: 0 };
}
const gallery = walk('Boarding gallery', 19.8, -23);
// The same supported exit anchor and orbit as a fresh Peregrine disembarkation.
const pad: Viewpoint = {
  name: 'Pad 01',
  anchor: new ShipBoarding('preview').transfer.anchor,
  level: 0,
};
const lounge = walk('Pad access', 17.5, -5.7, Math.PI);
const apron = walk('Public apron', 18, 24, Math.PI);
// Convert station-frame cameras to the same berth frame as the walkable deck.
const eclipseView = (x: number, y: number, z: number): Position3 => [
  x - eclipseDeck.x,
  y - eclipseDeck.y,
  z - eclipseDeck.z,
];
const podView = (x: number, y: number, z: number) =>
  eclipseView(eclipseDeck.mastX + x, eclipseRoom[1] + y, eclipseDeck.mastZ + z);
const authoredBookmarks: (SiteBookmarks & { id: PortSite })[] = [
  {
    id: 'helios',
    category: 'Cities',
    times: { Day: 2000, Twilight: 63000, Night: 22000, Emergency: 22000 },
    views: [
      view('Port Helios skyline', [360, 210, 390], [100, 6, -115]),
      view('Pad 01 Approach', [45, 42, 234], [65, 14, -82], 40),
      pad,
      lounge,
      gallery,
      walk('Arrivals', 19.8, -93, -Math.PI / 2),
      walk('Helios Clinic', -4, -103.7),
      walk('Emergency power', 225, -103.7),
      walk('Main concourse', 98, -103, Math.PI),
      view('Control tower', [-128, 43, 39], [-77, 29, -49]),
      view('Maintenance yard', [335, 39, 85], [313, 18, -65]),
      apron,
    ],
  },
  {
    id: 'haven',
    category: 'Cities',
    times: { Day: 72000, Twilight: 61000, Night: 20000, Emergency: 20000 },
    views: [
      view('Haven skyline', [-180, 170, 325], [50, 5, -100]),
      view('Pad 01 Approach', [38, 38, 195], [48, 12, -82], 40),
      pad,
      lounge,
      gallery,
      walk('Arrivals', 19.8, -93, -Math.PI / 2),
      walk('Clinic reception', -65, -103.7),
      walk('Supply counter', 165, -103.7),
      walk('Winter garden', 43, -102, -0.82),
      view('Clinic pavilion', [-100, 27, 19], [-65, 9, -65]),
      view('Supply depot', [195, 26, 12], [165, 8, -73]),
      apron,
    ],
  },
  {
    id: 'rime',
    category: 'Cities',
    times: { Day: 6900, Twilight: 51800, Night: 58200, Emergency: 58200 },
    views: [
      view('Listening Post', [-139, 128, 274], [47, 5, -43]),
      view('Pad 01 Approach', [50, 32, 217], [50, 14, -55], 36),
      pad,
      gallery,
      listeningPost('Arrivals', 'hall'),
      listeningPost('Night Shift Café', 'cafe'),
      walk('Relay stairs', 3, -81, Math.PI / 2),
      walk('Relay Skybridge', -48, -66, Math.PI, 1),
      listeningPost('Night Relay', 'relay', 1),
      listeningPost('Watch log', 'log', 1),
      view('Communications tower', [-131, 51, 13], [-62, 30, -43], 49),
      view('Freight depot', [192, 14, -4], [165, 3, -76], 46),
      walk('Survey relay', 121, -82.25),
      walk('Field workshop', 121, -75, 0),
      view('Pad 02 Approach', [100, 24, 128], [100, 4, -35], 39),
      apron,
    ],
  },
  {
    id: 'orbital',
    category: 'Space Stations',
    times: { Day: 6, Twilight: 3000, Night: 7000, Emergency: 7000 },
    views: mantaViews,
  },
  {
    id: 'eclipse',
    category: 'Space Stations',
    times: { Day: 30, Twilight: 3000, Night: 7000, Emergency: 7000 },
    views: [
      view('Eclipse approach', eclipseView(-827, 126, 576), eclipseView(280, -38, 0), 25.5),
      interior('Orrery', 'eclipse'),
      view(
        'Observation window',
        eclipseView(eclipseRoom[0] + 12.9, eclipseRoom[1] + 1.68, eclipseRoom[2] - 1.4),
        eclipseView(eclipseShield.x, eclipseShield.y, eclipseShield.z),
        47,
      ),
      view('Occulting disc', eclipseView(191, 5, 23), eclipseView(770, -30, -8), 45),
      view('Instrument spine', eclipseView(232, 126, 414), eclipseView(300, -30, -8), 52),
      { ...pad, name: 'Survey berth' },
      walk('Berth walkway', 3, 12, Math.PI),
      walk('Pad access', 0, 38, Math.PI),
      walk('Arrivals gallery', 0, 53, Math.PI),
      view('Rim detail', eclipseView(581, -30, 196), eclipseView(770, -30, 196), 43),
      view('Spine detail', eclipseView(554, 31, 71), eclipseView(588, -30, -8), 46),
      view('Observation pod', eclipseView(-294, -5, 138), eclipseView(-149, -24, -4), 32),
      view('Survey pads', podView(48, 88, 54), podView(0, 0, -49), 46),
      view('Arrival gates', podView(-56, 65, -143), podView(0, 0, -49), 54),
      view('W deck', podView(0, 176, -17.9), podView(0, 0, -18), 56),
      view('Parallel tubes', eclipseView(38, 112, 148), eclipseView(-88, -37, 13), 38),
      view('Transfer bridge', eclipseView(-89, -32.6, 1), eclipseView(-89, -32, 44), 60),
      view('Orrery table', eclipseView(-85, -32.36, 43.45), eclipseView(-72, -31.25, 44.4), 47),
      view('Aft window', eclipseView(-118.5, -32.34, 44), eclipseView(-130, -30, 44), 59),
      view('Aft exterior', eclipseView(-191, -10, 87), eclipseView(-120, -30, 42), 31),
      view(
        'Pod axis',
        eclipseView(eclipseRoom[0] - 76, eclipseShield.y, eclipseRoom[2]),
        eclipseView(eclipseRoom[0], eclipseShield.y, eclipseRoom[2]),
        32,
      ),
      view(
        'Orrery side windows',
        eclipseView(-102.4, -32.45, 44),
        eclipseView(-104, -31.92, 52),
        50,
      ),
      view(
        'Structural pod windows',
        eclipseView(-103, -32.45, -1),
        eclipseView(-104, -31.92, 6),
        51,
      ),
      view('Orrery glazing', eclipseView(-107, -31.37, 63), eclipseView(-104, -31.91, 52), 35),
      view('Structural glazing', eclipseView(-72, -31.71, -34), eclipseView(-74, -31.9, -22), 34),
      walk('Structural pod', -15, 10.1 - eclipseDeck.berth, Math.PI, 0),
      walk('Orrery gallery', -15, eclipseDeck.roomZ - eclipseDeck.berth - 3.25, 0, 0),
      view('Crew lounge', podView(-9, 3.54, 6.1), podView(-17, 1, 0), 56),
      view('Galley and mess', podView(-18.78, 3.35, 3.54), podView(-26, 1, -2), 55),
      view('Flight consoles', podView(16.8, 4.2, 8.35), podView(17.5, 1.1, -2.36), 61),
      view('Optics bench', podView(30, 2.38, 1.1), podView(36, 1.36, -0.65), 58),
      view('Plate archive', podView(-9.5, 2.5, 53.35), podView(-20, 1, 48.5), 53),
      view('Listening dome', podView(-80, 2.26, 9), podView(-92, 2.85, -1), 66),
      view('Signal plotter', podView(-78, 10.4, 5), podView(-92, 0, -0.5), 69),
      view('Receiver desk', podView(-89.5, 2.85, -10), podView(-91, 1.39, -18), 52),
      view('Dome glazing', podView(-123, 1.59, 1.5), podView(-96, 1.69, 0), 49),
      view('Dome passage', podView(-33, 1.4, 0), podView(-82, 2.2, 0), 59),
      walk('Dome walk', -81, -eclipseDeck.berth + 2.5, Math.PI / 2, 0),
      view('Window seat', podView(-96, 2.55, 13.4), podView(-103, 1.12, 17.53), 55),
    ],
  },
  {
    id: 'foundry',
    category: 'Space Stations',
    times: { Day: 340, Twilight: 3000, Night: 7000, Emergency: 7000 },
    views: [
      view('Foundry approach', [-427, 47, 699], [6, 36, 16], 38),
      interior('Shift canteen', 'foundry'),
      view('Crane gallery', [19.87, 0.16, -56], [25.3, 1.74, -70], 53),
      view('Ore crane', [-308, 49, 483], [95, 22, 107], 21.5),
      walk('Upper catwalk', 20.8, -88.5, -Math.PI / 2, 1),
      { ...pad, name: 'Freight berth' },
      walk('Berth walkway', 12.9, 3.8, -0.15),
      lounge,
      gallery,
      foundryOperation('Canteen · loading', [23.6, 0.6, -64.4], [63, 18, -20], 64, -4),
      foundryOperation('Gantry · loading', [22, 38, 150], [86, 30, 26], 63, -4),
    ],
  },
];

const authoredSites: Site[] = authoredBookmarks.map((site) => {
  const port = walkingPorts[site.id];
  const system = SYSTEMS.find((entry) => entry.id === port.system);
  const station = system?.stations?.find((entry) => entry.id === port.station);
  if (!system || !station) throw Error(`Missing inspection site ${site.id}`);
  return { ...site, name: port.name, system, station };
});

function orbitalBookmarks(station: StationDefinition): Viewpoint[] {
  const berth = station.ports[0];
  if (!berth) throw Error(`Missing inspection berth at ${station.name}`);
  const radius = Math.max(50, stationExtent(station));
  const [x, y, z] = berth.position;
  const marks: Viewpoint[] = [
    view('Station overview', [radius * 1.65 - x, radius - y, radius * 2.2 - z], [-x, -y, -z]),
    view('Berth approach', [55, 55, 190], [0, -2, -15]),
    { ...pad, name: berth.name },
  ];
  if (station.walkways?.design === 'exchange') {
    const { hub, junction } = berthAccess(station.id, berth.id, null);
    marks.push(walk('Station exchange', hub, junction - 8));
  }
  return marks;
}

const authoredStations = new Set(authoredSites.map(({ station }) => station.id));
export const sites: Site[] = [
  ...authoredSites,
  ...SYSTEMS.flatMap((system) =>
    (system.stations ?? [])
      .filter((station) => station.type !== 'surface' && !authoredStations.has(station.id))
      .map(
        (station): Site => ({
          id: station.id,
          name: station.name,
          system,
          station,
          category: 'Space Stations',
          times: { Day: 30, Twilight: 30, Night: 30, Emergency: 30 },
          views: orbitalBookmarks(station),
        }),
      ),
  ),
];

export function siteScenario(
  site: Site,
  start: Viewpoint | 'Flight',
  light: SiteLight,
): RealmScenario {
  const bookmark = start === 'Flight' ? null : start;
  const { station } = site;
  const berth = station.ports[0];
  if (!berth) throw Error(`Missing inspection berth at ${site.name}`);
  const departure = bookmark && 'anchor' in bookmark && bookmark.departure;
  const time = bookmark?.eventTime ?? site.times[light];
  return {
    id: bookmark
      ? ('anchor' in bookmark && bookmark.startId) ||
        `structure-${site.id}-${Math.max(0, site.views.indexOf(bookmark))}`
      : `structure-${site.id}-flight`,
    name: bookmark?.name ?? `${site.name} departure`,
    ...(!bookmark ? { structureFlight: true as const } : {}),
    systemId: site.system.id,
    location: { kind: 'berth', station: station.id, port: berth.id },
    parked: true,
    fleetModel: 'peregrine',
    time: departure
      ? Math.round((time - departure.offset) / departure.period) * departure.period +
        departure.offset
      : time,
    ...(bookmark && 'anchor' in bookmark && bookmark.street ? { streetStart: true as const } : {}),
    reserveLights: light === 'Emergency',
    // Orbital stations have fixed offsets from their parents. Inspect reduced
    // starlight without moving either body or changing the direction of the star.
    ...(site.category === 'Space Stations'
      ? { orbitalShade: light === 'Day' ? 0 : light === 'Twilight' ? 0.65 : 0.96 }
      : {}),
    ...(bookmark && 'anchor' in bookmark ? { walkingStart: bookmark.anchor } : {}),
  };
}

export function cityViews(plan: UrbanPlan, pad: Position3): Viewpoint[] {
  const {
    name,
    street: [x, , z],
    yaw,
    profile,
  } = plan;
  const street: Viewpoint = {
    name,
    level: 0,
    street: true,
    anchor: {
      x: x - pad[0],
      z: z - pad[2],
      yaw,
      orbit: yaw,
      pitch: profile === 'haven' ? 0.037 : -0.066,
    },
  };
  const views = {
    helios: view('Grand Capital', [119, 89, 331], [101, 64, -50], 41),
    haven: view('Ocean Garden', [-174, 125, 345], [16, 5, 8], 43),
    rime: view('City of Lights', [173, 82, 262], [37, 24, -63], 40),
  };
  return [views[profile], street];
}
