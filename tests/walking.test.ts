import { describe, expect, it, vi } from 'vitest';
import {
  CharacterController,
  dogs,
  neutralWalk,
  type WalkingInput,
} from '@/engine/characters/CharacterController';
import { type Deck, DeckCamera, DeckFrame } from '@/engine/characters/deck';
import { WalkingKeyboard } from '@/engine/input/WalkingKeyboard';
import { Vector3 } from '@/engine/math/linear';
import { Contact, sweepCapsule } from '@/engine/physics/capsule';
import { movingCourse, sampleCourseFrame, walkingCourse } from '@/engine/realms/walkingCourse';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FixedStepLoop } from '@/engine/simulation/FixedStepLoop';
import { RenderOrigin } from '@/engine/world/RenderOrigin';

const pilot = dogs['crew-pilot'];
const { fixedStep, maxFrameTime, maxSteps } = FLIGHT_STEP_CONFIG;
const run = { ...neutralWalk, forward: 1, run: true };
function advance(c: CharacterController, ticks: number, change: Partial<WalkingInput> = {}) {
  const input = { ...neutralWalk, ...change };
  for (let i = 0; i < ticks; i++) c.step(input, fixedStep);
  return c.pose.position;
}
const floor = { x: 0, z: 0, height: 0, width: 20, depth: 20, grade: 0 };
const plane: Deck = { id: 'flat', floor: [floor], obstacles: [] };
const wall = { center: new Vector3(1, 1, 0), half: new Vector3(0.1, 1, 8) };

describe('capsule contact', () => {
  it('sweeps the entire axial segment, chooses the first surface and skips tangential contact', () => {
    const hit = new Contact();
    const start = new Vector3(0, 0.6, 0);
    const delta = new Vector3(12, 0, 0);
    const rail = { center: new Vector3(2, 1.05, 0), half: new Vector3(0.005, 0.1, 1) };
    sweepCapsule(start, delta, 0.1, 0.4, rail, hit);
    expect(hit.time).toBeCloseTo(1.895 / 12, 6);
    sweepCapsule(start, delta, 0.1, 0.4, wall, hit);
    expect(hit.time).toBeCloseTo(0.8 / 12, 6);
    expect(hit.normal.x).toBe(-1);
    hit.reset();
    sweepCapsule(new Vector3(0.8, 1, 0), new Vector3(0, 0, 1), 0.1, 0.4, wall, hit);
    expect(hit.time).toBe(1);
  });
  it('rounds corners and reports initial penetration depth', () => {
    const hit = new Contact();
    const start = new Vector3(0, 1, 8.06);
    sweepCapsule(start, new Vector3(1, 0, 0), 0.1, 0.2, wall, hit);
    expect(hit.time).toBeCloseTo(0.82, 5);
    expect(hit.normal.z).toBeCloseTo(0.6, 5);
    hit.reset();
    sweepCapsule(new Vector3(0.81, 1, 0), new Vector3(), 0.1, 0.2, wall, hit);
    expect(hit.depth).toBeCloseTo(0.01);
  });
});

