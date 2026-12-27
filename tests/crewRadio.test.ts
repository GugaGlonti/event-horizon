import { describe, expect, it } from 'vitest';
import { localDialogue, radioContacts } from '@/engine/characters/crewDialogue';
import { CrewRadio } from '@/engine/characters/crewRadio';
import { InteractionLog } from '@/engine/characters/interactionLog';

const location = { shipId: 'freighter', systemId: 'vesper', berth: null, multiplayer: false };

describe('Crew radio', () => {
  it('uses the same line IDs and captions at the hangar and over the radio, with local variants', () => {
    const ids = radioContacts.flatMap((contact) => [
      contact.greeting.id,
      ...contact.replies.map((r) => r.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const speaker of ['pip', 'socket'] as const) {
      const radio = radioContacts.find((c) => c.speaker === speaker);
      const local = localDialogue(speaker, 'orbital');
      expect(radio?.replies).toContainEqual(local.replies[0]);
      expect(localDialogue(speaker, speaker === 'pip' ? 'helios' : 'rime').replies[0].id).not.toBe(
        local.replies[0].id,
      );
    }
  });

  it('validates options against one view and emits each answer once per call', () => {
    const log = new InteractionLog();
    const radio = new CrewRadio(log);
    function current() {
      if (!radio.current) throw new Error('No radio');
      return radio.current;
    }
    for (const [index, contact] of radioContacts.entries()) {
      const cursor = log.latest?.sequence ?? 0;
      expect(radio.open(location)).toBe(true);
      const menu = current();
      expect(radio.open(location)).toBe(false);
      for (const invalid of [-1, 0.5, 4, NaN]) expect(radio.choose(menu, invalid)).toBe(false);
      expect(radio.choose(menu, index)).toBe(true);
      expect(current().call?.line).toBe(contact.greeting);
      expect(radio.choose(menu, 0)).toBe(false);
      expect(radio.choose({ ...current() }, 0)).toBe(false);
      expect(radio.reveal(menu)).toBe(false);
      expect(radio.reveal(current())).toBe(true);
      expect(radio.reveal(current())).toBe(false);
      expect(current().call?.revealed).toBe(true);
      expect(radio.choose(current(), 2)).toBe(true);
      expect(current().call?.revealed).toBe(false);
      expect(log.since(cursor)).toEqual([]);
      for (const [slot, reply] of contact.replies.entries()) {
        const before = current();
        expect(radio.choose(before, slot)).toBe(true);
        expect(radio.choose(before, slot)).toBe(false);
        expect(current().call?.line).toBe(reply);
        expect(radio.choose(current(), 2)).toBe(true);
        expect(current().call?.line).toBe(reply);
        expect(radio.choose(current(), slot)).toBe(true);
      }
      const last = current();
      expect(radio.choose(last, 3)).toBe(true);
      expect(current().call).toBeNull();
      radio.close();
      expect(radio.choose(last, 1)).toBe(false);
      const results = log.since(cursor);
      expect(results.map((r) => r.outcome)).toEqual(['accepted', 'accepted', 'closed']);
      expect(results.slice(0, 2).map((r) => r.lineId)).toEqual(contact.replies.map((r) => r.id));
      for (const result of results)
        expect(result).toMatchObject({
          ...location,
          channel: 'radio',
          target: contact.speaker,
          actor: 'crew-pilot',
          verb: 'talk',
        });
    }
  });

  it('keeps bounded, immutable, ordered evidence and never accepts a cancelled prompt', () => {
    const log = new InteractionLog();
    const radio = new CrewRadio(log);
    for (let i = 0; i < 36; i++) {
      radio.open(location);
      const view = radio.current;
      if (!view) throw new Error('No radio');
      radio.choose(view, 0);
      radio.close(true);
      radio.close();
    }
    const events = log.since(0);
    expect(events).toHaveLength(32);
    expect(events[0]?.sequence).toBe(5);
    expect(events.every((r) => Object.isFrozen(r) && r.outcome === 'cancelled')).toBe(true);
    expect(log.since(35)).toEqual([log.latest]);
    expect(log.since(36)).toEqual([]);
    expect(JSON.parse(JSON.stringify(events))).toEqual(events);
  });
});
