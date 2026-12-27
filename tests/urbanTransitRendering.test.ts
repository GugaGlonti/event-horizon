import {
  Box3,
  type BufferGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  Raycaster,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { skywayPiers, skywaySpan, skywayZ } from '@/engine/planetary/skyway';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { transitSize as size, transitLine, transitPose } from '@/engine/planetary/urbanTransit';
import { SYSTEMS } from '@/engine/world/systems';
import { transitArchitecture } from '@/features/planets/rendering/urbanTransitGeometry';
import { disposeTransit } from '@/features/planets/rendering/urbanTransitParts';
import { skywayTraffic } from '@/features/planets/rendering/urbanTransitSkyway';
import { transitFleet } from '@/features/planets/rendering/urbanTransitVehicles';

const cities = SYSTEMS.flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? []));
const ids = ['pelagos-capital-0', 'pelagos-regional-2', 'rime-regional-0'];
function site(id: string) {
  const city = cities.find((c) => c.id === id);
  if (!city) throw new Error('Missing transit city');
  const line = transitLine(city);
  if (!line) throw new Error('Missing route');
  return { line, city };
}
describe('Urban transit rendering', () => {
  it('covers the curved express and its trains in five flight envelopes', () => {
    const { city, line } = site('pelagos-capital-0');
    const p = urbanPlan(city);
    if (!p) throw new Error('Missing Helios');
    const boxes = p.flight.filter((b) => b.id.includes('/transit/skyway-'));
    expect(boxes).toHaveLength(5);
    expect(p.solids.filter((b) => b.id.includes('/transit/skyway-pier-'))).toHaveLength(
      skywayPiers.length,
    );
    const covered = (x: number, z: number) =>
      boxes.some((b) => {
        const dx = x - b.center[0],
          dz = z - b.center[2],
          c = Math.cos(b.yaw),
          s = Math.sin(b.yaw);
        return (
          Math.abs(dx * c - dz * s) <= b.size[0] / 2 && Math.abs(dx * s + dz * c) <= b.size[2] / 2
        );
      });
    for (let x = -skywaySpan; x <= skywaySpan; x++)
      for (const edge of [-4.85, 4.85]) expect(covered(x, p.pad + skywayZ(x) + edge)).toBe(true);
    const express = skywayTraffic(p.pad, line.period);
    const matrix = new Matrix4(),
      pos = new Vector3();
    let disposed = 0;
    for (const mesh of express.group.children) {
      if (!(mesh instanceof InstancedMesh)) throw new Error('Expected instanced trains');
      mesh.addEventListener('dispose', () => disposed++);
      for (let t = 0; t < 80; t++) {
        express.step(t);
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          pos.setFromMatrixPosition(matrix).add(express.group.position);
          expect(covered(pos.x, pos.z)).toBe(true);
        }
      }
    }
    disposeTransit(express.group);
    expect(disposed).toBe(2);
  });
  it.each(ids)('places the two Kit 16 stops on their walking surfaces in %s', (id) => {
    const { line, city } = site(id);
    const root = transitArchitecture(city);
    expect(root.name).toBe('lab:transit');
    const plates = root.children.filter((g) => g.userData.owner.startsWith('urbanKit/16#'));
    expect(plates).toHaveLength(2);
    for (const [index, plate] of plates.entries()) {
      const z = index === 0 ? line.a : line.b;
      const bounds = new Box3().setFromObject(plate);
      expect(bounds.min.x).toBeCloseTo(line.x + size.width / 2);
      expect(bounds.max.x).toBeCloseTo(line.x + size.width / 2 + size.platformWidth);
      expect(bounds.min.z).toBeCloseTo(z - size.platformDepth / 2);
      expect(bounds.max.z).toBeCloseTo(z + size.platformDepth / 2);
      expect(bounds.max.y).toBeCloseTo(line.y, 1);
      if (line.ramp) {
        for (const t of [0.125, 0.5, 0.875]) {
          const x = line.x + size.width / 2 + size.platformWidth + t * size.rampLength;
          const ray = new Raycaster(new Vector3(x, line.y + 1, z), new Vector3(0, -1, 0));
          expect(ray.intersectObject(root)[0]?.point.y).toBeCloseTo(
            line.y + (size.pavement - line.y) * t,
            1,
          );
        }
      }
    }
    disposeTransit(root);
  });
  it.each(ids)(
    'opens only the aligned boarding path and resamples %s without accumulating drift',
    (id) => {
      const { line, city } = site(id);
      const root = transitArchitecture(city);
      const fleet = transitFleet(line);
      root.add(fleet.root);
      for (const time of [2, line.period / 2 + 2, line.dwell + 5, -1, 600 * line.period + 2]) {
        fleet.step(time);
        root.updateMatrixWorld(true);
        const state = transitPose(line, time);
        expect(fleet.car.position.toArray()).toEqual([state.x, state.y, state.z]);
        for (const [i, z] of [line.a, line.b].entries()) {
          const open = state.stop === i && state.open === 1;
          for (const off of [-1.25, 0, 1.25]) {
            const ray = new Raycaster(
              new Vector3(line.x + size.width / 2 + 2, line.y + 0.51, z + off),
              new Vector3(-1, 0, 0),
              0,
              3,
            );
            expect(ray.intersectObject(root).length === 0).toBe(open);
          }
        }
      }
      if (line.site === 'haven') expect(new Box3().setFromObject(fleet.car).min.y).toBeLessThan(-1);
      disposeTransit(root);
    },
  );
  it.each(ids)(
    'keeps bounded, finite worker batches and disposes shared gate resources once in %s',
    (id) => {
      const { line, city } = site(id);
      const root = transitArchitecture(city);
      root.add(transitFleet(line).root);
      const resources = new Set<BufferGeometry | Material>();
      let draws = 0,
        triangles = 0,
        skywayTriangles = 0,
        disposed = 0;
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        draws++;
        const g: BufferGeometry = node.geometry;
        const pos = g.getAttribute('position');
        expect(pos.array.every(Number.isFinite)).toBe(true);
        const count = (g.index?.count ?? pos.count) / 3;
        if (node.parent?.userData.owner === 'urban/Transit skyway#express')
          skywayTriangles += count;
        else triangles += count;
        resources.add(g);
        resources.add(node.material);
      });
      expect(draws).toBeLessThanOrEqual(14);
      expect(triangles).toBeLessThan(32000);
      expect(skywayTriangles).toBeLessThan(8000);
      for (const res of resources) res.addEventListener('dispose', () => disposed++);
      disposeTransit(root);
      expect(disposed).toBe(resources.size);
    },
  );
});
