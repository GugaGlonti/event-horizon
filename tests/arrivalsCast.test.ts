import { describe, expect, it } from 'vitest';
import { ArrivalsCast, perchHeight } from '@/engine/characters/arrivalsCast';
import { box } from '@/engine/characters/boardingLayout';
import { Concourse } from '@/engine/characters/concourse';
import { surveyDeckY } from '@/engine/characters/deck';
import { Vector3 } from '@/engine/math/linear';

function rehearsal() {
  const deck = new Concourse(
    'helios',
    'standard',
    'pad-2',
    false,
    undefined,
    undefined,
    false,
    'rehearsal',
  );
  const cast = deck.cast;
  const socket = cast?.speakers.find((a) => a.id === 'socket');
  const pip = cast?.speakers.find((a) => a.id === 'pip');
  if (!cast || !socket || !pip) throw Error('Missing rehearsal contacts');
  return { deck, cast, socket, pip };
}

describe('Port Helios briefing positions', () => {
  it('holds only the current speaker and releases the work route on dismissal', () => {
    const { cast, socket, deck, pip } = rehearsal();
    const before = cast.start('socket');
    const count = deck.obstacles.length;
    expect(cast.reserve(rehearsal().socket)).toBe(false);
    expect(cast.reserve(socket)).toBe(true);
    expect(cast.reserve(pip)).toBe(false);
    cast.release(pip);
    const step = () => {
      for (let i = 0; i < 60; i++) deck.step(20 + i / 120, 1 / 120, undefined, false);
    };
    step();
    expect(cast.start('socket')).toEqual(before);
    expect(deck.obstacles).toHaveLength(count);
    cast.release(socket);
    expect(cast.reserve(pip)).toBe(true);
    step();
    expect(cast.start('socket').z).toBeCloseTo(before.z - 0.385);
    expect(socket.body.center.z).toBe(deck.socket?.center.z);
    expect(deck.obstacles).toContain(socket.body);
  });

  it('routes around an occupied spot and reports no mark if all alternatives are blocked', () => {
    const { cast, deck, pip } = rehearsal();
    const { x, z } = pip.body.center;
    expect(cast.approach('pip')?.x).toBeGreaterThan(x);
    deck.obstacles.push(box(x + 1.54, surveyDeckY + 0.4, z + 0.64, 1, 1, 1));
    expect(cast.approach('pip')?.x).toBeLessThan(x);
    deck.obstacles.push(box(x - 1.54, surveyDeckY + 0.4, z + 0.64, 1, 1, 1));
    expect(cast.approach('pip')).toBeNull();
    expect(() => cast.start('pip')).toThrow('No clear meeting point');
  });

  it('translates both ends of a shot with the pad and adapts to listener and speaker height', () => {
    function shot(offset: number, scale: number, id: 'socket' | 'juniper') {
      const cast = new ArrivalsCast('arrivals', offset, []);
      const speaker = cast.speakers.find((a) => a.id === id);
      if (!speaker) throw Error('Missing actor');
      const mark = cast.start(id);
      const eye = new Vector3(),
        target = new Vector3();
      cast.frame(speaker, new Vector3(mark.x, surveyDeckY, mark.z), scale, eye, target);
      return { eye, target };
    }
    const a = shot(0, 1, 'socket');
    const b = shot(80, 1, 'socket');
    expect(a.eye.x - b.eye.x).toBeCloseTo(80);
    expect(a.target.x - b.target.x).toBeCloseTo(80);
    expect(shot(0, 0.82, 'socket').eye.y).toBeLessThan(a.eye.y);
    expect(shot(0, 1, 'juniper').target.y - a.target.y).toBeGreaterThan(perchHeight);
    expect(new Concourse('helios').cast).toBeUndefined();
  });
});
