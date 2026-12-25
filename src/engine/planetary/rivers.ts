import { Vector3 } from '@/engine/math/linear';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { surfaceDirection } from './coordinates';
import { clamp01, range, surfaceNoise } from './surfaceNoise';

interface RiverKnot {
  direction: Vector3;
  level: number;
  halfWidth: number;
}

interface RiverSpan {
  anchor: RiverKnot;
  end: RiverKnot;
  chord: Vector3;
  inverseLengthSquared: number;
  startMetres: number;
  length: number;
}

interface Reach {
  center: Vector3;
  radius: number;
  spans: RiverSpan[];
}

interface River {
  id: string;
  knots: RiverKnot[];
  reaches: Reach[];
  center: Vector3;
  extent: number;
}

export interface RiverSample {
  distance: number;
  level: number;
  halfWidth: number;
  fromSource: number;
}

const VALLEY_RADIUS = 1550;
const byBody = new WeakMap<CelestialDefinition, readonly River[]>();

function splinePoint(a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return new Vector3()
    .addScaledVector(a, -0.5 * t3 + t2 - 0.5 * t)
    .addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1)
    .addScaledVector(c, -1.5 * t3 + 2 * t2 + 0.5 * t)
    .addScaledVector(d, 0.5 * t3 - 0.5 * t2)
    .normalize();
}

/** Cache a smooth plan view. Grade and channel width interpolate independently of the spline. */
export function planetaryRivers(body: CelestialDefinition): readonly River[] {
  if (!body.rivers?.length) return [];
  const cached = byBody.get(body);
  if (cached) return cached;
  const rivers = body.rivers.map(({ id, nodes }): River => {
    const directions = nodes.map(({ latitude, longitude }) =>
      surfaceDirection(latitude, longitude),
    );
    const knots: RiverKnot[] = [];
    for (let i = 0; i + 1 < nodes.length; i++) {
      const start = nodes[i];
      const end = nodes[i + 1];
      const b = directions[i];
      const c = directions[i + 1];
      if (!start || !end || !b || !c) continue;
      const divisions = Math.min(72, Math.max(4, Math.ceil((b.distanceTo(c) * body.radius) / 38)));
      for (let j = 0; j < divisions; j++) {
        const t = j / divisions;
        const direction = splinePoint(directions[i - 1] ?? b, b, c, directions[i + 2] ?? c, t);
        const scale = body.radius / 77;
        const bars = surfaceNoise(
          direction.x * scale,
          direction.y * scale,
          direction.z * scale,
          (body.terrain?.seed ?? 1) + 171,
        );
        knots.push({
          direction,
          level: start.level + (end.level - start.level) * t,
          halfWidth:
            (start.width + (end.width - start.width) * t) *
            0.5 *
            (1 +
              Math.sin(Math.PI * t) * (0.14 * Math.sin(i * 1.76 + t * 6.28) + 0.42 * (bars - 0.5))),
        });
      }
    }
    const end = nodes.at(-1);
    const direction = directions.at(-1);
    if (end && direction) knots.push({ direction, level: end.level, halfWidth: end.width * 0.5 });
    const center = (knots[0]?.direction ?? new Vector3()).clone();
    const extent = knots.reduce(
      (extent, { direction, halfWidth }) =>
        Math.max(
          extent,
          center.distanceTo(direction) + Math.max(VALLEY_RADIUS, halfWidth * 4) / body.radius,
        ),
      0,
    );
    let chainage = 0;
    const spans = knots.slice(1).map((end, i): RiverSpan => {
      const anchor = knots[i] ?? end;
      const chord = end.direction.clone().sub(anchor.direction);
      const length = chord.length() * body.radius;
      const startMetres = chainage;
      chainage += length;
      return {
        startMetres,
        length,
        anchor,
        end,
        chord,
        inverseLengthSquared: 1 / Math.max(chord.lengthSq(), 1e-14),
      };
    });
    // Bound short runs of the spline so a normal stencil doesn't scan every segment.
    const reaches: Reach[] = [];
    for (let i = 0; i < spans.length; i += 8) {
      const group = spans.slice(i, i + 8);
      const midpoint = group[Math.floor(group.length / 2)]?.anchor.direction ?? center;
      const radius = group.reduce(
        (r, span) =>
          Math.max(
            r,
            midpoint.distanceTo(span.anchor.direction),
            midpoint.distanceTo(span.end.direction),
          ),
        0,
      );
      reaches.push({ center: midpoint, radius, spans: group });
    }
    return { id, knots, reaches, center, extent };
  });
  byBody.set(body, rivers);
  return rivers;
}

