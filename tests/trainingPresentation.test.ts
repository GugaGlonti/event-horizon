import { Box3, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { surveyDeckY } from '@/engine/characters/deck';
import { longarms, sidearms } from '@/engine/characters/groundWeapons';
import { trainingPadY } from '@/engine/stations/trainingFacility';
import { rackPanels } from '@/features/characters/ArmoryDisplay';
import { weaponBodies } from '@/features/characters/EnergyModel';
import { trainingLights, trainingPanels } from '@/features/stations/trainingPanels';

const cube = new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5));

it('keeps differently painted training panels from sharing the same visible plane', () => {
  const panels = trainingPanels().pieces.map(({ matrix, color, lit }) => ({
    bounds: cube.clone().applyMatrix4(matrix),
    paint: color.getHex(),
    lit,
    yaw: matrix.elements[2],
    pitch: matrix.elements[9],
  }));
  const epsilon = 1e-6;
  const overlap = new Box3();
  for (const [i, a] of panels.entries()) {
    for (let j = 0; j < i; j++) {
      const b = panels[j];
      if (!b || (a.paint === b.paint && a.lit === b.lit) || !a.bounds.intersectsBox(b.bounds))
        continue;
      overlap.copy(a.bounds).intersect(b.bounds);
      if (overlap.expandByScalar(-epsilon).isEmpty()) continue;
      // Yawed paint still has a horizontal top. Exclude sloped ramps and
      // rotated side faces from the axis-aligned comparison.
      if (a.pitch || b.pitch) continue;
      for (const axis of ['x', 'y', 'z'] as const) {
        if (axis !== 'y' && (a.yaw || b.yaw)) continue;
        for (const side of ['min', 'max'] as const) {
          const gap = Math.abs(a.bounds[side][axis] - b.bounds[side][axis]);
          if (gap < epsilon) throw Error(`Coplanar ${side} ${axis} on panels ${i} and ${j}`);
        }
      }
    }
  }
});

it('keeps armory light cutoffs beyond both interior surfaces', () => {
  const floor = trainingPadY + surveyDeckY;
  const lamps = trainingLights().lamps.filter((lamp) => lamp.id.startsWith('bench/'));
  expect(lamps).toHaveLength(2);
  for (const lamp of lamps) {
    expect(lamp.bounds?.[0][1]).toBeLessThan(floor);
    expect(lamp.bounds?.[1][1]).toBeGreaterThan(floor + 4);
  }
});

it('keeps every distant display in its own rack slot without moving the carried model', () => {
  for (const rack of [sidearms, longarms]) {
    const original = rack.flatMap((id) => weaponBodies.get(id) ?? []);
    const before = original.map((part) => part.matrix.clone());
    const panels = rackPanels(rack);
    expect(original.map((part) => part.matrix)).toEqual(before);
    const slots = new Set(panels.map(({ matrix }) => Math.round(matrix.elements[14] + 2.5)));
    expect([...slots]).toEqual(rack.map((_, i) => i));
  }
});
