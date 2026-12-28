import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { DeckCamera } from '@/engine/characters/deck';
import { portWalk } from '@/engine/characters/fieldWalk';
import { ShipBoarding, surveyDeckY } from '@/engine/characters/peregrineBoarding';
import { rimeGateHeight, rimeLiftHeight } from '@/engine/characters/rimeLift';
import { Vector3 } from '@/engine/math/linear';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

const dt = 1 / 120;
function pilot(x: number, z: number, start: number, east = false) {
  const system = SYSTEMS.find((s) => s.id === 'vesper');
  if (!system) throw new Error('Missing Vesper');
  const padX = east ? 50 : -50;
  const station = new Concourse('rime', 'standard', east ? 'pad-2' : 'pad-1');
  const field = portWalk(new SystemRuntime(system), station);
  const lift = station.rimeLift;
  if (!field || !lift) throw new Error('Missing Survey lift');
  lift.sync(start);
  const boarding = new ShipBoarding('ship', [], field);
  const yaw = Math.PI / 2;
  if (!boarding.restore({ x: x - padX, z, yaw, orbit: yaw, pitch: 0.25 }) || !boarding.walker)
    throw new Error('Unsafe start');
  const walker = boarding.walker;
  const p = walker.pose.position;
  const step = (time: number, forward = 0, jump = false, right = 0) => {
    lift.sync(time);
    boarding.tick(dt, { ...neutralWalk, forward, right, run: true, jump });
  };
  const run = (time: number, seconds: number, forward = 0, right = 0) => {
    for (let i = 1; i <= Math.round(seconds / dt); i++) step(time + i * dt, forward, false, right);
  };
  return {
    step,
    run,
    walker,
    field,
    p,
    get x() {
      return p.x + padX;
    },
    get height() {
      return p.y - surveyDeckY;
    },
  };
}

