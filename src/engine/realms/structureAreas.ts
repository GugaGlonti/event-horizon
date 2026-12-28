import { orbitalSite } from '@/engine/characters/walkingPorts';
import { type CityLayout, generateCityLayout } from '@/engine/planetary/cityLayout';
import { hasMarina, MARINA, type Street } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { surveyHeight } from '@/engine/planetary/landSurvey';
import { gardenDeck } from '@/engine/planetary/northGardens';
import { skywayDeck, skywayZ } from '@/engine/planetary/skyway';
import { type UrbanPlan, urbanPlan } from '@/engine/planetary/urbanPlan';
import type { TransitLine } from '@/engine/planetary/urbanTransit';
import type { StationBox } from '@/engine/stations/stationTypes';
import type { Position3 } from '@/engine/world/worldTypes';
import { lowerHangarViews } from './mantaViews';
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
  const [approach, entrance, room] = site.views;
  if (!approach || !entrance || !room) throw Error('Missing station approach or interior');
  const areas: Scope[] = [];
  const add = (id: string, parent: string | null, name: string, views: readonly Viewpoint[]) => {
    areas.push({ id, parent, name, views, boxes: [], status: 'Authored' });
  };
  const survey = site.id === 'eclipse';
  const landing = survey ? 'Survey berth' : 'Freight berth';
  add('all', null, 'Entire Station', site.views);
  add('dock', 'all', 'Docking & berths', [view('Docking overview', [92, 70, 246], [0, 9, -14])]);
  add('hangar', 'dock', landing, [
    view('Berth exterior', [36, 32, 115], [0, 2, -23]),
    find(landing),
    find('Berth walkway'),
    find('Pad access'),
    find(survey ? 'Arrivals gallery' : 'Boarding gallery'),
  ]);
  if (survey) {
    add('berths', 'dock', 'External berths', [
      find('Survey pads'),
      find('Arrival gates'),
      find('W deck'),
      view('Berth overview', [25, 109, 265], [0, -4, -27], 48),
    ]);
    add('observatory', 'all', 'Observation chamber', [
      find('Parallel tubes'),
      find('Transfer bridge'),
      find('Orrery table'),
      find('Aft window'),
      find('Aft exterior'),
      find('Pod axis'),
      find('Orrery side windows'),
      find('Structural pod windows'),
      find('Orrery glazing'),
      find('Structural glazing'),
      find('Structural pod'),
      find('Orrery gallery'),
      find('Crew lounge'),
      find('Galley and mess'),
      find('Flight consoles'),
      find('Optics bench'),
      find('Plate archive'),
      find('Listening dome'),
      find('Signal plotter'),
      find('Receiver desk'),
      find('Dome glazing'),
      find('Dome passage'),
      find('Dome walk'),
      find('Window seat'),
      room,
      entrance,
    ]);
    add('shield', 'all', 'Occulting disc', [find('Occulting disc'), find('Rim detail'), approach]);
    add('spine', 'all', 'Instrument spine', [
      find('Instrument spine'),
      find('Spine detail'),
      find('Observation pod'),
    ]);
  } else {
    add('exterior', 'all', 'Asteroid refinery', [approach, find('Ore crane')]);
    add('hall', 'all', 'Canteen & crane gallery', [room, entrance, find('Upper catwalk')]);
    add('traffic', 'all', 'Station operations', [
      ...site.views.filter((v) => v.eventTime !== undefined),
      approach,
      room,
    ]);
  }
  // Use the construction section on the real flight shape. Never infer which
  // level or wing owns a box from its height or an axis-aligned footprint.
  for (const area of areas) {
    const ids = selectedAreas(areas, area.id);
    area.boxes = area.id === 'all' ? boxes : boxes.filter((b) => ids.has(b.section ?? 'hangar'));
  }
  return areas;
}

function cityOverview(name: string, target: Position3, radius: number) {
  const [x, y, z] = target;
  return view(name, [x + radius * 0.42, y + radius * 1.86, z + radius * 1.65], target, 50);
}

function districtView(
  name: string,
  members: readonly StationBox[],
  center: Position3,
  detail = false,
) {
  const min = [Infinity, Infinity],
    max = [-Infinity, -Infinity];
  let low = Infinity,
    high = -Infinity;
  for (const b of members) {
    low = Math.min(low, b.center[1] - b.size[1] * 0.5);
    high = Math.max(high, b.center[1] + b.size[1] * 0.5);
    const half = Math.hypot(b.size[0], b.size[2]) / 2;
    for (const i of [0, 1] as const) {
      const c = b.center[i === 0 ? 0 : 2];
      min[i] = Math.min(min[i] ?? Infinity, c - half);
      max[i] = Math.max(max[i] ?? -Infinity, c + half);
    }
  }
  const [x = 0, z = 0] = min,
    [right = 0, end = 0] = max;
  const target: Position3 = [
    (x + right) / 2 + center[0],
    (low + high) / 2 + center[1],
    (z + end) / 2 + center[2],
  ];
  const size = Math.max(
    detail ? 38 : 150,
    (right - x) * 0.39,
    (end - z) * 0.55,
    (high - low) * 0.92,
  );
  return cityOverview(detail ? 'Lot detail' : `${name} overview`, target, size);
}

