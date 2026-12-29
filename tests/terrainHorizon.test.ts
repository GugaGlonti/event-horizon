import { Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { beyondSeaHorizon, patchTangent } from '@/features/planets/rendering/terrainHorizon';

describe('ocean horizon', () => {
  const sea = 186000;
  const axis = new Vector3(0, 0, 1);
  const hidden = (distance: number, anchor: Vector3, points: Vector3[]) => {
    const bounds = new Sphere().setFromPoints(points);
    const tangent = patchTangent(anchor, new Float32Array(points.flatMap((p) => p.toArray())), sea);
    return beyondSeaHorizon(
      axis,
      anchor,
      bounds.center,
      bounds.radius,
      tangent,
      (sea * sea) / distance,
      Math.sqrt(1 - (sea / distance) ** 2),
    );
  };
  it('only skips submerged meshes when both morph endpoints clear the shoreline margin', () => {
    const anchor = new Vector3(0, 0, sea);
    const bound = (z: number) => patchTangent(anchor, new Float32Array([0, 0, -30, 0, 0, z]), sea);
    expect(Math.max(bound(-10), bound(-3))).toBe(0);
    expect(Math.max(bound(-10), bound(-1))).toBeGreaterThan(0);
    expect(Math.max(bound(12), bound(-3))).toBeGreaterThan(0);
    // Long edges can reach the sea even when every local z value is negative.
    expect(patchTangent(anchor, new Float32Array([3000, 0, -5]), sea)).toBeGreaterThan(0);
  });

  it('culls a distant flat patch while keeping an elevated edge and a nearby patch', () => {
    const radial = new Vector3(Math.sin(0.075), 0, Math.cos(0.075));
    const anchor = radial.clone().multiplyScalar(sea);
    const flat = [new Vector3(0, 50, 0), new Vector3(0, -50, 0)];
    expect(hidden(sea + 10, anchor, flat)).toBe(true);
    expect(hidden(sea + 10, anchor, [...flat, radial.clone().multiplyScalar(1100)])).toBe(false);
    expect(hidden(sea + 3000, anchor, flat)).toBe(false);
  });

  it('retains every unobstructed sightline from the coast through orbit', () => {
    let culled = 0;
    for (const altitude of [2, 300, 24000, 200000]) {
      const eye = axis.clone().multiplyScalar(sea + altitude);
      for (let i = 0; i < 320; i++) {
        const a = i / 120;
        const anchor = new Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(sea);
        const offsets = [new Vector3(0, 0, 0), new Vector3(0, 350, 400), new Vector3(2500, 0, 600)];
        if (!hidden(eye.length(), anchor, offsets)) continue;
        culled++;
        for (const offset of offsets) {
          const ray = offset.clone().add(anchor).sub(eye);
          const t = Math.max(0, Math.min(1, -eye.dot(ray) / ray.lengthSq()));
          expect(eye.clone().addScaledVector(ray, t).length()).toBeLessThan(sea);
        }
      }
    }
    expect(culled).toBeGreaterThan(100);
  });
});
