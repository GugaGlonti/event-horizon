import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { garden, gardenLayouts, plan } from '@/engine/stations/kits/landscaping';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { type StructureRun, structureWalk } from '@/engine/stations/structureWalk';

function step(run: StructureRun, ticks: number, forward = 0, right = 0, use = false) {
  const movement = { ...neutralWalk, forward, right, run: true };
  for (let i = 0; i < ticks; i++) run.step(movement, 1 / 120, i === 0 && use);
}

describe('10 · Landscaping', () => {
  for (const [variant, name] of gardenLayouts.entries()) {
    it(`round-trips the ${name} design and walks its central aisle in both directions`, () => {
      const p = plan(variant);
      expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(p);
      const run = structureWalk(joinKits([p]));
      expect(run.pilot.canStand()).toBe(true);
      step(run, 825, 1);
      expect(run.pilot.pose.position.z).toBeLessThan(-17);
      step(run, 900, -1);
      expect(run.pilot.pose.position.z).toBeGreaterThan(1);
    });
    it(`operates each ${name} fountain at its control and keeps its rim solid`, () => {
      for (const drive of plan(variant).drives) {
        const p = plan(variant);
        p.spawn = drive.at;
        const run = structureWalk(joinKits([p]));
        const nozzle = p.pieces.find((item) => item.drive === drive.id);
        expect(run.pilot.canStand()).toBe(true);
        if (!nozzle) throw new Error('Unbound jets');
        const actuator = run.bindings.get(nozzle);
        step(run, 48, 0, 0, true);
        expect(actuator?.progress).toBeCloseTo(0.5);
        step(run, 52);
        expect(actuator?.progress).toBe(1);
        step(run, 100, 0, 0, true);
        expect(actuator?.progress).toBe(0);
        const [x, , z] = nozzle.at;
        p.spawn = [0, 0, z];
        const crossing = structureWalk(joinKits([p]));
        step(crossing, 220, 0, Math.sign(x));
        const gap = Math.abs(crossing.pilot.pose.position.x - x);
        expect(gap).toBeGreaterThan(garden.basin);
        expect(gap).toBeLessThan(garden.basin + 0.8);
      }
    });
    it(`offers six occupied seats in ${name} with clear dismounts`, () => {
      const seats = plan(variant).anchors.filter((a) => a.kind === 'sit');
      expect(seats).toHaveLength(6);
      for (const seat of seats) {
        const p = plan(variant);
        p.spawn = seat.at;
        const run = structureWalk(joinKits([p]));
        expect(run.pilot.canStand()).toBe(true);
        step(run, 1, 0, 0, true);
        expect(run.services.active?.id).toBe(seat.id);
        expect(run.services.active?.target).toEqual(seat.pose);
        expect(run.services.reserve(`10/${seat.id}`, 'guest')).toBe(false);
        step(run, 1, 0, 0, true);
        expect(run.services.active).toBeUndefined();
        expect(run.pilot.canStand()).toBe(true);
      }
    });
  }
  for (const service of ['power', 'water'] as const)
    it(`stops the running fountain on ${service} loss and permits a manual restart`, () => {
      const run = structureWalk(joinKits([plan()]));
      const spring = run.drives[0];
      step(run, 120, 0, 0, true);
      expect(spring?.progress).toBe(1);
      run.services.online[service] = false;
      step(run, 120);
      expect(run.services.powered('water')).toBe(false);
      expect(spring?.progress).toBe(0);
      step(run, 1, 0, 0, true);
      expect(run.services.message).toBe(`${service} offline`);
      run.services.online[service] = true;
      step(run, 120, 0, 0, true);
      expect(spring?.progress).toBe(1);
    });
});

it('walks from the entrance to a plaza seat, dismounts and returns to the centre aisle', () => {
  const run = structureWalk(joinKits([plan()]));
  const pos = run.pilot.pose.position;
  for (let i = 0; i < 120 && pos.z > -1.99; i++) step(run, 1, 1);
  for (let i = 0; i < 220 && pos.x > -3.73; i++) step(run, 1, 0, -1);
  step(run, 20);
  step(run, 1, 0, 0, true);
  expect(run.services.active?.kind).toBe('sit');
  step(run, 1, 0, 0, true);
  for (let i = 0; i < 220 && pos.x < 0; i++) step(run, 1, 0, 1);
  expect(Math.abs(pos.x)).toBeLessThan(0.25);
  expect(run.pilot.canStand()).toBe(true);
});
