import { serviceAisle, serviceDepth, serviceWidth } from '@/engine/stations/portServices';
import { rime, rimeSite } from '@/engine/stations/rime';
import { rimeRooms, roomFixtures, roomFront } from '@/engine/stations/rimeRooms';
import { type BoardingLayout, boardingLabel, peregrine } from './boardingLayout';
import { type Concourse, threshold } from './concourse';
import { type OrbitalHall, orbitalHalls } from './orbitalWalk';
import { bridgeDecks } from './rimeLift';
import { surveyDeckY, type WorkshopTarget } from './surveyWorkshop';
import { terminalPadX } from './terminalHall';
import type { OrbitalSite } from './walkingPorts';

export type WalkingDestination =
  | Exclude<WorkshopTarget['id'], 'directory' | 'receiver' | 'log'>
  | OrbitalSite
  | 'ship'
  | 'exchange'
  | 'apron';
export const destinations = {
  orbital: orbitalHalls.orbital.name,
  eclipse: orbitalHalls.eclipse.name,
  foundry: orbitalHalls.foundry.name,
  juniper: 'Juniper',
  'night-shift': 'Night Shift',
  clinic: 'Clinic reception',
  supply: 'Supply counter',
  relay: 'Survey relay',
  power: 'Emergency lighting',
  pip: 'Pip',
  socket: 'Socket',
  maintenance: 'Maintenance',
  exchange: 'Station exchange',
  apron: 'Public apron',
  ship: 'Ship',
} as const satisfies Record<WalkingDestination, string>;

export function directoryEntries(site: Concourse): WalkingDestination[] {
  const entries: WalkingDestination[] = [];
  for (const contact of site.contacts) {
    if (contact.id !== 'directory' && contact.id !== 'receiver' && contact.id !== 'log')
      entries.push(contact.id);
  }
  if (site.surface) entries.push('apron');
  else if (site.port.standard === 'orbital') entries.push('exchange');
  else if (site.terminal && 'roomZ' in site.terminal) entries.push(site.terminal.site);
  entries.push('ship');
  return entries;
}

export interface Waypoint {
  x: number;
  z: number;
  label: string;
}

const door = { ...threshold, label: 'Pressure door' };
const lane = { x: 5.14, z: threshold.z, label: 'Green lane' };
const ramp = { x: 18, z: threshold.z, label: 'Apron ramp' };
const aisle = { x: 15.7, z: threshold.z, label: 'Lounge aisle' };

type Location = Pick<Waypoint, 'x' | 'z'> & { y?: number };

function mark(id: string) {
  const m = rimeSite.graph.marks.find((m) => m.id === id);
  if (!m) throw Error(`Missing Rime landmark ${id}`);
  return { x: m.at[0], z: m.at[2] };
}
const stairs = mark('hall/steps');
const landing = mark('hall/landing');
const watch = mark('relay/watch');
const counter = mark('hall/night-shift');
const arrivals = mark('hall/arrivals');

// Rejoin the nearest leg after leaving the line, without storing navigation
// progress. The same bends work in reverse, including the two skybridge turns.
function along(path: Waypoint[], from: Location) {
  let best = Infinity,
    index = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (!a || !b) continue;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, ((from.x - a.x) * dx + (from.z - a.z) * dz) / (dx * dx + dz * dz)),
    );
    const distance = Math.hypot(a.x + t * dx - from.x, a.z + t * dz - from.z);
    if (distance < best) {
      best = distance;
      index =
        i < path.length - 1 && distance < 0.82 && (1 - t) * Math.hypot(dx, dz) < 0.43 ? i + 1 : i;
    }
  }
  return path.slice(index);
}

