import {
  Box3,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3 as ThreeVector,
} from 'three';
import { expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { supportAt } from '@/engine/characters/deck';
import { eclipseApron, toBerth } from '@/engine/characters/eclipseApron';
import { Quaternion, Vector3 } from '@/engine/math/linear';

import {
  armPoint,
  armYaw,
  eclipseAxis,
  eclipseCar,
  eclipseDock,
  eclipseDoor,
  eclipseGates,
  eclipseId,
  eclipseLevel,
  eclipsePorts,
  eclipseRoom,
  eclipseShield,
  eclipseSolids,
  keel,
} from '@/engine/stations/eclipse';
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
  expect(station.ports.map((p) => p.id)).toEqual(['berth-1', 'port-west', 'port-east']);
  for (const p of station.ports) {
    const yaw = armYaw(p.id);
    const at = (u: number, z: number, h: number) => armPoint(yaw, u, z, h);
    const radial = new Vector3()
      .fromArray(p.position)
      .sub(new Vector3(keel.mastX, keel.y, keel.mastZ));
    expect(radial.length()).toBeCloseTo(86);
    expect(
      new Vector3(0, 0, 1).applyQuaternion(new Quaternion().fromArray(p.orientation)).dot(radial),
    ).toBeCloseTo(86);
    for (const other of station.ports) {
      if (other === p) continue;
      const dir = new Vector3()
        .fromArray(other.position)
        .sub(new Vector3(keel.mastX, keel.y, keel.mastZ));
      expect(dir.normalize().dot(radial.clone().normalize())).toBeCloseTo(-0.5, 10);
    }
    expect(trace(p.approach, p.position, 8.5)).toBe(false);
    expect(trace(p.position, p.approach, 8.5)).toBe(false);
    const [x, , z] = p.position;
    expect(trace([x, 95, z], p.position, 8.5)).toBe(false);
    expect(trace(at(0, keel.berth + 330, 40), at(0, keel.berth, 40), 8.5)).toBe(false);
    expect(trace(at(0, 48, 5), at(0, 48, -6), 1)).toBe(true);
    expect(trace(at(9.6, keel.berth, 5), at(9.6, keel.berth, -6), 1)).toBe(true);
    expect(trace(at(22, 48, 5), at(22, 48, -6), 1)).toBe(false);
  }
  // The mast stays directly under the receiver, with no offset bracket.
  for (const y of [-62, -84, -106]) {
    expect(trace([-105, y, -8], [-89, y, -8], 1)).toBe(true);
    expect(trace([-105, y, 4], [-73, y, 4], 1)).toBe(false);
  }
  expect(trace([0, 10, 110], [0, -36, 110], 8.5)).toBe(false);
  // The new cupola and upper reflector intercept ships, the old elevated
  // mounting point is now clear of both the mast and the receiver.
  expect(trace([-230, -25, 0], [-180, -25, 0], 1.4)).toBe(true);
  expect(trace([-160, 7, 3], [-120, 7, 3], 1.4)).toBe(true);
  expect(trace([-220, 14, -8], [-151, 14, -8], 1.4)).toBe(false);
  for (const y of eclipseGates)
    expect(trace([770, y, 550], [770, y, eclipseDock + 16], 14.5)).toBe(false);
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
      [keel.mastZ, 14, [-29, -15, 15, 31]],
      [eclipseRoom[2], 8.15, [-28, -15]],
    ] as const) {
      for (const bank of banks) {
        for (const pane of [-1, 0, 1]) {
          for (const direction of [-1, 1]) {
            for (const height of [0.72, 1.68, 3.4]) {
              const origin = new ThreeVector(
                keel.mastX + bank + pane * 2.96,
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
    for (const port of eclipsePorts) {
      const yaw = armYaw(port.id);
      free(armPoint(yaw, 1, keel.berth, -0.85), armPoint(yaw, 1, 18, -0.85));
      free(armPoint(yaw, 22, 45, 6), armPoint(yaw, 22, 45, -8));
    }
    const p = (x: number, z: number) => armPoint(0, x, z, -0.85);
    free(p(0, 18), p(0, 12));
    free(p(0, 12), p(0, 3.3));
    const q = (x: number, z: number): Position3 => [
      eclipseRoom[0] + x,
      eclipseRoom[1] + 0.55,
      eclipseRoom[2] + z,
    ];
    free(q(0, 3.3 - keel.roomZ), q(0, 0));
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
    expect(eclipseAxis(keel.mastX)).toEqual([keel.mastX, eclipseShield.y, keel.mastZ]);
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

it('supports all three arm centre lines while leaving the spaces between them open', () => {
  for (const port of eclipsePorts) {
    const plan = eclipseApron(port.id);
    const deck = { floor: plan.floor, obstacles: plan.walls, id: port.id };
    for (const arm of eclipsePorts) {
      const yaw = armYaw(arm.id);
      for (let r = 17; r < keel.tip - 1; r += 0.5) {
        const p = toBerth(port.id, r * Math.sin(yaw), r * Math.cos(yaw));
        expect(supportAt(deck, p.x, p.z, keel.deck)?.height).toBe(keel.deck);
      }
      for (const r of [23, 45, 73, 95]) {
        const gap = yaw + Math.PI / 3;
        const p = toBerth(port.id, r * Math.sin(gap), r * Math.cos(gap));
        // The structural gallery can be overhead, 89 m above this gap.
        expect(supportAt(deck, p.x, p.z, keel.deck)).toBeUndefined();
      }
    }
  }
});

it('separates the overhead bridge from the apron and carries all three berth frames in the same car', () => {
  for (const port of eclipsePorts) {
    const deck = new Concourse('eclipse', 'standard', port.id);
    const lift = deck.eclipseLift;
    if (!lift) throw Error('Missing observatory lift');
    const p = toBerth(port.id, 0, 26);
    expect(supportAt(deck, p.x, p.z, keel.deck)?.height).toBe(keel.deck);
    expect(supportAt(deck, p.x, p.z, eclipseLevel)?.height).toBe(eclipseLevel);
    for (const x of [-38, -20, -3, 0, 16]) {
      const room = toBerth(port.id, x, keel.roomZ);
      expect(supportAt(deck, room.x, room.z, eclipseLevel)?.height).toBe(eclipseLevel);
    }
    const start = toBerth(port.id, 0, 0);
    const pilot = new CharacterController(deck, dogs['crew-pilot'], start.x, start.z, 0, keel.deck);
    for (let i = 0; i <= 28 * 120; i++) {
      const time = i / 120;
      lift.sync(time);
      lift.carry(pilot);
      pilot.step(neutralWalk, 1 / 120);
      if (i % 30 === 0) {
        expect(pilot.pose.position.y).toBeCloseTo(eclipseCar(time), 5);
        expect(pilot.grounded).toBe(true);
        if (eclipseDoor(time, false)) expect(pilot.pose.position.y).toBeCloseTo(keel.deck);
        if (eclipseDoor(time, true)) expect(pilot.pose.position.y).toBeCloseTo(eclipseLevel);
      }
    }
  }
});
