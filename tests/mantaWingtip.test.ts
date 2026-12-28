import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { galleryTip, galleryTurn } from '@/engine/stations/mantaPromenade';
import { mantaSpan } from '@/engine/stations/solara';
import { mantaHull } from '@/features/stations/mantaHull';
import { mantaPromenade } from '@/features/stations/mantaPromenade';

it('keeps the glass exposed around both wing tips and closes the sill and lintel', () => {
  const parts = mantaPromenade();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const hull = new Mesh(mantaHull(), material);
  const glass = new Mesh(parts.glass, material);
  const ray = new Raycaster();
  ray.far = 20;
  try {
    for (const side of [-1, 1]) {
      for (const angle of [-1.4, -0.85, 0, 0.85, 1.4]) {
        const out = new Vector3(side * Math.cos(angle), 0, Math.sin(angle));
        const origin = new Vector3(side * galleryTurn, 2, 0).addScaledVector(out, 15);
        ray.set(origin, out.clone().negate());
        const hit = ray.intersectObjects([hull, glass])[0];
        expect(hit?.object === glass).toBe(true);
        expect(hit?.distance).toBeLessThan(9);
      }
      for (const up of [-1, 1]) {
        ray.set(new Vector3(side * (mantaSpan - 0.25), 2, 0), new Vector3(0, up, 0));
        expect(ray.intersectObject(hull)[0]?.distance).toBeCloseTo(4, 0);
      }
    }
  } finally {
    material.dispose();
    hull.geometry.dispose();
    for (const part of Object.values(parts)) part.dispose();
  }
});

it.each([-1, 1])('walks to the end pane on wing %i without passing through it', (side) => {
  const deck = new Concourse('orbital', 'empty', 'hangar-1');
  if (!deck.mantaLifts) throw Error('Missing Manta walking frame');
  const { originX, originZ } = deck.mantaLifts;
  const pilot = new CharacterController(
    deck,
    dogs['crew-pilot'],
    side * (galleryTurn - 2) - originX,
    -originZ,
  );
  const input = { ...neutralWalk, right: side, run: true };
  for (let i = 0; i < 120 * 6; i++) pilot.step(input, 1 / 120);
  const x = side * (pilot.pose.position.x + originX);
  expect(x).toBeGreaterThan(galleryTip.x - 1);
  expect(x).toBeLessThan(galleryTip.x);
  expect(pilot.canStand()).toBe(true);
});
