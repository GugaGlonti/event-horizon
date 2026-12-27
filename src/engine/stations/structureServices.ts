import type { VectorLike } from '@/engine/math/linear';
import { place } from './structureFrame';
import type { Assembly, KitPlan, Point } from './structureKit';

export const utilities = ['power', 'water', 'air'] as const;
export type Utility = (typeof utilities)[number];
export interface Occupancy {
  id: string;
  label: string;
  kind: 'sit' | 'sleep' | 'use' | 'staff' | 'switch';
  /** Walkable approach and optional furniture surface, both in section coordinates. */
  at: Point;
  range: number;
  pose?: Point;
  yaw?: number;
  needs?: Utility[];
  circuit?: Utility;
  result?: string;
}
export interface Belt {
  at: Point;
  width: number;
  depth: number;
  speed: number;
}
export interface Sign {
  text: string;
  at: Point;
  turn?: number;
  width?: number;
}
export function checkServices(p: KitPlan) {
  const ids = new Set<string>();
  const valid = (pt: Point) => pt.length === 3 && pt.every(Number.isFinite);
  if (p.anchors.length > 64 || p.signs.length > 24 || p.belts.length > 8)
    throw new RangeError('Fixture budget');
  if (
    new Set(p.feeds).size !== p.feeds.length ||
    p.feeds.some((u) => !utilities.includes(u)) ||
    p.drives.some((d) => d.needs?.some((u) => !utilities.includes(u))) ||
    p.pieces.some((piece) => piece.poweredBy !== undefined && !utilities.includes(piece.poweredBy))
  )
    throw new RangeError('Invalid utility connection');
  for (const a of p.anchors) {
    if (
      !a.id ||
      ids.has(a.id) ||
      !valid(a.at) ||
      !Number.isFinite(a.range) ||
      a.range <= 0 ||
      !Number.isFinite(a.yaw ?? 0) ||
      (a.pose && !valid(a.pose)) ||
      ((a.kind === 'sit' || a.kind === 'sleep') && !a.pose) ||
      (a.kind === 'switch' && (!a.circuit || !p.feeds.includes(a.circuit))) ||
      a.needs?.some((u) => !utilities.includes(u))
    )
      throw new RangeError('Invalid occupancy anchor');
    ids.add(a.id);
  }
  for (const s of p.signs)
    if (
      !s.text ||
      !valid(s.at) ||
      !Number.isFinite(s.turn ?? 0) ||
      !Number.isFinite(s.width ?? 2) ||
      (s.width ?? 2) <= 0
    )
      throw new RangeError('Invalid sign');
  for (const b of p.belts)
    if (
      !valid(b.at) ||
      ![b.width, b.depth].every((n) => Number.isFinite(n) && n > 0) ||
      !Number.isFinite(b.speed) ||
      Math.abs(b.speed) > 3
    )
      throw new RangeError('Invalid belt');
}
export function stationServices(assembly: Assembly) {
  const stations = assembly.sections.flatMap((s) =>
    s.plan.anchors.map((a) => ({
      ...a,
      ...(a.yaw === undefined ? {} : { yaw: a.yaw + (s.turn ?? 0) }),
      key: `${s.key ?? s.plan.id}/${a.id}`,
      at: place(a.at, s),
      target: place(a.pose ?? a.at, s),
      occupant: '',
    })),
  );
  const belts = assembly.sections.flatMap((s) =>
    s.plan.belts.map((b) => ({ ...b, turn: s.turn ?? 0, at: place(b.at, s) })),
  );
  const feeds = assembly.sections.flatMap((s) => s.plan.feeds);
  // Isolated demos have a bench supply. A connected generator supplies the site bus.
  const online = {
    power: !feeds.length || feeds.includes('power'),
    water: !feeds.length || feeds.includes('water'),
    air: !feeds.length || feeds.includes('air'),
  };
  const powered = (u: Utility) => online[u] && (u === 'power' || online.power);
  type Station = (typeof stations)[number];
  let active: Station | undefined;
  let notice = '',
    remaining = 0;
  function reserve(key: string, actor: string) {
    const spot = stations.find((s) => s.key === key);
    if (!actor || !spot || spot.occupant || spot.needs?.some((u) => !powered(u))) return false;
    spot.occupant = actor;
    return true;
  }
  function release(key: string, actor: string) {
    const spot = stations.find((s) => s.key === key);
    if (!actor || !spot || spot.occupant !== actor) return false;
    spot.occupant = '';
    return true;
  }
  function near(p: VectorLike, limit = Infinity) {
    let candidate: Station | undefined;
    for (const a of stations) {
      if (a.kind === 'staff') continue;
      const d = Math.hypot(p.x - a.at[0], p.y - a.at[1], p.z - a.at[2]);
      if (d <= a.range && d < limit) {
        candidate = a;
        limit = d;
      }
    }
    return candidate;
  }
  function say(text: string) {
    notice = text;
    remaining = 2.4;
  }
  function activate(spot: Station) {
    const missing = spot.needs?.find((u) => !powered(u));
    if (missing) {
      say(`${missing} offline`);
      return;
    }
    if (!reserve(spot.key, 'pilot')) {
      say('Occupied');
      return;
    }
    if (spot.circuit && spot.kind === 'switch') {
      const u = spot.circuit;
      online[u] = !online[u];
      say(spot.label + (online[u] ? ' enabled' : ' disabled'));
      release(spot.key, 'pilot');
    } else active = spot;
  }
  function leave() {
    if (active) release(active.key, 'pilot');
    active = undefined;
  }
  function tick(dt: number) {
    remaining = Math.max(0, remaining - dt);
    if (active?.needs?.some((u) => !powered(u))) leave();
  }
  return {
    stations,
    belts,
    online,
    powered,
    reserve,
    release,
    near,
    activate,
    leave,
    say,
    tick,
    get active() {
      return active;
    },
    get message() {
      return remaining > 0 ? notice : '';
    },
  };
}