describe('Rime relay access', () => {
  it('carries the same passenger in the standalone laboratory deck', () => {
    const deck = new Concourse('rime', 'standard', 'pad-1');
    const ship = new ShipBoarding('ship', [], deck);
    expect(ship.restore({ x: -26, z: -85.5, yaw: 0, orbit: 0, pitch: 0.1 })).toBe(true);
    for (let i = 1; i <= 14 * 120; i++) {
      deck.rimeLift?.sync(i * dt);
      ship.tick(dt, neutralWalk);
    }
    expect(ship.walker?.pose.position.y).toBeCloseTo(surveyDeckY + 12);
  });

  it('traverses both flights and the glazed bridge in both directions', () => {
    const a = pilot(-47, -81, 0);
    let time = 0;
    function reach(x: number, z: number, forward: number, right: number) {
      const remaining = () => (forward ? (a.x - x) * forward : (a.p.z - z) * right);
      for (let i = 0; i < 1800 && remaining() > 0.36; i++) {
        time += dt;
        a.step(time, forward, false, right);
      }
      a.run(time, 0.24);
      time += 0.24;
      expect(a.x).toBeCloseTo(x, 0);
      expect(a.p.z).toBeCloseTo(z, 0);
      expect(a.walker.canStand()).toBe(true);
    }
    reach(-98, -81, 1, 0);
    reach(-98, -43, 0, -1);
    reach(-106, -43, 1, 0);
    expect(a.height).toBeCloseTo(12);
    reach(-98, -43, -1, 0);
    reach(-98, -81, 0, 1);
    reach(-47, -81, -1, 0);
    expect(a.height).toBeCloseTo(0);
  });
  it('keeps walkers inside the glazed corners and the long span', () => {
    const a = pilot(-98, -81, 0, true);
    a.run(0, 1.3, 1);
    expect(a.x).toBeGreaterThan(-100.5);
    expect(a.x).toBeLessThan(-99.5);
    const b = pilot(-98, -62, 0);
    b.run(0, 1.5, -1);
    expect(b.x).toBeLessThan(-95.5);
    expect(b.x).toBeGreaterThan(-96.5);
    const c = pilot(-98, -43, 0);
    c.run(0, 1.4, 0, -1);
    expect(c.p.z).toBeLessThan(-40.5);
    expect(c.p.z).toBeGreaterThan(-41.5);
  });
  it('approaches the lift from the foot of the stairs', () => {
    const a = pilot(-47, -81, 0);
    a.run(0, 1.14, 0, 1);
    a.run(1.14, 0.3);
    expect(a.p.z).toBeCloseTo(-85.5, 0);
    a.run(23, 7, 1);
    expect(a.x).toBeLessThan(-75);
  });
  it('guards both openings and permits through travel on each dwell', () => {
    const a = pilot(-72, -85.5, 12, true);
    a.run(12, 2, 1);
    expect(a.x).toBeGreaterThan(-74);
    a.run(28, 2, 1);
    expect(a.x).toBeLessThan(-76);
    expect(a.x).toBeGreaterThan(-78);
    a.run(30, 0.4);
    a.step(41);
    expect(a.height).toBeCloseTo(rimeLiftHeight(41));
    a.run(42, 0.8, 1);
    expect(a.x).toBeGreaterThan(-78);
    a.run(42.8, 1, 1);
    expect(a.x).toBeLessThan(-80);
    expect(a.height).toBeCloseTo(12);
    a.run(46, 2, -1);
    expect(a.x).toBeGreaterThan(-78);
    expect(a.x).toBeLessThan(-74);
    a.run(48, 0.4);
    a.run(56, 1.6, -1);
    expect(a.x).toBeGreaterThan(-74);
    expect(a.height).toBeCloseTo(0);
  });
  it('shares the analytical clock between berths without sharing a rider or stale pose', () => {
    const a = pilot(-76, -85.5, 2);
    const b = pilot(-72, -85.5, 2, true);
    a.step(11);
    b.step(11);
    expect(a.height).toBeCloseTo(6);
    expect(b.height).toBeCloseTo(0);
    const rejoined = pilot(-76, -85.5, 11, true);
    expect(rejoined.height).toBeCloseTo(a.height);
    a.step(28 * 9 + 17);
    expect(a.height).toBeCloseTo(12);
    expect(a.walker.canStand()).toBe(true);
    expect(rejoined.height).toBeCloseTo(6);
  });
  it.each([-74.13, -73.91, -74])('clears a rider paused on the sill at %f', (x) => {
    const a = pilot(x, -85.5, 6.99);
    a.run(7, 1.3);
    a.step(16);
    expect(a.walker.canStand()).toBe(true);
    expect(a.height).toBeCloseTo(x < -74 ? 12 : 0);
  });
  it.each([-78.19, -77.91, -78])(
    'recovers on the safe side after clocks skip upper departure at %f',
    (x) => {
      const a = pilot(x, -85.5, 20);
      a.step(26);
      expect(a.walker.canStand()).toBe(true);
      expect(a.height).toBeCloseTo(x > -78 ? rimeLiftHeight(26) : 12);
    },
  );
  it('holds a pilot outside the upper gate while the car is below', () => {
    const a = pilot(-81, -85.5, 1);
    a.run(1, 2, -1);
    expect(a.x).toBeLessThan(-78);
    expect(a.height).toBeCloseTo(12);
    expect(a.walker.canStand()).toBe(true);
  });
  it('keeps the camera inside a moving car during a jump', () => {
    const a = pilot(-76, -85.5, 10);
    a.step(10, 0, true);
    a.run(10, 0.25);
    expect(a.walker.pose.airborneHeight).toBeGreaterThan(0.1);
    const cam = new DeckCamera(a.field);
    const eye = cam.follow(a.p.clone().add(new Vector3(0, 0.41, 0)), new Vector3(0, 4, 0.1), dt);
    expect(eye.y).toBeLessThan(surveyDeckY + rimeLiftHeight(10.25) + 3);
    a.run(10.25, 1.1);
    expect(a.walker.canStand()).toBe(true);
  });
  it('raises a shutter only when the car is at its stop', () => {
    for (let i = -500; i < 500; i++) {
      const t = i * 0.073;
      for (const upper of [false, true])
        if (rimeGateHeight(t, upper) > 0) expect(rimeLiftHeight(t)).toBe(upper ? 12 : 0);
    }
  });
});
