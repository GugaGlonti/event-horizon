import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { isScripted, lines, profiles } from './catalogue';
import { readJson, saveJson } from './files';
import { type Library, readLibrary } from './library';
import { modelById } from './models';
import { readTake, recipe, type Take, takeFile, validKey } from './takes';

type Line = (typeof lines)[number];
const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const hash = z.string().regex(validKey);
const clipSchema = z.strictObject({
  line: z.string(),
  speaker: z.string(),
  language: z.literal('en'),
  text: z.string(),
  mood: z.string(),
  file: z.string().regex(/^[a-f0-9]{64}\.wav$/),
  checksum: hash,
  duration: z.number().positive(),
  caption: z.strictObject({ start: z.literal(0), end: z.number().positive() }),
  source: hash,
  recipe: hash,
  reference: hash,
  model: z.string(),
  revision: hash,
});
type Clip = z.infer<typeof clipSchema>;
const manifest = z.strictObject({ version: z.literal(1), clips: z.array(clipSchema) });
const indexFile = (dir: string) => join(dir, 'manifest.json');
export async function readManifest(dir: string) {
  const raw = await readJson(indexFile(dir));
  if (raw === undefined) return [];
  const { clips } = manifest.parse(raw);
  if (
    new Set(clips.map((c) => c.line)).size !== clips.length ||
    clips.some((c) => c.file !== `${c.checksum}.wav` || c.caption.end !== c.duration)
  )
    throw new Error('Invalid game voice manifest.');
  return clips;
}

// Only completed production runs appear in the review queue. Never replace an approval here.
const queueFile = (home: string) => join(home, 'review.json');
const queueSchema = z.record(z.string(), z.array(hash).max(50));
export async function reviewQueue(home: string) {
  return queueSchema.parse((await readJson(queueFile(home))) ?? {});
}
export async function recordRenders(home: string, ids: string[], keys: string[]) {
  const queue = await reviewQueue(home);
  for (const id of new Set(ids)) queue[id] = keys.filter((_, i) => ids[i] === id);
  await saveJson(queueFile(home), queue);
}

function sourceId(line: Line) {
  const profile = profiles.find((p) => p.id === line.profile) ?? null;
  return digest(JSON.stringify([line.id, line.speaker, line.text, line.mood, profile]));
}

function matches(t: Take, line: Line, ref: Take) {
  if (
    t.line !== line.id ||
    t.speaker !== line.speaker ||
    t.mood !== line.mood ||
    t.text !== line.text ||
    t.language !== 'en'
  )
    return false;
  if (t.reference) {
    const r = t.reference;
    if (r.key !== ref.key || r.checksum !== ref.checksum || r.speech !== ref.speech) return false;
    const expected = recipe({
      line: line.id,
      model: 'qwen3-base',
      voice: 'cast',
      pace: 1,
      reference: r,
    });
    return (
      t.key === expected.key &&
      t.model === expected.settings.model &&
      t.revision === expected.settings.revision &&
      t.speech === expected.settings.speech &&
      t.renderer === expected.settings.renderer &&
      t.runtime === expected.settings.runtime &&
      t.pace === expected.settings.pace
    );
  }
  // A directed audition can itself be the reference and the approved reading.
  if (t.key !== ref.key || !t.performance) return false;
  const { settings } = recipe({
    line: line.id,
    model: t.model,
    voice: t.voice,
    performance: t.performance,
    pace: t.pace,
  });
  return (
    JSON.stringify(t.profile) === JSON.stringify(settings.profile) &&
    t.speech === settings.speech &&
    t.revision === settings.revision &&
    t.runtime === settings.runtime &&
    (t.audition !== undefined || t.renderer === settings.renderer)
  );
}

async function validAudio(path: string, checksum: string) {
  try {
    return digest(await readFile(path)) === checksum;
  } catch {
    return false;
  }
}

// Renderers here produce canonical mono PCM16. Check the actual media before exposing it.
async function pcm(home: string, take: Take) {
  const bytes = await readFile(takeFile(home, take.key, 'wav'));
  if (
    bytes.length <= 44 ||
    digest(bytes) !== take.checksum ||
    bytes.length !== take.bytes ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.readUInt32LE(16) !== 16 ||
    bytes.readUInt16LE(20) !== 1 ||
    bytes.readUInt16LE(22) !== 1 ||
    bytes.readUInt32LE(24) !== take.sampleRate ||
    bytes.readUInt32LE(28) !== take.sampleRate * 2 ||
    bytes.readUInt16LE(32) !== 2 ||
    bytes.readUInt16LE(34) !== 16 ||
    bytes.toString('ascii', 36, 40) !== 'data' ||
    bytes.readUInt32LE(40) !== bytes.length - 44 ||
    bytes.length % 2 ||
    Math.abs((bytes.length - 44) / (2 * take.sampleRate) - take.duration) > 0.001
  )
    throw new Error(`Missing or corrupt audio for ${take.line}`);
  return bytes;
}

