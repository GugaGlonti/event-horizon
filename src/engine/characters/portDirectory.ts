import { boardingLabel, peregrine } from './boardingLayout';
import { type Concourse, threshold } from './concourse';
import type { WorkshopTarget } from './surveyWorkshop';
import { terminalPadX } from './terminalHall';

export type WalkingDestination =
  | Exclude<WorkshopTarget['id'], 'directory' | 'receiver' | 'log'>
  | 'ship'
  | 'apron';
export const destinations = {
  juniper: 'Juniper',
  'night-shift': 'Night Shift',
  clinic: 'Clinic reception',
  supply: 'Supply counter',
  relay: 'Survey relay',
  power: 'Emergency lighting',
  pip: 'Pip',
  socket: 'Socket',
  maintenance: 'Maintenance',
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

// The dog walks to a standing mark in front of the subject. Only the subject's
// live interaction anchor can offer an action, even when the mark is reached.
export function walkingRoute(
  site: Concourse | null,
  id: WalkingDestination,
  from: Pick<Waypoint, 'x' | 'z'>,
  layout = site?.layout ?? peregrine,
): Waypoint[] {
  const { entryX, entryZ } = layout;
  const exitPoint = { x: entryX, z: entryZ, label: boardingLabel(layout) };
  if (!site) return id === 'ship' ? [exitPoint] : [];
  const terminal = site.terminal;
  if (terminal && from.z < terminal.mouth) {
    const exit = { x: terminal.gate, z: -6.3, label: 'Observation lounge' };
    const route = walkingRoute(site, id, exit, layout);
    if (!route.length) return [];
    route.unshift(exit);
    if (from.z < terminal.front && Math.abs(from.x - terminal.gate) > 1)
      route.unshift({ x: terminal.gate, z: terminal.front - 4, label: site.pad.toUpperCase() });
    if (
      from.z >= terminal.front &&
      Math.abs(from.x - terminal.gate) > 1 &&
      from.z > terminal.mouth - 8
    )
      route.unshift({
        x: terminal.gate,
        z: Math.min(from.z, terminal.mouth - 1.6),
        label: 'Gallery exit',
      });
    if (terminal.site === 'haven' && from.z < terminal.treeZ + 4) {
      const offset = terminalPadX(terminal, site.pad);
      // The four planter beds break the path across the rear of the garden.
      // First align with a gap, then reach the aisle in front of the trees.
      let x = from.x;
      for (const tree of terminal.trees) {
        const dx = x + offset - tree;
        if (Math.abs(dx) < 4.7) x = tree - offset + (dx < 0 ? -4.7 : 4.7);
      }
      route.unshift({ x, z: terminal.treeZ + 6, label: 'Garden aisle' });
      if (x !== from.x) route.unshift({ x, z: from.z, label: 'Pass planter' });
    }
    return route;
  }
  const { x, z } = from;
  const path: Waypoint[] = [];
  const wing = site.wing;
  const inside = !!wing && (id === wing.front.id || id === wing.side.id);
  const lounge = site.surface && (id === 'pip' || id === 'apron' || inside);
  if (id === 'apron' && !site.surface) return [];
  const contact = site.contacts.find((c) => c.id === id);
  if (!contact && id !== 'ship' && id !== 'apron') return [];
  if (wing && z > 32 && !inside) path.push({ x: 18, z: 31, label: 'Exit to apron' });
  if (site.surface && z > 0 && x > 10 && id !== 'apron' && !inside) {
    if (z > 20) path.push({ x: 18, z: 19, label: 'Ramp entrance' });
    path.push(ramp);
  } else if (x >= 13 && z < -5.3) {
    // The centre of the desk faces the gap between the visitor lanes.
    path.push(aisle);
  }
  if (lounge) {
    if (x < 8 && Math.abs(z - lane.z) > 0.45) path.push(lane);
    if (x < door.x - 0.5) path.push(door);
    if (x < 13) path.push(aisle);
    if (id === 'apron' || inside) {
      if ((z < -0.5 && Math.abs(x - ramp.x) > 0.26) || x < 13) path.push(ramp);
      if (inside && contact && wing) {
        if (z < 32.3 || x < 13) path.push({ x: 18, z: 33, label: wing.name });
        const point = contact.body.center;
        if (contact === wing.side && z < 36)
          path.push({ x: 18, z: point.z, label: 'Service aisle' });
        path.push(
          contact === wing.side
            ? { x: point.x - 1.42, z: point.z, label: destinations[id] }
            : { x: point.x, z: point.z - 1.68, label: destinations[id] },
        );
      } else path.push({ x: 18, z: 23, label: destinations.apron });
    } else if (contact) {
      const { x, z } = contact.body.center;
      path.push({ x: x - 1.25, z, label: destinations.pip });
    }
  } else {
    if (x >= 13 && z > -3.9 && z <= 0) path.push(aisle);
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
