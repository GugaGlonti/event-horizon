import { describe, expect, it } from 'vitest';
import { scenarios, sequences } from '@/engine/fleet/story/chapterOne/bindings';
import {
  Chapter,
  checkpoints,
  type Phase,
  record,
  type Save,
  saveSchema,
} from '@/engine/fleet/story/chapterOne/mission';
import { prepareRoute } from '@/engine/fleet/story/chapterOne/route';
import { resolveRealm } from '@/engine/realms/realmWorlds';

function begin(phase: Phase = 'credits', save?: (s: Save) => void) {
  const m = new Chapter(phase, save);
  m.paused = false;
  return m;
}
function advance(m: Chapter, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 120); i++) m.step();
}
function press(m: Chapter, code: string) {
  m.down(code);
  m.up(code);
}
function play(m: Chapter, ...keys: string[]) {
  const p = m.phase;
  for (const key of keys) if (p !== 'forest' || key !== 'Space') m.down(key);
  for (let i = 0; i < 120 * 90 && m.phase === p && !m.failed; i++) {
    if (p === 'forest' && keys.includes('Space') && i % 36 === 0 && m.run.wave < 3)
      press(m, m.run.pistol.ammo.loaded ? 'Space' : 'KeyR');
    m.step();
  }
  for (const key of keys) m.up(key);
  expect(m.failed).toBe('');
  expect(m.phase).not.toBe(p);
}

describe('Chapter I · offline', () => {
  it('resolves each named start only in development and checks both jump bearings', () => {
    const lab = resolveRealm('story-lab', true);
    for (const preset of scenarios) expect(lab?.scenarios).toContainEqual(preset);
    expect(resolveRealm('story-lab', false)).toBeFalsy();
    const path = prepareRoute();
    expect(path.heading.length()).toBeCloseTo(1);
    expect(path.escape.length()).toBeCloseTo(1);
    expect(sequences.at(-1)?.[3]).toBe(126);
  });
  it('plays the full opening, carries both shots through a skip and holds for the painted prompt', () => {
    const m = begin('clearing');
    advance(m, 23);
    expect(m.line?.text).toBe('Only bones.');
    advance(m, 93);
    expect(m.marks).toBe(1);
    advance(m, 4);
    expect(m.marks).toBe(2);
    advance(m, 6);
    expect(m.phase).toBe('pin');
    const skipped = begin('clearing');
    press(skipped, 'Enter');
    expect(skipped.marks).toBe(m.marks);
    m.down('KeyE');
    advance(m, 20);
    expect(m.time).toBe(0);
    m.presented = true;
    advance(m, 4);
    expect(m.failed).toBeTruthy();
    press(m, 'KeyR');
    expect(m.failed).toBe('');
    m.up('KeyE');
    m.extended = true;
    m.presented = true;
    advance(m, 11);
    press(m, 'KeyE');
    expect(m.phase).toBe('counter');
  });
  it('lets the dog stop behind cover and retry a defeat with a clean weapon', () => {
    const m = begin('forest');
    expect(m.run.clear(-5.6, -18)).toBe(false);
    expect(m.run.clear(0, -18)).toBe(true);
    m.down('Space');
    advance(m, 1);
    m.pause();
    const fired = m.run.fired;
    advance(m, 1);
    m.paused = false;
    m.down('Space');
    advance(m, 1);
    expect(m.run.fired).toBe(fired);
    advance(m, 45);
    expect(m.failed).toBeTruthy();
    press(m, 'KeyR');
    expect(m.run.health).toBe(100);
    expect(m.run.fired).toBe(0);
    m.up('Space');
    advance(m, 12);
    play(m, 'KeyW', 'Tab', 'Space');
    expect(m.run.companion).toBeGreaterThanOrEqual(48);
    expect(m.phase).toBe('boarding');
    expect(m.keys.size).toBe(0);
  });
  it('holds independent gunner aim inside the arc and counts withdrawal once', () => {
    const m = begin('turret');
    m.down('ArrowLeft');
    advance(m, 6);
    m.up('ArrowLeft');
    expect(m.chase.x).toBe(-0.74);
    m.down('Space');
    m.down('Tab');
    advance(m, 5.1);
    expect(m.chase.losses).toBe(3);
    expect(m.chase.wave).toBe(0);
    expect(m.chase.fighters.filter((f) => f.withdraw)).toHaveLength(1);
    advance(m, 2);
    expect(m.chase.wave).toBe(2);
    m.up('Space');
    advance(m, 21);
    expect(m.phase).toBe('turret');
    advance(m, 2);
    expect(m.phase).toBe('tunnel');
    expect(m.keys.size).toBe(0);
  });
  it('handles slow aim, evasion, early withdrawal and loss at the bridge', () => {
    const m = begin('attack');
    play(m, 'KeyA');
    expect(m.phase).toBe('retreat');
    expect(m.flight.scars).toBe(0);
    press(m, 'Enter');
    expect(m.phase).toBe('retreat');
    const hit = begin('attack');
    hit.flight.array.set(0, 0, -42);
    hit.step();
    expect(hit.failed).toBe('Shuttle lost');
    press(hit, 'KeyR');
    expect(hit.flight.hull).toBe(100);
    play(hit);
    expect(hit.phase).toBe('retreat');
  });
  it('holds a skipped jump behind cover and ignores early and duplicate frames', () => {
    const m = begin('tunnel');
    m.destinationFrame();
    press(m, 'Enter');
    advance(m, 7);
    expect(m.covered).toBe(true);
    expect(m.time).toBe(0);
    press(m, 'Enter');
    expect(m.phase).toBe('arrival');
    m.destinationFrame();
    advance(m, 1);
    m.destinationFrame();
    expect(m.phase).toBe('attack');
    expect(m.time).toBe(1);
  });
  it.each([true, false])('ends once at the wreck, skip=%s', (skip) => {
    const saves: Save[] = [];
    const m = begin('credits', (s) => saves.push(s));
    m.quiet = skip;
    m.reduced = skip;
    for (let i = 0; i < 18 && m.phase !== 'black'; i++) {
      if (m.covered) m.destinationFrame();
      if (m.skippable) {
        if (skip) press(m, 'Enter');
        else {
          const before = m.phase;
          for (let j = 0; j < 17000 && m.phase === before; j++) m.step();
        }
        continue;
      }
      switch (m.phase) {
        case 'pin':
          m.presented = true;
          press(m, 'KeyE');
          break;
        case 'forest':
        case 'aft':
          play(m, 'KeyW', 'Tab', 'Space');
          break;
        case 'turret':
        case 'attack':
          play(m, 'Tab', 'Space');
          break;
        case 'retreat':
          m.down('Tab');
          advance(m, 12);
          expect(m.flight.aligned).toBe(true);
          press(m, 'Enter');
          break;
      }
    }
    advance(m, 10);
    press(m, 'Enter');
    expect(m.phase).toBe('black');
    expect(saves.map((s) => s.checkpoint)).toEqual(checkpoints.slice(1));
    expect(saves.at(-1)?.scars).toBeGreaterThanOrEqual(12);
    for (const save of saves)
      expect(saveSchema.parse(JSON.parse(JSON.stringify(save)))).toEqual(save);
    expect(saveSchema.safeParse({ ...record('black'), checkpoint: 'attack' }).success).toBe(false);
    expect(saveSchema.safeParse({ ...record('black'), receipt: {} }).success).toBe(false);
  });
});
