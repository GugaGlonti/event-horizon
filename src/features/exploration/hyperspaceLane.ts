import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import {
  type ChartPoint,
  chartCornerRadius,
  shortestChartPath,
} from '@/features/exploration/chartRouting';

type ChartSystem = Pick<StarSystemDefinition, 'id' | 'chartPosition'>;
type ChartViewport = { x: number; y: number; width: number; height: number };
type ChartSegment = { start: ChartPoint; first: ChartPoint; second: ChartPoint; end: ChartPoint };

const chartWidth = 1000;
const chartHeight = 600;
export const GALAXY_CHART_VIEW_BOX = `0 0 ${chartWidth} ${chartHeight}`;
const samplesPerSegment = 12;

export function galaxyChartPoint(system: ChartSystem): ChartPoint {
  return {
    x: system.chartPosition[0] * (chartWidth / 100),
    y: system.chartPosition[1] * (chartHeight / 100),
  };
}

function interpolate(start: ChartPoint, end: ChartPoint, progress: number): ChartPoint {
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  };
}

function segmentDistance(start: ChartPoint, end: ChartPoint) {
  return Math.hypot(end.x - start.x, end.y - start.y);
}

function line(start: ChartPoint, end: ChartPoint): ChartSegment {
  return {
    start,
    first: interpolate(start, end, 1 / 3),
    second: interpolate(start, end, 2 / 3),
    end,
  };
}

function roundedPath(start: ChartPoint, end: ChartPoint, points: readonly ChartPoint[]) {
  const segments: ChartSegment[] = [];
  let legStart = start;
  for (const [index, corner] of points.entries()) {
    const before = points[index - 1];
    const after = points[index + 1];
    if (!before || !after) continue;
    const approach = segmentDistance(corner, before);
    const departure = segmentDistance(corner, after);
    const radius = Math.min(chartCornerRadius, approach / 3, departure / 3);
    const entry = interpolate(corner, before, radius / approach);
    const exit = interpolate(corner, after, radius / departure);
    segments.push(line(legStart, entry), {
      start: entry,
      first: interpolate(entry, corner, 2 / 3),
      second: interpolate(exit, corner, 2 / 3),
      end: exit,
    });
    legStart = exit;
  }
  segments.push(line(legStart, end));
  return segments;
}

function prefix({ start, first, second, end }: ChartSegment, progress: number): ChartSegment {
  const a = interpolate(start, first, progress);
  const b = interpolate(first, second, progress);
  const c = interpolate(second, end, progress);
  const d = interpolate(a, b, progress);
  return { start, first: a, second: d, end: interpolate(d, interpolate(b, c, progress), progress) };
}

function segmentPath({ first, second, end }: ChartSegment) {
  return `C${first.x} ${first.y} ${second.x} ${second.y} ${end.x} ${end.y}`;
}

function segmentHeading({ start, first, second, end }: ChartSegment, progress: number) {
  const before = (1 - progress) ** 2;
  const middle = 2 * progress * (1 - progress);
  const after = progress ** 2;
  const x =
    before * (first.x - start.x) + middle * (second.x - first.x) + after * (end.x - second.x);
  const y =
    before * (first.y - start.y) + middle * (second.y - first.y) + after * (end.y - second.y);
  return Math.atan2(y, x);
}

/** Plan in chart space. Galactic heading, timing, and travel permissions use the engine route. */
export function galaxyChartRoute(
  source: ChartSystem,
  destination: ChartSystem,
  systems: readonly ChartSystem[],
) {
  const start = galaxyChartPoint(source);
  const end = galaxyChartPoint(destination);
  if (source.id === destination.id) return null;
  // Plan in a stable direction so the return course retraces the same bends.
  const reverse = start.x > end.x || (start.x === end.x && start.y > end.y);
  const waypoints = shortestChartPath(
    reverse ? end : start,
    reverse ? start : end,
    systems
      .filter((system) => system.id !== source.id && system.id !== destination.id)
      .map(galaxyChartPoint),
  );
  if (!waypoints) return null;
  const segments = roundedPath(reverse ? end : start, reverse ? start : end, waypoints);
  const [leg] = segments;
  if (leg && segments.length === 1) {
    const length = segmentDistance(leg.start, leg.end);
    if (!length) return null;
    // A mirrored pair of cubic controls moves the curve by less than a third of their offset.
    const bend = Math.min(length * 0.18, chartCornerRadius * 3) / length;
    const offsetX = (leg.end.y - leg.start.y) * bend;
    const offsetY = (leg.start.x - leg.end.x) * bend;
    leg.first.x += offsetX;
    leg.first.y += offsetY;
    leg.second.x -= offsetX;
    leg.second.y -= offsetY;
  }
  if (reverse) {
    segments.reverse();
    for (const segment of segments) {
      [segment.start, segment.end] = [segment.end, segment.start];
      [segment.first, segment.second] = [segment.second, segment.first];
    }
  }

  // Length samples make light-year progress advance evenly through short bends and long legs.
  let distance = 0;
  let last = start;
  const sampled = segments.map((segment) => {
    const lengths: [number, ...number[]] = [distance];
    for (let sample = 1; sample <= samplesPerSegment; sample += 1) {
      const point =
        sample === samplesPerSegment
          ? segment.end
          : prefix(segment, sample / samplesPerSegment).end;
      distance += segmentDistance(last, point);
      last = point;
      lengths.push(distance);
    }
    return { ...segment, lengths, endDistance: distance, command: segmentPath(segment) };
  });
  const first = sampled[0];
  const lastSegment = sampled.at(-1);
  if (!first || !lastSegment) return null;
  const move = `M${start.x} ${start.y}`;
  return {
    segments: sampled,
    move,
    distance,
    path: move + sampled.map((segment) => segment.command).join(''),
    start,
    end,
    startHeading: segmentHeading(first, 0),
    endHeading: segmentHeading(lastSegment, 1),
  };
}