describe('quadruped controller', () => {
  it('replays identical local trajectories at 30, 60 and 144 fps', () => {
    function trace(rate: number) {
      const loop = new FixedStepLoop(fixedStep, maxFrameTime, maxSteps);
      const c = new CharacterController(movingCourse, pilot, 0, 4.7);
      const positions: number[] = [];
      let tick = 0;
      const step = (dt: number) => {
        c.step(
          tick === 72
            ? { ...run, jump: true }
            : tick < 455
              ? run
              : tick < 555
                ? { ...neutralWalk, right: 1 }
                : neutralWalk,
          dt,
        );
        if (++tick % 24 === 0)
          positions.push(...c.pose.position.toArray(), c.pose.yaw, c.pose.travel);
      };
      for (let i = 0; i < rate * 6; i++) loop.advance(1 / rate, step);
      expect(tick).toBe(720);
      expect(c.pose.position.y).toBeCloseTo(0.45);
      return positions;
    }
    const baseline = trace(60);
    expect(trace(30)).toEqual(baseline);
    expect(trace(144)).toEqual(baseline);
  });
  it('normalizes diagonals, bounds pitch, and recentres on the current heading', () => {
    const c = new CharacterController(plane, pilot);
    advance(c, 90, { ...run, right: 1, pitch: 1 });
    expect(c.velocity.length()).toBeCloseTo(4.2);
    expect(c.pose.yaw).toBeCloseTo(-Math.PI / 4);
    expect(c.pose.pitch).toBeLessThan(1.1);
    advance(c, 1, { recenter: true });
    expect(c.pose.orbit).toBeCloseTo(c.pose.yaw);
    advance(c, 120, { forward: 1 });
    expect(c.velocity.x).toBeCloseTo(-c.velocity.z);
    const stop = advance(c, 30).clone();
    expect(advance(c, 120)).toEqual(stop);
  });
  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'walks %s up six steps, across the sill and back down',
    (id) => {
      const c = new CharacterController(walkingCourse, dogs[id], 0, 4.7);
      advance(c, 1000, run);
      expect(c.pose.position.z).toBeLessThan(-5);
      expect(c.pose.position.y).toBeCloseTo(0.45);
      expect(c.blocked).toBe('solid');
      expect(c.contacts).toBeLessThanOrEqual(4);
      advance(c, 1000, { ...run, forward: -1 });
      expect(c.pose.position.z).toBeGreaterThan(5);
      expect(c.pose.position.y).toBe(0);
    },
  );
  it('distinguishes a small courier from the taller pilot at a low door', () => {
    const tall = new CharacterController(walkingCourse, pilot, -3, -2);
    const small = new CharacterController(walkingCourse, dogs['crew-pip'], -3, -2);
    expect(advance(tall, 360, run).z).toBeGreaterThan(-3.4);
    expect(tall.blocked).toBe('solid');
    expect(advance(small, 360, run).z).toBeLessThan(-5);
  });
  it('respects rise limits, blocked overhead space, and an unsupported deck edge', () => {
    const step = { ...floor, height: 0.1, z: -2, depth: 2 };
    const ceiling = { center: new Vector3(0, 1.06, 0), half: new Vector3(1, 0.2, 3) };
    for (const deck of [
      { ...plane, floor: [floor, { ...step, height: 0.21 }] },
      { ...plane, floor: [floor, step], obstacles: [ceiling] },
      { ...plane, floor: [{ ...floor, depth: 2 }] },
    ]) {
      const c = new CharacterController(deck, pilot);
      const first = advance(c, 240, run).clone();
      expect(first.z).toBeGreaterThan(-0.79);
      expect(first.y).toBe(0);
      expect(advance(c, 600, run)).toEqual(first);
    }
  });
  it('climbs gentle grades, rejects steep approaches and slides downhill from above', () => {
    const gentle = new CharacterController(walkingCourse, pilot, 3, 2.4);
    advance(gentle, 85, run);
    expect(gentle.pose.incline).toBeCloseTo(Math.atan(0.1875));
    expect(advance(gentle, 150, run).y).toBeCloseTo(0.45);
    const steep = new CharacterController(walkingCourse, pilot, -3, 1);
    expect(advance(steep, 300, run).y).toBe(0);
    expect(steep.blocked).toBe('steep');
    const sliding = new CharacterController(walkingCourse, pilot, -3, -0.7);
    expect(advance(sliding, 240).y).toBe(0);
    expect(sliding.pose.position.z).toBeGreaterThan(-0.2);
  });
  it('slides along a wall, sweeps turning limbs and stops in a corner without creeping through', () => {
    const end = { center: new Vector3(0, 1, -3), half: new Vector3(3, 1, 0.02) };
    const c = new CharacterController({ ...plane, obstacles: [wall, end] }, pilot);
    const p = advance(c, 300, { ...run, right: 1 });
    expect(p.z).toBeLessThan(-2.2);
    expect(c.blocked).toBe('solid');
    const atRest = p.clone();
    expect(advance(c, 240, { ...run, right: 1 })).toEqual(atRest);
    for (let i = 0; i < 240; i++) {
      advance(c, 1, { right: -1 });
      for (const volume of pilot.capsules) {
        expect(p.x - Math.sin(c.pose.yaw) * volume.forward + volume.radius).toBeLessThanOrEqual(
          0.900001,
        );
        expect(p.z - Math.cos(c.pose.yaw) * volume.forward - volume.radius).toBeGreaterThanOrEqual(
          -2.980001,
        );
      }
    }
    expect(p.x).toBeLessThan(0);
  });
  it('resolves a shallow overlap but refuses an unbounded correction', () => {
    const deck = { ...plane, obstacles: [wall] };
    const c = new CharacterController(deck, pilot, 0.72, 0);
    expect(advance(c, 1).x).toBeCloseTo(0.71, 3);
    const trapped = new CharacterController(deck, pilot, 1, 0);
    expect(advance(trapped, 120, run)).toEqual(new Vector3(1, 0, 0));
    expect(trapped.grounded).toBe(false);
  });
});

