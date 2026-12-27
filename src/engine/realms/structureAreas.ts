import { walkingPorts } from '@/engine/characters/walkingPorts';
import { cityPlan, hasMarina, MARINA } from '@/engine/planetary/cityPlan';
import { gardenDeck } from '@/engine/planetary/northGardens';
import { skywayDeck, skywayZ } from '@/engine/planetary/skyway';
import { type UrbanPlan, urbanPlan } from '@/engine/planetary/urbanPlan';
import type { TransitLine } from '@/engine/planetary/urbanTransit';
import type { StationBox } from '@/engine/stations/stationTypes';
import type { Position3 } from '@/engine/world/worldTypes';
import { resolveRealm } from './realmWorlds';
import { cityViews, type Site, type Viewpoint, view } from './structureSites';

export type Construction = 'Authored' | 'Hybrid' | 'Procedural';
export type Scope = {
  id: string;
  parent: string | null;
  name: string;
  status: Construction;
  views: readonly Viewpoint[];
  // Flight boxes in the production station frame. Never alter the simulation's list.
  boxes: readonly StationBox[];
  district?: string;
  venue?: string;
  street?: { plan: UrbanPlan; pad: Position3 };
  line?: TransitLine;
};
export const visibilityModes = ['In Context', 'Isolated', 'Highlighted'] as const;
export type Visibility = (typeof visibilityModes)[number];

function stationAreas(site: Site, boxes: readonly StationBox[]): Scope[] {
  const find = (label: string) => {
    const mark = site.views.find((v) => v.name === label);
    if (!mark) throw Error(`Missing station view ${label}`);
    return mark;
  };
  const dock = boxes.filter((b) => b.role === 'hangar' || (b.role === 'arm' && b.center[2] > 0));
  const hangar = dock.filter((b) => Math.abs(b.center[0]) < 130);
  const upper = boxes.filter((b) => !dock.includes(b));
  const add = (
    id: string,
    parent: string | null,
    name: string,
    views: Viewpoint[],
    bounds: readonly StationBox[],
  ): Scope => ({ id, parent, name, views, boxes: bounds, status: 'Authored' });
  return [
    add('all', null, 'Entire Station', [find('Station Overview')], boxes),
    add(
      'dock',
      'all',
      'Docking & Hangars',
      [view('Docking overview', [115, 111, 738], [0, 17, 30]), find('Hangar 1 Approach')],
      dock,
    ),
    add(
      'hangar',
      'dock',
      'Survey Hangar 1',
      [
        view('Hangar exterior', [130, 85, 419], [0, 43, 83]),
        find('Hangar 1 Approach'),
        find('Survey Hangar 1'),
        find('Workshop'),
        find('Observation lounge'),
        find('Boarding gallery'),
        find('Passenger concourse'),
      ],
      hangar,
    ),
    add(
      'hall',
      'hangar',
      'Passenger terminal',
      [
        view('Terminal glazing', [0, 6, 6], [0, 7, -66], 57),
        find('Boarding gallery'),
        find('Passenger concourse'),
      ],
      hangar.filter((b) => b.center[2] < 30),
    ),
    add(
      'pier',
      'dock',
      'External berths',
      [
        view('Berth overview', [104, 189, 690], [0, 43, 5]),
        view('East berth', [397, 52, 153], [290, 29, 6]),
        view('West berth', [-397, 52, 153], [-290, 29, 6]),
      ],
      dock.filter((b) => !hangar.includes(b)),
    ),
    add(
      'ring',
      'all',
      'Habitation ring',
      [view('Ring overview', [302, 744, 496], [0, 212, -156], 48), find('Habitation ring')],
      upper.filter(
        (b) => b.role === 'hull' && Math.abs(b.center[0]) + Math.abs(b.center[2] + 100) > 250,
      ),
    ),
    add(
      'command',
      'all',
      'Command hub',
      [view('Command overview', [228, 332, 58], [0, 259, -173], 44)],
      upper.filter(
        (b) => b.role === 'hull' && Math.abs(b.center[0]) + Math.abs(b.center[2] + 100) <= 250,
      ),
    ),
    add(
      'solar',
      'all',
      'Solar arrays',
      [view('Array overview', [280, 979, -156], [0, 302, -267], 50)],
      upper.filter((b) => b.role === 'arm'),
    ),
  ];
}

function cityOverview(name: string, target: Position3, radius: number) {
  const [x, y, z] = target;
  return view(name, [x + radius * 0.42, y + radius * 1.86, z + radius * 1.65], target, 50);
}

function districtView(name: string, members: readonly StationBox[], center: Position3) {
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  for (const b of members) {
    const half = Math.hypot(b.size[0], b.size[2]) / 2;
    for (const i of [0, 1] as const) {
      const c = b.center[i === 0 ? 0 : 2];
      min[i] = Math.min(min[i] ?? Infinity, c - half);
      max[i] = Math.max(max[i] ?? -Infinity, c + half);
    }
  }
  const [x = 0, z = 0] = min,
    [right = 0, end = 0] = max;
  const target: Position3 = [(x + right) / 2 + center[0], 0, (z + end) / 2 + center[2]];
  const size = Math.max(
    150,
    (right - x) * 0.39,
    (end - z) * 0.55,
    ...members.map((b) => b.size[1] * 0.92),
  );
  return cityOverview(`${name} overview`, target, size);
}