export type ChartRoute = NonNullable<ReturnType<typeof galaxyChartRoute>>;

interface ChartRouteLocation {
  segmentIndex: number;
  parameter: number;
}

export interface ChartCourseSample extends ChartRouteLocation, ChartPoint {
  heading: number;
}

function locateChartRoute(route: ChartRoute, distance: number, out: ChartRouteLocation) {
  for (let index = 0; index < route.segments.length; index += 1) {
    const segment = route.segments[index];
    if (!segment || distance >= segment.endDistance) continue;
    let before = segment.lengths[0];
    for (let step = 1; step < segment.lengths.length; step += 1) {
      const length = segment.lengths[step];
      if (length === undefined) break;
      if (length > before && distance <= length) {
        out.segmentIndex = index;
        out.parameter = (step - 1 + (distance - before) / (length - before)) / samplesPerSegment;
        return;
      }
      before = length;
    }
  }
  out.segmentIndex = route.segments.length - 1;
  out.parameter = 1;
}

/** Sample the same distance lookup as the map, continuing along the final tangent beyond arrival. */
export function sampleChartCourse(route: ChartRoute, distance: number, out: ChartCourseSample) {
  locateChartRoute(route, Math.max(0, distance), out);
  const segment = route.segments[out.segmentIndex];
  if (!segment || distance >= route.distance) {
    const remaining = Math.max(0, distance - route.distance);
    out.heading = route.endHeading;
    out.x = route.end.x + Math.cos(out.heading) * remaining;
    out.y = route.end.y + Math.sin(out.heading) * remaining;
    return;
  }
  const t = out.parameter;
  const s = 1 - t;
  const a = s ** 3;
  const b = 3 * s * s * t;
  const c = 3 * s * t * t;
  const d = t ** 3;
  out.x = a * segment.start.x + b * segment.first.x + c * segment.second.x + d * segment.end.x;
  out.y = a * segment.start.y + b * segment.first.y + c * segment.second.y + d * segment.end.y;
  out.heading = segmentHeading(segment, t);
}

/** Sample the exact trail prefix, position, and forward tangent at the traveled distance. */
export function traveledChartRoute(route: ChartRoute, progress: number) {
  if (progress <= 0) return { path: route.move, point: route.start, heading: route.startHeading };
  if (progress >= 1) return { path: route.path, point: route.end, heading: route.endHeading };
  const location = { segmentIndex: 0, parameter: 0 };
  locateChartRoute(route, progress * route.distance, location);
  const segment = route.segments[location.segmentIndex];
  if (!segment) return { path: route.path, point: route.end, heading: route.endHeading };
  const partial = prefix(segment, location.parameter);
  const traveled = route.segments.slice(0, location.segmentIndex).map((part) => part.command);
  return {
    path: route.move + traveled.join('') + segmentPath(partial),
    point: partial.end,
    heading: segmentHeading(segment, location.parameter),
  };
}

/** Frame the entire course along its overall bearing to choose a stable follow zoom. */
export function frameChartCourse(route: ChartRoute) {
  const heading = Math.atan2(route.end.y - route.start.y, route.end.x - route.start.x);
  const { project } = headingUpChartView(route.start, heading, { x: 0, y: 0 }, 1);
  // A curve stays inside the convex hull of its controls. Leave room for the nearby systems.
  const points = route.segments.flatMap(({ start, first, second, end }) =>
    [start, first, second, end].map((point) => project(point)),
  );
  const length = segmentDistance(route.start, route.end);
  const sidePadding = Math.max(116, length * 0.3);
  const x = Math.min(...points.map((point) => point.x)) - sidePadding;
  const y = Math.min(...points.map((point) => point.y)) - 72;
  const right = Math.max(...points.map((point) => point.x)) + sidePadding;
  const bottom = Math.max(...points.map((point) => point.y)) + Math.max(90, length * 0.18);
  return { project, viewport: { x, y, width: right - x, height: bottom - y } };
}

/** Place the ship at a fixed screen point and rotate its direction of travel to the top. */
export function headingUpChartView(
  ship: ChartPoint,
  heading: number,
  anchor: ChartPoint,
  scale: number,
) {
  const angle = -Math.PI / 2 - heading;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const offsetX = anchor.x - cos * ship.x + sin * ship.y;
  const offsetY = anchor.y - sin * ship.x - cos * ship.y;
  const project = ({ x, y }: ChartPoint, out: ChartPoint = { x: 0, y: 0 }) => {
    out.x = cos * x - sin * y + offsetX;
    out.y = sin * x + cos * y + offsetY;
    return out;
  };
  return {
    project,
    transform: `matrix(${cos} ${sin} ${-sin} ${cos} ${offsetX} ${offsetY})`,
  };
}

export function insideChartViewport({ x, y }: ChartPoint, viewport: ChartViewport) {
  const labelMargin = 36;
  return (
    x > viewport.x + labelMargin &&
    x < viewport.x + viewport.width - labelMargin &&
    y > viewport.y + labelMargin &&
    y < viewport.y + viewport.height - labelMargin
  );
}

/** Distance progress, independent of alignment time, entry animation and arrival readiness waits. */
export function hyperspaceLaneProgress(traveled: number, distance: number) {
  if (!Number.isFinite(traveled) || !Number.isFinite(distance) || distance <= 0) return 0;
  return Math.max(0, Math.min(1, traveled / distance));
}
