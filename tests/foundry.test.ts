import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  craneRails,
  foundryLocks,
  foundryRoom,
  foundrySolids,
  freightTrack,
} from '@/engine/stations/foundry';
import { foundryGeometry } from '@/features/stations/foundryGeometry';

describe('Kharon Refinery', () => {
  it('keeps three landing approaches and the freight ship envelopes clear', () => {
    const boxes = foundrySolids();
    expect(boxes.length).toBeLessThanOrEqual(512);
    expect(JSON.parse(JSON.stringify(boxes))).toEqual(foundrySolids());
    function stream(x: number, r: number, min: number, max: number, start: number) {
      return boxes.filter(
        ({ center: [a, b, c], size: [w, h, d] }) =>
          Math.abs(a - x) < w / 2 + r && b + h / 2 > min && b - h / 2 < max && c + d / 2 > start,
      );
    }
    for (const x of [-140, 0, 140]) expect(stream(x, 6, -6, 6, 110)).toEqual([]);
    for (const x of foundryLocks) expect(stream(x, 30, -7, 35, x === 86 ? -15 : -31)).toEqual([]);
    expect(stream(freightTrack.x, 1, freightTrack.y + 1, freightTrack.y + 5, 120)).not.toHaveLength(
      0,
    );
    expect(stream(86, 1, craneRails.y + 1, craneRails.y + 4, 120)).not.toHaveLength(0);
  });
  it('leaves a continuous approach to the canteen and sightlines through to the crane', () => {
    const parts = foundryGeometry();
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const { x, y, z } = foundryRoom;
    try {
      const meshes = [parts.room, parts.steel, parts.rock].map((g) => new Mesh(g, material));
      let triangles = 0;
      for (const g of Object.values(parts)) {
        expect(Number.isFinite(g.boundingSphere?.radius)).toBe(true);
        triangles += (g.index?.count ?? 0) / 3;
      }
      expect(triangles).toBeLessThan(132000);
      const along = new Raycaster(new Vector3(x, y + 1.53, 100), new Vector3(0, 0, -1), 0, 100);
      expect(along.intersectObjects(meshes).map((hit) => hit.point)).toEqual([]);
      const view = new Raycaster(
        new Vector3(x, y + 1.77, z + 2),
        new Vector3(1, 0.12, -0.2).normalize(),
        0,
        37,
      );
      expect(view.intersectObjects(meshes).map((hit) => hit.point)).toEqual([]);
      expect(view.intersectObject(new Mesh(parts.glass, material))[0]?.point.x).toBeCloseTo(
        x + 4.8,
        1,
      );
      const overhead = new Raycaster(
        new Vector3(x, y + 1.77, z + 2),
        new Vector3(1, 1.45, 0).normalize(),
        0,
        59,
      );
      expect(overhead.intersectObjects(meshes).map((hit) => hit.point)).toEqual([]);
      expect(overhead.intersectObject(new Mesh(parts.glass, material))[0]?.point.y).toBeGreaterThan(
        y + 5,
      );
      const down = new Raycaster(new Vector3(x, y + 5.25, z - 22.5), new Vector3(0, -1, 0));
      expect(down.intersectObjects(meshes)[0]?.point.y).toBeCloseTo(y + 4.5);
    } finally {
      for (const g of Object.values(parts)) g.dispose();
      material.dispose();
    }
  });
});
