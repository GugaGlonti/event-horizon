import {
  Box3,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3 as ThreeVector,
} from 'three';
import { expect, it } from 'vitest';
import { supportAt } from '@/engine/characters/deck';
import { eclipseAnchor, eclipseApron, toBerth, toHub } from '@/engine/characters/eclipseApron';
import { Quaternion, Vector3 } from '@/engine/math/linear';

import {
  armPlan,
  armPoint,
  armRoot,
  armYaw,
  arrivals,
  eclipseAxis,
  eclipseCupola,
  eclipseDeck,
  eclipseId,
  eclipsePorts,
  eclipseRoom,
  eclipseShield,
  eclipseSolids,
  listeningDome,
} from '@/engine/stations/eclipse';
import { sweepLocalBox } from '@/engine/stations/stationGeometry';
import { SYSTEMS } from '@/engine/world/systems';
import type { Position3 } from '@/engine/world/worldTypes';
import { eclipseGeometry } from '@/features/stations/eclipseGeometry';

it('protects the three survey berths and keeps the rim clear while catching shield impacts', () => {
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
  expect(station.ports.map((p) => p.id)).toEqual(['berth-1', 'port-west', 'port-east']);
  for (const p of station.ports) {
    const yaw = armYaw(p.id);
    const at = (u: number, z: number, h: number) => armPoint(p.id, u, z, h);
    expect(yaw).toBeCloseTo(
      p.id === 'port-west' ? Math.PI / 6 : p.id === 'port-east' ? -Math.PI / 6 : 0,
    );
    expect(p.position).toEqual(at(0, arrivals.landing, 0));
    expect(p.position[1] + eclipseDeck.deck).toBeCloseTo(eclipseRoom[1]);
    const forward = new Vector3(0, 0, -1).applyQuaternion(
      new Quaternion().fromArray(p.orientation),
    );
    expect(
      new Vector3().fromArray(p.approach).sub(new Vector3().fromArray(p.position)).dot(forward),
    ).toBeCloseTo(330);
    expect(trace(p.approach, p.position, 8.5)).toBe(false);
    expect(trace(p.position, p.approach, 8.5)).toBe(false);
    const [x, , z] = p.position;
    expect(trace([x, 95, z], p.position, 8.5)).toBe(false);
    expect(trace(at(0, 25, 5), at(0, 25, -6), 1)).toBe(true);
    expect(trace(at(12, 35, 5), at(12, 35, -6), 1)).toBe(false);
  }
  expect(trace([-89, -160, -8], [-89, -49, -8], 1)).toBe(false);
  // The full length of the truss is clear on both sides, including the former booms.
  for (const z of [-35, -58, -93, -122, -162, 19])
    expect(trace([0, -30, z], [680, -30, z], 8.5)).toBe(false);
  expect(trace([0, 22, -93], [680, 22, -93], 8.5)).toBe(false);
  expect(trace([0, 10, 110], [0, -36, 110], 8.5)).toBe(false);
  // The dome, passage and bolted collar block ships. The neighbouring space
  // above and beside the former dish is open all the way to the tube.
  expect(trace([-230, -25, 0], [-180, -25, 0], 1.4)).toBe(true);
  expect(trace([-146, -30, 20], [-146, -30, -8], 1.4)).toBe(true);
  expect(trace([-136, -18, 20], [-136, -18, -8], 1.4)).toBe(true);
  expect(trace([-160, 7, 3], [-120, 7, 3], 1.4)).toBe(false);
  expect(trace([-150, -30, 18], [-117, -30, 18], 1.4)).toBe(false);
  expect(trace([-220, 14, -8], [-151, 14, -8], 1.4)).toBe(false);
  // No locks or connecting bar project beyond the occulting rim.
  expect(trace([770, 56, 201], [770, -115, 201], 1)).toBe(false);
  expect(trace([288, -30, 18], [642, -30, 18], 8.5)).toBe(false);
  for (let i = 0; i < 32; i++) {
    const r = i % 2 === 0 ? 187 : 133,
      t = i * 2.39,
      y = eclipseShield.y + r * Math.cos(t),
      z = eclipseShield.z + r * Math.sin(t);
    expect(trace([710, y, z], [845, y, z], 1.4)).toBe(true);
  }
});
it('keeps the approach corridor open and frames the real shield in the pressurised room', () => {
  const parts = eclipseGeometry();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    let count = 0;
    const meshes: Mesh[] = [];
    const glazing: Mesh[] = [];
    for (const p of parts) {
      count += (p.geometry.index?.count ?? 0) / 3;
      expect(Number.isFinite(p.geometry.boundingSphere?.radius)).toBe(true);
      if (p.material === 'corona') continue;
      if (p.material === 'glass') {
        glazing.push(new Mesh(p.geometry, material));
        continue;
      }
      expect(p.geometry.userData.sources[0].start).toBe(0);
      const mesh = new Mesh(p.geometry, material);
      mesh.name = p.name;
      meshes.push(mesh);
    }
    expect(count).toBeLessThan(90000);
    // Look across each tube at pilot and camera height. Each ray must
    // cross the near and far glazing with no hull, liner or trim in the way.
    for (const [centre, radius, banks] of [
      [eclipseDeck.mastZ, 14, [-29, -15, 15, 31]],
      [eclipseRoom[2], 8.15, [-28, -15]],
    ] as const) {
      for (const bank of banks) {
        for (const pane of [-1, 0, 1]) {
          for (const direction of [-1, 1]) {
            for (const height of [0.72, 1.68, 3.4]) {
              const origin = new ThreeVector(
                eclipseDeck.mastX + bank + pane * 2.96,
                eclipseRoom[1] + height,
                centre - direction * (radius + 0.5),
              );
              const ray = new Raycaster(
                origin,
                new ThreeVector(0, 0, direction),
                0,
                radius * 2 + 1,
              );
              const label = `Bank ${bank} at ${origin.toArray()}`;
              expect(
                ray.intersectObjects(meshes).map((hit) => hit.object.name),
                label,
              ).toEqual([]);
              const panes = ray.intersectObjects(glazing);
              expect(panes, label).toHaveLength(2);
              expect(panes[0]?.distance).toBeCloseTo(0.49, 4);
              expect(panes[1]?.distance).toBeCloseTo(2 * radius + 0.51, 4);
            }
          }
        }
      }
    }
    const a = new ThreeVector(eclipseRoom[0] + 12.9, eclipseRoom[1] + 1.68, eclipseRoom[2] - 1.4);
    const { x, y, z } = eclipseShield;
    for (const [dy, dz] of [
      [85, -64],
      [90, 57],
      [-55, 85],
    ] as const) {
      const toward = new ThreeVector(x, y + dy, z + dz).sub(a).normalize();
      expect(new Raycaster(a, toward).intersectObjects(meshes)[0]?.object.name).toBe('lab:shield');
    }
    // The dog's eye and the chase camera both see the real lattice and truss.
    for (const eye of [
      a,
      new ThreeVector(eclipseRoom[0] + 15.9, eclipseRoom[1] + 0.72, eclipseRoom[2] - 1.2),
    ]) {
      const first = (target: ThreeVector) =>
        new Raycaster(eye, target.sub(eye).normalize()).intersectObjects(meshes)[0]?.object.name;
      expect(first(new ThreeVector(...eclipseAxis(290)))).toBe('lab:spine');
      for (const sign of [-1, 1])
        expect(first(new ThreeVector(x, y + sign * 185, z))).toBe('lab:shield');
    }
    const free = (from: Position3, to: Position3) => {
      const origin = new ThreeVector(...from);
      const delta = new ThreeVector(...to).sub(origin);
      const distance = delta.length();
      const ray = new Raycaster(origin, delta.normalize(), 0, distance);
      expect(ray.intersectObjects(meshes)).toHaveLength(0);
    };
    for (const z of [-35, -58, -93, -122, -162, 19]) {
      free([0, -30, z], [680, -30, z]);
      for (let x = 108; x <= 588; x += 96) free([x, 120, z], [x, -125, z]);
    }
    for (const port of eclipsePorts) {
      free(armPoint(port.id, 0, arrivals.landing, -0.85), armPoint(port.id, 0, 0, -0.85));
      free(armPoint(port.id, 12, 45, 6), armPoint(port.id, 12, 45, -8));
      const x = eclipseDeck.mastX + armRoot(port.id);
      for (const h of [0.55, 1.68]) {
        const y = eclipseRoom[1] + h;
        free([x, y, eclipseDeck.mastZ + arrivals.front], [x, y, eclipseDeck.mastZ - 11]);
      }
    }
    const q = (x: number, z: number): Position3 => [
      eclipseRoom[0] + x,
      eclipseRoom[1] + 0.55,
      eclipseRoom[2] + z,
    ];
    free(q(0, arrivals.front - eclipseDeck.roomZ), q(0, 0));
    // The cupola passage is open and every occupied bay is real glass.
    const { panes, radius } = listeningDome;
    for (const height of [0.72, 1.68]) {
      const y = eclipseRoom[1] + height;
      free(
        [eclipseDeck.mastX - 31, y, eclipseDeck.mastZ],
        [eclipseCupola[0] + 7, y, eclipseDeck.mastZ],
      );
      for (let i = 1; i < panes; i++) {
        const a = ((i + 0.12) * 2 * Math.PI) / panes;
        const axis = new ThreeVector(Math.cos(a), 0, Math.sin(a));
        const centre = new ThreeVector(eclipseCupola[0], y, eclipseCupola[2]);
        for (const d of [-1, 1]) {
          const eye = centre.clone().addScaledVector(axis, radius - 1.42 * d);
          const ray = new Raycaster(eye, axis.clone().multiplyScalar(d), 0, 2.84);
          expect(ray.intersectObjects(glazing), `Pane ${i} from ${d}`).toHaveLength(1);
          expect(
            ray.intersectObjects(meshes).map((hit) => hit.object.name),
            `Pane ${i} from ${d} at ${height}`,
          ).toEqual([]);
        }
      }
    }
    free(q(0, -1.85), q(15, -1.85));
    free(q(0, 0), q(-44, 0));
    // Look through both windows above the desk and below the vaulted bridge ceiling.
    for (const height of [0, 3]) {
      const along = (x: number): Position3 => [x, eclipseShield.y + height, eclipseRoom[2]];
      free(along(-135), along(-65));
    }
    // Both panes are recessed equally, with an unobstructed view at pilot and camera height.
    for (const direction of [-1, 1]) {
      // Measure the actual glass and metal collar independently in station space.
      const centre = eclipseRoom[0] - 11;
      for (const [finish, offset] of [
        ['glass', 29.6],
        ['metal', 31.12],
      ] as const) {
        const bounds = new Box3();
        const point = new ThreeVector();
        for (const part of parts) {
          if (part.name !== 'lab:observatory' || part.material !== finish) continue;
          const vertices = part.geometry.getAttribute('position');
          for (let i = 0; i < vertices.count; i++) {
            point.fromBufferAttribute(vertices, i);
            if (Math.abs(point.x - centre - direction * offset) < 0.001)
              bounds.expandByPoint(point);
          }
        }
        expect(bounds.isEmpty()).toBe(false);
        const axis = bounds.getCenter(point);
        expect(axis.y).toBeCloseTo(eclipseShield.y, 5);
        expect(axis.z).toBeCloseTo(eclipseRoom[2], 5);
      }
      for (const height of [0.72, 1.68, 5.9]) {
        const eye = new ThreeVector(
          eclipseRoom[0] - 11 + 26 * direction,
          eclipseRoom[1] + height,
          eclipseRoom[2],
        );
        const ray = new Raycaster(eye, new ThreeVector(direction, 0, 0), 0, 7);
        expect(ray.intersectObjects(glazing)[0]?.distance).toBeCloseTo(3.6, 4);
        expect(ray.intersectObjects(meshes)).toHaveLength(0);
      }
    }
  } finally {
    material.dispose();
    for (const part of parts) part.geometry.dispose();
  }
});

