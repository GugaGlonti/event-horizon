import { localDialogue, radioContacts } from '../src/engine/characters/crewDialogue';
import { residentShift, voiceFor } from '../src/engine/characters/dialogueContent';

import { dialogue, personalize } from '../src/engine/fleet/story/dialogue';

function previewVoice(name: string, voice: ReturnType<typeof voiceFor>) {
  if (!voice) {
    console.log(`\n${name} / captions only`);
    return;
  }
  console.log(`\n${name} / ${voice.id} · ${voice.pace}× · ${voice.delivery}`);
  for (const [word, sound] of Object.entries(voice.pronunciations)) {
    console.log(`  ${word} → ${sound}`);
  }
}

for (const contact of [
  ...radioContacts,
  localDialogue('pip', 'orbital'),
  localDialogue('pip', 'helios'),
]) {
  const { speaker, greeting, replies, voice } = contact;
  previewVoice(speaker, voice);
  console.log(`${greeting.id} [${greeting.mood}] ${greeting.text}`);
  for (const reply of replies) {
    console.log(`  ${reply.question} → ${reply.id} [${reply.mood}] ${reply.text}`);
  }
}
previewVoice('resident', voiceFor('resident'));
console.log(residentShift.id, residentShift.format({ starts: 18, meal: 5.5 }));

console.log('Story & Missions Laboratory');
for (const line of dialogue.all) {
  const preview = personalize(line, 'Test Pilot');
  console.log(preview.id, preview.mood, preview.text, preview.audio ?? '');
  if (
    line.audio &&
    !radioContacts.some(
      (c) =>
        c.speaker === line.speaker &&
        [c.greeting, ...c.replies].some(
          (clip) => clip.id === line.audio && clip.text === line.text && clip.mood === line.mood,
        ),
    )
  )
    throw Error(`Mismatched radio cue for ${line.id}`);
}
