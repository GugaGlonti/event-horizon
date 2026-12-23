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
const chartViewport = { x: 0, y: 0, width: chartWidth, height: chartHeight };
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
  const move = `M${start.x} ${start.y}`;
  return {
    segments: sampled,
    move,
    distance,
    path: move + sampled.map((segment) => segment.command).join(''),
    start,
    end,
  };
}

type ChartRoute = NonNullable<ReturnType<typeof galaxyChartRoute>>;

/** Use an exact curve prefix for the trail and put the marker at its endpoint. */
export function traveledChartRoute(route: ChartRoute, progress: number) {
  if (progress <= 0) return { path: route.move, point: route.start };
  if (progress >= 1) return { path: route.path, point: route.end };
  const distance = progress * route.distance;
  let path = route.move;
  for (const segment of route.segments) {
    if (distance < segment.endDistance) {
      let before = segment.lengths[0];
      for (const [index, length] of segment.lengths.entries()) {
        if (length > before && distance <= length) {
          const fraction = (distance - before) / (length - before);
          const partial = prefix(segment, (index - 1 + fraction) / samplesPerSegment);
          return { path: path + segmentPath(partial), point: partial.end };
        }
        before = length;
      }
    }
    path += segment.command;
  }
  return { path: route.path, point: route.end };
}

/** Rotate the live chart as a unit so the course points up, regardless of galactic bearing. */
export function orientChartRoute(route: ChartRoute) {
  const heading = Math.atan2(route.end.y - route.start.y, route.end.x - route.start.x);
  const angle = -Math.PI / 2 - heading;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const offsetX = -cos * route.start.x + sin * route.start.y;
  const offsetY = -sin * route.start.x - cos * route.start.y;
  const project = ({ x, y }: ChartPoint): ChartPoint => ({
    x: cos * x - sin * y + offsetX,
    y: sin * x + cos * y + offsetY,
  });
  // A curve stays inside the convex hull of its controls. Leave room for the endpoint labels.
  const points = route.segments.flatMap(({ start, first, second, end }) =>
    [start, first, second, end].map(project),
  );
  const length = segmentDistance(route.start, route.end);
  const sidePadding = Math.max(116, length * 0.3);
  const courseLeft = Math.min(...points.map((point) => point.x));
  const courseRight = Math.max(...points.map((point) => point.x));
  const x = courseLeft - sidePadding;
  const y = Math.min(...points.map((point) => point.y)) - 72;
  const right = courseRight + sidePadding;
  const bottom = Math.max(...points.map((point) => point.y)) + Math.max(90, length * 0.18);
  return {
    project,
    transform: `matrix(${cos} ${sin} ${-sin} ${cos} ${offsetX} ${offsetY})`,
    viewport: { x, y, width: right - x, height: bottom - y },
    courseLeft,
    courseRight,
  };
}

export function chartPointStyle({ x, y }: ChartPoint, viewport = chartViewport) {
  return {
    left: `${(100 * (x - viewport.x)) / viewport.width}%`,
    top: `${(100 * (y - viewport.y)) / viewport.height}%`,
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

/** Frame the entire course across the chart when it fits. Follow the ship on wider courses. */
export function horizontalChartPan(
  shipX: number,
  viewportWidth: number,
  courseLeft = shipX,
  courseRight = shipX,
) {
  const left = viewportWidth * 0.28;
  const right = viewportWidth * 0.8;
  const shipPan = Math.max(left, Math.min(shipX, right)) - shipX;
  const margin = Math.min(20, viewportWidth * 0.08);
  const minPan = margin - courseLeft;
  const maxPan = viewportWidth - margin - courseRight;
  return minPan <= maxPan ? Math.max(minPan, Math.min(shipPan, maxPan)) : shipPan;
}

/** Distance progress, independent of alignment time, entry animation and arrival readiness waits. */
export function hyperspaceLaneProgress(traveled: number, distance: number) {
  if (!Number.isFinite(traveled) || !Number.isFinite(distance) || distance <= 0) return 0;
  return Math.max(0, Math.min(1, traveled / distance));
}
