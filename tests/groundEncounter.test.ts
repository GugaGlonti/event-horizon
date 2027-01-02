import { expect, it } from 'vitest';
import { CharacterController, neutralWalk } from '@/engine/characters/CharacterController';
import { Concourse } from '@/engine/characters/concourse';
import { portWalk } from '@/engine/characters/fieldWalk';
import type { Family } from '@/engine/characters/groundEnemy';
import { ShipBoarding } from '@/engine/characters/peregrineBoarding';
import { walkingBerth } from '@/engine/characters/walkingPorts';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import { entrance, sections, switchPoint } from '@/engine/stations/combatSections';
import { SystemRuntime } from '@/engine/world/SystemRuntime';

function setup(family: Family = 'dog', index = 0) {
  const sys = resolveRealm('ground-combat', true)?.systems[0];
  if (!sys) throw Error('Missing ground realm');
  const berth = walkingBerth('solara-training', 'pad-1', sys);
  if (!berth) throw Error('Missing berth');
  const deck = new Concourse(berth.key, 'standard', berth.pad, false, undefined, berth.site);
  const site = portWalk(new SystemRuntime(sys), deck);
  const s = sections[index];
  if (!site || !s) throw Error('Missing site');
  const visit = new ShipBoarding('p8', [], site);
  expect(visit.restore(entrance(s))).toBe(true);
  const ai = visit.encounter,
    board = ai?.boards[index];
  if (!ai || !board || !visit.walker) throw Error('Missing section');
  ai.options.family = family;
  ai.options.weapon = 'pistol';
  const step = (n: number, fire = false, right = 0) => {
    for (let i = 0; i < n; i++)
      visit.tick(1 / 120, {
        ...neutralWalk,
        aim: true,
        right,
        weapon: i === 0 && fire ? 'fire' : undefined,
      });
  };
  const aim = (x: number, y: number, z: number) => {
    const pose = visit.walker?.pose;
    if (!pose) throw Error('No pilot');
    const p = pose.position;
    const yaw = Math.atan2(p.x - x, p.z - z);
    const pitch = Math.atan2(p.y + 1.12 - y, Math.hypot(p.x - x, p.z - z)) - 0.105;
    visit.tick(1 / 120, {
      ...neutralWalk,
      aim: true,
      lookYaw: yaw - pose.orbit,
      lookPitch: pitch - pose.pitch,
    });
  };
  const button = (abort = false) => {
    const p = switchPoint(s, abort);
    aim(p.x, (site.range?.armory?.y ?? 0) + 1.12, p.z);
    step(90);
    step(6, true);
  };
  return { ai, visit, site, step, button, board, aim, s };
}
it('walks from the armory through every entrance and returns to a peaceful yard', () => {
  const { site, visit, ai } = setup();
  const walker = new CharacterController(site, visit.pilot, 0, -34);
  const p = walker.pose.position;
  function walk(x: number, z: number) {
    const yaw = Math.atan2(p.x - x, p.z - z);
    for (let i = 0; i < 80; i++)
      walker.step({ ...neutralWalk, lookYaw: yaw - walker.pose.orbit }, 1 / 120);
    for (let i = 0; i < 6800 && Math.hypot(p.x - x, p.z - z) > 0.43; i++)
      walker.step(
        {
          ...neutralWalk,
          forward: 1,
          run: true,
          lookYaw: Math.atan2(p.x - x, p.z - z) - walker.pose.orbit,
        },
        1 / 120,
      );
    for (let i = 0; i < 60; i++) walker.step(neutralWalk, 1 / 120);
    expect(Math.hypot(p.x - x, p.z - z), JSON.stringify({ x, z, position: p })).toBeLessThan(0.65);
  }
  for (const s of sections) {
    const path = s.id === 'extraction' ? -16.3 : -34;
    if (s.id === 'extraction') {
      walk(0, -34);
      walk(0, path);
    }
    walk(s.x, path);
    walk(s.x, s.z - 14);
    walk(s.x, path);
  }
  walk(0, -16.3);
  walk(0, -34);
  expect(ai.remaining).toBe(0);
});
it.each(['dog', 'feline', 'bear'] as const)(
  'plays Duel against a %s from the actual switch through victory and restart',
  (family) => {
    const { ai, board, button, step, aim, visit } = setup(family);
    button();
    expect(board.phase).toBe('Countdown');
    step(40);
    step(50, true);
    expect(board.countdown).toBeLessThan(2.4);
    step(265, false, 1);
    step(6);
    expect(board.phase).toBe('Active');
    expect(ai.actors).toHaveLength(1);
    const enemy = ai.actors[0];
    if (!enemy) throw Error('No opponent');
    expect(enemy.orders.family).toBe(family);
    for (let i = 0; i < 320 && board.phase === 'Active'; i++) {
      const p = enemy.body.center;
      aim(p.x, p.y, p.z);
      step(1, i > 15 && i % 16 === 0);
    }
    expect(board.outcome).toBe('Victory');
    expect(board.stats.kills).toBe(1);
    expect(board.stats.hits).toBe(4);
    expect(board.stats.shots).toBe(4);
    expect(visit.arsenal.shots).toBe(6);
    expect(ai.actors[0]?.state).toBe('Down');
    step(155);
    expect(ai.actors).toHaveLength(0);
    button();
    expect(board.phase).toBe('Countdown');
    expect(board.stats.kills).toBe(0);
    button(true);
    expect(board.phase).toBe('Ready');
    step(400);
    expect(ai.remaining).toBe(0);
  },
);
it('recovers the defeated pilot at the entrance and cancels combat', () => {
  const { board, ai, button, step, site, visit, s } = setup();
  button();
  step(355, false, 1);
  for (let i = 0; i < 3000 && board.phase !== 'Complete'; i++) step(1);
  expect(board.outcome).toBe('Defeat');
  expect(site.pilot.health).toBe(100);
  expect(visit.walker?.pose.position.x).toBeCloseTo(entrance(s).x);
  expect(ai.remaining).toBe(0);
  button();
  expect(board.phase).toBe('Countdown');
});
it.each(sections.map((s, i) => [s.name, i] as const))(
  'starts and aborts %s without affecting nearby sections',
  (_, i) => {
    const { board, ai, button, step, s, visit } = setup('dog', i);
    delete ai.options.weapon;
    delete ai.options.family;
    button();
    expect(board.phase).toBe('Countdown');
    step(360);
    expect(ai.remaining).toBe(s.count);
    expect(ai.boards.filter((b) => b.phase !== 'Ready')).toHaveLength(1);
    visit.arsenal.bag.boost = 8;
    button(true);
    expect(visit.arsenal.boosted).toBe(false);
    expect(board.phase).toBe('Ready');
    expect(ai.actors).toHaveLength(0);
    expect(visit.arsenal.rounds.some((r) => r.id !== 0)).toBe(false);
  },
);
it('waits for the last survivor and ten seconds before each fresh wave', () => {
  const { board, ai, button, step } = setup('dog', 2);
  button();
  step(360);
  for (const wave of [1, 2, 3, 4, 5]) {
    expect(board.stats.wave).toBe(wave);
    expect(ai.remaining).toBe(wave * 2);
    for (const a of ai.actors.slice(1)) a.hp = 0;
    step(4);
    expect(board.phase).toBe('Active');
    const first = ai.actors[0];
    if (!first) throw Error('Missing survivor');
    first.hp = 0;
    step(1);
    if (wave === 5) break;
    step(1199);
    expect(board.phase).toBe('Resupply');
    step(1);
  }
  expect(board.outcome).toBe('Victory');
  step(155);
  expect(ai.actors).toHaveLength(0);
});
it('cannot extract by clearing the room or requesting takeoff before boarding', () => {
  const { ai, board, visit, button, step } = setup('bear', 5);
  button();
  step(360);
  expect(ai.depart(visit.arsenal)).toBeUndefined();
  expect(ai.remaining).toBe(5);
  ai.boarded = true;
  expect(ai.depart(visit.arsenal)).toBe(board);
  expect(board.outcome).toBe('Departed');
  expect(ai.remaining).toBe(0);
});
