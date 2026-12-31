import { type LandingSpot, type StationBox, validLandingClearance } from './stationTypes';
import { place, rotate } from './structureFrame';
import {
  type Assembly,
  type KitPlan,
  type Point,
  portal,
  type Seam,
  type Section,
  validateKit,
} from './structureKit';

export interface Opening {
  id: string;
  at: Point;
  /** Outward normal from +Z. */
  turn: number;
  /** Width of the enclosing wall, not the clear aperture. */
  span: number;
  height: number;
}
export interface SiteMark {
  id: string;
  kind:
    | 'boarding'
    | 'return'
    | 'mission'
    | 'conversation'
    | 'camera'
    | 'route'
    | 'cover'
    | 'eva'
    | 'entrance';
  at: Point;
  turn?: number;
}
export interface Mass {
  id: string;
  at: Point;
  size: Point;
  turn?: number;
  role?: StationBox['role'];
  landmark?: boolean;
  /** Visual only, e.g. a transparent dome with a separate collision envelope. */
  visualOnly?: boolean;
}
export interface ConstructionData {
  environment?: 'ice' | 'volcanic' | 'orbit';
  clearance?: { width: number; height: number };
  openings?: Opening[];
  marks?: SiteMark[];
  masses: Mass[];
  ports?: LandingSpot[];
}
export interface Instance extends Section {
  key: string;
  turn: number;
}
export interface Link {
  from: string;
  to: string;
  at: Point;
  fromSocket: string;
  toSocket: string;
}
export interface DestinationGraph {
  id: string;
  ringCenter?: Point;
  links: Link[];
  marks: SiteMark[];
  boxes: StationBox[];
  ports: LandingSpot[];
}
export type Destination = Omit<Assembly, 'sections'> & {
  graph: DestinationGraph;
  sections: Instance[];
};
export function openings(p: KitPlan): Opening[] {
  const width = p.endProfile?.width ?? p.width,
    height = p.endProfile?.height ?? p.height;
  return (
    p.site?.openings ?? [
      { id: 'entry', at: [0, 0, 2], turn: 0, span: width, height },
      {
        id: 'exit',
        at: [0, p.rise, 2 - p.length],
        turn: Math.PI,
        span: width,
        height: height - p.rise,
      },
    ]
  );
}
export function instance(
  key: string,
  plan: KitPlan,
  [x, y, z]: Point = [0, 0, 0],
  turn = 0,
): Instance {
  return { key, plan: structuredClone(plan), x, y, z, turn };
}
export function snap(
  source: Instance,
  socket: string,
  key: string,
  plan: KitPlan,
  entry = 'entry',
) {
  const a = openings(source.plan).find((o) => o.id === socket),
    b = openings(plan).find((o) => o.id === entry);
  if (!a || !b) throw Error('Missing socket');
  const turn = source.turn + a.turn + Math.PI - b.turn;
  const [x, y, z] = place(a.at, source),
    [u, v, w] = rotate(b.at, turn);
  return instance(key, plan, [x - u, y - v, z - w], Math.atan2(Math.sin(turn), Math.cos(turn)));
}
const yaw = (a: number): [number, number, number, number] => [
  0,
  Math.sin(a / 2),
  0,
  Math.cos(a / 2),
];
const finite = (v: readonly number[]) => v.every(Number.isFinite);
function unique(seen: Set<string>, key: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(key) || seen.has(key))
    throw Error(`Invalid or duplicate key ${key}`);
  seen.add(key);
}
export function destination(id: string, sections: Instance[]): Destination {
  if (!sections.length || sections.length > 96) throw Error('Destination size');
  const graph: DestinationGraph = { id, boxes: [], ports: [], links: [], marks: [] };
  const seams: Seam[] = [];
  const used = new Set<string>();
  const berths = new Set<string>();
  const ends: { room: Instance; socket: Opening; at: Point; turn: number }[] = [];
  let left = Infinity,
    right = -Infinity,
    back = Infinity,
    front = -Infinity,
    height = 0;
  for (const room of sections) {
    const { plan: p, key, turn } = room;
    unique(used, key);
    validateKit(p);
    const a = p.site?.clearance ?? portal;
    if (!finite([room.x, room.y, room.z, turn, a.width, a.height]) || a.width < 1.6 || a.height < 2)
      throw Error('Invalid placement or clearance');
    const ids = new Set<string>();
    for (const socket of openings(p)) {
      unique(ids, socket.id);
      if (
        !finite([...socket.at, socket.turn, socket.span, socket.height]) ||
        socket.span < a.width ||
        socket.height < a.height
      )
        throw Error('Invalid opening');
      for (const side of [-0.5, 0, 0.5]) {
        const [dx, , dz] = rotate([side * a.width, 0, 0], socket.turn);
        const [x, y, z] = socket.at;
        if (
          !p.floor.some(
            (f) =>
              Math.abs(x + dx - f.x) <= f.width / 2 + 0.001 &&
              Math.abs(z + dz - f.z) <= f.depth / 2 + 0.001 &&
              Math.abs(f.height - f.grade * (z + dz - f.z) - y) < 0.01,
          )
        )
          throw Error(`Unsupported opening ${key}`);
      }
      ends.push({ room, socket, at: place(socket.at, room), turn: socket.turn + turn });
    }
    for (const m of p.site?.marks ?? []) {
      unique(ids, m.id);
      if (!finite([...m.at, m.turn ?? 0])) throw Error('Invalid mark');
      graph.marks.push({
        ...m,
        id: `${key}/${m.id}`,
        at: place(m.at, room),
        turn: turn + (m.turn ?? 0),
      });
    }
    for (const m of p.site?.masses ?? []) {
      unique(ids, m.id);
      if (!finite([...m.at, ...m.size, m.turn ?? 0]) || m.size.some((v) => v <= 0))
        throw Error('Invalid mass');
      if (!m.visualOnly)
        graph.boxes.push({
          buildingId: `${key}/${m.id}`,
          role: m.role ?? 'hull',
          center: place(m.at, room),
          size: m.size,
          orientation: yaw(turn + (m.turn ?? 0)),
        });
    }
    for (const pad of p.site?.ports ?? []) {
      unique(ids, pad.id);
      const [x, y, z, w] = pad.orientation,
        c = Math.cos(turn / 2),
        s = Math.sin(turn / 2);
      if (
        !validLandingClearance(pad.clearance) ||
        (pad.departure !== undefined && !finite(pad.departure)) ||
        !finite([...pad.position, ...pad.approach, x, y, z, w]) ||
        Math.abs(Math.hypot(x, y, z, w) - 1) > 0.0001
      )
        throw Error('Invalid pad');
      const berth = `${key}-${pad.id}`;
      unique(berths, berth);
      graph.ports.push({
        ...pad,
        id: berth,
        position: place([...pad.position], room),
        approach: place([...pad.approach], room),
        ...(pad.departure && { departure: place([...pad.departure], room) }),
        orientation: [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y],
      });
    }
    for (const u of [-p.width / 2, p.width / 2])
      for (const v of [2, 2 - p.length]) {
        const [x, , z] = place([u, 0, v], room);
        left = Math.min(left, x);
        right = Math.max(right, x);
        back = Math.min(back, z);
        front = Math.max(front, z);
      }
    height = Math.max(height, room.y + p.height);
  }
  if (graph.boxes.length > 512 || graph.ports.length > 32 || ends.length > 384)
    throw Error('Station budget');
  while (ends.length) {
    const e = ends.shift();
    if (!e) break;
    const [x, y, z] = e.at;
    const peers = ends.filter((b) => Math.hypot(x - b.at[0], y - b.at[1], z - b.at[2]) < 0.001);
    const b = peers[0];
    const a = e.room.plan.site?.clearance ?? portal;
    const other = b?.room.plan.site?.clearance ?? portal;
    if (b) {
      if (peers.length > 1 || e.room === b.room || Math.cos(e.turn - b.turn) > -0.999999)
        throw Error('Conflicting sockets');
      ends.splice(ends.indexOf(b), 1);
      graph.links.push({
        from: e.room.key,
        to: b.room.key,
        at: e.at,
        fromSocket: e.socket.id,
        toSocket: b.socket.id,
      });
    }
    seams.push({
      x,
      y,
      z,
      turn: e.turn,
      cap: !b,
      width: Math.max(e.socket.span, b?.socket.span ?? 0),
      height: Math.max(e.socket.height, b?.socket.height ?? 0),
      opening: { width: Math.min(a.width, other.width), height: Math.min(a.height, other.height) },
    });
  }
  return { graph, sections, seams, width: right - left, length: front - back, height };
}
export function route(graph: DestinationGraph, from: string, to: string) {
  const queue = [from],
    seen = new Map<string, string>([[from, '']]);
  for (const room of queue) {
    if (room === to) {
      const path: string[] = [];
      for (let id = room; id; id = seen.get(id) ?? '') path.unshift(id);
      return path;
    }
    for (const l of graph.links) {
      const next = l.from === room ? l.to : l.to === room ? l.from : undefined;
      if (next && !seen.has(next)) {
        seen.set(next, room);
        queue.push(next);
      }
    }
  }
  return [];
}

// Sector midline follows a chord. Entry and exit normals differ by one sector.
// The same snap logic must close the last seam to within a millimetre.
export function radial(id: string, p: KitPlan, count: number) {
  if (!Number.isInteger(count) || count < 3 || count > 48) throw Error('Invalid ring size');
  const rooms = [instance('arc-1', p)];
  for (let i = 1; i < count; i++) {
    const prior = rooms[i - 1];
    if (!prior) throw Error('Missing sector');
    rooms.push(snap(prior, 'exit', `arc-${i + 1}`, p));
  }
  const result = destination(id, rooms);
  if (result.graph.links.length !== count || result.seams.some((s) => s.cap))
    throw Error('Ring does not close');
  const center: Point = [0, 0, 0];
  for (const { at } of result.graph.links) {
    center[0] += at[0] / count;
    center[1] += at[1] / count;
    center[2] += at[2] / count;
  }
  result.graph.ringCenter = center;
  return result;
}
