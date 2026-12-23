import { describe, expect, it } from 'vitest';
import { SYSTEMS } from '@/features/exploration/data/systems';
import {
  type ChartCourseSample,
  frameChartCourse,
  galaxyChartPoint,
  galaxyChartRoute,
  headingUpChartView,
  hyperspaceLaneProgress,
  insideChartViewport,
  sampleChartCourse,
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
        expect(route.start).toEqual({
          x: source.chartPosition[0] * 10,
          y: source.chartPosition[1] * 6,
        });
        expect(route.end).toEqual(galaxyChartPoint(destination));
        expect(route.distance).toBeCloseTo(reverse.distance);
        const view = frameChartCourse(route);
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
    const view = frameChartCourse(route);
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
    const view = frameChartCourse(route);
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
    expect(traveledChartRoute(route, 0)).toMatchObject({ path: route.move, point: route.start });
    expect(traveledChartRoute(route, 1)).toMatchObject({ path: route.path, point: route.end });
    const half = traveledChartRoute(route, 0.5);
    expect(half.point).not.toEqual(route.start);
    expect(half.path.endsWith(`${half.point.x} ${half.point.y}`)).toBe(true);
  });

  it('samples the same positions and bearings for the map and forward tunnel lookahead', () => {
    const route = galaxyChartRoute(system('aether'), system('nivalis'), SYSTEMS);
    if (!route) throw new Error('Missing course.');
    const sample: ChartCourseSample = { x: 0, y: 0, heading: 0, segmentIndex: 0, parameter: 0 };
    for (let step = 0; step <= 100; step += 1) {
      const progress = step / 100;
      const map = traveledChartRoute(route, progress);
      sampleChartCourse(route, progress * route.distance, sample);
      expect(sample.x).toBeCloseTo(map.point.x, 8);
      expect(sample.y).toBeCloseTo(map.point.y, 8);
      expect(sample.heading).toBeCloseTo(map.heading, 8);
    }
    sampleChartCourse(route, route.distance + 20, sample);
    const map = traveledChartRoute(route, 1);
    expect(sample.x - map.point.x).toBeCloseTo(Math.cos(map.heading) * 20);
    expect(sample.y - map.point.y).toBeCloseTo(Math.sin(map.heading) * 20);
  });

  it('keeps the ship at the same anchor and the local course pointed up through turns', () => {
    const anchor = { x: 320, y: 440 };
    for (const [source, destination] of [
      [system('aether'), system('nivalis')],
      [system('nivalis'), system('aether')],
    ] as const) {
      const route = galaxyChartRoute(source, destination, SYSTEMS);
      if (!route) throw new Error('Missing course.');
      for (let step = 0; step < 100; step += 1) {
        const progress = step / 100;
        const sample = traveledChartRoute(route, progress);
        const ahead = traveledChartRoute(route, progress + 0.0001);
        const { project } = headingUpChartView(sample.point, sample.heading, anchor, 1.5);
        expect(project(sample.point).x).toBeCloseTo(anchor.x);
        expect(project(sample.point).y).toBeCloseTo(anchor.y);
        expect(project(ahead.point).x).toBeCloseTo(anchor.x);
        expect(project(ahead.point).y).toBeLessThan(anchor.y);
      }

      const arrival = traveledChartRoute(route, 1);
      const before = traveledChartRoute(route, 0.9999);
      const { project } = headingUpChartView(arrival.point, arrival.heading, anchor, 1.5);
      expect(project(before.point).x).toBeCloseTo(anchor.x);
      expect(project(before.point).y).toBeGreaterThan(anchor.y);
    }
  });

  it('preserves the forward heading as a rounded turn rejoins the next leg', () => {
    const route = galaxyChartRoute(system('solara'), system('ignis'), SYSTEMS);
    if (!route) throw new Error('Missing course.');
    expect(route.segments.length).toBeGreaterThan(1);
    for (const segment of route.segments.slice(0, -1)) {
      const fraction = segment.endDistance / route.distance;
      const before = traveledChartRoute(route, fraction - 0.000001);
      const after = traveledChartRoute(route, fraction + 0.000001);
      expect(Math.cos(after.heading - before.heading)).toBeCloseTo(1, 5);
    }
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
