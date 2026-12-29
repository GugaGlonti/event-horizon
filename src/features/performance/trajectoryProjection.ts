import { Vector3 } from '@/engine/math/linear';
import type { Flight, Observation, Position } from './trajectory';

export const views = {
  '3D': { yaw: -0.58, tilt: 0.48 },
  Top: { yaw: 0, tilt: Math.PI / 2 },
  Side: { yaw: 0, tilt: 0 },
};

// An orthographic view with one scale for all three axes. Keep the saved system
// coordinates intact, using the last point as the origin of the inspection grid.
export function projectTrack(
  flight: Flight,
  rows: Observation[],
  { yaw, tilt }: { yaw: number; tilt: number },
) {
  const first = rows[0],
    last = rows.at(-1);
  if (!first || !last) return;
  const dock = flight === 'surface';
  const end = new Vector3(...last.to);
  // Pelagos centre in the 13.11 recordings. Loading the live world here would
  // tie historical views to the current catalogue and pull flight code into the archive.
  const up = dock
    ? end
        .clone()
        .sub(new Vector3(2_340_000, 0, 0))
        .normalize()
    : new Vector3(0, 1, 0);
  const across = new Vector3().crossVectors(end.clone().sub(new Vector3(...first.from)), up);
  if (across.lengthSq() < 1e-8) across.crossVectors(new Vector3(0, 0, 1), up);
  across.normalize();
  const along = new Vector3().crossVectors(up, across);
  function local(position: Position) {
    const v = new Vector3(...position).sub(end);
    return new Vector3(v.dot(along), v.dot(up), v.dot(across));
  }
  const points = rows.map((r) => local(r.from));
  if (dock) points.push(local(last.to));
  // Keep the grid bounded even for an unexpectedly long recording.
  const span = Math.max(...points.map((p) => p.length()));
  const step = Math.max(flight === 'takeoff' ? 25 : 50, Math.ceil(span / 1250) * 25);
  const range = (axis: 'x' | 'y' | 'z') => {
    const values = points.map((p) => p[axis]);
    const low = Math.floor(Math.min(...values) / step) * step;
    const high = Math.ceil(Math.max(...values) / step) * step;
    return { low, high: Math.max(low + step, high) };
  };
  const x = range('x'),
    y = range('y'),
    z = range('z');
  z.low = Math.min(z.low, -step);
  z.high = Math.max(z.high, step);
  const side = tilt === 0;
  const grid: [Vector3, Vector3][] = [];
  const v = side ? y : z;
  const ground = (a: number, b: number) => (side ? new Vector3(a, b, 0) : new Vector3(a, y.low, b));
  for (let i = x.low; i <= x.high; i += step) grid.push([ground(i, v.low), ground(i, v.high)]);
  for (let i = v.low; i <= v.high; i += step) grid.push([ground(x.low, i), ground(x.high, i)]);
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  function rotate(p: Vector3) {
    const z = p.z * cos - p.x * sin;
    return new Vector3(
      p.x * cos + p.z * sin,
      z * Math.sin(tilt) - p.y * Math.cos(tilt),
      z * Math.cos(tilt) + p.y * Math.sin(tilt),
    );
  }
  const bounds = points.concat(grid.flat()).map(rotate);
  const xs = bounds.map((p) => p.x),
    ys = bounds.map((p) => p.y);
  const dx = Math.max(...xs) - Math.min(...xs),
    dy = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min(640 / Math.max(dx, 1), 270 / Math.max(dy, 1));
  const cx = Math.min(...xs) + dx / 2,
    cy = Math.min(...ys) + dy / 2;
  function project(v: Vector3) {
    const p = rotate(v);
    return p.set(380 + (p.x - cx) * scale, 180 + (p.y - cy) * scale, p.z);
  }
  const floor = (p: Vector3) => project(new Vector3(p.x, y.low, p.z));
  const segments = rows.map((r, i) => {
    const p = local(r.from),
      prev = points[i - 1],
      next = points[i + 1];
    const from = dock || !prev ? p : p.clone().lerp(prev, 0.5);
    const to = dock ? local(r.to) : next ? p.clone().lerp(next, 0.5) : p;
    const marker = local(r.position);
    return {
      row: r,
      from: project(from),
      to: project(to),
      marker: project(marker),
      base: floor(marker),
    };
  });
  return {
    step,
    segments,
    grid: grid.map(([a, b]) => [project(a), project(b)] as const),
    path: points.map(project),
    floor: points.map(floor),
    drops: points
      .filter((_, i) => i % Math.ceil(points.length / 9) === 0 || i === points.length - 1)
      .map((p) => [project(p), floor(p)] as const),
  };
}

export function nearestSegment(
  segments: NonNullable<ReturnType<typeof projectTrack>>['segments'],
  x: number,
  y: number,
) {
  let distance = 24,
    selected: number | undefined;
  for (const { from, to, row } of segments) {
    const dx = to.x - from.x,
      dy = to.y - from.y;
    const t = Math.max(
      0,
      Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1)),
    );
    const d = Math.hypot(x - from.x - t * dx, y - from.y - t * dy);
    if (d < distance) {
      distance = d;
      selected = row.sample;
    }
  }
  return selected;
}