export function areasFor(site: Site): Scope[] {
  const port = walkingPorts[site.id];
  const system = resolveRealm('structure-lab', true)?.systems.find((v) => v.id === port.system);
  const station = system?.stations?.find((v) => v.id === port.station);
  const pad = station?.ports[0];
  if (!station || !pad) throw Error('Missing inspection berth');
  const { boxes } = station;
  if (!station.surfaceAnchor) return stationAreas(site, boxes);
  const city = system?.bodies
    .find((b) => b.id === port.body)
    ?.settlements?.find((c) => `${c.id}-spaceport` === station.id);
  if (!city) throw Error('Missing settlement');
  const r = city.radius;
  const center: Position3 = [-pad.position[0], 0, -pad.position[2]];
  const overview = cityOverview('City Overview', center, r * 0.82);
  const urban = urbanPlan(city);
  const cityCameras = urban ? cityViews(urban, pad.position) : [];
  const areas: Scope[] = [
    {
      id: 'all',
      name: 'Entire City',
      parent: null,
      status: 'Hybrid',
      views: [overview, ...cityCameras],
      boxes,
    },
    {
      id: 'port',
      name: site.id === 'rime' ? 'Spaceport — The Listening Post' : `Spaceport — ${port.name}`,
      parent: 'all',
      status: 'Authored',
      views: site.views,
      boxes: boxes.filter((b) => !b.buildingId && !b.urbanId),
    },
  ];
  if (urban) {
    const local = ([x, y, z]: Position3): Position3 => [
      x - pad.position[0],
      y - pad.position[1],
      z - pad.position[2],
    ];
    const districtBoxes = boxes.filter((b) => b.urbanId && !b.urbanId.includes('/transit/'));
    const outlying = (b: StationBox) =>
      /^(reef-|mariculture-|ice-lab-|ice-bridge-)/.test(b.urbanId ?? '');
    const remote = districtBoxes.filter(outlying);
    const garden = (b: StationBox) => b.urbanId?.startsWith('gardens/');
    const street = districtBoxes.filter((b) => !outlying(b) && !garden(b));
    const entries = urban.venues.map((venue): Viewpoint => {
      const [x, , z] = local(venue.entry);
      return {
        name: `${venue.name} entrance`,
        street: true,
        anchor: { x, z, yaw: venue.yaw, orbit: venue.yaw, pitch: 0.16 },
        level: 0,
      };
    });
    const detail = { plan: urban, pad: pad.position };
    const [sx, sy, sz] = local(urban.street);
    const overview = cityOverview(`${urban.name} overview`, [sx, sy + 2, sz - 6], 23);
    areas.push({
      id: 'high-street',
      name: urban.name,
      parent: 'all',
      status: 'Hybrid',
      views: [overview, ...cityCameras.filter((v) => 'anchor' in v), ...entries],
      boxes: street,
      street: detail,
    });
    for (const [i, v] of urban.venues.entries()) {
      const [x, y, z] = local(v.center);
      // Frame the shop from the roadway, clear of the opposite frontage.
      const distance = Math.min(17, v.size[2] / 2 + Math.max(v.size[0] * 0.63, v.size[1]));

      const entry = entries[i];
      if (!entry) continue;
      areas.push({
        id: `venue-${v.id}`,
        venue: v.id,
        parent: 'high-street',
        name: v.name,
        status: 'Authored',
        street: detail,
        views: [
          view(
            `${v.name} frontage`,
            [x + Math.sin(v.yaw) * distance, y + distance * 0.12, z + Math.cos(v.yaw) * distance],
            [x + (Math.sin(v.yaw) * v.size[2]) / 2, y, z + (Math.cos(v.yaw) * v.size[2]) / 2],
            64,
          ),
          entry,
        ],
        boxes: street.filter((b) => b.urbanId === v.id || b.urbanId?.startsWith(`${v.id}/`)),
      });
    }
    const [gx, gy, gz] = local(gardenDeck(urban).center);
    areas.push({
      id: 'gardens',
      name: 'North Gardens',
      parent: 'all',
      status: 'Hybrid',
      street: detail,
      views: [
        cityOverview('Garden overview', [gx, gy, gz], 16),
        {
          name: 'Compass pool',
          street: true,
          level: 0,
          anchor: { x: gx, z: gz, yaw: -Math.PI / 2, orbit: -Math.PI / 2, pitch: 0.05 },
        },
      ],
      boxes: districtBoxes.filter(garden),
    });
    const line = urban.line;
    const boarding = (north: boolean): Viewpoint => {
      const [x, , z] = local([line.x + 5.25, line.y, north ? line.b : line.a]);
      return {
        name: north ? 'Ride to spaceport' : 'Ride to North Gardens',
        level: 0,
        street: true,
        departure: { period: line.period, offset: north ? line.period / 2 : 0 },
        anchor: { x, z, yaw: Math.PI / 2, orbit: Math.PI / 2, pitch: 0.073 },
      };
    };
    const stop = (name: string, z: number) =>
      view(name, local([line.x - 18, line.y + 8, z + 20]), local([line.x + 2, line.y + 1, z]));
    areas.push({
      id: 'transit',
      name: line.name,
      parent: 'all',
      status: 'Hybrid',
      line,
      views: [
        cityOverview(
          `${line.name} overview`,
          local([line.x, line.y, (line.a + line.b) / 2]),
          (line.a - line.b) * 0.48,
        ),
        stop('South platform', line.a),
        stop('North platform', line.b),
        ...(line.site === 'helios'
          ? [
              view(
                'Express viaduct',
                local([-173, skywayDeck + 26, urban.pad + skywayZ(-173) + 63]),
                local([-112, skywayDeck, urban.pad + skywayZ(-112)]),
              ),
            ]
          : []),
        boarding(false),
        boarding(true),
      ],
      boxes: boxes.filter((b) => b.urbanId?.includes('/transit/')),
    });
    if (remote.length) {
      const reef = urban.profile === 'haven';
      const name = reef ? 'Coral gardens & aquaculture' : 'Research terraces';
      const id = reef ? 'reef' : 'research';
      const focus = remote.find((b) => b.urbanId === (reef ? 'reef-2' : 'ice-lab-5'));
      areas.push({
        id,
        parent: 'all',
        name,
        status: 'Procedural',
        views: [
          districtView(name, remote, center),
          ...(focus
            ? [
                cityOverview(
                  reef ? 'Coral conservatory' : 'Research dome',
                  local(focus.center),
                  focus.size[0] * 0.85,
                ),
              ]
            : []),
        ],
        boxes: remote,
      });
    } else if (hasMarina(city)) {
      const bearing = (MARINA.start + MARINA.end) / 2;
      const edge = city.radius * MARINA.outer - 48;
      const target = local([Math.cos(bearing) * edge, 2, Math.sin(bearing) * edge]);
      const jetty = MARINA.start + 0.08 + 2 * 0.18;
      areas.push({
        id: 'marina',
        parent: 'all',
        name: 'Marina promenade',
        status: 'Procedural',
        views: [
          cityOverview('Marina overview', target, edge * 0.65),
          cityOverview(
            'Sailing berths',
            local([Math.cos(jetty) * edge, 5, Math.sin(jetty) * edge]),
            64,
          ),
        ],
        boxes: [],
      });
    }
  }
  // The generator already records the lot key on each collider. Join these
  // to block identities without regenerating the building meshes or layout.
  const plan = cityPlan(city);
  const districtOf = new Map(plan.blocks.map((b) => [b.id, b.districtId]));
  districtOf.set('civic-landmark', 'civic');
  districtOf.set('spaceport-west', 'spaceport');
  districtOf.set('spaceport-east', 'spaceport');
  for (const d of plan.districts) {
    const members = boxes.filter(
      (b) => b.buildingId && districtOf.get(b.buildingId.split('/')[1] ?? '') === d.id,
    );
    if (!members.length) continue;
    const name =
      d.id === 'spaceport'
        ? 'Port lots & commerce'
        : d.id === 'habitat'
          ? 'Residential'
          : d.id === 'civic' && city.style === 'towers'
            ? 'Civic & commerce'
            : d.id === 'industry'
              ? 'Industry & power'
              : d.name;
    areas.push({
      id: `lots-${d.id}`,
      parent: 'all',
      name,
      status: d.id === 'civic' && hasMarina(city) ? 'Hybrid' : 'Procedural',
      views: [districtView(name, members, center)],
      boxes: members,
      district: d.id,
    });
  }
  if (plan.roads.length)
    areas.push({
      id: 'roads',
      name: 'Street network',
      parent: 'all',
      status: 'Procedural',
      views: [cityOverview('Roads & crossings', center, r)],
      boxes: [],
    });
  return areas;
}

export function selectedAreas(areas: readonly Scope[], id: string) {
  const members = new Set([id]);
  for (const a of areas) if (a.parent && members.has(a.parent)) members.add(a.id);
  return members;
}

// Builder sections are ordered by parent, so every selected subtree is contiguous.
export function sectionRange(
  sections: readonly { id: string; start: number }[],
  total: number,
  members: ReadonlySet<string>,
) {
  let start = -1,
    end = 0;
  for (const [i, s] of sections.entries()) {
    if (!members.has(s.id)) continue;
    if (start < 0) start = s.start;
    else if (s.start !== end) throw Error('Non-contiguous inspection range');
    end = sections[i + 1]?.start ?? total;
  }
  return start < 0 || start === end ? null : { start, count: end - start };
}
