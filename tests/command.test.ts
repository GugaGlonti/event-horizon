import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { layouts, plan } from '@/engine/stations/kits/command';
import { plan as access } from '@/engine/stations/kits/vertical';
import { joinKits, validateKit } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';

const dt = 1 / 120;
describe.each(layouts.map((name, i) => ({ name, i })))('Command 17 · $name', ({ i }) => {
  it('crosses from the lower stair landing, reaches the observation windows and returns', () => {
    const p = plan(i);
    expect(validateKit(JSON.parse(JSON.stringify(p)))).toEqual(plan(i));
    const stairs = access();
    const run = structureWalk(joinKits([stairs, p]));
    for (const forward of [1, -1]) {
      const input = { ...neutralWalk, forward, run: true };
      for (let tick = 0; tick < 1500; tick++) run.step(input, dt);
      const { x, y, z } = run.pilot.pose.position;
      expect(x).toBeCloseTo(0);
      if (forward > 0) {
        expect(y).toBeCloseTo(stairs.rise);
        expect(z).toBeLessThan(3 - stairs.length - p.length);
      } else {
        expect(y).toBeCloseTo(0);
        expect(z).toBeGreaterThan(0.9);
      }
    }
  });
  it('reaches and releases all watch stations from the central lane', () => {
    const p = plan(i);
    for (const anchor of p.anchors) {
      p.spawn = [0, 0, anchor.at[2]];
      const run = structureWalk(joinKits([p]));
      const right = Math.sign(anchor.at[0]);
      const input = { ...neutralWalk, right };
      for (
        let tick = 0;
        tick < 550 && Math.abs(run.pilot.pose.position.x - anchor.at[0]) > 0.1;
        tick++
      )
        run.step(input, dt);
      expect(Math.abs(run.pilot.pose.position.x - anchor.at[0])).toBeLessThan(0.11);
      run.step(neutralWalk, dt, true);
      expect(run.services.active?.id).toBe(anchor.id);
      if (anchor.kind === 'sit') expect(run.services.active?.target).toEqual(anchor.pose);
      expect(run.services.reserve(`17/${anchor.id}`, 'crew')).toBe(false);
      run.step(neutralWalk, dt, true);
      expect(run.services.active).toBeUndefined();
      expect(run.pilot.canStand()).toBe(true);
    }
  });
  it('links the tower at spawn and requires power to operate the mast and display', () => {
    const p = plan(i);
    const run = structureWalk(joinKits([p]));
    run.step(neutralWalk, dt, true);
    expect(run.services.active?.id).toBe('tower');
    run.services.online.power = false;
    run.step(neutralWalk, dt);
    expect(run.services.active).toBeUndefined();
    run.step(neutralWalk, dt, true);
    expect(run.services.message).toMatch(/power offline/);
    for (let n = 0; n < 125; n++) run.step({ ...neutralWalk, right: 1 }, dt);
    expect(run.nearby()?.source.id).toBe('deploy');
    run.step(neutralWalk, dt, true);
    expect(run.drives[0]?.target).toBe(false);
    run.services.online.power = true;
    for (const progress of [1, 0]) {
      run.step(neutralWalk, dt, true);
      for (let n = 0; n < 235; n++) run.step(neutralWalk, dt);
      expect(run.drives[0]?.progress).toBe(progress);
      expect([...run.bindings.keys()].filter((piece) => piece.model === 'Radar')).toHaveLength(
        i + 1,
      );
      expect([...run.bindings.keys()].filter((piece) => piece.model === 'Tracks')).toHaveLength(
        i + 1,
      );
    }
  });
});
