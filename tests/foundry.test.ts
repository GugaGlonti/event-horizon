import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { foundryApron } from '@/engine/characters/foundryApron';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import { Contact, sweepCapsule } from '@/engine/physics/capsule';
import {
  craneRails,
  dockZ,
  foundryId,
  foundryLocks,
  foundryRoom,
  foundrySides,
  foundrySolids,
  freightTrack,
  ironMeridian,
  loadingPier,
  oreBay,
  oreSocket,
  pierEdges,
} from '@/engine/stations/foundry';
import { foundryHoist, orbitalGates, orbitalTraffic } from '@/engine/stations/orbitalTraffic';
import { createOrbitalFacility } from '@/engine/stations/stations';
import { equipmentParts, vesselParts } from '@/features/stations/civilianFleet';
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
    for (const x of [0, ...foundrySides]) expect(stream(x, 8.5, -8.5, 48.5, dockZ)).toEqual([]);
    for (const x of foundryLocks.slice(1)) expect(stream(x, 30, -7, 35, -31)).toEqual([]);
    const [width, , length] = ironMeridian.size;
    expect(stream(foundryLocks[0], width / 2, -7, 35, ironMeridian.z - length / 2)).toEqual([]);
    expect(ironMeridian.z + length / 2).toBeGreaterThan(loadingPier.front);
    expect(
      stream(freightTrack.x, 1, freightTrack.y + 1, freightTrack.y + 5, freightTrack.end - 3),
    ).not.toHaveLength(0);
    expect(stream(foundryLocks[0], 1, craneRails.y + 1, craneRails.y + 4, 120)).toEqual([]);
  });
  it('leaves open space below the projecting hull alongside the pier', () => {
    const parts = foundryGeometry();
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const [width] = ironMeridian.size;
    const axis = foundryLocks[0];
    expect(axis - width / 2 - pierEdges[1]).toBeGreaterThanOrEqual(7);
    const boxes = foundrySolids();
    try {
      const meshes = [parts.steel, parts.rock].map((geometry) => new Mesh(geometry, material));
      const down = new Vector3(0, -1, 0);
      for (const z of [65, 98, 134, 158, 187]) {
        const ray = new Raycaster(new Vector3(loadingPier.x, 0, z), down);
        expect(ray.intersectObjects(meshes)[0]?.point.y).toBeCloseTo(loadingPier.deck);
        for (const x of [axis - width / 2, axis, axis + width / 2]) {
          ray.set(new Vector3(x, 0, z), down);
          expect(ray.intersectObjects(meshes).map((hit) => hit.point)).toEqual([]);
          expect(
            boxes.filter(
              ({ center: [a, b, c], size: [w, h, d] }) =>
                b - h / 2 < 0 && Math.abs(a - x) < w / 2 && Math.abs(c - z) < d / 2,
            ),
          ).toEqual([]);
        }
      }
    } finally {
      for (const g of Object.values(parts)) g.dispose();
      material.dispose();
    }
  });

  it('lands all eight bins flat in the open racks of the actual freighter mesh', () => {
    const gate = orbitalGates(foundryId)[0];
    if (!gate) throw Error('Missing F1');
    const parts = vesselParts('freighter');
    const equipment = equipmentParts();
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const hull = new Mesh(parts.body, material);
    try {
      equipment.bin.computeBoundingBox();
      const bounds = equipment.bin.boundingBox;
      if (!bounds) throw Error('Missing bin bounds');
      for (let i = 0; i < 8; i++) {
        const t = gate.offset + 6 + ((gate.timing[3] - 8) * (i + 0.671)) / 8;
        const vessel = orbitalTraffic(foundryId, t).find((v) => v.gateIndex === 0);
        if (!vessel) throw Error('Missing ore freighter');
        const hoist = foundryHoist(vessel);
        const target = oreSocket(i);
        expect(hoist).toMatchObject({ ...target, loaded: i + 1, carrying: false });
        hull.position.fromArray(vessel.position);
        hull.scale.fromArray(vessel.size);
        hull.quaternion.fromArray(vessel.orientation);
        hull.updateMatrixWorld();
        const bottom = target.y + bounds.min.y * 10;
        for (const dx of [-6.9, 0, 6.9])
          for (const dz of [-9.4, 0, 9.4]) {
            const ray = new Raycaster(
              new Vector3(target.x + dx, 80, target.z + dz),
              new Vector3(0, -1, 0),
            );
            expect(ray.intersectObject(hull)[0]?.point.y).toBeCloseTo(bottom, 3);
          }
      }
    } finally {
      for (const g of [...Object.values(parts), ...Object.values(equipment)]) g.dispose();
      material.dispose();
    }
  });

  it('keeps the relocated boarding piers off the louvers and freight deck', () => {
    const station = createOrbitalFacility(foundryId, {
      type: 'industrial',
      name: 'Kharon Refinery',
      parentId: 'slag',
      position: [0, 0, 0],
    });
    expect(station.boxes.length).toBeLessThanOrEqual(512);
    const decks = station.boxes.filter((box) => box.role === 'hangar' && box.section === 'dock');
    expect(decks).toHaveLength(3);
    for (const port of station.ports) {
      const [x, , z] = port.position;
      const pier = decks.find(
        ({ center: [a, , c], size: [w, , d] }) =>
          Math.abs(a - x) < w / 2 && Math.abs(c - z) < d / 2,
      );
      if (!pier) throw Error(`No boarding pier at ${port.id}`);
      expect(port.approach[0]).toBe(x);
      const [a] = pier.center;
      const [w] = pier.size;
      if (port.id === 'port-west') expect(a - w / 2).toBeGreaterThan(-139);
      if (port.id === 'port-east') expect(a - w / 2).toBeGreaterThan(craneRails.right + 3.5);
    }
  });

  it('matches the landing gear and keeps the gallery and both crew routes walkable', () => {
    const parts = foundryGeometry();
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const deck = new Mesh(parts.steel, material);
    try {
      for (const [pad, offset] of [
        ['berth-1', 0],
        ['port-west', foundrySides[0]],
        ['port-east', foundrySides[1]],
      ] as const) {
        const apron = foundryApron(pad);
        const paths: [number, number, number, number][] = [[5, -4.6, 19.8, -9.25]];
        const points: [number, number][] = [
          [0, -2.225],
          [-1.88, 0.695],
          [1.88, 0.695],
          [19.8, -8],
        ];
        expect(!!apron.porter).toBe(pad === 'berth-1');
        if (apron.porter) {
          const [u, v, w] = apron.porter;
          paths.push([u, v, u, w]);
          points.push([u, v], [u, w]);
        }
        if (apron.courier) paths.push(apron.courier);
        for (const target of [apron.directory, apron.maintenance])
          if (target) points.push([target[0], target[1] + 2]);
        for (const [x, z, endX, endZ] of paths) {
          const start = { x, y: surveyDeckY + 0.6, z };
          const delta = { x: endX - x, y: 0, z: endZ - z };
          const hit = new Contact();
          for (const wall of apron.walls) sweepCapsule(start, delta, 0.28, 0.28, wall, hit);
          expect(hit.time).toBe(1);
          for (let i = 0; i < 32; i++) {
            const a = x + (delta.x * i) / 32,
              b = z + (delta.z * i) / 32;
            expect(
              apron.floor.some(
                (t) =>
                  t.height === surveyDeckY &&
                  Math.abs(a - t.x) <= t.width / 2 &&
                  Math.abs(b - t.z) <= t.depth / 2,
              ),
            ).toBe(true);
          }
        }
        for (const [x, z] of points) {
          const ray = new Raycaster(new Vector3(x + offset, 0, z + dockZ), new Vector3(0, -1, 0));
          expect(ray.intersectObject(deck)[0]?.point.y).toBeCloseTo(surveyDeckY, 3);
        }
      }
    } finally {
      for (const g of Object.values(parts)) g.dispose();
      material.dispose();
    }
  });

  it('sets the portal behind solid rock without intruding into a berth or freight lane', () => {
    const parts = foundryGeometry();
    const material = new MeshBasicMaterial({ side: DoubleSide });
    try {
      const rock = new Mesh(parts.rock, material);
      const boxes = foundrySolids();
      const depth = (x: number, y: number) => {
        const ray = new Raycaster(new Vector3(x, y, 440), new Vector3(0, 0, -1));
        return ray.intersectObject(rock)[0]?.point.z ?? -Infinity;
      };
      // No fingers of uncut rock between the west shelf and silo bank.
      for (let y = 78; y <= 126; y += 6) expect(depth(-261, y)).toBeLessThan(12);
      // The left cheek, brow and right cheek project beyond the steel collar.
      for (const [x, y] of [
        [-74, -22],
        [126, oreBay.ceiling + 25],
        [oreBay.right + 32, 31],
      ] as const) {
        const z = depth(x, y);
        expect(z).toBeGreaterThan(oreBay.front);
        expect(
          boxes.some(
            ({ center: [a, b, c], size: [w, h, d] }) =>
              Math.abs(a - x) <= w / 2 && Math.abs(b - y) <= h / 2 && Math.abs(c - z) <= d / 2,
          ),
        ).toBe(true);
      }
      // The new upper opening and east aisle are clear all the way to
      // the rear dispatch gallery, including the former wall and ceiling.
      const steel = new Mesh(parts.steel, material);
      for (const [x, y] of [
        [86, 78],
        [150, 43],
      ] as const) {
        const ray = new Raycaster(new Vector3(x, y, 180), new Vector3(0, 0, -1), 0, 198);
        expect(ray.intersectObjects([rock, steel])).toEqual([]);
        expect(
          boxes.some(
            ({ center: [a, b, c], size: [w, h, d] }) =>
              Math.abs(a - x) < w / 2 && Math.abs(b - y) < h / 2 && c + d / 2 > -18,
          ),
        ).toBe(false);
      }
      // Check the rendered triangles as well as the sampled collision cells.
      // A sloping cut between two cells could clip a corner of a freighter.
      const lanes = [
        ...foundryLocks.map(
          (x) =>
            new Box3(
              new Vector3(
                x - 30,
                -7,
                x === foundryLocks[0] ? ironMeridian.z - ironMeridian.size[2] / 2 : -31,
              ),
              new Vector3(x + 30, 35, 440),
            ),
        ),
        ...[0, ...foundrySides].map(
          (x) => new Box3(new Vector3(x - 9, -8.5, dockZ), new Vector3(x + 9, 49, 440)),
        ),
      ];
      const triangle = new Triangle();
      const index = parts.rock.index;
      if (!index) throw Error('Missing ore mesh index');
      const vertices = parts.rock.getAttribute('position');
      for (let i = 0; i < index.count; i += 3) {
        triangle.a.fromBufferAttribute(vertices, index.getX(i));
        triangle.b.fromBufferAttribute(vertices, index.getX(i + 1));
        triangle.c.fromBufferAttribute(vertices, index.getX(i + 2));
        if (lanes.some((lane) => lane.intersectsTriangle(triangle))) {
          throw Error(`Ore at triangle ${i / 3} enters an approach`);
        }
      }
    } finally {
      for (const g of Object.values(parts)) g.dispose();
      material.dispose();
    }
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
      const along = new Raycaster(
        new Vector3(x, y + 1.53, dockZ - 10),
        new Vector3(0, 0, -1),
        0,
        56,
      );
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
