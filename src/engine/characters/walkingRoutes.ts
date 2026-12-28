import { armYaw, eclipseLevel, keel, liftGallery } from '@/engine/stations/eclipse';
import { heliosCrew } from '@/engine/stations/helios';
import { mantaPads } from '@/engine/stations/mantaHangar';
import { mantaOrigin } from '@/engine/stations/mantaLounge';
import { aisleX, mantaPlatform } from '@/engine/stations/mantaPlatform';
import { apronGate, mantaLifts, wingGate } from '@/engine/stations/mantaPromenade';
import { serviceAisle, serviceDepth, serviceWidth } from '@/engine/stations/portServices';
import { rime, rimeSite } from '@/engine/stations/rime';
import { rimeRooms, roomFixtures, roomFront } from '@/engine/stations/rimeRooms';
import { type Concourse, threshold } from './concourse';
import { surveyDeckY } from './deck';
import { lobbyArc, toBerth, toHub } from './eclipseApron';
import { type OrbitalHall, orbitalHalls } from './orbitalWalk';
import { bridgeDecks } from './rimeLift';
import { terminalPadX } from './terminalHall';
import type { OrbitalSite } from './walkingPorts';
import type { StationTarget } from './walkingTargets';

export type WalkingDestination =
  | Exclude<StationTarget['id'], 'log'>
  | OrbitalSite
  | 'ship'
  | 'exchange'
  | 'apron';
export const destinations = {
  orbital: 'Gate 01 Lounge',
  eclipse: orbitalHalls.eclipse.name,
  foundry: orbitalHalls.foundry.name,
  juniper: heliosCrew.juniper.name,
  'night-shift': 'Night Shift',
  clinic: 'Clinic reception',
  supply: 'Supply counter',
  relay: 'Survey relay',
  receiver: 'Night relay receiver',
  antenna: 'Antenna service notes',
  power: 'Emergency lighting',
  pip: heliosCrew.pip.name,
  socket: heliosCrew.socket.name,
  ship: 'Return to ship',
  exchange: 'Station exchange',
  apron: 'Public apron',
} as const satisfies Record<WalkingDestination, string>;

export function walkingDestinations(site: Concourse): WalkingDestination[] {
  const entries: WalkingDestination[] = [];
  for (const contact of site.contacts) {
    if (contact.id !== 'log' && !site.mantaLifts) entries.push(contact.id);
  }
  if (site.mantaLifts) entries.push('orbital', 'ship');
  else if (site.radialPath || site.connection) entries.push('ship');
  if (site.street) entries.push('apron');
  else if (site.design === 'exchange') entries.push('exchange');
  else if (site.terminal && 'roomZ' in site.terminal) entries.push(site.terminal.site);
  return entries;
}

export interface Waypoint {
  x: number;
  z: number;
  label: string;
}

const door = { ...threshold, label: 'Pad access' };
const lane = { x: 5.14, z: threshold.z, label: 'Boarding lane' };
const ramp = { x: 18, z: threshold.z, label: 'Apron ramp' };
const aisle = { x: 15.7, z: threshold.z, label: 'Service aisle' };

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

