import { box } from '@/engine/characters/boardingLayout';
import type { Tread } from '@/engine/characters/deck';
import type { Box } from '@/engine/physics/capsule';
import type { ConstructionData, DestinationGraph } from './destination';
import type { ElevatorPlatform } from './elevator';
import { localX, localZ, orientedBox } from './structureFrame';
import {
  type Belt,
  checkServices,
  type Occupancy,
  type Sign,
  type Utility,
} from './structureServices';

export type Point = [number, number, number];
export interface Piece {
  model: string;
  poweredBy?: Utility;
  at: Point;
  turn?: number;
  explode?: Point;
  layer?: 'roof' | 'deck';
  drive?: string;
  travel?: Point;
  /** Gate motion is independent of car motion on the same drive. */
  landing?: number;
  /** Axis-aligned full dimensions at the placement centre, in plan axes. */
  solid?: Point;
  solidOffset?: Point;
}
export interface Drive {
  id: string;
  label: string;
  kind: 'auto' | 'switch' | 'lift' | 'tram';
  tram?: { width: number; depth: number; dz: number };
  needs?: Utility[];
  at: Point;
  range: number;
  seconds: number;
  interlock?: string;
  pressureKPa?: number;
  partition?: boolean;
  /** The moving floor is owned by the lift. Don't repeat it in floor. */
  platform?: ElevatorPlatform;
}
export interface KitPlan {
  id: string;
  name: string;
  width: number;
  height: number;
  length: number;
  rise: number;
  site?: ConstructionData;
  endProfile?: { width: number; height: number };
  spawn: Point;
  spawnYaw?: number;
  floor: Tread[];
  obstacles: Box[];
  pieces: Piece[];
  drives: Drive[];
  anchors: Occupancy[];
  belts: Belt[];
  signs: Sign[];
  feeds: Utility[];
}
export function kitPlan(
  id: string,
  name: string,
  width: number,
  height: number,
  length: number,
  rise = 0,
): KitPlan {
  return {
    id,
    name,
    width,
    height,
    length,
    rise,
    spawn: [0, 0, -1],
    floor: [],
    obstacles: [],
    pieces: [],
    drives: [],
    anchors: [],
    belts: [],
    signs: [],
    feeds: [],
  };
}
export function tread(
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  grade = 0,
): Tread {
  return { x, z, height: y, width, depth, grade };
}

export const portal = { width: 4, height: 3 } as const;
export function sockets(p: KitPlan) {
  return {
    entry: { ...(p.site?.clearance ?? portal), x: 0, y: 0, z: 2, facing: 1 },
    exit: { ...(p.site?.clearance ?? portal), x: 0, y: p.rise, z: 2 - p.length, facing: -1 },
  };
}

function validPoint(v: Point) {
  return v.length === 3 && v.every(Number.isFinite);
}
function positive(v: number) {
  return Number.isFinite(v) && v > 0;
}

