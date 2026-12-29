import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { dialogue, personalize, readDialogue } from '@/engine/fleet/story/dialogue';
import { DialogueAudio } from '@/features/characters/DialogueAudio';
import { MissionRadio } from '@/features/story/MissionRadio';

describe('authored mission dialogue', () => {
  const base = { id: 'pip.test', speaker: 'pip', mood: 'happy', text: 'Question?' };
  const accept = { id: 'take', label: 'Accept', result: 'accept' };
  const book = (node: object) => readDialogue({ nodes: [{ ...base, ...node }], radio: [] });
  it('requires an unambiguous acyclic route and a valid cast', () => {
    for (const node of [
      {},
      { choices: [] },
      { choices: [accept, accept] },
      { next: 'pip.test' },
      { next: 'pip.missing' },
      { next: base.id, choices: [accept] },
      { speaker: 'socket', choices: [accept] },
      { mood: 'missing', choices: [accept] },
      { text: '{pilot} {pilot}', choices: [accept] },
      { audio: 'socket.test', choices: [accept] },
      { choices: [{ ...accept, next: 'pip.test' }] },
    ])
      expect(() => book(node)).toThrow();
  });
  it('requires an unconditional answer for every required result', () => {
    expect(() => book({ choices: [accept] }).route(base.id, ['accept', 'deny'])).toThrow(
      /required branch/,
    );
    expect(() =>
      book({ choices: [{ ...accept, fact: 'gone' }] }).route(base.id, ['accept']),
    ).toThrow(/required branch/);
    expect(() => book({ choices: [accept] }).route(base.id, ['deny'])).toThrow(/unknown outcome/);
    expect(() => book({ choices: [accept] }).route(base.id, ['accept'], 'socket')).toThrow(
      /local speaker/,
    );
    expect(() => dialogue.radio('pip.none')).toThrow(/Missing hail/);
  });
  it('expands even a literal replacement token in a long callsign without changing the source', () => {
    const line = dialogue.radio('socket.ready');
    const name = 'Far Horizon $& Long Watch';
    expect(personalize(line, name).text.startsWith(name)).toBe(true);
    expect(line.text.startsWith('{pilot}')).toBe(true);
  });
});

describe('nonblocking mission radio', () => {
  afterEach(() => vi.useRealTimers());
  const hail = dialogue.radio('socket.ready');
  const chatter = dialogue.radio('socket.watch');
  function setup() {
    vi.useFakeTimers();
    const mix = new FlightAudioMix();
    const speech = new DialogueAudio(mix);
    const radio = new MissionRadio(speech, mix);
    function step(seconds: number, hold = false) {
      for (let i = 0; i < seconds * 10; i++) {
        vi.advanceTimersByTime(100);
        radio.update(0.1, hold, 0);
      }
    }
    return { speech, radio, step };
  }
  it('preempts chatter, deduplicates per attempt and resumes only after both holds clear', () => {
    const { speech, radio, step } = setup();
    radio.enqueue(1, chatter);
    step(0.2);
    const first = speech.current;
    radio.enqueue(1, hail);
    radio.enqueue(1, hail);
    expect(first?.state).toBe('ended');
    step(1);
    const cue = speech.current;
    expect(cue?.line.id).toBe(hail.id);
    speech.interrupt(true);
    const offset = cue?.elapsed;
    step(1, true);
    speech.interrupt(false);
    step(2, true);
    expect(cue?.elapsed).toBe(offset);
    step(1);
    expect(cue?.elapsed).toBeCloseTo((offset ?? 0) + 0.9);
    step(12);
    expect(radio.snapshot()).toBeNull();
    radio.enqueue(2, hail);
    step(1);
    expect(radio.snapshot()?.line.id).toBe(hail.id);
    radio.stop(true);
    expect(speech.current).toBeNull();
  });
  it('defers dispatch during travel, expires stale chatter, and drops overflow before essential speech', () => {
    const { radio, step } = setup();
    const seen: string[] = [];
    const unsubscribe = radio.subscribe(() => {
      const item = radio.snapshot();
      if (item) seen.push(item.line.id);
    });
    for (let i = 0; i < 10; i++) radio.enqueue(i, chatter);
    radio.enqueue(20, hail);
    step(31, true);
    expect(seen).toEqual([]);
    step(10);
    expect(seen).toEqual([hail.id]);
    for (let i = 0; i < 10; i++) radio.enqueue(i + 30, hail);
    for (let i = 0; i < 10; i++) {
      step(0.1);
      radio.stop();
    }
    expect(seen).toHaveLength(7);
    unsubscribe();
  });
});