// The local doorway, visitor lanes and ramp are common to every surface pad.
// Only the boarding gallery connects those spaces to the service aisle.
function loungeApproach(from: Location, gate?: Waypoint) {
  const { x, z } = from;
  const path: Waypoint[] = [];
  if (z > 0 && x > 10) {
    if (z > 20) path.push({ ...ramp, z: 19, label: 'Ramp entrance' });
    path.push(ramp);
  } else if (x < 13) {
    if (x < 8 && Math.abs(z - lane.z) > 0.45) path.push(lane);
    if (x < door.x - 0.5) path.push(door);
    path.push(aisle);
  } else if ((!gate || x < 18) && z < -5.3) path.push(aisle);
  if (gate && (Math.abs(x - gate.x) > 0.42 || z > gate.z + 0.5)) path.push(gate);
  return path;
}

function skybridge(pad: number, up: boolean) {
  const span = bridgeDecks[1];
  if (!span) throw Error('Missing relay skybridge');
  const point = (x: number, z: number, label: string) => ({ x: x - pad, z, label });
  const path = [
    point(stairs.x, arrivals.z, up ? 'Relay stairs' : 'Arrivals hall'),
    point(stairs.x, stairs.z, up ? 'Stair entrance' : 'Foot of stairs'),
    point(landing.x, landing.z, up ? 'Upper landing' : 'Relay stairs'),
    point(span.x, landing.z, 'Skybridge bend'),
    point(span.x, rime.towerZ, 'Skybridge bend'),
    point(rime.towerX, rime.towerZ, 'Night relay'),
    point(watch.x, watch.z, destinations.juniper),
  ];
  return up ? path : path.reverse();
}

// Return to the Rime aisle through the correct opening. The upper bridge
// overlaps the galleries in Z, but lies beyond the west end of the hall.
function rimeExit(from: Location, pad: number): Waypoint[] {
  const x = from.x + pad,
    z = from.z;
  const point = (x: number, z: number, label: string) => ({ x: x - pad, z, label });
  const path: Waypoint[] = [];
  if (x >= 90) {
    const equipment = roomFixtures.find(
      (f) =>
        f.x > 90 &&
        ((f.item === 'rack' && z > f.z) || (f.item === 'turbine' && z < f.z)) &&
        Math.abs(x - f.x) < f.width / 2 + 0.4,
    );
    const gap = equipment
      ? equipment.x + (x > equipment.x ? 1 : -1) * (equipment.width / 2 + 0.75)
      : x;
    if (equipment) path.push(point(gap, z, 'Pass equipment'));
    if (Math.abs(z + 74) > 0.5) path.push(point(gap, -74, 'Freight aisle'));
    path.push(point(89, -74, 'Terminal entrance'));
  } else if (z < roomFront + 0.45) {
    const room = rimeRooms.find((room) => Math.abs(x - room.x) < room.width / 2);
    if (room) {
      if (Math.abs(x - room.x) > room.opening / 2 - 0.45) path.push(point(room.x, z, 'Room exit'));
      path.push(point(room.x, arrivals.z, 'Arrivals hall'));
    }
  } else if (x < stairs.x - 1) path.push(point(stairs.x, arrivals.z, 'Arrivals hall'));
  else if (z >= rime.front) {
    const opening = rime.padX.find((p) => Math.abs(x - p - rime.gate) < 3.05);
    if (opening !== undefined && opening !== pad)
      path.push(point(opening + rime.gate, arrivals.z, 'Arrivals hall'));
  }
  return path;
}

type Surface = Concourse & {
  wing: NonNullable<Concourse['wing']>;
  terminal: NonNullable<Concourse['terminal']>;
};

function hasServiceWing(site: Concourse): site is Surface {
  return !!site.terminal && !!site.wing;
}

