import { readFileSync } from 'node:fs';
import { localDialogue, radioContacts } from '../../src/engine/characters/crewDialogue';
import {
  pipDialogue,
  readPip,
  readShift,
  readVoices,
  residentShift,
  voiceFor,
} from '../../src/engine/characters/dialogueContent';
import { faces, roster } from '../../src/engine/fleet/career';

import { dialogue, readDialogue } from '../../src/engine/fleet/story/dialogue';

const includeDrafts = process.env.MISSION_DRAFTS === '1';
function catalogue(
  pip: typeof pipDialogue,
  shift: typeof residentShift,
  voices: typeof voiceFor,
  missions = dialogue,
) {
  const contacts = [
    pip.radio,
    ...radioContacts.filter((c) => c.speaker !== 'pip'),
    pip.hangar,
    pip.helios,
    localDialogue('socket', 'orbital'),
    localDialogue('socket', 'rime'),
    localDialogue('socket', 'helios'),
    localDialogue('juniper', 'helios'),
  ];
  const script = contacts.flatMap(({ speaker, greeting, replies }) =>
    [greeting, ...replies].map(({ id, text, mood }) => ({
      id: String(id),
      text,
      mood,
      speaker: String(speaker),
      name: roster[speaker].name,
      profile: voices(speaker)?.id ?? null,
    })),
  );
  if (includeDrafts) {
    for (const { id, speaker, text, mood, audio } of missions.all) {
      if (audio || text.includes('{pilot}')) continue;
      if (script.some((line) => line.id === id)) throw Error(`Duplicate line ${id}`);
      script.push({
        id,
        speaker,
        text,
        mood,
        name: roster[speaker].name,
        profile: voices(speaker)?.id ?? null,
      });
    }
  }
  script.push({
    id: shift.id,
    speaker: 'resident',
    name: 'Resident',
    mood: shift.mood,
    text: shift.format({ starts: 18, meal: 5.5 }),
    profile: voices('resident')?.id ?? null,
  });
  // Roster samples let the rest of the cast audition before their story dialogue exists.
  // Never add a sample to a character's real production batch.
  for (const speaker of faces) {
    if (script.some((line) => line.speaker === speaker)) continue;
    const person = roster[speaker];
    script.push({
      id: `${speaker}.sample`,
      speaker,
      name: person.name,
      text: person.sampleLine,
      mood: 'neutral',
      profile: voices(speaker)?.id ?? null,
    });
  }
  return [...new Map(script.map((line) => [line.id, line])).values()];
}

export let lines = catalogue(pipDialogue, residentShift, voiceFor);
export let profiles = voiceFor.profiles;
export function isScripted(id: string) {
  return !id.endsWith('.sample') && id !== 'resident.shift';
}

// A running job keeps its original snapshot. Replace the catalogue only after all
// editable sources parse successfully, so a partially saved file cannot mix versions.
let previous = '';
export function refreshDialogue() {
  const read = (name: string) =>
    readFileSync(
      new URL(`../../src/engine/characters/dialogue/${name}.json`, import.meta.url),
      'utf8',
    );
  const pip = read('pip'),
    resident = read('resident'),
    voices = read('voices');
  const missions = includeDrafts ? read('missions') : null;
  const snapshot = JSON.stringify([pip, resident, voices, missions]);
  if (previous === snapshot) return false;
  const next = readVoices(JSON.parse(voices));
  lines = catalogue(
    readPip(JSON.parse(pip)),
    readShift(JSON.parse(resident)),
    next,
    missions ? readDialogue(JSON.parse(missions)) : dialogue,
  );
  profiles = next.profiles;
  previous = snapshot;
  return true;
}