describe('jumping on foot', () => {
  it.each(Object.keys(dogs) as (keyof typeof dogs)[])(
    'gives %s one ballistic arc for a held press, then rearms on release',
    (id) => {
      const c = new CharacterController(plane, dogs[id]);
      const input = { ...neutralWalk, jump: true };
      let apex = 0;
      let takeoffs = 0;
      for (let i = 0; i < 215; i++) {
        const before = c.grounded;
        c.step(input, fixedStep);
        if (before && !c.grounded) takeoffs++;
        apex = Math.max(apex, c.pose.position.y);
        expect(c.pose.position.y).toBeGreaterThanOrEqual(0);
        expect(c.pose.airborneHeight).toBe(c.pose.position.y);
      }
      expect(takeoffs).toBe(1);
      expect(apex).toBeCloseTo(0.545 * c.body.scale, 3);
      expect(c.grounded).toBe(true);
      expect(c.velocity.lengthSq()).toBe(0);
      advance(c, 1);
      advance(c, 1, input);
      expect(c.grounded).toBe(false);
      advance(c, 8);
      const vertical = c.velocity.y;
      advance(c, 1, input);
      expect(c.velocity.y).toBeLessThan(vertical);
    },
  );

  it('carries takeoff speed over the high tread and ignores an abrupt airborne reversal', () => {
    const c = new CharacterController(walkingCourse, pilot, 5.55, 4.7);
    const blocked = new CharacterController(walkingCourse, pilot, 5.55, 4.7);
    expect(advance(blocked, 120, run).z).toBeGreaterThan(2.72);
    advance(c, 42, run);
    const start = c.pose.position.z;
    advance(c, 1, { ...run, jump: true });
    advance(c, 1, { forward: -1 });
    expect(c.velocity.z).toBeLessThan(-4);
    advance(c, 54);
    expect(c.pose.position.z).toBeLessThan(2.1);
    expect(c.grounded).toBe(false);
    advance(c, 25);
    expect(c.grounded).toBe(true);
    expect(c.pose.position.y).toBe(0);
    expect(start - c.pose.position.z).toBeCloseTo(2.8, 1);
  });

  it('stops rising at a low ceiling and returns to a supported deck behind a barrier', () => {
    const ceiling = { center: new Vector3(0, 1.08, 0), half: new Vector3(3, 0.08, 3) };
    const barrier = { center: new Vector3(0, 1, -1.7), half: new Vector3(3, 1, 0.005) };
    const c = new CharacterController({ ...plane, obstacles: [ceiling, barrier] }, pilot);
    let apex = 0;
    for (let i = 0; i < 120; i++) {
      c.step({ ...run, jump: i === 0 }, fixedStep);
      apex = Math.max(apex, c.pose.position.y);
      expect(c.pose.position.z).toBeGreaterThan(-1.1);
    }
    expect(apex).toBeCloseTo(0.16, 3);
    expect(c.grounded).toBe(true);
    expect(c.pose.position.y).toBe(0);
  });

  it('keeps a landing footprint at unsupported edges on the moving deck', () => {
    const c = new CharacterController(
      { ...movingCourse, floor: [{ ...floor, depth: 2 }], obstacles: [] },
      pilot,
    );
    advance(c, 30, run);
    advance(c, 10, { ...run, jump: true });
    expect(c.grounded).toBe(false);
    advance(c, 90, run);
    expect(c.blocked).toBe('edge');
    expect(c.grounded).toBe(true);
    expect(c.canStand()).toBe(true);
    expect(c.pose.position.z).toBeGreaterThan(-0.79);
  });
});

