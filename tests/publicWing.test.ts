import { describe, expect, it } from 'vitest';
import { CharacterController, dogs, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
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
    expect(wing.obstacles).not.toContain(wing.attendant.body);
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
  it('keeps the pressure door reachable at a run on return from the apron', () => {
    const deck = new Concourse('rime');
    expect(deck.residents).toEqual([]);
    const dog = new CharacterController(deck, dogs['crew-pilot'], 18, -4.64, Math.PI / 2);
    dog.pose.orbit = Math.PI;
    for (let i = 0; i < 120 * 4 && dog.pose.position.x > 11.58; i++) {
      deck.step(i / 120, 1 / 120, dog.pose.position, false);
      dog.step({ ...neutralWalk, right: 1, run: true }, 1 / 120);
    }
    expect(deck.door.inReach(dog.pose.position)).toBe(true);
  });
});