async function inspectLine(
  home: string,
  dir: string,
  line: Line,
  library: Library,
  keys: string[],
  published: Clip | undefined,
) {
  const approval = library.approved.find((a) => a.line === line.id);
  const slots = library.cast.filter((p) => p.speaker === line.speaker);
  const pin = slots.find((p) => p.mood === line.mood) ?? slots.find((p) => p.mood === 'default');
  const ref = pin && (await readTake(home, pin.key));
  const usable = ref?.performance && ref.checksum === pin?.checksum && ref.speaker === line.speaker;
  const take = approval && (await readTake(home, approval.key));
  let clip: Clip | undefined;
  let reason = '';
  if (!pin) reason = 'Cast a main voice first';
  else if (!usable) reason = 'Repair the voice reference in Casting';
  else if (approval) {
    if (!take || take.checksum !== approval.checksum) reason = 'Approved audio missing or damaged';
    else if (take.text !== line.text || take.mood !== line.mood)
      reason = 'Dialogue or mood changed';
    else if ((take.reference ?? take).key !== pin.key) reason = 'Voice changed';
    else if (!matches(take, line, ref)) reason = 'Profile or render settings changed';
    else {
      try {
        await pcm(home, take);
        clip = clipSchema.parse({
          line: line.id,
          speaker: line.speaker,
          language: 'en',
          text: line.text,
          mood: line.mood,
          file: `${take.checksum}.wav`,
          checksum: take.checksum,
          duration: take.duration,
          caption: { start: 0, end: take.duration },
          source: sourceId(line),
          recipe: take.key,
          reference: pin.checksum,
          model: take.model,
          revision: take.revision,
        });
      } catch {
        reason = 'Approved audio is invalid';
      }
    }
  }
  const live = !!(
    clip &&
    published &&
    JSON.stringify(clip) === JSON.stringify(published) &&
    (await validAudio(join(dir, clip.file), clip.checksum))
  );
  let review = false;
  if (!clip && usable) {
    for (const key of keys) {
      const draft = await readTake(home, key);
      if (draft && matches(draft, line, ref)) {
        review = true;
        break;
      }
    }
  }
  const state = live
    ? 'Published'
    : clip
      ? 'Ready'
      : review
        ? 'Review'
        : approval || keys.length || published
          ? 'Outdated'
          : 'Missing';
  return {
    id: line.id,
    speaker: line.speaker,
    state,
    reason: review ? 'Listen and approve a take' : reason,
    render: !!usable && !clip && !review,
    clip,
  };
}

export async function production(home: string, dir: string, speaker: string) {
  const library = await readLibrary(home);
  const queue = await reviewQueue(home);
  const existing = await readManifest(dir);
  const script = lines.filter((l) => l.speaker === speaker && isScripted(l.id));
  const rows = await Promise.all(
    script.map((l) =>
      inspectLine(
        home,
        dir,
        l,
        library,
        queue[l.id] ?? [],
        existing.find((c) => c.line === l.id),
      ),
    ),
  );
  const clips = rows.flatMap((r) => (r.clip ? [r.clip] : []));
  const previous = existing.filter((c) => c.speaker === speaker);
  const withdrawn = previous
    .filter((c) => !clips.some((next) => next.line === c.line))
    .map((c) => c.line);
  const revision = digest(JSON.stringify([speaker, rows, previous]));
  return { speaker, rows, revision, withdrawn, clips, existing };
}

export async function publish(home: string, dir: string, speaker: string, revision: string) {
  const plan = await production(home, dir, speaker);
  if (plan.revision !== revision)
    throw new Error('Recordings changed. Review the refreshed list before publishing.');
  if (!plan.rows.length || (!plan.clips.length && !plan.withdrawn.length))
    throw new Error('No approved scripted recordings to publish.');
  await mkdir(dir, { recursive: true });
  for (const clip of plan.clips) {
    const target = join(dir, clip.file);
    if (await validAudio(target, clip.checksum)) continue;
    const take = await readTake(home, clip.recipe);
    if (!take || take.checksum !== clip.checksum)
      throw new Error('Approval changed during publish.');
    const bytes = await pcm(home, take);
    const tmp = join(dir, randomUUID());
    try {
      await writeFile(tmp, bytes);
      await rename(tmp, target);
    } finally {
      await rm(tmp, { force: true });
    }
  }
  // Write immutable audio first. Readers see either complete snapshot via the manifest rename.
  const clips = [...plan.existing.filter((c) => c.speaker !== speaker), ...plan.clips].sort(
    (a, b) => a.line.localeCompare(b.line),
  );
  await saveJson(indexFile(dir), manifest.parse({ version: 1, clips }));
  return { count: plan.clips.length, withdrawn: plan.withdrawn.length };
}

export async function verifyPublished(dir: string) {
  const clips = await readManifest(dir);
  for (const clip of clips) {
    const line = lines.find((l) => l.id === clip.line && l.speaker === clip.speaker);
    if (
      !line ||
      !isScripted(line.id) ||
      clip.source !== sourceId(line) ||
      clip.text !== line.text ||
      clip.mood !== line.mood ||
      clip.revision !== modelById(clip.model).sha256 ||
      !(await validAudio(join(dir, clip.file), clip.checksum))
    )
      throw new Error(`Outdated or missing game audio for ${clip.line}. Republish in Production.`);
  }
  return clips.length;
}