function pelagosExit({ terminal, wing }: Surface, from: Location, pad: number): Waypoint[] {
  const { x, z, sideX } = wing.location;
  const room = [x, sideX].find((cx) => Math.abs(cx - from.x) < serviceWidth / 2);
  const path: Waypoint[] = [];
  if (room !== undefined && from.z < z + 0.55) {
    let exit = room;
    if (from.z < z - serviceDepth) {
      // Round the outside of the back wall instead of directing the pilot
      // through the service desk.
      exit += (from.x < room ? -1 : 1) * (serviceWidth / 2 + 1);
    }
    if (Math.abs(from.x - exit) > 0.65) path.push({ x: exit, z: from.z, label: 'Room exit' });
    path.push({ x: exit, z: serviceAisle, label: 'Arrivals hall' });
  } else if (terminal.site === 'haven' && from.z < terminal.treeZ + 4) {
    let gap = from.x;
    for (const tree of terminal.trees) {
      const dx = from.x + pad - tree;
      if (Math.abs(dx) < 4.7) gap = tree - pad + (dx < 0 ? -4.7 : 4.7);
    }
    if (gap !== from.x) path.push({ x: gap, z: from.z, label: 'Pass planter' });
    path.push({ x: gap, z: serviceAisle, label: 'Garden aisle' });
  }
  return path;
}

function terminalRoute(
  site: Surface,
  id: WalkingDestination,
  from: Location,
  layout: BoardingLayout,
) {
  const { terminal, wing } = site;
  const polar = terminal.site === 'rime';
  const pad = polar ? rime.padX[site.pad === 'pad-1' ? 0 : 1] : terminalPadX(terminal, site.pad);
  const aisleZ = polar ? arrivals.z : serviceAisle;
  const { x, z, sideX } = wing.location;
  const service = id === wing.front.id || id === wing.side.id;
  const outbound = service || id === 'night-shift' || id === 'juniper';
  const gate = {
    x: terminal.gate,
    z: threshold.z,
    label: outbound ? 'Boarding gallery' : 'Observation lounge',
  };
  const hall = { x: gate.x, z: aisleZ, label: outbound ? 'Arrivals hall' : site.pad.toUpperCase() };
  const stationX = from.x + pad;
  const bridge = polar && (stationX < -90 || (stationX < stairs.x + 0.7 && from.z < -78.3));
  const inGallery =
    from.z >= terminal.mouth ||
    (from.z >= terminal.front && (!polar || Math.abs(from.x - gate.x) < 3));
  const doorX = polar || id === wing.front.id ? x : sideX;
  const subject = id === wing.side.id ? wing.side : wing.front;
  const center = subject.body.center;
  const destination =
    polar && subject === wing.side
      ? { x: center.x - 1.42, z: center.z, label: destinations[id] }
      : { x: center.x, z: center.z + (polar ? 1.6 : 1.65), label: destinations[id] };
  if (
    service &&
    from.z < z + 0.65 &&
    (from.z < z - 0.2 || Math.abs(from.x - doorX) < 0.8) &&
    from.z > z - serviceDepth &&
    Math.abs(from.x - doorX) < serviceWidth / 2
  )
    return [destination];
  if (bridge && id === 'juniper') return along(skybridge(pad, true), from);

  const path: Waypoint[] = [];
  if (inGallery) {
    if (outbound) {
      if (from.z >= terminal.mouth) path.push(...loungeApproach(from, gate));
      path.push(hall);
    } else if (Math.abs(from.x - gate.x) > 1 && from.z > terminal.mouth - 8) {
      path.push({ ...gate, z: Math.min(from.z, terminal.mouth - 1.6), label: 'Gallery exit' });
    }
  } else if (bridge) path.push(...along(skybridge(pad, false), from));
  else if (polar) path.push(...rimeExit(from, pad));
  else path.push(...pelagosExit(site, from, pad));

  // Complete the bend in the aisle before targeting a shutter. The Rime
  // workshop is only 1.2 m east of pad 02's gallery, so X alone cannot
  // distinguish approaching the hall from standing at the door.
  function turn(x: number, label: string) {
    const origin = path.at(-1) ?? from;
    if (Math.abs(origin.x - x) < 0.4) return;
    if (Math.abs(origin.z - aisleZ) > 2.5)
      path.push({ x: origin.x, z: aisleZ, label: 'Arrivals hall' });
    path.push({ x, z: aisleZ, label });
  }
  if (service) {
    turn(
      doorX,
      subject === wing.front || polar
        ? wing.name
        : site.site === 'haven'
          ? 'Supply depot'
          : 'Emergency power',
    );
    if (polar) path.push({ x: doorX, z: z - 1, label: 'Workshop shutter' });
    path.push(destination);
  } else if (id === 'night-shift') {
    turn(counter.x - pad, 'Night Shift aisle');
    path.push({ x: counter.x - pad, z: -77.4, label: destinations[id] });
  } else if (id === 'juniper') {
    turn(stairs.x - pad, 'Relay stairs');
    path.push(...skybridge(pad, true).slice(1));
  } else {
    if (!inGallery) turn(gate.x, hall.label);
    path.push(gate, ...walkingRoute(site, id, gate, layout));
  }
  return path;
}

