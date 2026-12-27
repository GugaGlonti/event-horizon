import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { arch, cpus, platform } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { faces, roster } from '../../src/engine/fleet/career';
import { lines, profiles } from './catalogue';
import { readJson } from './files';
import type { Identity } from './identity';
import { mlxPython, mlxRuntime, mlxWorker } from './mlx';
import { installed, modelById, modelPath, source } from './models';

const worker = fileURLToPath(new URL('../../tools/voice-lab/render.mjs', import.meta.url));
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const runtime = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  .devDependencies['sherpa-onnx-node'] as string;

export { lines, profiles } from './catalogue';

const instruction = z.string().trim().min(1).max(320);
export const validKey = /^[a-f0-9]{64}$/;
const variation = {
  seed: z.int().min(0).max(99_999_999),
  take: z.int().min(1).max(50),
};
const performance = z.strictObject({
  direction: instruction,
  description: instruction.optional(),
  ...variation,
});

const input = z.strictObject({
  line: z.string(),
  model: z.string(),
  voice: z.string(),
  profile: z.string().nullable().optional(),
  pace: z.number().min(0.6).max(1.6).optional(),
  text: z.string().trim().min(1).max(360).optional(),
  performance: performance.optional(),
  reference: z
    .strictObject({
      key: z.string().regex(validKey),
      checksum: z.string().regex(validKey),
      speech: z.string().min(1).max(480),
      ...variation,
    })
    .optional(),
});

export function recipe(raw: unknown) {
  const request = input.parse(raw);
  const line = lines.find((entry) => entry.id === request.line);
  if (!line) throw new Error('Unknown dialogue line.');
  const model = modelById(request.model);
  if ((model.role === 'reference') !== Boolean(request.reference))
    throw new Error('Only Qwen Base uses a cast recording. Cast a voice first.');
  const sid = model.voices.indexOf(request.voice);
  if (sid < 0) throw new Error('That voice is not in this model.');
  if (model.direction && !request.performance) throw new Error('Give this voice acting direction.');
  if (!model.direction && request.performance) throw new Error('This model cannot take direction.');
  if (model.direction === 'design' && !request.performance?.description)
    throw new Error('Describe the speaker for VoiceDesign.');
  if (model.direction !== 'design' && request.performance?.description)
    throw new Error('Only VoiceDesign accepts a voice description.');
  const profileId = request.profile === undefined ? line.profile : request.profile;
  const profile = profiles.find((p) => p.id === profileId) ?? null;
  if (profileId !== null && !profile) throw new Error('Unknown profile.');
  const text = request.text ?? line.text;
  let speech = text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  for (const [word, sound] of Object.entries(profile?.pronunciations ?? {})) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    speech = speech.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), () => sound);
  }
  if (!/[a-z0-9]/i.test(speech) || speech.length > 480 || text.length > 360)
    throw new Error('Use a short English line of up to 360 characters.');
  const pace = request.pace ?? profile?.pace ?? 1;
  if (pace < 0.6 || pace > 1.6) throw new Error('Set a pace between 0.6 and 1.6.');
  const settings = {
    line: line.id,
    speaker: line.speaker,
    language: 'en',
    text,
    speech,
    mood: line.mood,
    profile,
    pace,
    voice: request.voice,
    performance: request.performance,
    reference: request.reference,
    sid,
    model: model.id,
    revision: model.sha256,
    runtime: model.snapshot ? mlxRuntime : `sherpa-onnx-node@${runtime}`,
    renderer: sha(readFileSync(model.snapshot ? mlxWorker : worker)),
  };
  return { settings, key: sha(JSON.stringify(settings)), model };
}

const metrics = z.object({
  duration: z.number().positive(),
  sampleRate: z.number().int().positive(),
  peaks: z.array(z.number()).length(112),
  loadMs: z.number(),
  generateMs: z.number(),
  peakKiB: z.number(),
  metalPeakBytes: z.number().optional(),
});
type Metrics = z.infer<typeof metrics>;
export type Take = ReturnType<typeof recipe>['settings'] &
  Metrics & {
    key: string;
    created: string;
    source: string;
    card: string;
    notes: string;
    hardware: string;
    bytes: number;
    checksum: string;
    caption: { start: number; end: number };
    audition?: { candidate: number; role: string };
    identity?: Identity;
    review?: { transcript: string; flags: string[]; revision: string };
  };

export function takeFile(home: string, key: string, ext: 'wav' | 'json') {
  if (!validKey.test(key)) throw new Error('Invalid take ID.');
  return join(home, 'takes', `${key}.${ext}`);
}

export async function readTake(home: string, key: string) {
  try {
    const take: Take = JSON.parse(await readFile(takeFile(home, key, 'json'), 'utf8'));
    if (take.key !== key || !metrics.safeParse(take).success) return;
    if (sha(await readFile(takeFile(home, key, 'wav'))) !== take.checksum) return;
    return take;
  } catch {
    return;
  }
}

