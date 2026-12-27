import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { DeckCamera } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';
import { bridgeWidth, plan } from '@/engine/stations/kits/exterior';
import { galleryPlan } from '@/engine/stations/passengerGallery';
import { joinKits, sockets, validateKit } from '@/engine/stations/structureKit';
import { levelSupport, structureWalk } from '@/engine/stations/structureWalk';

describe.each([0, 1])('exterior architecture variant %i', (variant) => {
  it('retains a serializable bridge and keeps its caps below the outboard towers', () => {
    const p = plan(variant);
    const saved = JSON.parse(JSON.stringify(p));
    expect(validateKit(saved)).toEqual(plan(variant));
    const assembly = joinKits([saved]);
    expect(assembly.seams.map((s) => [s.width, s.height])).toEqual([
      [bridgeWidth, 4],
      [bridgeWidth, 4],
    ]);
    for (const s of Object.values(sockets(p))) {
      for (const x of [-2, 0, 2]) expect(levelSupport(p.floor, x, s.z, 0)?.height).toBe(0);
    }
    expect(p.pieces.filter((piece) => piece.layer === 'roof')).toHaveLength(variant === 0 ? 2 : 4);
    expect(p.pieces.filter((piece) => piece.model === 'Tower')).toHaveLength(2);
  });
  it('traverses the join from the public gallery and runs back through it', () => {
    const p = plan(variant);
    const gallery = galleryPlan(['Glazing']);
    const run = structureWalk(joinKits([gallery, p]));
    const exit = sockets(gallery).exit.z - p.length;
    for (const forward of [1, -1]) {
      const input = { ...neutralWalk, forward, run: true };
      for (let i = 0; i < 1200; i++) run.step(input, 1 / 120);
      const { x, y, z } = run.pilot.pose.position;
      expect(x).toBeGreaterThan(-1);
      expect(x).toBeLessThan(1);
      expect(y).toBeCloseTo(0);
      expect(run.pilot.blocked).toBe('solid');
      if (forward === 1) {
        expect(z).toBeGreaterThan(exit);
        expect(z).toBeLessThan(exit + 1);
      } else expect(z).toBeGreaterThan(0.8);
    }
  });
  it('blocks both guardrails and glazed end facades, including the follow camera', () => {
    for (const side of [-1, 1]) {
      const p = plan(variant);
      for (const z of [0, 2 - p.length / 2, 4 - p.length]) {
        p.spawn = [0, 0, z];
        const run = structureWalk(joinKits([p]));
        const input = { ...neutralWalk, right: side, run: true };
        for (let i = 0; i < 250; i++) run.step(input, 1 / 120);
        const x = run.pilot.pose.position.x * side;
        expect(x).toBeGreaterThan(2.1);
        expect(x).toBeLessThan(2.83);
        expect(run.pilot.blocked).toBe('solid');
        const camera = new DeckCamera(run.cameraDeck);
        const eye = camera.follow(new Vector3(0, 0.52, z), new Vector3(side * 4, 0, 0), 1 / 60);
        expect(eye.x * side).toBeLessThan(3);
      }
    }
  });
});
