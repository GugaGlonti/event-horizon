import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 as ThreeVector } from 'three';
import { expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { eclipseGates, eclipseId, eclipseShield, eclipseSolids } from '@/engine/stations/eclipse';
import { sweepLocalBox } from '@/engine/stations/stationGeometry';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3 } from '@/engine/world/worldTypes';
import { eclipseGeometry } from '@/features/stations/eclipseGeometry';

it('protects the three survey berths and both service locks while catching shield impacts', () => {
  const station = SYSTEMS.find((s) => s.id === 'nivalis')?.stations?.find(
    (s) => s.id === eclipseId,
  );
  if (!station) throw Error('Missing Nivalis Observatory');
  const solids = station.boxes;
  expect(solids.filter((box) => !box.access)).toEqual(eclipseSolids());
  expect(solids.length).toBeLessThan(160);
  function trace(from: Position3, to: Position3, radius: number) {
    return solids.some((b) => {
      const inverse = new Quaternion();
      if (b.orientation) inverse.fromArray(b.orientation).invert();
      const relative = new Vector3()
        .fromArray(from)
        .sub(new Vector3().fromArray(b.center))
        .applyQuaternion(inverse);
      const delta = new Vector3()
        .fromArray(to)
        .sub(new Vector3().fromArray(from))
        .applyQuaternion(inverse);
      return (
        sweepLocalBox(
          relative,
          delta,
          new Vector3().fromArray(b.size).multiplyScalar(0.5),
          radius,
          new Vector3(),
          true,
        ) !== null
      );
    });
  }
  expect(station.ports.map((p) => p.position)).toEqual([
    [0, 0, 110],
    [-140, 0, 110],
    [140, 0, 110],
  ]);
  for (const p of station.ports) {
    expect(trace(p.approach, p.position, 8.5)).toBe(false);
    expect(trace([p.position[0], 95, 110], p.position, 8.5)).toBe(false);
  }
  for (const y of eclipseGates) expect(trace([770, y, 550], [770, y, 270], 14.5)).toBe(false);
  for (let i = 0; i < 32; i++) {
    const r = i % 2 === 0 ? 187 : 133,
      t = i * 2.39,
      y = 120 + r * Math.cos(t),
      z = 44 + r * Math.sin(t);
    expect(trace([710, y, z], [845, y, z], 1.4)).toBe(true);
  }
});
it('keeps the approach corridor open and frames the real shield in the pressurised room', () => {
  const parts = eclipseGeometry();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    let count = 0;
    const meshes = [];
    for (const p of parts) {
      count += (p.geometry.index?.count ?? 0) / 3;
      expect(Number.isFinite(p.geometry.boundingSphere?.radius)).toBe(true);
      if (p.material === 'corona' || p.material === 'glass') continue;
      expect(p.geometry.userData.sources[0].start).toBe(0);
      const mesh = new Mesh(p.geometry, material);
      mesh.name = p.name;
      meshes.push(mesh);
    }
    expect(count).toBeLessThan(90000);
    const a = new ThreeVector(24.1, 0.12, 42.77);
    const { x, y, z } = eclipseShield;
    for (const [dy, dz] of [
      [85, -64],
      [90, 57],
      [-55, 85],
    ] as const) {
      const toward = new ThreeVector(x, y + dy, z + dz).sub(a).normalize();
      expect(new Raycaster(a, toward).intersectObjects(meshes)[0]?.object.name).toBe('lab:shield');
    }
    for (const [x, z, u, v] of [
      [19.8, 94, 0, -51],
      [19.8, 42.15, 15, 0],
    ] as const) {
      const ray = new Raycaster(
        new ThreeVector(x, -0.85, z),
        new ThreeVector(u, 0, v).normalize(),
        0,
        Math.hypot(u, v),
      );
      expect(ray.intersectObjects(meshes)).toHaveLength(0);
    }
  } finally {
    material.dispose();
    for (const part of parts) part.geometry.dispose();
  }
});
