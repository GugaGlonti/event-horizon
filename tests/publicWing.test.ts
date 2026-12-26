import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { entrance, PublicWing } from '@/engine/characters/publicWing';
import { walkingBerth, walkingPorts } from '@/engine/characters/walkingPorts';
import { Vector3 } from '@/engine/math/linear';
import { SYSTEMS } from '@/engine/world/systems';

describe('Public rooms', () => {
  it('only admits actual pads, with the whole wing inside the assigned apron', () => {
    for (const key of ['helios', 'haven', 'rime'] as const) {
      const site = walkingPorts[key];
      const station = SYSTEMS.find((s) => s.id === site.system)?.stations?.find(
        (s) => s.id === site.station,
      );
      const apron = station?.boxes.findLast((b) => b.role === 'hangar');
      if (!station || !apron) throw new Error('Station missing');
      expect(station.parentId).toBe(site.body);
      expect(station.ports.map((p) => p.id)).toEqual(site.ports);
      for (const port of station.ports) {
        const location = walkingBerth(station.id, port.id);
        expect(location?.key).toBe(key);
        const deck = new Concourse(key, 'standard', location?.pad);
        const boxes = deck.wing?.obstacles;
        if (!boxes) throw new Error('Missing wing');
        for (const box of boxes) {
          expect(
            Math.abs(port.position[0] + box.center.x - apron.center[0]) + box.half.x,
          ).toBeLessThan(apron.size[0] / 2);
          expect(
            Math.abs(port.position[2] + box.center.z - apron.center[2]) + box.half.z,
          ).toBeLessThan(apron.size[2] / 2);
          expect(box.center.x - box.half.x).toBeGreaterThan(5);
        }
      }
    }
    expect(walkingBerth(walkingPorts.rime.station, 'pad-3')).toBeNull();
    expect(walkingBerth(walkingPorts.haven.station, 'hangar-1')).toBeNull();
  });
  it('keeps the entrance solid until ready, holds it for a waiting dog and retires only on return', () => {
    const deck = new Concourse('haven');
    const wing = deck.wing;
    if (!wing) throw new Error('No clinic');
    const changes: boolean[] = [];
    const off = wing.subscribe(() => changes.push(wing.requested()));
    const dog = new CharacterController(deck, dogs['crew-pilot'], 18, 27, Math.PI);
    const p = dog.pose.position;
    let tick = 0;
    const move = (seconds: number, forward: number) => {
      for (let i = 0; i < 120 * seconds; i++) {
        deck.step(++tick / 120, 1 / 120, p, false);
        dog.step({ ...neutralWalk, forward, run: true }, 1 / 120);
      }
    };
    dog.pose.orbit = Math.PI;
    move(3, 1);
    expect(wing.fraction).toBe(0);
    expect(dog.blocked).toBe('solid');
    expect(p.z).toBeLessThan(entrance);
    wing.ready = true;
    move(1, 1);
    move(4, 0);
    expect(wing.fraction).toBe(1);
    expect(wing.attendant.yielding).toBe(true);
    move(2, 1);
    expect(p.z).toBeGreaterThan(35);
    move(4, 0);
    expect(wing.fraction).toBe(0);
    expect(wing.requested()).toBe(true);
    // Return just beyond the streaming threshold, still in the approach lane.
    while (p.z >= 12 && tick < 30 * 120) move(0.1, -1);
    expect(p.z).toBeLessThan(12);
    expect(wing.ready).toBe(false);
    expect(changes).toEqual([true, false]);
    move(6, 1);
    expect(changes).toEqual([true, false, true]);
    off();
  });
  it('keeps the pressure door reachable at a run on return from the apron', () => {
    const deck = new Concourse('haven');
    const porter = deck.residents[0];
    if (!porter) throw new Error('Missing porter');
    // The porter has just returned from the passing bay, facing away from it.
    porter.yaw = Math.PI;
    const dog = new CharacterController(deck, dogs['crew-pilot'], 18, -4.64, Math.PI / 2);
    dog.pose.orbit = Math.PI;
    for (let i = 0; i < 120 * 4 && dog.pose.position.x > 11.58; i++) {
      deck.step(i / 120, 1 / 120, dog.pose.position, false);
      dog.step({ ...neutralWalk, right: 1, run: true }, 1 / 120);
    }
    expect(deck.door.inReach(dog.pose.position)).toBe(true);
    expect(porter.center.z).toBeLessThan(-5.4);
  });
  it('reverses a blocked lounge visitor before its scheduled turn', () => {
    const deck = new Concourse('haven');
    const visitor = deck.residents[1];
    if (!visitor) throw new Error('Visitor missing');
    for (let i = 0; i < 165; i++) visitor.step(8 + i / 120, 1 / 120, undefined, false);
    const z = visitor.center.z;
    const blocker = new Vector3(visitor.center.x, 0, z + 1.14);
    for (let i = 0; i < 175; i++) visitor.step(9.4 + i / 120, 1 / 120, blocker, false);
    expect(visitor.yielding).toBe(true);
    expect(visitor.center.z).toBeLessThan(z - 0.35);
    for (let i = 0; i < 500; i++) visitor.step(11 + i / 120, 1 / 120, undefined, false);
    expect(visitor.yielding).toBe(false);
  });
  it('moves a worker into a passing bay, then resumes the lane without crossing the pilot', () => {
    const wing = new PublicWing('rime', false);
    const dog = new Vector3(18, 0, 31);
    const run = (time: number, p?: Vector3) => {
      for (let i = 0; i < 480; i++) {
        wing.step(time + i / 120, 1 / 120, p);
        if (p && p.z === 34.3 && wing.attendant.center.x > p.x - 1.23)
          throw new Error('Worker crossed the blocked lane');
      }
    };
    run(0);
    expect(wing.attendant.center.x).toBeCloseTo(18.35);
    run(4, dog);
    expect(wing.attendant.center.x).toBeCloseTo(14.8);
    dog.z = 34.3;
    run(18, dog);
    run(22);
    for (let i = 0; i < 60; i++) wing.step(26 + i / 120, 1 / 120);
    expect(wing.attendant.center.x).toBeCloseTo(18.35);
    expect(wing.attendant.yielding).toBe(false);
  });
});