it('keeps the optical bench open through its couplings and seated at the disc centre', () => {
  const parts = eclipseGeometry();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    const truss = parts.find((p) => p.material === 'truss');
    if (!truss) throw Error('Missing instrument truss');
    const mesh = new Mesh(truss.geometry, material);
    expect(eclipseAxis(eclipseDeck.mastX)).toEqual([
      eclipseDeck.mastX,
      eclipseShield.y,
      eclipseDeck.mastZ,
    ]);
    expect(eclipseAxis(eclipseShield.x)).toEqual([
      eclipseShield.x,
      eclipseShield.y,
      eclipseShield.z,
    ]);
    const start = new ThreeVector(...eclipseAxis(120));
    const delta = new ThreeVector(...eclipseAxis(670)).sub(start);
    const distance = delta.length();
    const along = delta.normalize();
    const up = new ThreeVector(0, 0, 1).cross(along).normalize();
    // Through the space above the optical tube, then through the flanges.
    const sightline = (height: number) =>
      new Raycaster(start.clone().addScaledVector(up, height), along, 0, distance).intersectObject(
        mesh,
      );
    expect(sightline(4.5)).toHaveLength(0);
    expect(sightline(11.5).length).toBeGreaterThan(0);
    const { x, y, z } = eclipseShield;
    const socket = new Raycaster(new ThreeVector(x - 80, y, z), new ThreeVector(1, 0, 0), 0, 20);
    expect(socket.intersectObject(mesh).length).toBeGreaterThan(0);
  } finally {
    material.dispose();
    for (const part of parts) part.geometry.dispose();
  }
});

