import { type Box3, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { neutralWalk, WalkingPose } from '@/engine/characters/CharacterController';
import { treadHeight } from '@/engine/characters/deck';
import { GroundArsenal } from '@/engine/characters/groundArsenal';
import { firearms, isSidearm, issueLoadout, models } from '@/engine/characters/groundWeapons';
import { Vector3 as Point } from '@/engine/math/linear';
import { type EquipmentPart, equipmentGeometry } from '@/features/characters/equipmentGeometry';
import { cradles, release, transferWeight } from '@/features/characters/equipmentMounts';
import { assemblies, receiverWidth } from '@/features/characters/weaponParts';

function bounds(parts: EquipmentPart[]) {
  const geometry = equipmentGeometry(parts);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  geometry.dispose();
  if (!box) throw Error('Missing bounds');
  return box;
}

it('clears the forward edge of the Wasp cell as the crocodile leaves cover for a ramp', () => {
  const ramp = { x: 55, z: -32.5, width: 3.2, depth: 4, height: 0.48, grade: 0.24 };
  const kit = issueLoadout();
  kit.inventory.carried.pistol = 'wasp';
  const gun = new GroundArsenal(
    { id: 'incline', floor: [ramp], obstacles: [] },
    'guard',
    kit,
    [],
    'silt',
  );
  gun.state = 'ready';
  const pose = new WalkingPose();
  pose.position.set(55, 0, -30);
  pose.crouch = 1;
  gun.step(1 / 120, pose, neutralWalk);
  const socket = gun.socketAt(new Point(), pose, 1);
  const cell = assemblies.get('wasp')?.cell;
  if (!cell) throw Error('Missing Wasp cell');
  const edge = bounds(cell.parts).min;
  const axis = new Vector3(1, 0, 0);
  edge.applyAxisAngle(axis, cell.angle).add(new Vector3(0, cell.y, cell.z));
  edge.applyAxisAngle(axis, pose.barrelFloor).add(new Vector3().copy(socket));
  expect(edge.y - treadHeight(ramp, edge.z)).toBeGreaterThan(0.055);
});

it.each(models)('keeps %s on its grip and firing axis with a fitted carrier', (id) => {
  const kit = assemblies.get(id);
  const mount = cradles.get(id);
  if (!kit || !mount) throw Error(id);
  const gun = bounds([...kit.body, ...kit.cycle]);
  expect(gun.containsPoint(new Vector3())).toBe(true);
  expect(gun.min.z).toBeCloseTo(-firearms[id].barrel + 0.0005, 5);
  expect(gun.max.z).toBeLessThan(0.031);
  expect(mount.rim).toBeGreaterThan(receiverWidth(id) / 2);
  const inboard = bounds(mount.base);
  const lock = bounds(mount.lock).translate(new Vector3(-mount.rim, mount.low, 0));
  expect(inboard.intersectsBox(lock)).toBe(true);
  expect(inboard.max.x - lock.min.x).toBeLessThan(0.215);
  const cell = bounds(kit.cell.parts).translate(new Vector3(0, kit.cell.y, kit.cell.z));
  expect(gun.intersectsBox(cell)).toBe(true);
  expect(cell.min.z).toBeGreaterThan(gun.min.z);
  expect(kit.cell.parts.length).toBeGreaterThan(1);
  if (isSidearm(id)) expect(receiverWidth(id)).toBeLessThan(0.09);
});

it.each(models)('keeps the %s rigid assembly connected and in the index budget', (id) => {
  const kit = assemblies.get(id);
  if (!kit) throw Error(id);
  const geo = equipmentGeometry(kit.body);
  const coords = geo.getAttribute('position');
  expect(coords.count).toBeLessThan(65536);
  expect(geo.getAttribute('finish').count).toBe(coords.count);
  expect(geo.getAttribute('color').count).toBe(coords.count);
  expect(geo.index?.array.every((n) => n < coords.count)).toBe(true);
  expect(coords.array.every(Number.isFinite)).toBe(true);
  geo.dispose();
  // Catch floating sights, trim and collars. Allow small seams between finishes.
  const boxes = kit.body
    .concat(kit.cycle, kit.vanes)
    .map((part) => bounds([part]).expandByScalar(0.0007));
  const cluster = boxes.filter((box) => box.containsPoint(new Vector3()));
  const linked = new Set<Box3>(cluster);
  for (const box of linked)
    for (const nearby of boxes) if (box.intersectsBox(nearby)) linked.add(nearby);
  expect(
    boxes.filter((b) => !linked.has(b)).map((b) => b.getCenter(new Vector3()).toArray()),
  ).toEqual([]);
});

it.each([true, false])(
  'unlocks before leaving the mount and closes only once seated (manual %s)',
  (manual) => {
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      const weight = i / 100;
      const lift = transferWeight(weight, manual);
      expect(lift).toBeGreaterThanOrEqual(last);
      if (release(weight) < 1) expect(lift).toBe(0);
      last = lift;
    }
    expect(last).toBeCloseTo(1);
    expect(release(0)).toBe(0);
  },
);
