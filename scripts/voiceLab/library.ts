import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { readJson, saveJson } from './files';
import { castVoices, validateCast } from './identity';
import { lines, readTake, type Take, takeFile, validKey } from './takes';

const key = z.string().regex(validKey);
const pin = z.object({ key, checksum: key });
const library = z.object({
  locked: z.array(z.string()).default([]),
  cast: z.array(pin.extend({ speaker: z.string(), mood: z.string() })),
  approved: z.array(pin.extend({ line: z.string() })),
});
export type Library = z.infer<typeof library>;

export async function readLibrary(home: string) {
  return library.parse((await readJson(join(home, 'library.json'))) ?? { cast: [], approved: [] });
}

export function current(take: Take) {
  return lines.some(
    (l) =>
      l.id === take.line &&
      l.speaker === take.speaker &&
      l.text === take.text &&
      l.mood === take.mood,
  );
}

function enforceLock(state: Library, take: Take) {
  if (!state.locked.includes(take.speaker)) return;
  const slots = state.cast.filter((p) => p.speaker === take.speaker);
  const pin = slots.find((p) => p.mood === take.mood) ?? slots.find((p) => p.mood === 'default');
  const used = take.reference ?? take;
  if (!pin || pin.key !== used.key || pin.checksum !== used.checksum)
    throw new Error(
      'This take does not use the locked voice for this line. Render it with the current cast.',
    );
}

const choice = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('lock'), speaker: z.string(), key }),
  z.strictObject({ action: z.literal('unlock'), speaker: z.string(), key }),
  z.strictObject({ action: z.literal('cast'), key, mood: z.string() }),
  z.strictObject({ action: z.literal('approve'), key }),
  z.strictObject({ action: z.literal('release'), key, mood: z.string() }),
  z.strictObject({ action: z.literal('unapprove'), key }),
]);

export async function choose(home: string, raw: unknown) {
  const input = choice.parse(raw);
  const state = await readLibrary(home);
  const editable = (speaker: string) => {
    if (state.locked.includes(speaker))
      throw new Error('Voice locked. Unlock it in the casting library first.');
  };
  if (input.action === 'lock' || input.action === 'unlock') {
    const main = state.cast.find((c) => c.speaker === input.speaker && c.mood === 'default');
    if (!main || main.key !== input.key) throw new Error('Select the current main recording.');
    if (input.action === 'lock') {
      validateCast(await castVoices(home, state.cast), input.speaker);
      if (!state.locked.includes(input.speaker)) state.locked.push(input.speaker);
    } else state.locked = state.locked.filter((id) => id !== input.speaker);
  } else if (input.action === 'release') {
    const pin = state.cast.find((c) => c.key === input.key && c.mood === input.mood);
    if (pin) {
      editable(pin.speaker);
      if (
        pin.mood === 'default' &&
        state.cast.some((c) => c.speaker === pin.speaker && c.mood !== 'default')
      )
        throw new Error('Release mood references before releasing the main voice.');
    }
    state.cast = state.cast.filter((c) => c.key !== input.key || c.mood !== input.mood);
  } else if (input.action === 'unapprove') {
    state.approved = state.approved.filter((c) => c.key !== input.key);
  } else {
    const take = await readTake(home, input.key);
    if (!take) throw new Error('Missing or damaged take.');
    const { speaker, line, key, checksum } = take;
    if (input.action === 'cast') {
      editable(speaker);
      const mood = input.mood;
      if (
        !take.performance ||
        !lines.some((l) => l.speaker === speaker && (mood === 'default' || l.mood === mood))
      )
        throw new Error('Choose a directed performance and a mood for this speaker.');
      state.cast = state.cast.filter((c) => c.speaker !== speaker || c.mood !== mood);
      state.cast.push({ speaker, mood, key, checksum });
      validateCast(await castVoices(home, state.cast), speaker);
    } else {
      enforceLock(state, take);
      if (!current(take))
        throw new Error('Only the current script can be approved. Restore the dialogue first.');
      state.approved = state.approved.filter((c) => c.line !== line);
      state.approved.push({ line, key, checksum });
    }
  }
  await saveJson(join(home, 'library.json'), state);
  return state;
}

export async function exportApproved(home: string, speaker: string) {
  const state = await readLibrary(home);
  const { approved } = state;
  const selections = approved.filter((a) =>
    lines.some((l) => l.id === a.line && l.speaker === speaker),
  );
  if (!selections.length) throw new Error('Approve at least one current line first.');
  const folder = join(home, 'exports', randomUUID());
  await mkdir(folder, { recursive: true });
  try {
    const clips = [];
    for (const entry of selections) {
      const take = await readTake(home, entry.key);
      if (!take || !current(take) || take.line !== entry.line || take.checksum !== entry.checksum)
        throw new Error(
          `Missing, changed or outdated approval for ${entry.line}. Review it again.`,
        );
      enforceLock(state, take);
      const file = `${take.key}.wav`;
      await copyFile(takeFile(home, take.key, 'wav'), join(folder, file));
      const { peaks: _peaks, ...manifest } = take;
      clips.push({ ...manifest, file });
    }
    await saveJson(join(folder, 'manifest.json'), { speaker, clips });
    return { folder, count: clips.length };
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}