it('keeps the corona behind the lattice and clear of the dark face on both sides', () => {
  const parts = eclipseGeometry();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  try {
    const shield = parts
      .filter((p) => p.name === 'lab:shield')
      .map((p) => {
        const mesh = new Mesh(p.geometry, material);
        mesh.name = p.material;
        return mesh;
      });
    const { x, y, z, radius } = eclipseShield;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 16; i++) {
        const angle = ((i + 0.37) * Math.PI) / 8;
        const layers = (r: number) => {
          const origin = new ThreeVector(
            x + side * 100,
            y + r * Math.cos(angle),
            z + r * Math.sin(angle),
          );
          return new Raycaster(origin, new ThreeVector(-side, 0, 0))
            .intersectObjects(shield)
            .map((hit) => hit.object.name);
        };
        const face = layers(radius * 0.75);
        expect(face).toContain('shield');
        expect(face).not.toContain('corona');
        expect(layers(radius + 2).indexOf('corona')).toBeGreaterThan(0);
        expect(layers(radius + 15)).toEqual(['corona']);
      }
    }
  } finally {
    material.dispose();
    for (const part of parts) part.geometry.dispose();
  }
});

it('preserves the orrery position and heading of older upper-deck saves', () => {
  for (const [id, a] of [
    ['berth-1', 0],
    ['port-west', (-2 * Math.PI) / 3],
    ['port-east', (2 * Math.PI) / 3],
  ] as const) {
    const old = {
      x: -52 * Math.sin(a),
      z: 52 * Math.cos(a) - 86,
      yaw: -a,
      orbit: 0.3 - a,
      pitch: 0,
    };
    const updated = eclipseAnchor(id, old, 88);
    expect(toHub(id, updated).x).toBeCloseTo(0);
    expect(toHub(id, updated).z).toBeCloseTo(eclipseDeck.roomZ);
    expect(updated.yaw + armYaw(id)).toBeCloseTo(0);
    expect(updated.orbit + armYaw(id)).toBeCloseTo(0.3);
    expect(eclipseAnchor(id, updated)).toBe(updated);
  }
});

it('supports all three arm centre lines while leaving the spaces between them open', () => {
  for (const port of eclipsePorts) {
    const plan = eclipseApron(port.id);
    const deck = { floor: plan.floor, obstacles: plan.walls, id: port.id };
    for (const arm of eclipsePorts) {
      function check(x: number, z: number) {
        const p = toBerth(port.id, x, z);
        return supportAt(deck, p.x, p.z, eclipseDeck.deck)?.height;
      }
      for (let t = 0; t < arrivals.tip - 1; t += 0.5) {
        const a = armPlan(arm.id, 0, t);
        expect(check(a.x, a.z)).toBe(eclipseDeck.deck);
        if (armRoot(arm.id) !== 0 && t > 1) expect(check(a.x / 2, a.z)).toBeUndefined();
      }
      for (let z: number = arrivals.front; z <= -10; z += 0.25)
        expect(check(armRoot(arm.id), z)).toBe(eclipseDeck.deck);
      for (let z: number = arrivals.front; z <= eclipseDeck.roomZ; z += 0.5)
        expect(check(0, z)).toBe(eclipseDeck.deck);
    }
  }
});