// Keep the pressure gate and return bend centred. In the refinery a pilot
// on the overhead bridge must reach the stairs before following the same
// ground-level arrow as a pilot walking underneath.
function orbitalAisle(room: OrbitalHall, from: Location, toRoom: boolean) {
  const x = from.x - room.gate,
    z = from.z - room.roomZ;
  const path: Waypoint[] = [];
  const point = (x: number, z: number, label: string) => ({
    x: room.gate + x,
    z: room.roomZ + z,
    label,
  });
  const center = (z: number) => point(0, z, 'Central aisle');
  if (from.z >= room.mouth) {
    if (from.x < 13) path.push(...loungeApproach(from));
    if (Math.abs(x) > 0.42 || from.z > -5.8)
      path.push({ x: room.gate, z: -6.3, label: 'Boarding gallery' });
  } else if (from.z < room.front) {
    if (room.site === 'foundry') {
      const raised = (from.y ?? surveyDeckY) > surveyDeckY + 0.12;
      if ((raised || (x < -3 && z > -21)) && z < -11.2) {
        if (z < -21 && Math.abs(x + 4.2) > 0.42) path.push(point(-4.2, -22.5, 'Stairs'));
        path.push(point(-4.2, -10.9, 'Stair exit'), center(-10.9));
      } else if (Math.abs(x) > 0.6 && z < -7) path.push(center(z));
    }
    if (room.site === 'eclipse' && x > 6.5) {
      const cross = z > 0.9 ? 3.35 : -1.85;
      if (Math.abs(z - cross) > 0.4) path.push(point(x, cross, 'Orrery aisle'));
      path.push(center(cross));
    }
    if (room.site === 'orbital' && Math.abs(x) > 1) {
      // Cross at the gaps between bench backs. The curved salon has
      // its own entrance on the berth side of the tables.
      let cross = z;
      if (Math.abs(x) > 6 && z > -19 && z < -2.5) cross = -12.3;
      else if (Math.abs(x) > 7 && z > 14 && z < 21) cross = 21.8;
      else if (x > 2 && z > 4 && z <= 14) cross = z > 8 ? 14.1 : 0;
      if (Math.abs(z - cross) > 0.4) path.push(point(x, cross, 'Lounge aisle'));
      path.push(center(cross));
    }
    if (!path.length && Math.abs(x) > 0.55) path.push(center(z));
  } else if (Math.abs(x) > 0.8) {
    path.push(center(Math.min(z, room.mouth - room.roomZ - 1.6)));
  }
  if (toRoom) path.push(point(0, 0, room.name));
  return path;
}

