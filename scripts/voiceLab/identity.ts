import { createHash } from 'node:crypto';
import { saveJson } from './files';
import type { Library } from './library';
import { readTake, type Take, takeFile } from './takes';
import { embeddingRevision, voiceprint } from './voiceprint';

// Heuristics for short English NPC clips. Cosine scores are not probabilities.
export const thresholds = { minimum: 0.62, similar: 0.7, margin: 0.08 };
type Pin = Library['cast'][number];
type Voice = Pin & { text: string; duration: number; vector: number[]; preset: string | null };
export type Identity = {
  revision: string;
  consistency: number | null;
  nearest: { speaker: string; mood: string; score: number } | null;
  flags: string[];
};

export function similarity(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) throw new Error('Incompatible speaker embeddings.');
  const score = a.reduce((sum, n, i) => sum + n * (b[i] ?? 0), 0);
  return Math.min(1, Math.max(-1, score));
}

export function castRevision(cast: Pin[]) {
  const pins = cast.map((p) => [p.speaker, p.mood, p.key, p.checksum]).sort();
  return createHash('sha256')
    .update(JSON.stringify([embeddingRevision, thresholds, pins]))
    .digest('hex');
}

function preset(take: Take) {
  return take.model === 'qwen3' || take.model.startsWith('qwen3-custom') ? take.voice : null;
}

export async function castVoices(home: string, pins: Pin[]) {
  const voices: Voice[] = [];
  for (const pin of pins) {
    const ref = await readTake(home, pin.key);
    if (!ref?.performance || ref.speaker !== pin.speaker || ref.checksum !== pin.checksum)
      throw new Error(
        `Missing or changed recording for ${pin.speaker} · ${pin.mood}. Release or recast it.`,
      );
    voices.push({
      ...pin,
      text: ref.text,
      duration: ref.duration,
      vector: await voiceprint(home, ref),
      preset: preset(ref),
    });
  }
  return voices;
}

export function assess(
  voices: Voice[],
  speaker: string,
  vector: number[],
  voice: string | null,
): Identity {
  const main = voices.find((p) => p.speaker === speaker && p.mood === 'default');
  const consistency = main ? similarity(main.vector, vector) : null;
  let nearest: Identity['nearest'] = null;
  const flags = new Set<string>();
  if (consistency !== null && consistency < thresholds.minimum)
    flags.add('Low match to main voice');
  for (const other of voices) {
    if (other.speaker === speaker) continue;
    const score = similarity(other.vector, vector);
    if (!nearest || score > nearest.score)
      nearest = { speaker: other.speaker, mood: other.mood, score };
    if (voice && voice === other.preset) flags.add(`Shares preset with ${other.speaker}`);
    if (score >= thresholds.similar) flags.add(`Similar to ${other.speaker}`);
  }
  if (nearest && consistency !== null && consistency - nearest.score < thresholds.margin)
    flags.add(`Too close to ${nearest.speaker} relative to main voice`);
  return { revision: castRevision(voices), consistency, nearest, flags: [...flags] };
}

export function validateCast(voices: Voice[], speaker: string) {
  const own = voices.filter((p) => p.speaker === speaker);
  const main = own.find((p) => p.mood === 'default');
  if (!main) throw new Error('Cast a main voice first.');
  for (const pin of own) {
    if (voices.some((v) => v.speaker !== speaker && v.checksum === pin.checksum))
      throw new Error('Another character already uses this exact recording.');
    const score = similarity(pin.vector, main.vector);
    if (score < thresholds.minimum)
      throw new Error(
        `The ${pin.mood} reference scores ${score.toFixed(2)} against the main voice. Choose a closer match or release that mood first.`,
      );
  }
}

export function rosterChecks(voices: Voice[]) {
  return voices.map(({ speaker, key, mood, vector, preset, text, duration }) => ({
    text,
    duration,
    speaker,
    key,
    mood,
    ...assess(voices, speaker, vector, preset),
  }));
}

export async function checkTake(home: string, take: Take, voices: Voice[]) {
  const source = voices.find((p) => p.speaker === take.speaker && p.key === take.reference?.key);
  const result = assess(
    voices,
    take.speaker,
    await voiceprint(home, take),
    source?.preset ?? preset(take),
  );
  await saveJson(takeFile(home, take.key, 'json'), { ...take, identity: result });
  return result;
}

export async function compare(home: string, left: string, right: string) {
  const a = await readTake(home, left);
  const b = await readTake(home, right);
  if (!a || !b) throw new Error('Choose two available recordings.');
  const score = similarity(await voiceprint(home, a), await voiceprint(home, b));
  return {
    score,
    sameSpeaker: a.speaker === b.speaker,
    sharedPreset: !!preset(a) && preset(a) === preset(b),
  };
}