// Keep the return line centred through the windbreak at Rime.
// Only the boarding gallery connects those spaces to the service aisle.
function apronApproach(from: Location, gate?: Waypoint) {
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
    point(watch.x, watch.z, destinations.receiver),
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

function terminalRoute(site: Surface, id: WalkingDestination, from: Location) {
  const { terminal, wing } = site;
  const polar = terminal.site === 'rime';
  const pad = polar
    ? rime.padX[site.entrance === 'pad-1' ? 0 : 1]
    : terminalPadX(terminal, site.entrance);
  const aisleZ = polar ? arrivals.z : serviceAisle;
  const { x, z, sideX } = wing.location;
  const service = id === wing.front.id || id === wing.side.id;
  const crew =
    terminal.site === 'helios'
      ? site.contacts.find((actor) => actor.verb === 'talk' && actor.id === id)
      : undefined;
  const outbound = service || !!crew || id === 'night-shift' || id === 'receiver';
  const gate = {
    x: terminal.gate,
    z: threshold.z,
    label: outbound ? 'Boarding gallery' : 'Terminal apron',
  };
  const hall = {
    x: gate.x,
    z: aisleZ,
    label: outbound ? 'Arrivals hall' : site.entrance.toUpperCase(),
  };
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
  if (bridge && id === 'receiver') return along(skybridge(pad, true), from);

  const path: Waypoint[] = [];
  if (inGallery) {
    if (outbound) {
      if (from.z >= terminal.mouth) path.push(...apronApproach(from, gate));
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
  } else if (id === 'receiver') {
    turn(stairs.x - pad, 'Relay stairs');
    path.push(...skybridge(pad, true).slice(1));
  } else if (crew) {
    const { x, z } = crew.body.center;
    turn(x, 'Arrivals hall');
    path.push({ x, z: z + 1.5, label: destinations[id] });
  } else {
    if (!inGallery) turn(gate.x, hall.label);
    path.push(gate, ...walkingRoute(site, id, gate));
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
    if (from.x < 13) path.push(...apronApproach(from));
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
): Waypoint[] {
  if (!site || site.design === 'bare') return [];
  if (site.radialPath) {
    const path = site.radialPath;
    const { entryZ } = site.layout;
    const inbound = id === 'eclipse';
    const prefix: Waypoint[] = [];
    const hub = toHub(site.entrance, from);
    const lift = {
      ...toBerth(site.entrance, 0, 0),
      label: inbound ? 'Lift to observatory' : 'Lift to pads',
    };
    const room = { ...toBerth(site.entrance, 0, keel.roomZ), label: destinations.eclipse };
    const bridge = { ...toBerth(site.entrance, 0, keel.roomZ - 8), label: 'Transfer bridge' };
    const contact = site.contacts.find((c) => c.id === id);
    if (!inbound && !contact && id !== 'ship') return [];
    const y = from.y ?? surveyDeckY;
    if (
      y >= eclipseLevel - 0.01 &&
      (!site.eclipseLift?.aboard(from) || site.eclipseLift.floor.height >= eclipseLevel - 0.001)
    ) {
      if (hub.z <= liftGallery.side && Math.abs(hub.x) > 2.2) {
        const landing = (x: number) => ({
          ...toBerth(site.entrance, x, 7.5),
          label: 'Lift gallery',
        });
        if (hub.z < 5) prefix.push(landing(hub.x));
        prefix.push(landing(0));
      }
      const z = hub.z - keel.roomZ;
      if (hub.x > 2.2 && z > -6) {
        const cross = z > 0.9 ? 3.35 : -1.85;
        if (Math.abs(z - cross) > 0.4)
          prefix.push({
            ...toBerth(site.entrance, hub.x, keel.roomZ + cross),
            label: 'Orrery aisle',
          });
        prefix.push({ ...toBerth(site.entrance, 0, keel.roomZ + cross), label: 'Orrery aisle' });
      }
      if (inbound) return [...prefix, room];
      if (hub.x < -2.2 && z > -6) prefix.push(room);
      if (z > -6) prefix.push(bridge);
      return [...prefix, lift];
    }
    if (
      site.eclipseLift?.aboard(from) &&
      (inbound || site.eclipseLift.floor.height > surveyDeckY + 0.001)
    )
      return inbound ? [lift, room] : [lift];
    const distance = Math.hypot(hub.x, hub.z);
    const bearing = Math.atan2(hub.x, hub.z);
    const yaw = armYaw(site.entrance);
    const heading = inbound ? 0 : yaw;
    // The pilot may explore all three arms. Approach the nearest root
    // before turning, so the guide never takes a shortcut across space.
    const sector = (2 * Math.PI) / 3;
    const root = sector * Math.round(bearing / sector);
    const otherArm = distance > 20 && Math.cos(root - yaw) < 0;
    if (
      otherArm ||
      (distance >= keel.lobby && distance <= 20 && Math.cos(heading - bearing) < 0.96)
    ) {
      const arc = lobbyArc(site.entrance, otherArm ? root : bearing, heading);
      const rest = inbound ? [...path.slice(-3), room] : path.slice(0, 2).reverse();
      return [...arc.slice(otherArm ? 0 : 1), ...rest];
    }
    const position = from;
    const lane = { x: 4.9, z: -12, label: 'Boarding lane' };
    if (inbound) {
      if (from.z > -10 && from.x < 4.4)
        return [{ x: 4.9, z: Math.min(entryZ, from.z), label: lane.label }, ...path, room];
      if (from.z > -18 && from.x < 0.5)
        return [{ x: 2, z: -15, label: 'Service aisle' }, ...path.slice(1), room];
      if (from.z > -11.6) return [lane, ...path.slice(1), room];
      return [...along(path, position), room];
    }
    if (position.z < -24) prefix.push(...along([...path].reverse(), position));
    if (id === 'ship') {
      if (from.z < -12.4) prefix.push(lane);
      if (from.z < entryZ - 0.5) prefix.push({ ...lane, z: entryZ });
      return [...prefix, { x: site.layout.entryX, z: entryZ, label: site.berthName }];
    }
    if (!contact) return [];
    const c = contact.body.center;
    return [...prefix, { x: c.x, z: c.z + 1.5, label: destinations[id] }];
  }
  if (site.mantaLifts) {
    const { originX, originZ } = site.mantaLifts;
    const x = from.x + originX,
      z = from.z + originZ;
    const side = Math.sign(x);
    const mark = (x: number, z: number, label: string) => ({
      x: x - originX,
      z: z - originZ,
      label,
    });
    const height = from.y ?? surveyDeckY;
    const gallery = id === 'orbital';
    const onPad = height >= surveyDeckY - 0.06 && height < 0;
    const pad = mantaPads.find(({ id }) => id === site.entrance);
    if (!pad) return [];
    const { stair } = mantaPlatform(pad.id);
    const { bank, side: wall, z: liftZ } = pad.lift;
    const steps = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ ...stair(t), label: 'Pad steps' }));
    const foot = mark(wall * aisleX, liftZ, site.berthName);
    const exit = mark(side * aisleX, bank, 'Pad aisle');
    const target = mark(mantaOrigin[0], mantaOrigin[2], destinations.orbital);
    const around = (x: number, z: number) => ({ x, z, label: 'Boarding lane' });
    const deck =
      wall < 0 ? [around(5, -6), around(-6, -6), around(-8, 0)] : [around(5, -4.6), around(8, 0)];
    // The Gate 01 lounge is on the east wall. Cross between the paired
    // discs at their common centreline and join the matching lift lobby.
    const crossing = [mark(-aisleX, bank, 'West aisle'), mark(aisleX, bank, 'East aisle')];
    // Keep the destination on the cabin centre while moving. Both ends
    // have real door colliders, so only lead through the door at its stop.
    if (Math.abs(x) > apronGate) {
      const nearest = mantaLifts
        .filter((l) => l.side === side)
        .reduce((a, b) => (Math.abs(a.z - z) < Math.abs(b.z - z) ? a : b));
      const lift =
        !gallery && side === pad.lift.side && Math.abs(x) >= wingGate ? pad.lift : nearest;
      const inside = mark(side * 76.5, lift.z, `Lift ${lift.id}`);
      const landing = mark(side * 89, lift.z, 'Gallery landing');
      if (gallery && side > 0) {
        if (height < 39.99) return [inside, landing, target];
        if (x < 88) return [landing, target];
        if (x < 95 && Math.abs(z - mantaOrigin[2]) > 0.6)
          return [mark(94, mantaOrigin[2], 'East gallery'), target];
        return [target];
      }
      if (Math.abs(x) >= wingGate) {
        if (Math.abs(z - lift.z) > 0.6) {
          if (Math.abs(x) < 90) return [mark(side * 91, z, 'Gallery aisle'), landing, inside];
          return [mark(side * 91, lift.z, 'Gallery aisle'), landing, inside];
        }
        return [inside, exit, foot];
      }
      if (height > -5.99) return [inside, exit, foot];
      return [mark(side * 69, lift.z, 'Hangar aisle'), exit, foot];
    }
    if (gallery) {
      const lift = mantaLifts.find((l) => l.side > 0 && l.z === liftZ);
      if (!lift) return [];
      const car = mark(76.5, lift.z, `Lift ${lift.id}`);
      const path = [...deck, ...steps, foot];
      if (wall < 0) path.push(...crossing, mark(aisleX, liftZ, 'East lifts'));
      path.push(car);
      if (!onPad && height <= -5.99 && x > 65)
        return along(
          [mark(aisleX, bank, 'East aisle'), mark(aisleX, liftZ, 'East lifts'), car],
          from,
        );
      return along(path, from);
    }
    if (id === 'ship') {
      const stand = { x: site.layout.entryX, z: site.layout.entryZ, label: site.berthName };
      if (onPad && Math.hypot(from.x - stand.x, from.z - stand.z) < 3) return [stand];
      const route = [foot, ...steps.reverse(), ...deck.reverse(), stand];
      if (height <= -5.99 && wall < 0) route.unshift(...crossing.reverse());
      return along(route, from);
    }
    return [];
  }
  const terminal = site.terminal;
  const connection = site.connection;
  if (connection && (connection.link || site.design === 'exchange')) {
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
      if (site.onApron(from)) {
        const approach = from.x < 13 ? apronApproach(from) : [];
        // Cross the threshold straight on. Skipping the first bend cuts
        // across the outside of the gallery on the wider circular pads.
        if (Math.abs(from.x - gate) > 0.42 || from.z > bend.z + 0.45) return [...approach, ...path];
        return along(path, from);
      }
      if (hall && from.z < hall.front - dz)
        return orbitalAisle(
          hall,
          { x: from.x + dx, z: from.z + dz, y: (from.y ?? surveyDeckY - dy) + dy },
          true,
        ).map((p) => ({ ...p, x: p.x - dx, z: p.z - dz }));
      return along(path, from);
    }
    if (!site.onApron(from)) {
      const exit =
        hall && from.z < hall.front - dz
          ? orbitalAisle(
              hall,
              { x: from.x + dx, z: from.z + dz, y: (from.y ?? surveyDeckY - dy) + dy },
              false,
            ).map((p) => ({ ...p, x: p.x - dx, z: p.z - dz }))
          : [];
      return [...exit, ...along(path.reverse(), from), ...walkingRoute(site, id, bend)];
    }
  }
  if (terminal && 'roomZ' in terminal && id === terminal.site)
    return orbitalAisle(terminal, from, true);
  const contact = site.contacts.find((c) => c.id === id);
  if (id === 'ship' && connection && site.onApron(from)) {
    const route = [{ x: site.layout.entryX, z: site.layout.entryZ, label: site.berthName }];
    if (from.x > 6) route.unshift(lane);
    return route;
  }
  if (!contact && id !== 'apron' && id !== 'ship') return [];
  if (id === 'apron' && !site.surface) return [];
  if (
    hasServiceWing(site) &&
    (from.z < site.terminal.mouth ||
      contact === site.wing.front ||
      contact === site.wing.side ||
      id === 'receiver' ||
      (site.site === 'helios' && contact?.verb === 'talk') ||
      id === 'night-shift')
  )
    return terminalRoute(site, id, from);
  if (terminal && !site.onApron(from)) {
    const exit = { x: terminal.gate, z: -6.3, label: 'Terminal apron' };
    const route = walkingRoute(site, id, exit);
    if (!route.length) return [];
    route.unshift(exit);
    return 'roomZ' in terminal ? [...orbitalAisle(terminal, from, false), ...route] : route;
  }
  const { x, z } = from;
  const path: Waypoint[] = [];

  if (!site.surface && !site.mantaLifts && contact) {
    const c = contact.body.center;
    const goal = { x: c.x, z: c.z + 1.5, label: destinations[id] };
    return [...path, goal];
  }
  const outbound = site.surface && id === 'apron';

  if (outbound) {
    if (z <= 0 || x < 10) path.push(...apronApproach(from));
    if ((z < -0.5 && Math.abs(x - ramp.x) > 0.26) || x < 13) path.push(ramp);
    path.push({ x: 18, z: 23, label: destinations.apron });
  } else {
    if (site.surface && z > 0 && x > 10) path.push(...apronApproach(from));
    else if (x >= 13 && (z < -5.3 || (z > -3.9 && z <= 0))) path.push(aisle);
    if (x > door.x + 0.5) path.push(door);
    if (x > 6 && (x >= 8 || z < -2.95)) path.push(lane);
    if (contact) {
      path.push({ x: lane.x, z: contact.body.center.z, label: destinations[id] });
    }
  }
  return path;
}
