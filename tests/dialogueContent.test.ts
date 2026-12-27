import { describe, expect, it } from 'vitest';
import { localDialogue, radioContacts } from '@/engine/characters/crewDialogue';
import pip from '@/engine/characters/dialogue/pip.json';
import resident from '@/engine/characters/dialogue/resident.json';
import { readPip, readShift, readVoices, voiceFor } from '@/engine/characters/dialogueContent';

describe('Editable dialogue', () => {
  it('resolves shared replies by ID after rewriting a line and swapping the radio keys', () => {
    const edited = structuredClone(pip);
    const shared = edited.replies.find((line) => line.id === edited.hangar.replies[0]);
    if (!shared) throw new Error('Missing hangar reply');
    const before = edited.radio.replies.indexOf(shared.id);
    Object.assign(shared, {
      text: 'Just the one clock today.',
      question: 'Anything ticking?',
      mood: 'serious',
      audio: 'clock-test',
    });
    edited.radio.replies.reverse();
    edited.replies.reverse();
    const result = readPip(edited);
    expect(result.radio.replies[1 - before]).toBe(result.hangar.replies[0]);
    expect(result.hangar.replies[0]).toEqual(shared);
    expect(result.helios.greeting.id).toBe('pip.helios');
    expect(result.helios.replies[0]).toBe(result.radio.replies[before]);
  });

  it('rejects duplicate IDs, wrong speakers, invalid lines and broken reply links', () => {
    const first = pip.replies[0];
    if (!first) throw new Error('No replies');
    expect(() => readPip({ ...pip, replies: [...pip.replies, first] })).toThrow(first.id);
    const extra = { ...first, id: 'pip.extra' };
    expect(() => readPip({ ...pip, replies: [...pip.replies, extra] })).toThrow(
      /unused reply pip.extra/,
    );
    expect(() => readPip({ ...pip, speaker: 'socket' })).toThrow(/speaker/);
    expect(() => readPip({ ...pip, replies: [] })).toThrow(/missing reply pip\./);
    expect(() => readPip({ ...pip, radio: { ...pip.radio, replies: ['pip.clocks'] } })).toThrow(
      /radio/,
    );
    const duplicate = { ...pip.radio, replies: [first.id, first.id] };
    expect(() => readPip({ ...pip, radio: duplicate })).toThrow(/duplicate choice/);
    for (const edit of [
      { text: ' ' },
      { text: '{start}' },
      { mood: 'lost' },
      { audio: '../bad' },
    ]) {
      expect(() => readPip({ ...pip, hangar: { ...pip.hangar, ...edit } })).toThrow(/hangar/);
    }
  });

  it('places live clock values in the edited order, including across midnight', () => {
    const line = readShift({ ...resident, text: '{meal} break, {start} to {end}.' });
    expect(line.format({ starts: 21, meal: 5.5 })).toBe('02:30 break, 21:00 to 09:00.');
    for (const text of [
      '{meal} {end}',
      '{meal} {end} {time}',
      '{start} {end} {meal} {meal}',
      '{{start}} {end} {meal}',
    ]) {
      expect(() => readShift({ ...resident, text })).toThrow(/resident.shift/);
    }
  });
});

describe('Voice profiles', () => {
  const voice = { id: 'quiet', delivery: 'Soft', pace: 0.9, pronunciations: { Rime: 'rhyme' } };
  const profiles = [voice, { ...voice, id: 'lively', pace: 1.1 }];

  it('reuses profiles across speakers and switches delivery independently of the caption', () => {
    const assign = (pip: string | null) =>
      readVoices({ profiles, speakers: { pip, socket: 'quiet' } });
    const quiet = assign('quiet');
    expect(quiet('pip')).toBe(quiet('socket'));
    expect(quiet('pip')).toEqual(voice);
    expect(assign('lively')('pip')?.pace).toBe(1.1);
    expect(assign(null)('pip')).toBeNull();
    expect(quiet('miso')).toBeNull();
    expect(quiet('resident')).toBeNull();
    for (const contact of [
      ...radioContacts,
      localDialogue('pip', 'orbital'),
      localDialogue('pip', 'helios'),
    ]) {
      expect(contact.voice).toBe(voiceFor(contact.speaker));
    }
  });

  it('rejects unknown speakers, duplicate or missing profiles and bad settings', () => {
    expect(() => readVoices({ profiles, speakers: { nobody: 'quiet' } })).toThrow(/nobody/);
    expect(() => readVoices({ profiles, speakers: { pip: 'missing' } })).toThrow(/pip.*missing/);
    expect(() => readVoices({ profiles: [voice, voice], speakers: {} })).toThrow(
      /duplicate profile quiet/,
    );
    expect(() => readVoices({ profiles: [{ ...voice, pace: 0 }], speakers: {} })).toThrow(/pace/);
  });
});