describe('support and camera', () => {
  it('stays on the same spot for ten simulated minutes with no velocity duplication across rebases', () => {
    const c = new CharacterController(movingCourse, pilot, 0, 4.7);
    const frame = new DeckFrame();
    const p = new Vector3(),
      v = new Vector3(),
      local = new Vector3();
    const origin = new RenderOrigin();
    const start = c.pose.position.clone();
    const expected = new Vector3();
    let largest = 0;
    for (let i = 0; i < 600; i++) {
      advance(c, 120);
      sampleCourseFrame(movingCourse, c.pose.time, frame);
      frame.resolve(c.pose.position, c.velocity, p, v);
      origin.update(p);
      expect(origin.toRender(p, origin.position.clone()).length()).toBeLessThan(513);
      local.subVectors(p, frame.position).applyQuaternion(frame.orientation.clone().invert());
      largest = Math.max(largest, local.distanceTo(start));
      const angle = c.pose.time * 0.26;
      expected.set(1.6 + 0.26 * 4.7 * Math.cos(angle), 0, -0.26 * 4.7 * Math.sin(angle));
      expect(v.distanceTo(expected)).toBeLessThan(1e-10);
    }
    expect(origin.position.x).toBe(1024);
    expect(largest).toBeLessThan(1e-12);
    expect(c.pose.position).toEqual(start);
    expect(c.pose.travel).toBe(0);
    frame.resolve(start, new Vector3(0, 0, -1), p, v);
    expect(
      v.sub(expected).distanceTo(new Vector3(0, 0, -1).applyQuaternion(frame.orientation)),
    ).toBeLessThan(1e-10);
  });
  it('compresses against a wall and eases back after clearance', () => {
    const camera = new DeckCamera({ ...plane, obstacles: [wall] });
    const p = new Vector3(0, 0.5, 0);
    const eye = new Vector3();
    const update = () => camera.follow(p, eye.set(1.3, 0, 0), 1 / 60);
    expect(update().x).toBeCloseTo(0.815, 4);
    p.x = -2;
    expect(update().distanceTo(p)).toBeLessThan(1.2);
    for (let i = 0; i < 120; i++) update();
    expect(eye.distanceTo(p)).toBeCloseTo(1.3, 4);
  });
  it('keeps the eye out of the muzzle when orbiting against the end crate', () => {
    const camera = new DeckCamera(walkingCourse);
    const target = new Vector3(0, 0.887, -5.63545);
    const eye = new Vector3();
    for (let i = 0; i <= 120; i++) {
      const angle = (i * Math.PI) / 120;
      camera.follow(target, eye.set(2.28 * Math.sin(angle), 0.73, 2.28 * Math.cos(angle)), 1 / 60);
      expect(eye.distanceTo(target)).toBeGreaterThan(1);
    }
    expect(eye.y).toBeGreaterThan(1.6);
  });
});

describe('walking keyboard ownership', () => {
  it('clears held intent on visibility changes, ignores repeats and releases all controls', () => {
    const target = new EventTarget();
    const documentTarget = new EventTarget();
    vi.stubGlobal('window', target);
    vi.stubGlobal('document', documentTarget);
    vi.stubGlobal('HTMLElement', class {});
    const press = (code: string, repeat = false) => {
      const event = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    try {
      const keys = new WalkingKeyboard();
      expect(press('KeyW')).toBe(false);
      const stop = keys.listen();
      expect(press('KeyW')).toBe(true);
      expect(press('KeyE')).toBe(false);
      expect(press('KeyX')).toBe(false);
      expect(press('KeyR')).toBe(true);
      expect(keys.sample().weapon).toBe('reload');
      expect(keys.sample().weapon).toBeUndefined();
      keys.trigger();
      expect(keys.sample().weapon).toBe('fire');
      expect(keys.sample().weapon).toBeUndefined();
      keys.trigger();
      keys.clear();
      expect(keys.sample().weapon).toBeUndefined();
      press('KeyW');
      expect(press('Tab')).toBe(false);
      expect(press('Space')).toBe(true);
      expect(keys.sample().jump).toBe(true);
      press('Space', true);
      expect(keys.sample().jump).toBe(false);
      target.dispatchEvent(Object.assign(new Event('keyup'), { code: 'Space' }));
      press('Space');
      press('KeyC');
      press('ShiftLeft');
      expect(keys.sample()).toMatchObject({ forward: 1, run: true, jump: true, recenter: true });
      expect(keys.sample().recenter).toBe(false);
      keys.setAim(true);
      expect(keys.sample()).toMatchObject({ aim: true, run: false, forward: 1 });
      press('ShiftRight');
      expect(keys.sample()).toMatchObject({ aim: true, run: false });
      keys.setAim(false);
      expect(keys.sample()).toMatchObject({ aim: false, run: true });
      documentTarget.dispatchEvent(new Event('visibilitychange'));
      press('KeyW', true);
      expect(keys.sample()).toEqual(neutralWalk);
      press('ArrowRight');
      expect(keys.sample().orbit).toBe(-1);
      stop();
      expect(press('ArrowRight')).toBe(false);
      expect(keys.sample()).toEqual(neutralWalk);
      const lab = new WalkingKeyboard(true);
      const stopLab = lab.listen();
      press('KeyR');
      expect(press('KeyF')).toBe(false);
      press('KeyQ');
      expect(lab.sample().roll).toBe(1);
      press('ShiftLeft');
      press('KeyZ');
      press('Space');
      expect(lab.sample()).toMatchObject({
        vertical: 1,
        roll: -1,
        brake: true,
        jump: true,
        reel: -1,
      });
      expect(lab.sample()).toMatchObject({ brake: true, jump: false });
      target.dispatchEvent(new Event('blur'));
      press('Space', true);
      expect(lab.sample()).toMatchObject({
        vertical: 0,
        roll: 0,
        brake: false,
        jump: false,
        reel: 0,
      });
      stopLab();
      expect(press('KeyR')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
