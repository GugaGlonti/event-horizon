import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RouteDashes } from '@/features/flight/camera/RouteDashes';

describe('occluded autopilot route', () => {
  it('keeps dash distances continuous in screen pixels through bends and changes of depth', () => {
    const camera = new PerspectiveCamera(90, 2, 1, 20000000);
    const route = new RouteDashes();
    const bend = new Vector3(1, 0, -10);
    route.append(new Vector3(0, 0, -100000), bend, camera, 1200, 600);
    route.append(bend, new Vector3(2, 2, -20), camera, 1200, 600);
    expect(Array.from(route.distances.array.slice(0, route.count))).toEqual([
      0,
      expect.closeTo(30, 10),
      expect.closeTo(30, 10),
      expect.closeTo(60, 10),
    ]);

    route.reset();
    route.append(new Vector3(0, 0, -100000), bend, camera, 600, 300);
    expect(Array.from(route.distances.array.slice(0, route.count))).toEqual([
      0,
      expect.closeTo(15, 10),
    ]);
  });

  it('clips crossings in both directions and omits legs behind the camera', () => {
    const camera = new PerspectiveCamera(90, 1, 1, 1000);
    camera.position.set(20, 10, 5);
    camera.updateMatrixWorld();
    const route = new RouteDashes();
    const behind = new Vector3(20, 10, 7);
    const ahead = new Vector3(22, 10, 1);
    route.append(behind, camera.position, camera, 600, 600);
    expect(route.count).toBe(0);
    route.append(behind, ahead, camera, 600, 600);
    route.append(ahead, behind, camera, 600, 600);
    expect(route.count).toBe(4);
    expect(route.positions.getZ(0)).toBe(-1);
    expect(route.positions.getZ(3)).toBe(-1);
    expect(route.distances.getX(3)).toBeCloseTo(300);
    expect(behind.toArray()).toEqual([20, 10, 7]);
    expect(ahead.toArray()).toEqual([22, 10, 1]);
  });
});