export function validateKit(plan: KitPlan) {
  const invalid = (reason: string) => {
    throw new RangeError(`Kit ${plan.id} / ${reason}`);
  };
  const clear = plan.site?.clearance ?? portal;
  if (
    ![plan.width, plan.length, plan.height].every(positive) ||
    !Number.isFinite(plan.rise) ||
    plan.width < clear.width ||
    plan.height < clear.height + Math.max(0, plan.rise) ||
    !validPoint(plan.spawn) ||
    !Number.isFinite(plan.spawnYaw ?? 0) ||
    (plan.endProfile &&
      (!positive(plan.endProfile.width) ||
        !positive(plan.endProfile.height) ||
        plan.endProfile.width < clear.width ||
        plan.endProfile.width > plan.width ||
        plan.endProfile.height < clear.height ||
        plan.endProfile.height > plan.height))
  )
    invalid('dimensions');
  if (
    plan.pieces.length > 128 ||
    plan.obstacles.length > 256 ||
    plan.floor.length > 128 ||
    plan.drives.length > 16
  )
    invalid('budget');
  checkServices(plan);
  const ids = new Set<string>();
  for (const d of plan.drives) {
    if (ids.has(d.id) || !d.id || !validPoint(d.at) || !positive(d.seconds) || !positive(d.range))
      invalid('drive');
    if (
      d.pressureKPa !== undefined &&
      (!d.interlock || !positive(d.pressureKPa) || d.kind !== 'switch')
    )
      invalid('chamber');
    if (
      (d.kind === 'tram') !== !!d.tram ||
      (d.tram &&
        (!positive(d.tram.depth) ||
          !positive(d.tram.width) ||
          !positive(-d.tram.dz) ||
          d.tram.depth < 1.6 ||
          d.tram.width < 1.6 ||
          -d.tram.dz / d.seconds > 15))
    )
      invalid('tram');
    ids.add(d.id);
    if (
      (d.kind === 'lift') !== !!d.platform ||
      (d.platform && ![d.platform.width, d.platform.depth, d.platform.rise].every(positive))
    )
      invalid('platform');
    const lift = d.platform;
    if (
      lift &&
      ((lift.stops !== undefined &&
        (!Number.isInteger(lift.stops) || lift.stops < 2 || lift.stops > 4)) ||
        (lift.doorSeconds !== undefined && !positive(lift.doorSeconds)) ||
        (lift.dwell !== undefined && !positive(lift.dwell)) ||
        (lift.easing !== undefined && !(lift.easing >= 0 && lift.easing <= 1)) ||
        (lift.doorEasing !== undefined &&
          !(lift.doorSeconds && lift.doorEasing >= 0 && lift.doorEasing <= 1)) ||
        (!lift.doorSeconds && (lift.stops || lift.dwell || lift.easing)))
    )
      invalid('elevator');
  }
  for (const item of plan.pieces) {
    if (
      !item.model ||
      !validPoint(item.at) ||
      !Number.isFinite(item.turn ?? 0) ||
      (item.explode && !validPoint(item.explode)) ||
      (item.solidOffset && (!item.solid || !validPoint(item.solidOffset))) ||
      (item.solid && (!validPoint(item.solid) || !item.solid.every(positive)))
    )
      invalid('piece');
    if (item.drive ? !ids.has(item.drive) || !item.travel || !validPoint(item.travel) : item.travel)
      invalid('motion');
    if (item.landing !== undefined) {
      const lift = plan.drives.find((d) => d.id === item.drive)?.platform;
      if (
        !lift?.doorSeconds ||
        !Number.isInteger(item.landing) ||
        item.landing < 0 ||
        item.landing >= (lift.stops ?? 2)
      )
        invalid('landing');
    }
  }
  for (const { center: c, half: h } of plan.obstacles)
    if (![c.x, c.y, c.z].every(Number.isFinite) || ![h.x, h.y, h.z].every(positive))
      invalid('collision');
  for (const f of plan.floor)
    if (
      ![f.x, f.z, f.height, f.grade].every(Number.isFinite) ||
      ![f.width, f.depth].every(positive) ||
      Math.abs(f.grade) > 0.57735
    )
      invalid('tread');
  if (!plan.site?.openings)
    for (const s of Object.values(sockets(plan))) {
      if (
        !plan.floor.some(
          (f) =>
            Math.abs(f.x) + s.width / 2 <= f.width / 2 + 1e-6 &&
            Math.abs(f.z - s.z) <= f.depth / 2 + 1e-6 &&
            Math.abs(f.height - f.grade * (s.z - f.z) - s.y) < 1e-5,
        )
      )
        invalid('unsupported socket');
    }
  return plan;
}

