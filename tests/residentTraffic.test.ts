import { describe, expect, it } from 'vitest';
import { box } from '@/engine/characters/boardingLayout';
import { WalkingPose } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { agendaAt, clockLabel, localHour } from '@/engine/characters/residentDay';
import { ResidentPath } from '@/engine/characters/residentPath';
import { ResidentPopulation } from '@/engine/characters/residentPopulation';
import { round } from '@/engine/characters/residentRoutine';
import { ResidentWalker } from '@/engine/characters/residentTraffic';
import { Vector3 } from '@/engine/math/linear';

function walker(name: string, a = -6, b = 6) {
  const route = round(name, 'courier', new Vector3(a, 0, 0), new Vector3(b, 0, 0));
  route.offset = 0;
  route.speed = 1.5;
  return new ResidentWalker(route, 0, 9);
}
function advance(
  path: ResidentPath,
  actors: ResidentWalker[],
  seconds: number,
  speaker?: ResidentWalker,
) {
  path.others = actors;
  let gap = Infinity,
    detour = 0;
  for (let i = 0; i < seconds * 60; i++) {
    for (const a of actors) {
      const previous = a.position.clone();
      a.step(path, 1 / 60, 9, false, speaker === a);
      if (previous.distanceTo(a.position) > 0.026) throw new Error('instant motion');
      for (const b of actors) if (b !== a) gap = Math.min(gap, a.position.distanceTo(b.position));
      detour = Math.max(detour, Math.abs(a.position.z));
    }
  }
  return { gap, detour };
}

describe('resident navigation', () => {
  it('passes a rotated obstacle and reaches the delivery post', () => {
    const actor = walker('lane');
    const path = new ResidentPath();
    path.obstacles = [{ ...box(0, 0.5, 0, 1.05, 1, 1.05), axis: { x: 0.8, z: 0.6 } }];
    expect(advance(path, [actor], 11).detour).toBeGreaterThan(1);
    expect(actor.position.x).toBeGreaterThan(5.8);
  });
  it('reserves the crossing and passes oncoming traffic', () => {
    const a = walker('left'),
      b = walker('right', 6, -6);
    const result = advance(new ResidentPath(), [a, b], 10);
    expect(result.gap).toBeGreaterThanOrEqual(0.96);
    expect(a.position.x).toBeGreaterThan(5);
    expect(b.position.x).toBeLessThan(-5);
  });
  it('leaves a stationary speaker in place and routes a passer around them', () => {
    const path = new ResidentPath();
    const a = walker('through'),
      speaker = walker('busy', 0, 6);
    path.player = new Vector3(0, 0, 1.6);
    const result = advance(path, [a, speaker], 11, speaker);
    expect(result.gap).toBeGreaterThanOrEqual(0.96);
    expect(speaker.position.x).toBe(0);
    expect(speaker.pose.activity).toBe('converse');
    expect(a.position.x).toBeGreaterThan(5);
    advance(path, [a, speaker], 2);
    expect(speaker.position.x).toBeGreaterThan(0.4);
  });
  it('retreats from a sealed path and retries after it clears', () => {
    const a = walker('blocked'),
      path = new ResidentPath();
    path.obstacles = [box(0, 0.6, 0, 0.5, 2, 6)];
    advance(path, [a], 8);
    expect(a.position.x).toBeLessThan(-3);
    path.obstacles = [];
    let farthest = -6;
    for (let i = 0; i < 25; i++) {
      advance(path, [a], 1);
      farthest = Math.max(farthest, a.position.x);
    }
    expect(farthest).toBeGreaterThan(5.8);
  });
  it('stops at different posts on a repeatable individual timetable', () => {
    const a = walker('first'),
      b = walker('second');
    const { starts, meal } = a.route;
    expect([starts, meal]).not.toEqual([b.route.starts, b.route.meal]);
    expect(localHour(0)).toEqual(localHour(86400));
    expect(clockLabel(25.5)).toBe('01:30');
    for (const day of [0, 24, 48]) {
      expect(agendaAt(a.route, day + starts)).toBe('briefing');
      expect(agendaAt(a.route, day + starts + meal)).toBe('meal');
      expect(agendaAt(a.route, day + starts + 11.5)).toBe('handover');
      expect(agendaAt(a.route, day + starts + 12.1)).toBe('off duty');
    }
    const path = new ResidentPath();
    for (const [hour, x] of [
      [starts, 0],
      [starts + 11.5, 6],
      [starts + meal, -6],
    ] as const) {
      for (let i = 0; i < 17 * 60; i++) a.step(path, 1 / 60, hour, false, false);
      expect(a.position.x).toBeCloseTo(x, 1);
    }
  });
  it('keeps distinct crew contacts even in the crowded comparison room', () => {
    const site = new Concourse('orbital', 'crowded');
    const people = new ResidentPopulation(site, null);
    people.step(10, 1 / 120, new WalkingPose());
    expect(people.contacts).toHaveLength(6);
    expect(new Set(people.contacts.map((c) => c.id)).size).toBe(6);
    expect(new Set(people.contacts.map((c) => c.name)).size).toBe(6);
  });
});

it('gives up a delivery post occupied by the pilot instead of retrying a zero-length step', () => {
  const path = new ResidentPath();
  path.player = new Vector3(6, 0, 0);
  const a = walker('occupied-post');
  advance(path, [a], 9);
  expect(a.position.distanceTo(path.player)).toBeGreaterThan(1);
  advance(path, [a], 6);
  expect(a.position.x).toBeLessThan(3);
  expect(a.pose.activity).toBe('return');
});
