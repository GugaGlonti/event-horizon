import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { readJson, saveJson } from './files';
import { castRevision, castVoices, checkTake, validateCast } from './identity';
import { readLibrary } from './library';
import { installed, modelById } from './models';
import { recordRenders } from './production';
import { screen } from './screen';
import { generate, lines, readTake, recipe, validKey } from './takes';

const common = {
  count: z.int().min(1).max(50),
  seed: z
    .int()
    .min(0)
    .max(99_999_999)
    .default(() => randomInt(100_000_000)),
  screen: z.boolean().default(true),
};
const request = z.discriminatedUnion('kind', [
  z.strictObject({
    ...common,
    kind: z.literal('cast'),
    speaker: z.string(),
    line: z.string().optional(),
    only: z.array(z.string()).min(1).max(20).optional(),
  }),
  z.strictObject({
    ...common,
    kind: z.literal('candidates'),
    line: z.string(),
    model: z.string(),
    voice: z.string(),
    direction: z.string(),
    description: z.string().optional(),
    profile: z.string().nullable(),
    pace: z.number(),
    text: z.string(),
  }),
]);

const checkpoint = z.object({
  request,
  keys: z.array(z.string().regex(validKey)).min(1).max(1000),
  done: z.int().nonnegative(),
  flagged: z.int().nonnegative(),
  identityFlags: z.int().nonnegative().optional(),
  castRevision: z.string().optional(),
  status: z.enum(['running', 'paused', 'complete', 'failed']),
  line: z.string(),
  error: z.string(),
});
type Batch = z.infer<typeof checkpoint>;
const file = (home: string) => join(home, 'batch.json');

export async function plan(home: string, raw: unknown) {
  const config = request.parse(raw);
  const items = [];
  if (config.kind === 'candidates') {
    const { model, voice, line, profile, pace, text, direction, description } = config;
    if (!modelById(model).direction)
      throw new Error('Choose a directed Qwen model to audition candidates.');
    for (let take = 1; take <= config.count; take++) {
      items.push({
        model,
        voice,
        line,
        profile,
        pace,
        text,
        performance: { direction, description, seed: config.seed, take },
      });
    }
  } else {
    const { cast } = await readLibrary(home);
    const script = lines.filter(
      (l) =>
        l.speaker === config.speaker &&
        (!config.line || l.id === config.line) &&
        (!config.only || config.only.includes(l.id)),
    );
    if (!script.length) throw new Error('No matching lines for this speaker.');
    const slots = cast.filter((c) => c.speaker === config.speaker);
    const main = slots.find((c) => c.mood === 'default');
    if (!main) throw new Error('Choose a main voice from the audition cards first.');
    for (const line of script) {
      const pin = slots.find((c) => c.mood === line.mood) ?? main;
      const ref = await readTake(home, pin.key);
      if (!ref?.performance || ref.checksum !== pin.checksum || ref.speaker !== line.speaker)
        throw new Error('Missing or damaged reference. Recast the voice.');
      for (let take = 1; take <= config.count; take++) {
        items.push({
          model: 'qwen3-base',
          voice: 'cast',
          line: line.id,
          pace: 1,
          reference: {
            key: ref.key,
            checksum: ref.checksum,
            speech: ref.speech,
            seed: config.seed,
            take,
          },
        });
      }
    }
  }
  const keys = items.map((item) => recipe(item).key);
  return { config, items, keys };
}

export async function lastBatch(home: string) {
  const raw = await readJson(file(home));
  if (!raw) return null;
  const state = checkpoint.parse(raw);
  // A checkpoint marked running without a live runner was interrupted.
  if (state.status === 'running') state.status = 'paused';
  return state;
}

export class BatchRunner {
  active: Batch | null = null;
  private stopping = false;
  private readonly home: string;
  constructor(home: string) {
    this.home = home;
  }
  async status() {
    return this.active ?? (await lastBatch(this.home));
  }

  async discard() {
    if (this.active) throw new Error('Pause the batch first.');
    await rm(file(this.home), { force: true });
  }

  pause() {
    if (!this.active) throw new Error('No batch is running.');
    this.stopping = true;
  }

  async start(raw: unknown, resume = false) {
    if (this.active) throw new Error('A batch is already running.');
    const previous = await lastBatch(this.home);
    if (resume && (!previous || previous.status === 'complete'))
      throw new Error('No unfinished batch.');
    if (!resume && previous && previous.status !== 'complete')
      throw new Error('Resume or discard the unfinished batch first.');
    const { config, items, keys } = await plan(this.home, resume ? previous?.request : raw);
    if (resume && JSON.stringify(keys) !== JSON.stringify(previous?.keys))
      throw new Error(
        'Script, cast or renderer changed. Discard the checkpoint and start a fresh batch.',
      );
    const first = items[0];
    if (!first) throw new Error('Empty batch.');
    for (const id of [first.model, 'campplus', ...(config.screen ? ['whisper'] : [])]) {
      const model = modelById(id);
      if (!installed(this.home, model)) throw new Error(`Download ${model.name} first.`);
    }
    const voices = await castVoices(this.home, (await readLibrary(this.home)).cast);
    if (config.kind === 'cast') validateCast(voices, config.speaker);
    const state: Batch = {
      castRevision: castRevision(voices),
      identityFlags: 0,
      request: config,
      keys,
      done: 0,
      flagged: 0,
      status: 'running',
      line: first.line,
      error: '',
    };
    await saveJson(file(this.home), state);
    this.stopping = false;
    this.active = state;
    return { state, finished: this.run(state, items, voices) };
  }

  private async run(
    state: Batch,
    items: Awaited<ReturnType<typeof plan>>['items'],
    voices: Awaited<ReturnType<typeof castVoices>>,
  ) {
    const awake =
      process.platform === 'darwin'
        ? spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' })
        : null;
    awake?.on('error', (error) => console.warn('Idle sleep prevention unavailable', error.message));
    try {
      // Replay the plan through the checked cache on resume, including prior screenings.
      for (const item of items) {
        if (this.stopping) break;
        state.line = item.line;
        const { take } = await generate(this.home, item);
        if (take.key !== state.keys[state.done])
          throw new Error('Render settings changed during batch.');
        if (state.request.screen) take.review = await screen(this.home, take);
        const identity = await checkTake(this.home, take, voices);
        if (identity.flags.length) state.identityFlags = (state.identityFlags ?? 0) + 1;
        if (identity.flags.length || (state.request.screen && take.review?.flags.length))
          state.flagged++;
        state.done++;
        await saveJson(file(this.home), state);
      }
      if (state.done === items.length && state.request.kind === 'cast') {
        await recordRenders(
          this.home,
          items.map((item) => item.line),
          state.keys,
        );
      }
      state.status = state.done === items.length ? 'complete' : 'paused';
    } catch (error) {
      state.status = 'failed';
      state.error = error instanceof Error ? error.message.slice(-600) : 'Batch failed';
    } finally {
      awake?.kill();
      try {
        await saveJson(file(this.home), state);
      } finally {
        this.active = null;
      }
    }
    return state;
  }
}
