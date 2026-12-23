import { describe, expect, it } from 'vitest';
import { SYSTEMS } from '@/features/exploration/data/systems';
import {
  chartPointStyle,
  galaxyChartPoint,
  galaxyChartRoute,
  horizontalChartPan,
  hyperspaceLaneProgress,
  insideChartViewport,
  orientChartRoute,
  traveledChartRoute,
} from '@/features/exploration/hyperspaceLane';

function system(id: string) {
  const match = SYSTEMS.find((candidate) => candidate.id === id);
  if (!match) throw new Error(`Missing system ${id}`);
  return match;
}

describe('shared galaxy chart routes', () => {
  it('connects each catalogue pair and retraces the same path on the return course', () => {
    for (const source of SYSTEMS) {
      for (const destination of SYSTEMS) {
        if (source.id === destination.id) continue;
        const route = galaxyChartRoute(source, destination, SYSTEMS);
        const reverse = galaxyChartRoute(destination, source, SYSTEMS);
        if (!route || !reverse) throw new Error(`No route from ${source.id} to ${destination.id}`);
        expect(chartPointStyle(route.start)).toEqual({
          left: `${source.chartPosition[0]}%`,
          top: `${source.chartPosition[1]}%`,
        });
        expect(route.end).toEqual(galaxyChartPoint(destination));
        expect(route.distance).toBeCloseTo(reverse.distance);
        const view = orientChartRoute(route);
        const departure = view.project(route.start);
        const arrival = view.project(route.end);
        expect(departure.x).toBeCloseTo(arrival.x);
        expect(departure.y).toBeGreaterThan(arrival.y);
        for (const progress of [0.2, 0.5, 0.8]) {
          const outward = traveledChartRoute(route, progress).point;
          const inward = traveledChartRoute(reverse, 1 - progress).point;
          expect(outward.x).toBeCloseTo(inward.x);
          expect(outward.y).toBeCloseTo(inward.y);
          const point = view.project(outward);
          expect(insideChartViewport(point, view.viewport)).toBe(true);
          expect(Math.hypot(point.x - departure.x, point.y - departure.y)).toBeCloseTo(
            Math.hypot(outward.x - route.start.x, outward.y - route.start.y),
          );
        }
      }
    }
  });

  it('bends around Vesper and Umbra when plotting Pelagia to Nivalis', () => {
    const route = galaxyChartRoute(system('pelagia'), system('nivalis'), SYSTEMS);
    if (!route) throw new Error('Missing course.');
    expect(route.segments.length).toBeGreaterThan(1);
    const view = orientChartRoute(route);
    const obstacles = [system('vesper'), system('umbra-system')].map(galaxyChartPoint);
    expect(
      obstacles.every((point) => insideChartViewport(view.project(point), view.viewport)),
    ).toBe(true);
    expect(
      insideChartViewport(view.project(galaxyChartPoint(system('elysion'))), view.viewport),
    ).toBe(false);

    for (let frame = 1; frame <= 100; frame += 1) {
      const { point } = traveledChartRoute(route, frame / 100);
      expect(
        obstacles.some(
          ({ x, y }) => Math.abs(x - point.x) < 56 && point.y > y - 48 && point.y < y + 72,
        ),
      ).toBe(false);
    }
  });

  it('keeps nearby systems behind the departure point in the rotated crop', () => {
    const source = { id: 'source', chartPosition: [30, 50] as const };
    const destination = { id: 'destination', chartPosition: [70, 50] as const };
    const behind = { id: 'behind', chartPosition: [26, 63] as const };
    const route = galaxyChartRoute(source, destination, [source, destination, behind]);
    if (!route) throw new Error('Missing course.');
    const view = orientChartRoute(route);
    const point = view.project(galaxyChartPoint(behind));
    expect(point.y).toBeGreaterThan(view.project(route.start).y);
    expect(insideChartViewport(point, view.viewport)).toBe(true);
  });

  it('can turn both ways to thread through several intervening systems', () => {
    const route = galaxyChartRoute(system('aether'), system('nivalis'), SYSTEMS);
    if (!route) throw new Error('Missing course.');
    let last = route.start;
    let lastBearing = 0;
    const turns: number[] = [];
    for (let step = 1; step <= 100; step += 1) {
      const { point } = traveledChartRoute(route, step / 100);
      const bearing = Math.atan2(point.y - last.y, point.x - last.x);
      if (step > 1) turns.push(Math.sin(bearing - lastBearing));
      lastBearing = bearing;
      last = point;
    }
    expect(Math.max(...turns)).toBeGreaterThan(0.01);
    expect(Math.min(...turns)).toBeLessThan(-0.01);
  });

  it('uses the traveled portion of the course and returns the full path at arrival', () => {
    const route = galaxyChartRoute(system('pelagia'), system('nivalis'), SYSTEMS);
    if (!route) throw new Error('Missing course.');
    expect(traveledChartRoute(route, 0)).toEqual({ path: route.move, point: route.start });
    expect(traveledChartRoute(route, 1)).toEqual({ path: route.path, point: route.end });
    const half = traveledChartRoute(route, 0.5);
    expect(half.point).not.toEqual(route.start);
    expect(half.path.endsWith(`${half.point.x} ${half.point.y}`)).toBe(true);
  });

  it('pans either way when a wide bend takes the ship beyond the viewport', () => {
    const width = 450;
    const height = 1000;
    const first = system('solara');
    const second = system('ignis');
    const outward = galaxyChartRoute(first, second, SYSTEMS);
    const inward = galaxyChartRoute(second, first, SYSTEMS);
    if (!outward || !inward) throw new Error('Missing course.');
    const shipPosition = (route: typeof outward, progress: number) => {
      const { project, viewport } = orientChartRoute(route);
      const plotWidth = Math.max(width, (1.35 * height * viewport.width) / viewport.height);
      const point = project(traveledChartRoute(route, progress).point);
      return width * 0.66 + (point.x / viewport.width) * plotWidth;
    };

    const rightBend = shipPosition(outward, 0.59);
    const leftBend = shipPosition(inward, 0.41);
    expect(rightBend).toBeGreaterThan(width);
    expect(leftBend).toBeLessThan(0);
    expect(rightBend + horizontalChartPan(rightBend, width)).toBeCloseTo(width * 0.8);
    expect(leftBend + horizontalChartPan(leftBend, width)).toBeCloseTo(width * 0.28);
    expect(horizontalChartPan(shipPosition(outward, 0), width)).toBe(0);
    expect(horizontalChartPan(shipPosition(outward, 1), width)).toBe(0);
  });

  it('keeps a bend in view after the ship passes it when the course fits horizontally', () => {
    const width = 450;
    const shipX = 297;
    const courseLeft = 260;
    const courseRight = 620;
    const offset = horizontalChartPan(shipX, width, courseLeft, courseRight);
    expect(offset).toBeLessThan(0);
    expect(courseLeft + offset).toBeGreaterThan(0);
    expect(courseRight + offset).toBeLessThan(width);
    expect(horizontalChartPan(510, width, -20, 620)).toBeCloseTo(width * 0.8 - 510);
  });

  it('advances only with traveled distance and stays bounded on holds and arrival', () => {
    expect(hyperspaceLaneProgress(0, 48.5)).toBe(0);
    expect(hyperspaceLaneProgress(24.25, 48.5)).toBe(0.5);
    expect(hyperspaceLaneProgress(48.5, 48.5)).toBe(1);
    expect(hyperspaceLaneProgress(49, 48.5)).toBe(1);
    expect(hyperspaceLaneProgress(-1, 48.5)).toBe(0);
    expect(hyperspaceLaneProgress(0, 0)).toBe(0);
    expect(hyperspaceLaneProgress(Number.NaN, 48.5)).toBe(0);
  });
});