export function riverAt(body: CelestialDefinition, direction: Readonly<Vector3>) {
  if (!body.rivers?.length) return;
  let nearest: RiverSpan | undefined;
  let fraction = 0;
  let best = (VALLEY_RADIUS / body.radius) ** 2;
  for (const { center, extent, reaches } of planetaryRivers(body)) {
    const sourceDistance = center.distanceToSquared(direction);
    if (sourceDistance > extent * extent) continue;
    for (const reach of reaches) {
      const bound = reach.radius + Math.sqrt(best);
      if (reach.center.distanceToSquared(direction) > bound * bound) continue;
      for (const span of reach.spans) {
        const { anchor, chord, inverseLengthSquared } = span;
        const a = anchor.direction;
        const dx = direction.x - a.x;
        const dy = direction.y - a.y;
        const dz = direction.z - a.z;
        const t = clamp01((dx * chord.x + dy * chord.y + dz * chord.z) * inverseLengthSquared);
        const squared = (dx - chord.x * t) ** 2 + (dy - chord.y * t) ** 2 + (dz - chord.z * t) ** 2;
        if (squared >= best) continue;
        best = squared;
        nearest = span;
        fraction = t;
      }
    }
  }
  if (!nearest) return;
  const { anchor, end } = nearest;
  return {
    distance: Math.sqrt(best) * body.radius,
    level: anchor.level + (end.level - anchor.level) * fraction,
    halfWidth: anchor.halfWidth + (end.halfWidth - anchor.halfWidth) * fraction,
    fromSource: nearest.startMetres + nearest.length * fraction,
  };
}

/** Grade the bed in channel widths and the floodplain in metres. Only the spillway
 * has a steep throat. Its cut must meet the existing lake lip without eroding the dam. */
export function carveRiverValleys(
  body: CelestialDefinition,
  direction: Readonly<Vector3>,
  height: number,
) {
  const river = riverAt(body, direction);
  if (!river) return height;
  const { distance, halfWidth, level, fromSource } = river;
  const across = distance / halfWidth;
  const depth = Math.min(13, 3 + halfWidth * 0.13);
  if (across <= 1) return level - depth * (1 - range(0.25, 1, across));
  const bank = distance - halfWidth;
  const seed = body.terrain?.seed ?? 1;
  const { x, y, z } = direction;
  const scale = body.radius / 345;
  const fan = surfaceNoise(x * scale, y * scale, z * scale, seed + 2611);
  const reach = 1 - range(105 + 160 * fan, VALLEY_RADIUS, distance);
  const gorge = 1 - range(95, 360, fromSource - distance * 0.42);
  const blend = reach * (1 - gorge * range(1, 3.8, across));
  if (blend === 0) return height;
  const shelves = surfaceNoise(x * scale * 3.4, y * scale * 3.4, z * scale * 3.4, seed + 1803);
  const silt = (2.1 + 3.4 * shelves) * range(0, 26, bank);
  const terrace = (5 + 17 * fan) * range(34, 196, bank);
  const ribs = (shelves - 0.5) * 8 * range(15, 110, bank);
  const shoulder = Math.max(0, bank - 95) * (0.035 + 0.2 * fan);
  const floor = level + silt + terrace + ribs + shoulder;
  return height + (floor - height) * blend;
}
