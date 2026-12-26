import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RouteDashes } from '@/features/flight/camera/RouteDashes';
import { MAX_ROUTE_SEGMENTS } from '@/features/flight/camera/RouteLine';
import { RouteStroke } from '@/features/flight/camera/RouteStroke';

function draw(points: Vector3[], size = 200) {
  const camera = new PerspectiveCamera(90, 1, 1, 20000000);
  const projected = new RouteDashes();
  points.forEach((point, i) => {
    const next = points[i + 1];
    if (next) projected.append(point, next, camera, size, size);
  });
  const stroke = new RouteStroke();
  stroke.build(projected, true, 2);
  const { geometry } = stroke;
  const position = geometry.getAttribute('position');
  const style = geometry.getAttribute('stroke');
  const vertices = (geometry.drawRange.count / 6) * 4;
  const centre = (i: number) =>
    new Vector3()
      .fromBufferAttribute(position, i)
      .lerp(new Vector3().fromBufferAttribute(position, i + 1), 0.5);
  return { geometry, centre, vertices, style, position };
}

describe('navigation stroke', () => {
  it('rounds a projected corner even with tightly clustered waypoints and keeps the endpoints', () => {
    const points = [-80, -1, -0.1, 0].map((x) => new Vector3(x, 0, -100));
    points.push(new Vector3(0, 0.1, -100), new Vector3(0, 80, -100));
    const original = points.map((p) => p.clone());
    const { centre, vertices, style, position } = draw(points);
    expect(points).toEqual(original);
    expect(centre(0)).toEqual(points[0]);
    expect(centre(vertices - 2)).toEqual(points.at(-1));
    expect(style.getY(0)).toBe(0);
    expect(style.getZ(0)).toBe(1);
    expect(style.getZ(vertices - 1)).toBe(0);
    let closest = Infinity;
    let length = 0;
    for (let i = 0; i < vertices; i += 4) {
      const a = centre(i),
        b = centre(i + 2);
      closest = Math.min(closest, Math.hypot(b.x, b.y));
      length += a.distanceTo(b);
      expect(style.getY(i + 2)).toBeCloseTo(length, 4);
      if (i) {
        expect(position.getX(i)).toBe(position.getX(i - 2));
        expect(position.getY(i)).toBe(position.getY(i - 2));
        expect(style.getY(i)).toBe(style.getY(i - 2));
      }
    }
    expect(closest).toBeGreaterThan(4);
    expect(closest).toBeLessThanOrEqual(8);
    expect(length).toBeLessThan(160);
    expect(draw(points, 20).vertices).toBeLessThan(vertices);
  });

  it('retains the depth along each leg and avoids connections behind the camera', () => {
    const first = new Vector3(-80, 0, -100);
    const corner = new Vector3(0, 0, -10);
    const last = new Vector3(0, 80, -100);
    const { centre } = draw([first, corner, last]);
    expect(centre(2).x).toBeCloseTo(-16);
    expect(centre(2).z).toBeCloseTo(1 / (0.2 / -100 + 0.8 / -10));
    const clipped = draw([first, new Vector3(0, 0, 10), last]);
    expect(clipped.vertices).toBe(8);
    expect(clipped.centre(2).z).toBe(-1);
    expect(clipped.centre(4).z).toBe(-1);
    expect(clipped.centre(2).x).toBeLessThan(0);
    expect(clipped.centre(4).y).toBeGreaterThan(0);
  });

  it('stays within the preallocated mesh for the longest blended plan and handles reversals', () => {
    const points = Array.from(
      { length: MAX_ROUTE_SEGMENTS + 1 },
      (_, i) => new Vector3(i % 2 ? 80 : -80, 0, -100),
    );
    const { geometry, vertices, position } = draw(points);
    expect(vertices).toBeGreaterThan(0);
    expect(vertices).toBeLessThanOrEqual(position.count);
    expect(geometry.drawRange.count).toBeLessThanOrEqual(geometry.index?.count ?? 0);
    expect(position.array.slice(0, vertices * 3).every(Number.isFinite)).toBe(true);
    expect(draw([new Vector3(0, 0, -100), new Vector3(0, 0, -2)]).vertices).toBe(0);
  });
});
