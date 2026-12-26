import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { PLAN_INTERVAL } from '@/engine/navigation/autopilotRoute';
import { AUTOPILOT_MAX_POINTS } from '@/engine/navigation/autopilotTurns';
import type { Position3 } from '@/engine/world/worldTypes';
import { MAX_ROUTE_SEGMENTS, RouteLine } from '@/features/flight/camera/RouteLine';

describe('autopilot line interpolation', () => {
  it.each([30, 60, 144])('moves continuously at %i FPS with repeated snapshots', (fps) => {
    const line = new RouteLine();
    const origin = new Vector3();
    const ship = new Vector3();
    const update = (x: number, dt: number) => {
      const n = line.sample([[x, 0, -100]], 1, ship, origin, false, 0, dt);
      return line.points[n]?.x;
    };
    expect(update(0, 0)).toBe(0);
    // New arrays with unchanged coordinates must not start a second transition.
    expect(update(0, 0.01)).toBe(0);
    expect(update(100, 0.01)).toBe(0);
    for (let frame = 1; frame < fps; frame++) {
      expect(update(100, 1 / fps)).toBeCloseTo(100 * Math.min(1, frame / fps / PLAN_INTERVAL));
    }
  });

  it('keeps bends in place as knots change, including the handoff to a direct leg', () => {
    const line = new RouteLine();
    const zero = new Vector3();
    const first = [
      [5, 5, 0],
      [10, 0, 0],
    ] as const;
    const second = [
      [2.5, 2.5, 0],
      [5, 5, 0],
      [10, 0, 0],
    ] as const;
    const direct = [[10, 0, 0]] as const;
    const update = (route: readonly Position3[], dt: number) => {
      const n = line.sample(route, 1, zero, zero, false, 0, dt);
      return Math.max(...line.points.slice(0, n + 1).map((p) => p.y));
    };
    expect(update(first, 0)).toBe(5);
    expect(update(second, 0)).toBe(5);
    expect(update(second, PLAN_INTERVAL / 2)).toBeCloseTo(5);
    expect(update(direct, PLAN_INTERVAL / 2)).toBeCloseTo(5);
    expect(update(direct, PLAN_INTERVAL / 2)).toBeCloseTo(2.5);
    expect(update(direct, PLAN_INTERVAL / 2)).toBe(0);
  });

  it('starts both paths at the moving ship across a rebase and drops passed waypoints', () => {
    const line = new RouteLine();
    const origin = new Vector3();
    const ship = new Vector3(510, 0, 0);
    const next = [
      [800, 0, 0],
      [1200, 0, 0],
    ] as const;
    line.sample(
      [
        [515, 0, 0],
        [1000, 0, 0],
      ],
      5,
      ship,
      origin,
      true,
      200,
      0,
    );
    line.sample(next, 5, ship, origin, true, 200, 0);
    origin.x = 1024;
    ship.x = 530 - origin.x;
    const n = line.sample(next, 5, ship, origin, true, 200, PLAN_INTERVAL / 2);
    expect(line.points[0]).toEqual(ship);
    expect(line.points[n]?.x).toBeCloseTo(1100 - origin.x);
    for (let i = 1; i <= n; i++) expect(line.points[i]?.x).toBeGreaterThanOrEqual(ship.x);
  });

  it('keeps the next span steady when passing a knot slightly off course during a replan', () => {
    const line = new RouteLine();
    const origin = new Vector3();
    const ship = new Vector3();
    const first = [
      [200, 0, 0],
      [1000, 0, 0],
      [2000, 0, 0],
    ] as const;
    const next = [
      [400, 0, 0],
      [1000, 0, 0],
      [2000, 0, 0],
    ] as const;
    line.sample(first, 1, ship, origin, true, 1000, 0);
    ship.set(150, 1, 0);
    line.sample(next, 1, ship, origin, true, 1000, 0.05);
    for (const x of [190, 199, 200, 201, 210]) {
      ship.x = x - origin.x;
      const n = line.sample(next, 1, ship, origin, true, 1000, 0.01);
      const points = line.points.slice(0, n + 1);
      expect(points[0]).toEqual(ship);
      expect(points.at(-1)?.x).toBeCloseTo(2000 - origin.x);
      expect(points.every((p) => p.x >= ship.x && Math.abs(p.y) < 2)).toBe(true);
      origin.x = 1024;
    }
  });

  it('discards stale geometry after a target change, hidden line, empty plan or long pause', () => {
    const line = new RouteLine();
    const zero = new Vector3();
    const update = (x: number, revision: number, dt = 0) => {
      const n = line.sample([[x, 0, 0]], revision, zero, zero, false, 0, dt);
      return line.points[n]?.x;
    };
    expect(update(10, 1)).toBe(10);
    expect(update(20, 1)).toBe(10);
    expect(update(-70, 2)).toBe(-70);
    line.reset();
    expect(update(80, 2)).toBe(80);
    expect(line.sample([], 2, zero, zero, false, 0, 0)).toBe(0);
    expect(update(90, 2)).toBe(90);
    expect(update(110, 2, 1)).toBe(110);
  });

  it('bounds the merged geometry for two full curves and coincident knots', () => {
    const line = new RouteLine();
    const zero = new Vector3();
    const arc = (scale: number) =>
      Array.from({ length: AUTOPILOT_MAX_POINTS }, (_, i): Position3 => [i * i, i * scale, -i]);
    line.sample(arc(5), 1, zero, zero, true, 0, 0);
    const next = arc(20);
    line.sample(next, 1, zero, zero, true, 0, 0);
    const n = line.sample(next, 1, zero, zero, true, 0, PLAN_INTERVAL / 2);
    expect(n).toBeGreaterThan(AUTOPILOT_MAX_POINTS);
    expect(n).toBeLessThanOrEqual(MAX_ROUTE_SEGMENTS);
    expect(line.points.slice(0, n + 1).every((p) => Number.isFinite(p.length()))).toBe(true);
    expect(line.points[n]?.y).toBeCloseTo((AUTOPILOT_MAX_POINTS - 1) * 12.5);
  });
});
