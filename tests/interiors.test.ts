import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { interiorLayouts, plan } from '@/engine/stations/kits/interiors';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

const dt = FLIGHT_STEP_CONFIG.fixedStep;
function actuate(run: StructureRun) {
  for (let i = 0; i < 1 / dt; i++) run.step(neutralWalk, dt, i === 0);
}
function approach(run: StructureRun, right: number) {
  for (let i = 0; i < 2 / dt; i++) run.step({ ...neutralWalk, right, run: true }, dt);
  return run.pilot.pose.position.x;
}

describe('Furniture & Interiors', () => {
  it('keeps distinct arrangements deterministic and portable', () => {
    for (const variant of interiorLayouts.keys()) {
      const p = plan(variant);
      expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(plan(variant));
      expect(p.pieces.map((f) => f.model)).toEqual(
        expect.arrayContaining([
          'Counter',
          'Terminal',
          'Lockers',
          'Banquette',
          'Tea table',
          'Planter',
        ]),
      );
    }
    expect(plan().pieces.filter((p) => p.model === 'Counter')).toHaveLength(1);
    expect(plan(1).pieces.filter((p) => p.model === 'Counter')).toHaveLength(2);
    expect(() => plan(2)).toThrow(RangeError);
  });

  for (const [variant, name] of interiorLayouts.entries()) {
    it(`keeps both ends of ${name} accessible through the aisle`, () => {
      const run = structureWalk(joinKits([plan(variant)]));
      expect(run.pilot.canStand()).toBe(true);
      for (const forward of [1, -1]) {
        for (let i = 0; i < 5 / dt; i++) {
          run.step({ ...neutralWalk, forward, run: true }, dt);
          expect(run.nearby()).toBeUndefined();
        }
        const { x, z } = run.pilot.pose.position;
        expect(x).toBeCloseTo(0);
        if (forward > 0) expect(z).toBeLessThan(-9);
        else expect(z).toBeGreaterThan(1);
      }
    });
    it(`only feeds the selected ticket in ${name}`, () => {
      for (const ticket of plan(variant).pieces.filter((item) => item.model === 'Ticket')) {
        const p = plan(variant);
        const [x, , z] = ticket.at;
        p.spawn = [x - Math.sign(x) * 0.94, 0, z];
        const run = structureWalk(joinKits([p]));
        expect(run.nearby()?.source.id).toBe(ticket.drive);
        actuate(run);
        expect(run.drives.filter((d) => d.progress > 0).map((d) => d.source.id)).toEqual([
          ticket.drive,
        ]);
        actuate(run);
        expect(run.nearby()?.progress).toBe(0);
      }
    });
    it(`extends the ${name} tray and shares its collider with the camera`, () => {
      const p = plan(variant);
      const z = p.drives[0]?.at[2] ?? 0;
      p.spawn = [1.9, 0, z];
      const run = structureWalk(joinKits([p]));
      const drive = run.nearby();
      expect(drive?.source.id).toBe('baggage');
      const drawer = drive?.moving[0]?.box;
      expect(run.cameraDeck.obstacles).toContain(drawer);
      expect(drawer?.center.x).toBeCloseTo(3.74);
      actuate(run);
      expect(drawer?.center.x).toBeCloseTo(3.17);
      expect(approach(run, 1)).toBeLessThan(2.4);
      actuate(run);
      expect(drawer?.center.x).toBeCloseTo(3.74);
      expect(approach(run, 1)).toBeGreaterThan(2.74);
      actuate(run);
      expect(drive?.progress).toBeLessThan(0.05);
      expect(run.pilot.canStand()).toBe(true);
    });
  }
  it('stops the pilot at the counter, terminal and tea table', () => {
    for (const [z, right, front] of [
      [-4.32, 1, 2.28],
      [-0.38, 1, 2.1],
      [-2.16, -1, 2.02],
    ] as const) {
      const p = plan();
      p.spawn = [0, 0, z];
      const run = structureWalk(joinKits([p]));
      const distance = right * approach(run, right);
      expect(distance).toBeGreaterThan(front - 0.72);
      expect(distance).toBeLessThan(front - 0.4);
    }
  });
});
