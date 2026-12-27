import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { PublicWing, ServiceShutter } from '@/engine/characters/publicWing';
import { walkingBerth, walkingPorts } from '@/engine/characters/walkingPorts';
import { Vector3 } from '@/engine/math/linear';
import { SYSTEMS } from '@/engine/world/systems';

describe('Public rooms', () => {
  it('only admits actual pads, with one service location for every berth', () => {
    for (const key of ['helios', 'haven', 'rime'] as const) {
      const site = walkingPorts[key];
      const station = SYSTEMS.find((s) => s.id === site.system)?.stations?.find(
        (s) => s.id === site.station,
      );
      const apron = station?.boxes.findLast((b) => b.role === 'hangar');
      if (!station || !apron) throw new Error('Station missing');
      expect(station.parentId).toBe(site.body);
      expect(station.ports.map((p) => p.id)).toEqual(site.ports);
      const anchors = new Set<string>();
      for (const port of station.ports) {
        const location = walkingBerth(station.id, port.id);
        expect(location?.key).toBe(key);
        const deck = new Concourse(key, 'standard', location?.pad);
        const boxes = deck.wing?.obstacles;
        if (!boxes || !deck.wing) throw new Error('Missing wing');
        for (const target of [deck.wing.front, deck.wing.side]) {
          anchors.add(
            [
              target.id,
              Math.round((port.position[0] + target.body.center.x) * 100),
              target.body.center.z,
            ].join('/'),
          );
          expect(target.body.center.z).toBeLessThan(-70);
        }
      }
      expect(anchors.size).toBe(2);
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
    const dog = new CharacterController(
      deck,
      dogs['crew-pilot'],
      wing.location.x,
      wing.location.z + 5,
      0,
    );
    const p = dog.pose.position;
    let tick = 0;
    const move = (seconds: number, forward: number) => {
      for (let i = 0; i < 120 * seconds; i++) {
        deck.step(++tick / 120, 1 / 120, p, false);
        dog.step({ ...neutralWalk, forward, run: true }, 1 / 120);
      }
    };
    const entrance = wing.location.z;
    dog.pose.orbit = 0;
    move(3, 1);
    expect(wing.fraction).toBe(0);
    expect(dog.blocked).toBe('solid');
    expect(p.z).toBeGreaterThan(entrance);
    wing.ready = true;
    move(1, 1);
    move(4, 0);
    expect(wing.fraction).toBe(1);
    expect(wing.attendant.yielding).toBe(true);
    move(2, 1);
    expect(p.z).toBeLessThan(entrance - 4);
    move(4, 0);
    expect(wing.fraction).toBe(0);
    expect(wing.requested()).toBe(true);
    // Return just beyond the streaming threshold, still in the approach lane.
    while (p.z < entrance + 4 && tick < 30 * 120) move(0.1, -1);
    expect(p.z).toBeGreaterThan(entrance + 3);
    for (let i = 0; i < 120 * 8; i++) {
      deck.step(++tick / 120, 1 / 120, p, false);
      dog.step({ ...neutralWalk, right: 1, run: true }, 1 / 120);
    }
    expect(wing.ready).toBe(false);
    expect(changes).toEqual([true, false]);
    for (let i = 0; i < 120 * 8; i++) {
      deck.step(++tick / 120, 1 / 120, p, false);
      dog.step({ ...neutralWalk, right: -1, run: true }, 1 / 120);
    }
    expect(changes).toEqual([true, false, true]);
    off();
  });
  it('protects an occupied sill through an unmount and closes after the pilot clears it', () => {
    const deck = new Concourse('helios');
    const wing = deck.wing;
    if (!wing) throw new Error('Missing clinic');
    const { x, z } = wing.location;
    wing.ready = true;
    const run = (p: Vector3) => {
      for (let i = 0; i < 360; i++) wing.step(i / 120, 1 / 120, p);
    };
    run(new Vector3(x, 0, z + 2));
    const dog = new CharacterController(deck, dogs['crew-pilot'], x, z, 0);
    expect(dog.canStand()).toBe(true);
    wing.ready = false;
    run(dog.pose.position);
    expect(wing.fraction).toBe(1);
    expect(dog.canStand()).toBe(true);
    run(new Vector3(x, 0, z + 5));
    expect(wing.fraction).toBe(0);
    expect(dog.canStand()).toBe(false);
  });
  it('checks both sides of the worker before moving, independent of berth iteration order', () => {
    for (const reversed of [true, false]) {
      const door = new ServiceShutter();
      const a = new PublicWing('haven', false, -50);
      const b = new PublicWing('haven', false, 50);
      a.sharedDoor = b.sharedDoor = door;
      const left = new Vector3(a.location.x - 1.6, 0, a.attendant.center.z);
      const right = new Vector3(b.location.x + 1.6, 0, b.attendant.center.z);
      const run = (time: number, p?: Vector3, q?: Vector3) => {
        for (let i = 0; i < 360; i++) {
          const t = time + i / 120;
          if (reversed) door.observe(b, q);
          door.observe(a, p);
          if (!reversed) door.observe(b, q);
          door.advance(t, 1 / 120, true);
          a.step(t, 1 / 120, p);
          b.step(t, 1 / 120, q);
        }
        expect(a.attendant.offset).toBeCloseTo(b.attendant.offset);
        expect(a.attendant.travel).toBeCloseTo(b.attendant.travel);
      };
      run(0);
      expect(a.attendant.offset).toBeCloseTo(0.35);
      const parkedTravel = a.attendant.travel;
      run(3, left, right);
      expect(a.attendant.travel).toBe(parkedTravel);
      expect(a.attendant.center.x - left.x).toBeGreaterThanOrEqual(1.24);
      expect(right.x - b.attendant.center.x).toBeGreaterThanOrEqual(1.24);
      expect(a.attendant.speed).toBe(0);
      run(6, left);
      expect(a.attendant.offset).toBeCloseTo(3);
      run(9);
      run(12);
      run(15);
      expect(a.attendant.offset).toBeCloseTo(-3.2);
      expect(a.attendant.yielding).toBe(false);
    }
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
    const dog = new Vector3(wing.location.x, 0, wing.location.z + 0.5);
    const run = (time: number, p?: Vector3) => {
      for (let i = 0; i < 480; i++) {
        wing.step(time + i / 120, 1 / 120, p);
        if (p && p.z === wing.attendant.center.z && wing.attendant.center.x > p.x - 1.23)
          throw new Error('Worker crossed the blocked lane');
      }
    };
    run(0);
    expect(wing.attendant.center.x).toBeCloseTo(wing.location.x + 0.35);
    run(4, dog);
    expect(wing.attendant.center.x).toBeCloseTo(wing.location.x - 3.2);
    dog.z = wing.attendant.center.z;
    run(18, dog);
    run(22);
    for (let i = 0; i < 60; i++) wing.step(26 + i / 120, 1 / 120);
    expect(wing.attendant.center.x).toBeCloseTo(wing.location.x + 0.35);
    expect(wing.attendant.yielding).toBe(false);
  });
});