// The dog walks to a standing mark in front of the subject. Only the subject's
// live interaction anchor can offer an action, even when the mark is reached.
export function walkingRoute(
  site: Concourse | null,
  id: WalkingDestination,
  from: Location,
  layout = site?.layout ?? peregrine,
): Waypoint[] {
  const { entryX, entryZ } = layout;
  const exitPoint = { x: entryX, z: entryZ, label: boardingLabel(layout) };
  if (!site) return id === 'ship' ? [exitPoint] : [];
  const terminal = site.terminal;
  const connection = site.connection;
  if (connection && (connection.link || site.port.standard === 'orbital')) {
    const { dx, dy, dz, junction, hub } = connection;
    const hall = terminal && 'roomZ' in terminal ? terminal : null;
    const inbound = hall ? id === hall.site : id === 'exchange';
    const gate = 19.8;
    const bend = { x: gate, z: -6.3, label: 'Boarding gallery' };
    const path = [bend, { x: gate, z: junction, label: 'Berth link' }];
    if (connection.link) path.push({ x: hub, z: junction, label: 'Central gallery' });
    const target = {
      x: hub,
      z: hall ? hall.roomZ - dz : junction - 8,
      label: hall?.name ?? destinations.exchange,
    };
    path.push(target);
    if (inbound) {
      if (from.z >= -9.25)
        return [...(from.x < 13 ? loungeApproach(from) : []), ...along(path, from)];
      if (hall && from.z < hall.front - dz)
        return orbitalAisle(
          hall,
          { x: from.x + dx, z: from.z + dz, y: (from.y ?? surveyDeckY - dy) + dy },
          true,
        ).map((p) => ({ ...p, x: p.x - dx, z: p.z - dz }));
      return along(path, from);
    }
    if (from.z < -9.25) {
      const exit =
        hall && from.z < hall.front - dz
          ? orbitalAisle(
              hall,
              { x: from.x + dx, z: from.z + dz, y: (from.y ?? surveyDeckY - dy) + dy },
              false,
            ).map((p) => ({ ...p, x: p.x - dx, z: p.z - dz }))
          : [];
      return [...exit, ...along(path.reverse(), from), ...walkingRoute(site, id, bend, layout)];
    }
  }
  if (terminal && 'roomZ' in terminal && id === terminal.site)
    return orbitalAisle(terminal, from, true);
  const contact = site.contacts.find((c) => c.id === id);
  if (!contact && id !== 'ship' && id !== 'apron') return [];
  if (id === 'apron' && !site.surface) return [];
  if (
    hasServiceWing(site) &&
    (from.z < site.terminal.mouth ||
      contact === site.wing.front ||
      contact === site.wing.side ||
      id === 'juniper' ||
      id === 'night-shift')
  )
    return terminalRoute(site, id, from, layout);
  if (terminal && from.z < terminal.mouth) {
    const exit = { x: terminal.gate, z: -6.3, label: 'Observation lounge' };
    const route = walkingRoute(site, id, exit, layout);
    if (!route.length) return [];
    route.unshift(exit);
    return 'roomZ' in terminal ? [...orbitalAisle(terminal, from, false), ...route] : route;
  }
  const { x, z } = from;
  const path: Waypoint[] = [];

  const lounge = site.surface && (id === 'pip' || id === 'apron');

  if (lounge) {
    if (id !== 'apron' || z <= 0 || x < 10) path.push(...loungeApproach(from));
    if (id === 'apron') {
      if ((z < -0.5 && Math.abs(x - ramp.x) > 0.26) || x < 13) path.push(ramp);
      path.push({ x: 18, z: 23, label: destinations.apron });
    } else if (contact) {
      const { x, z } = contact.body.center;
      path.push({ x: x - 1.25, z, label: destinations.pip });
    }
  } else {
    if (site.surface && z > 0 && x > 10) path.push(...loungeApproach(from));
    else if (x >= 13 && (z < -5.3 || (z > -3.9 && z <= 0))) path.push(aisle);
    if (x > door.x + 0.5) path.push(door);
    if (x > 6 && (x >= 8 || z < -2.95)) path.push(lane);
    if (id === 'ship') {
      if (x > 4.5 && Math.abs(z - entryZ) > 0.4)
        path.push({ x: lane.x, z: entryZ, label: 'Boarding lane' });
      path.push(exitPoint);
    } else if (contact) {
      path.push({ x: lane.x, z: contact.body.center.z, label: destinations[id] });
    }
  }
  return path;
}