export interface Section {
  key?: string;
  turn?: number;
  plan: KitPlan;
  x: number;
  y: number;
  z: number;
}
export interface Seam {
  turn?: number;
  opening?: { width: number; height: number };
  x: number;
  z: number;
  y: number;
  width: number;
  height: number;
  cap: boolean;
}
export function joinKits(plans: readonly KitPlan[]) {
  if (!plans.length || plans.length > 9 || new Set(plans.map((p) => p.id)).size !== plans.length)
    throw new RangeError('Invalid kit sequence');
  let y = 0,
    z = 0;
  const sections: Section[] = [],
    seams: Seam[] = [];
  for (const plan of plans) {
    validateKit(plan);
    const previous = sections.at(-1)?.plan;
    const { entry, exit } = sockets(plan);
    // A single transverse bulkhead belongs to the join, never both rooms.
    seams.push({
      x: 0,
      y,
      z: z + entry.z,
      width: Math.max(
        plan.endProfile?.width ?? plan.width,
        previous?.endProfile?.width ?? previous?.width ?? 0,
      ),
      height: Math.max(
        plan.endProfile?.height ?? plan.height,
        previous?.endProfile?.height ?? (previous ? previous.height - previous.rise : 0),
      ),
      ...(plan.site?.clearance ? { opening: plan.site.clearance } : {}),
      cap: !previous,
    });
    sections.push({ plan, x: 0, y, z });
    y += exit.y - entry.y;
    z += exit.z - entry.z;
  }
  const last = sections.at(-1)?.plan;
  if (!last) throw new RangeError('Empty assembly');
  seams.push({
    x: 0,
    y,
    z: z + 2,
    width: last.endProfile?.width ?? last.width,
    height: last.endProfile?.height ?? last.height - last.rise,
    ...(last.site?.clearance ? { opening: last.site.clearance } : {}),
    cap: true,
  });
  return {
    sections,
    seams,
    length: -z,
    width: Math.max(...plans.map((p) => p.width)),
    height: Math.max(...sections.map((s) => s.y + s.plan.height)),
  };
}
export type Assembly = ReturnType<typeof joinKits> & {
  graph?: DestinationGraph;
  districts?: { start: number; label: string }[];
};
export function locatedSection(assembly: Assembly, x: number, z: number, y?: number) {
  if (assembly.graph)
    return assembly.sections.find((s) => {
      const u = localX(x - s.x, z - s.z, s.turn),
        v = localZ(x - s.x, z - s.z, s.turn);
      return (
        Math.abs(u) <= s.plan.width / 2 + 0.001 &&
        v <= 2.001 &&
        v >= 2 - s.plan.length - 0.001 &&
        (y === undefined ||
          (y < s.y + s.plan.height &&
            (y >= s.y - 0.25 ||
              s.plan.floor.some(
                (f) =>
                  y >= s.y + f.height - 0.25 &&
                  Math.abs(u - f.x) <= f.width / 2 &&
                  Math.abs(v - f.z) <= f.depth / 2,
              ))))
      );
    });
  return assembly.sections.find(
    (s) =>
      Math.abs(x - s.x) <= s.plan.width / 2 + 0.001 &&
      z <= s.z + 2.001 &&
      z >= s.z + 2 - s.plan.length - 0.001,
  );
}
export function seamBoxes({ x, y, z, width, height, cap, turn, opening = portal }: Seam): Box[] {
  if (turn)
    return seamBoxes({ x: 0, y: 0, z: 0, width, height, cap, opening }).map((b) =>
      orientedBox(b, { x, y, z, turn }),
    );
  if (cap) return [box(x, y + height / 2, z, width, height, 0.12)];
  const result: Box[] = [];
  const span = (width - opening.width) / 2;
  if (span > 0)
    for (const side of [-1, 1])
      result.push(
        box(x + (side * (span + opening.width)) / 2, y + height / 2, z, span, height, 0.12),
      );
  if (height > opening.height)
    result.push(
      box(x, y + (height + opening.height) / 2, z, opening.width, height - opening.height, 0.12),
    );
  return result;
}