// A local shortlist is independent of the last production batch and cast decisions.
const shortlist = z.record(z.string(), z.array(z.string().regex(validKey)).min(1).max(50));

export async function roleAuditions(home: string) {
  const parsed = shortlist.safeParse(
    await readJson(join(home, 'auditions.json')).catch(() => undefined),
  );
  if (!parsed.success) return [];
  return lines.flatMap(({ id, speaker }) => {
    const keys = parsed.data[id];
    if (!keys) return [];
    const face = faces.find((name) => name === speaker);
    return [{ line: id, speaker, keys: [...new Set(keys)], bio: face && roster[face].bio }];
  });
}

export async function auditionTakes(home: string, speaker: string) {
  const group = (await roleAuditions(home)).find((g) => g.speaker === speaker);
  if (!group) return [];
  const takes = await Promise.all(group.keys.map((key) => readTake(home, key)));
  return takes.filter((t) => t?.speaker === speaker && t.line === group.line && t.performance);
}

export async function history(
  home: string,
  line?: string,
  offset = 0,
  keys?: Set<string>,
  flagged = false,
) {
  const dir = join(home, 'takes');
  await mkdir(dir, { recursive: true });
  const result: Take[] = [];
  for (const entry of await readdir(dir)) {
    if (!entry.endsWith('.json')) continue;
    const key = entry.slice(0, -5);
    if (!validKey.test(key) || (keys && !keys.has(key))) continue;
    try {
      const take: Take = JSON.parse(await readFile(takeFile(home, key, 'json'), 'utf8'));
      if (flagged && !take.review?.flags.length && !take.identity?.flags.length) continue;
      if (take.key === key && typeof take.created === 'string' && (!line || take.line === line))
        result.push(take);
    } catch {
      // Ignore damaged manifests. Verify the WAVs on the requested page.
    }
  }
  const page = result.sort((a, b) => b.created.localeCompare(a.created)).slice(offset, offset + 50);
  return (await Promise.all(page.map((item) => readTake(home, item.key)))).filter((t) => !!t);
}

function synthesize(config: object, python?: string) {
  return new Promise<Metrics>((resolve, reject) => {
    const child = execFile(
      python ?? process.execPath,
      python ? ['-I', mlxWorker] : [worker],
      { timeout: python ? 300_000 : 120_000 },
      (error, stdout, stderr) => {
        if (error)
          return reject(
            new Error(
              stderr.trim().slice(-600) || 'Local synthesis failed. Check the model installation.',
            ),
          );
        try {
          resolve(metrics.parse(JSON.parse(stdout)));
        } catch (reason) {
          reject(reason);
        }
      },
    );
    child.stdin?.on('error', reject);
    child.stdin?.end(JSON.stringify(config));
  });
}

export async function generate(home: string, raw: unknown) {
  const { settings, model, key } = recipe(raw);
  const cached = await readTake(home, key);
  if (cached) return { take: cached, cached: true };
  if (!installed(home, model)) throw new Error('Download this model first.');
  const ref = settings.reference;
  if (ref) {
    const source = await readTake(home, ref.key);
    if (
      !source ||
      source.speaker !== settings.speaker ||
      source.checksum !== ref.checksum ||
      source.speech !== ref.speech ||
      !source.performance
    )
      throw new Error('Missing, changed or invalid cast recording. Recast the speaker.');
  }
  await mkdir(join(home, 'takes'), { recursive: true });
  const temp = join(home, 'takes', randomUUID());
  const output = `${temp}.wav`;
  try {
    const stats = await synthesize(
      {
        ...settings,
        referenceFile: ref && takeFile(home, ref.key, 'wav'),
        dir: modelPath(home, model),
        file: model.file,
        output,
      },
      model.snapshot ? mlxPython(home) : undefined,
    );
    const wav = await readFile(output);
    if (
      wav.length < 44 ||
      wav.toString('ascii', 0, 4) !== 'RIFF' ||
      wav.toString('ascii', 8, 12) !== 'WAVE'
    )
      throw new Error('The model produced an invalid WAV.');
    const take: Take = {
      ...settings,
      ...stats,
      key,
      created: new Date().toISOString(),
      source: source(model),
      card: model.card,
      notes: model.notes,
      hardware: `${platform()} ${arch()} · ${cpus()[0]?.model}`,
      checksum: sha(wav),
      bytes: wav.length,
      caption: { start: 0, end: stats.duration },
    };
    await writeFile(temp, `${JSON.stringify(take, null, 2)}\n`);
    await rename(output, takeFile(home, key, 'wav'));
    await rename(temp, takeFile(home, key, 'json'));
    return { take, cached: false };
  } finally {
    await rm(temp, { force: true });
    await rm(output, { force: true });
  }
}