// Look uphill along an exposed incline. Deep cuttings can remain obscured
// until the local terrain tiles arrive after an orbital inspection.
function slopeView(city: SettlementDefinition, layout: CityLayout, pad: Position3) {
  let road: Street | undefined;
  let rise = 0;
  for (const candidate of layout.roads) {
    const [x, y, z] = candidate.center;
    const climb = Math.abs(candidate.grade ?? 0) * candidate.size[0];
    if (climb > rise && y >= surveyHeight(city, x, z)) {
      road = candidate;
      rise = climb;
    }
  }
  if (!road) return;
  const [, s, , c] = road.orientation;
  const d = Math.sign(road.grade ?? 0);
  const u = d * (1 - 2 * s * s),
    v = -2 * d * s * c;
  const length = Math.max(75, road.size[0]);
  const [x, y, z] = road.center;
  const target: Position3 = [x - pad[0], y + road.size[1] / 2 - pad[1], z - pad[2]];
  return view(
    'Slope',
    [
      target[0] - (u * 0.61 + v * 0.34) * length,
      target[1] + length * 0.44,
      target[2] - (v * 0.61 - u * 0.34) * length,
    ],
    target,
    54,
  );
}

export function areasFor(site: Site): Scope[] {
  const { station, system } = site;
  const { boxes } = station;
  if (site.id === 'orbital') {
    return [
      {
        id: 'all',
        parent: null,
        name: 'Twelve-pad Manta',
        status: 'Authored',
        views: site.views,
        boxes,
      },
      {
        id: 'ring',
        parent: 'all',
        name: 'Manta wings',
        status: 'Authored',
        views: site.views.slice(0, 3),
        boxes: boxes.filter((b) => b.section === 'ring'),
      },
      {
        id: 'hangar',
        parent: 'all',
        name: 'Manta Pad 01',
        status: 'Authored',
        views: [...site.views.slice(3, 11), ...site.views.slice(17, 19), ...lowerHangarViews],
        boxes: boxes.filter((b) => b.section === 'hangar'),
      },
      {
        id: 'traffic',
        parent: 'all',
        name: 'Station operations',
        status: 'Authored',
        views: site.views.filter((v) => v.eventTime !== undefined),
        boxes: [],
      },
      {
        id: 'promenade',
        parent: 'all',
        name: 'Observation galleries',
        status: 'Authored',
        views: [
          view('West gallery', [-82, 42, 123], [-118, 41, 140], 58),
          ...site.views
            .slice(9)
            .filter((v) => v.eventTime === undefined && !lowerHangarViews.includes(v)),
        ],
        boxes: boxes.filter((b) => b.section === 'promenade'),
      },
    ];
  }
  const pad = station.ports[0];
  if (!pad) throw Error('Missing inspection berth');
  if (!station.surfaceAnchor) {
    if (orbitalSite(site.id)) return stationAreas(site, boxes);
    return [
      {
        id: 'all',
        name: 'Entire Station',
        parent: null,
        status: 'Authored',
        views: site.views,
        boxes,
      },
      {
        id: 'exterior',
        name: 'Exterior',
        parent: 'all',
        status: 'Authored',
        views: site.views.filter((mark) => 'eye' in mark),
        boxes: boxes.filter((box) => !box.access),
      },
      {
        id: 'berths',
        name: 'Berths & transfer galleries',
        parent: 'all',
        status: 'Authored',
        views: site.views.slice(1),
        boxes: boxes.filter((box) => box.access),
      },
    ];
  }
  const city = system.bodies
    .find((b) => b.id === station.parentId)
    ?.settlements?.find((c) => `${c.id}-spaceport` === station.id);
  if (!city) throw Error('Missing settlement');
  const r = city.radius;
  const center: Position3 = [-pad.position[0], 0, -pad.position[2]];
  const origin: Position3 = [center[0], -pad.position[1], center[2]];
  const plan = generateCityLayout(city);
  const slope = slopeView(city, plan, pad.position);
  const bank = view('Bank', [-552, 275, 146], [-95, 0, -290], 52);
  const survey = view('Orbital survey', [0, 38000, 3800], center, 9);
  // Match the survey's framing beyond the last detailed city representation.
  const footprint = view('Orbital footprint', [0, 116000, 11600], center, 3);
  const terrain = [bank, ...(slope ? [slope] : [])];
  const inland = (x: number, y: number, z: number): Position3 => [
    origin[0] + x,
    origin[1] + y,
    origin[2] + z,
  ];
  if (hasMarina(city)) {
    const a = (MARINA.start + MARINA.end) / 2;
    const edge = (k: number, y: number): Position3 => [
      origin[0] + Math.cos(a) * r * k,
      origin[1] + y,
      origin[2] + Math.sin(a) * r * k,
    ];
    terrain.push(view('Shoreline', edge(MARINA.inner + 0.07, 91), edge(MARINA.outer, 7), 46));
    terrain.push(
      view('Eastern avenue', inland(995, 98, 71), inland(431, 21, 0), 54),
      view('Civic ridge', inland(731, 312, -579), inland(226, 18, -114), 53),
      view('Southern boulevard', inland(14, 130, 773), inland(0, 9, 273), 51),
      view('Northern hills', inland(-376, 180, -2279), inland(131, 18, -1976), 54),
    );
  } else if (site.id === 'rime') {
    terrain.push(
      view('Eastern pass', inland(1195, 23, 29), inland(920, -22, -15), 52),
      view('Research descent', inland(-173, 21, -305), inland(-470, -67, -575), 50),
      view('Western switchback', inland(-938, 47, -506), inland(-669, -68, -306), 50),
      view('Ice shelf', inland(166, 192, -1030), inland(-176, -16, -367), 52),
    );
  } else if (site.id === 'haven') {
    terrain.push(
      view('Shoreline', [origin[0] - 311, 39, 204], [origin[0] - 172, 0, 124], 48),
      view('Eastern sea approach', [1460, 265, 430], [710, -15, 180], 48),
      view('Western hills', inland(-935, 244, 626), inland(-581, 12, 160), 52),
      view('Canal ascent', inland(-396, 83, -43), inland(-497, 20, 198), 52),
      view('Northern approach', inland(-155, 194, -1162), inland(3, 29, -782), 50),
      view('Research terraces', inland(620, 193, -534), inland(426, 20, -145), 51),
      view('Civic slope', inland(145, 117, -425), inland(3, 13, -161), 52),
    );
  }
  // Leave room for the southern apron in the near field. The tidal outlet
  // extends beyond the city radius at the south-east corner.
  const overview = cityOverview(
    'City Overview',
    [center[0], center[1], center[2] + r * 0.09],
    r * (site.id === 'haven' ? 1.17 : 1.01),
  );
  const urban = urbanPlan(city);
  const cityCameras = urban ? cityViews(urban, pad.position) : [];
  const areas: Scope[] = [
    {
      id: 'all',
      name: 'Entire City',
      parent: null,
      status: 'Hybrid',
      views: [overview, ...cityCameras, survey, ...terrain, footprint],
      boxes,
    },
    {
      id: 'port',
      name: site.id === 'rime' ? 'Spaceport — The Listening Post' : `Spaceport — ${site.name}`,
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
          districtView(name, remote, origin),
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
  // A terraced building may move independently of its original block.
  // Resolve its durable lot key directly, including multi-part bounds.
  const districtOf = new Map(plan.buildings.map((b) => [b.id, b.districtId]));
  for (const d of plan.districts) {
    const members = boxes.filter((b) => b.buildingId && districtOf.get(b.buildingId) === d.id);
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
    const lot = members.reduce((best, b) =>
      b.center[1] - b.size[1] / 2 > best.center[1] - best.size[1] / 2 ? b : best,
    );
    const focus = members.filter((b) => b.buildingId === lot.buildingId);
    const detail = districtView(name, focus, origin, true);
    areas.push({
      id: `lots-${d.id}`,
      parent: 'all',
      name,
      status: d.id === 'civic' && hasMarina(city) ? 'Hybrid' : 'Procedural',
      views: [districtView(name, members, origin), detail],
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
      views: [cityOverview('Roads & crossings', center, r), ...terrain],
      boxes: [],
    });
  if (plan.foundations?.length) {
    const platform = cityOverview('Platform overview', center, r * 0.82);
    areas.push(
      {
        id: 'foundations',
        name: 'Structural supports',
        parent: 'all',
        status: 'Procedural',
        views: [platform, ...terrain],
        boxes: [],
      },
      {
        id: 'decks',
        name: 'Lot decks',
        parent: 'foundations',
        status: 'Procedural',
        views: [platform, ...terrain],
        boxes: [],
      },
    );
  }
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
