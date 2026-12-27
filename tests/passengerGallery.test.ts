import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { supportAt } from '@/engine/characters/deck';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import {
  galleryWalls,
  maxBays,
  passengerGallery,
  stepGate,
} from '@/engine/stations/passengerGallery';

const dt = FLIGHT_STEP_CONFIG.fixedStep;
describe('passenger corridor kit', () => {
  it('snaps one frame to each seam and caps the run with an enclosed observation bay', () => {
    for (let n = 1; n <= maxBays; n++) {
      const plan = passengerGallery(Array(n).fill('Seating'));
      expect(plan.ribs).toHaveLength(n + 2);
      expect(new Set(plan.ribs).size).toBe(n + 2);
      expect(plan.end).toBe(2 - 4 * n);
      for (let z = 2; z >= plan.end - 4; z -= 0.25)
        expect(supportAt(plan.deck, 0, z)?.height).toBe(0);
      expect(supportAt(plan.deck, 0, plan.end - 4.1)).toBeUndefined();
    }
    expect(() => passengerGallery([])).toThrow();
    expect(() => passengerGallery(Array(maxBays + 1).fill('Airlock'))).toThrow();
  });
  it('keeps the gate solid at rest, clears the running pilot both ways and closes behind them', () => {
    const plan = passengerGallery(galleryWalls);
    const pilot = new CharacterController(plan.deck, dogs['crew-pilot'], -0.46, -1.64);
    const run = (forward: number, seconds: number, automatic = true) => {
      for (let i = 0; i < seconds / dt; i++) {
        if (automatic) stepGate(plan, pilot.pose.position.z, dt);
        pilot.step({ ...neutralWalk, forward, run: true }, dt);
      }
    };
    run(1, 6, false);
    expect(pilot.pose.position.z).toBeGreaterThan(plan.end);
    expect(pilot.pose.position.z).toBeLessThan(plan.end + 1);
    run(1, 3);
    expect(pilot.pose.position.z).toBeLessThan(plan.end - 3);
    expect(pilot.pose.position.z).toBeGreaterThan(plan.end - 4);
    expect(plan.leaves[1].center.x).toBeCloseTo(0.5);
    run(-1, 7);
    expect(pilot.pose.position.z).toBeGreaterThan(1);
    expect(pilot.pose.position.z).toBeLessThan(2);
    expect(plan.leaves[0].center.x).toBeCloseTo(-0.5);
  });
  it('changes the walking boundary with the right wall and leaves the original plan alone', () => {
    for (const wall of ['Airlock', 'Glazing', 'Seating'] as const) {
      const { deck } = passengerGallery([wall]);
      const pilot = new CharacterController(deck, dogs['crew-pilot']);
      for (let i = 0; i < 2 / dt; i++) pilot.step({ ...neutralWalk, right: 1, run: true }, dt);
      expect(pilot.pose.position.x).toBeGreaterThan(wall === 'Seating' ? 1.3 : 2);
      expect(pilot.pose.position.x).toBeLessThan(wall === 'Seating' ? 2 : 2.9);
    }
  });
});
it('makes the lounge opening usable across its full width with the gate removed', () => {
  const gallery = passengerGallery(['Glazing'], false);
  const pilot = new CharacterController(gallery.deck, dogs['crew-pilot'], 1.42, 0);
  for (let i = 0; i < 1.6 / dt; i++) {
    stepGate(gallery, pilot.pose.position.z, dt);
    pilot.step({ ...neutralWalk, forward: 1, run: true }, dt);
  }
  expect(pilot.pose.position.z).toBeLessThan(gallery.end - 2);
  expect(gallery.deck.obstacles).not.toContain(gallery.leaves[0]);
});
