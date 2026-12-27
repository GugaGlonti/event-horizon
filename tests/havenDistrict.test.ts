import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { havenCity } from '@/engine/stations/haven';
import { SYSTEMS } from '@/engine/world/systems';
import { havenDistrict } from '@/features/planets/rendering/havenDistrict';
import { UrbanKit } from '@/features/planets/rendering/urbanKit';

function quay() {
  const city = SYSTEMS.flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? [])).find(
    (c) => c.id === havenCity,
  );
  const plan = city && urbanPlan(city);
  if (!plan) throw Error('Missing Haven Quay');
  return plan;
}

it.each([true, false])('keeps the Haven shop doors open in the actual mesh (near %s)', (near) => {
  const street = new UrbanKit(),
    town = new UrbanKit(),
    p = quay();
  havenDistrict(street, town, p, near);
  const local = street.build();
  for (const g of local) g.rotateY(p.yaw).translate(...p.street);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...local, ...town.build()].map((g) => new Mesh(g, material));
  try {
    let triangles = 0;
    for (const { geometry } of meshes) {
      expect(geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      triangles += (geometry.index?.count ?? 0) / 3;
    }
    expect(triangles).toBeLessThan(near ? 70000 : 25000);
    for (const venue of p.venues) {
      const from = new Vector3(...venue.entry);
      from.y += 0.58;
      const ahead = new Vector3(-Math.sin(venue.yaw), 0, -Math.cos(venue.yaw));
      expect(new Raycaster(from, ahead, 0, 7.8).intersectObjects(meshes), venue.name).toHaveLength(
        0,
      );
    }
    const boat = p.flight.find((b) => b.id === 'quay-launch');
    if (!boat) throw Error('Missing mooring');
    expect(boat.center[0] + boat.size[0] / 2).toBeLessThan(p.line.x - 2.4);
  } finally {
    for (const mesh of meshes) mesh.geometry.dispose();
    material.dispose();
  }
});
