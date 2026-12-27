import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BatchRunner, lastBatch, plan } from '../scripts/voiceLab/batch';
import { saveJson } from '../scripts/voiceLab/files';
import { assess, castRevision, similarity } from '../scripts/voiceLab/identity';
import { choose, exportApproved, readLibrary } from '../scripts/voiceLab/library';
import * as models from '../scripts/voiceLab/models';
import { reviewFlags } from '../scripts/voiceLab/screen';
import { auditionTakes, history, lines, recipe, takeFile } from '../scripts/voiceLab/takes';
import * as embeddings from '../scripts/voiceLab/voiceprint';
import { faces, roster } from '../src/engine/fleet/career';

let home: string;
const audition = {
  line: 'pip.clocks',
  model: 'qwen3-design-bf16',
  voice: 'design',
  performance: { seed: 11, take: 1, description: 'Warm alto', direction: 'Grinning.' },
};
const cast = { kind: 'cast', speaker: 'pip', count: 2, seed: 27, screen: false };
const sample = {
  duration: 5,
  peaks: Array(112).fill(10),
  loadMs: 1,
  generateMs: 1,
  peakKiB: 1,
  sampleRate: 24000,
};

async function fixture(raw: unknown) {
  const { key, settings } = recipe(raw);
  const bytes = Buffer.from(`test ${key}`);
  await writeFile(takeFile(home, key, 'wav'), bytes);
  await saveJson(takeFile(home, key, 'json'), {
    ...settings,
    ...sample,
    key,
    created: new Date().toISOString(),
    checksum: createHash('sha256').update(bytes).digest('hex'),
  });
  return key;
}

async function pin() {
  const key = await fixture(audition);
  await choose(home, { action: 'cast', mood: 'default', key });
  return key;
}

describe('Voice casting and unattended production', () => {
  beforeEach(async () => {
    // The tiny filesystem fixtures are not real WAVs. Exercise the real scoring
    // and persistence paths with known normalized vectors in place of ML inference.
    vi.spyOn(embeddings, 'voiceprint').mockImplementation(async (_home, take) =>
      take.performance?.direction === 'Another speaker.' ? [0, 1] : [1, 0],
    );
    home = await mkdtemp(join(tmpdir(), 'voice-batch-'));
    await mkdir(join(home, 'takes'));
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(home, { recursive: true, force: true });
  });
  it('keeps the role shortlist in listening order and skips invalid or unrelated audio', async () => {
    expect(await auditionTakes(home, 'pip')).toEqual([]);
    const first = await fixture(audition);
    const second = await fixture({
      ...audition,
      performance: { ...audition.performance, take: 2 },
    });
    const other = await fixture({ ...audition, line: 'socket.radio' });
    await saveJson(join(home, 'auditions.json'), { 'pip.clocks': [first, other, second, first] });
    expect((await auditionTakes(home, 'pip')).map((t) => t?.key)).toEqual([first, second]);
    expect(await auditionTakes(home, 'socket')).toEqual([]);
    await writeFile(takeFile(home, first, 'wav'), 'changed');
    expect((await auditionTakes(home, 'pip')).map((t) => t?.key)).toEqual([second]);
  });
  it('makes every roster member available without adding samples to existing scripts', () => {
    for (const speaker of faces) {
      const available = lines.filter((line) => line.speaker === speaker);
      expect(available.length).toBeGreaterThan(0);
      for (const line of available) {
        const { settings } = recipe({ ...audition, line: line.id });
        if (line.id.endsWith('.sample')) {
          expect(available).toHaveLength(1);
          expect(settings.text).toBe(roster[speaker].sampleLine);
        }
      }
    }
    expect(lines.filter((l) => l.speaker === 'pip')).toHaveLength(5);
  });
  it('protects every locked slot, approvals and exports while allowing other characters to change', async () => {
    const key = await pin();
    const mood = await fixture({ ...audition, performance: { ...audition.performance, take: 2 } });
    const alt = await fixture({ ...audition, performance: { ...audition.performance, take: 3 } });
    await choose(home, { action: 'cast', key: mood, mood: 'happy' });
    await choose(home, { action: 'approve', key: alt });
    await choose(home, { action: 'lock', speaker: 'pip', key });
    const socket = await fixture({ ...audition, line: 'socket.radio' });
    await choose(home, { action: 'cast', key: socket, mood: 'default' });
    expect((await readLibrary(home)).locked).toEqual(['pip']);
    for (const input of [
      { action: 'cast', key: alt, mood: 'default' },
      { action: 'cast', key: alt, mood: 'happy' },
      { action: 'release', key, mood: 'default' },
      { action: 'release', key: mood, mood: 'happy' },
      { action: 'approve', key: alt },
      { action: 'unlock', speaker: 'pip', key: socket },
    ])
      await expect(choose(home, input)).rejects.toThrow();
    await expect(exportApproved(home, 'pip')).rejects.toThrow(/locked/);
    const batch = await plan(home, { ...cast, line: 'pip.clocks' });
    const output = await fixture(batch.items[0]);
    await choose(home, { action: 'approve', key: output });
    await expect(exportApproved(home, 'pip')).resolves.toMatchObject({ count: 1 });
    await choose(home, { action: 'unlock', speaker: 'pip', key });
    await choose(home, { action: 'release', key: mood, mood: 'happy' });
    await choose(home, { action: 'cast', key: alt, mood: 'default' });
    expect((await readLibrary(home)).locked).toEqual([]);
  });

  it('requires a current main voice and prevents a mismatched mood or a conflicting replacement', async () => {
    const alt = await fixture({
      ...audition,
      performance: { ...audition.performance, direction: 'Another speaker.' },
    });
    await expect(choose(home, { action: 'cast', key: alt, mood: 'happy' })).rejects.toThrow(
      /main voice/,
    );
    const main = await pin();
    await expect(choose(home, { action: 'cast', key: alt, mood: 'happy' })).rejects.toThrow(
      /closer match/,
    );
    await choose(home, { action: 'cast', key: main, mood: 'happy' });
    await expect(choose(home, { action: 'cast', key: alt, mood: 'default' })).rejects.toThrow(
      /closer match/,
    );
    expect((await readLibrary(home)).cast.every((c) => c.key === main)).toBe(true);
    await rm(takeFile(home, main, 'wav'));
    await expect(choose(home, { action: 'lock', speaker: 'pip', key: main })).rejects.toThrow(
      /Missing/,
    );
  });

  it('separates speaker drift, competing mood references, repeated presets and missing comparisons', () => {
    const voice = {
      key: 'a',
      checksum: 'c',
      speaker: 'pip',
      mood: 'default',
      text: 'Hi',
      duration: 2,
      vector: [1, 0],
      preset: 'ryan',
    };
    const other = { ...voice, speaker: 'socket', key: 'b', checksum: 'd', vector: [0, 1] };
    const mood = { ...other, mood: 'serious', key: 'e', vector: [0.8, 0.6] };
    expect(assess([], 'pip', [1, 0], null)).toMatchObject({
      consistency: null,
      nearest: null,
      flags: [],
    });
    expect(assess([voice], 'pip', [1, 0], null).nearest).toBeNull();
    expect(assess([voice, other], 'pip', [1, 0], null).flags).toEqual([]);
    expect(assess([voice, other], 'pip', [1, 0], 'ryan').flags).toContain(
      'Shares preset with socket',
    );
    expect(assess([voice, other, mood], 'pip', [1, 0], null).nearest?.mood).toBe('serious');
    const drift = assess([voice, other], 'pip', [0, 1], null);
    expect(drift.flags).toEqual([
      'Low match to main voice',
      'Similar to socket',
      'Too close to socket relative to main voice',
    ]);
    expect(castRevision([voice, other])).toEqual(castRevision([other, voice]));
    expect(castRevision([voice])).not.toEqual(castRevision([voice, other]));
    expect(similarity(embeddings.unit([3, 4]), [1, 0])).toBeCloseTo(0.6);
    expect(() => embeddings.unit([0, 0])).toThrow();
  });

  it('checks cached takes on resume without Whisper and updates flags after a roster change', async () => {
    vi.spyOn(models, 'installed').mockReturnValue(true);
    await pin();
    const raw = { ...cast, line: 'pip.clocks', count: 1 };
    const { items, keys } = await plan(home, raw);
    await fixture(items[0]);
    const runner = new BatchRunner(home);
    const first = await runner.start(raw);
    expect((await first.finished).identityFlags).toBe(0);
    const key = await fixture({ ...audition, line: 'socket.radio' });
    await choose(home, { action: 'cast', key, mood: 'default' });
    const second = await runner.start(raw);
    expect(await second.finished).toMatchObject({ identityFlags: 1, flagged: 1, done: 1 });
    const flagged = await history(home, undefined, 0, new Set(keys), true);
    expect(flagged[0]?.identity?.nearest?.speaker).toBe('socket');
    expect(flagged[0]?.review).toBeUndefined();
  });

  it('pins a main voice and overrides only lines matching the chosen mood', async () => {
    await expect(plan(home, cast)).rejects.toThrow(/main voice/);
    const main = await pin();
    const other = await fixture({ ...audition, performance: { ...audition.performance, take: 2 } });
    await choose(home, { action: 'cast', key: other, mood: 'happy' });
    const { keys, items } = await plan(home, cast);
    const script = lines.filter((l) => l.speaker === 'pip');
    expect(new Set(keys).size).toBe(script.length * 2);
    for (const item of items) {
      const { settings } = recipe(item);
      expect(settings.reference?.key).toBe(settings.mood === 'happy' ? other : main);
      expect(settings.text).toBe(script.find((l) => l.id === item.line)?.text);
      expect(settings.pace).toBe(1);
    }
    await choose(home, { action: 'release', key: other, mood: 'happy' });
    expect((await plan(home, { ...cast, line: 'pip.clocks' })).keys).toHaveLength(2);
    await writeFile(takeFile(home, main, 'wav'), 'bad');
    await expect(plan(home, cast)).rejects.toThrow(/damaged/);
  });
  it('bounds plans, separates all 50 variations and rejects arbitrary file paths', async () => {
    const options = {
      kind: 'candidates',
      line: audition.line,
      model: audition.model,
      voice: 'design',
      direction: 'Whisper.',
      description: 'Clear and low.',
      text: 'Some clocks.',
      profile: null,
      pace: 1,
      count: 50,
      seed: 0,
    };
    const first = await plan(home, options);
    expect(new Set(first.keys).size).toBe(50);
    expect((await plan(home, options)).keys).toEqual(first.keys);
    for (const edit of [
      { count: 51 },
      { count: 1.5 },
      { referenceFile: '/etc/passwd' },
      { model: 'whisper' },
    ]) {
      await expect(plan(home, { ...options, ...edit })).rejects.toThrow();
    }
    await expect(choose(home, { action: 'cast', key: '../take', mood: 'happy' })).rejects.toThrow();
  });
  it('recovers interrupted jobs, reuses checked files, and refuses a different cast on resume', async () => {
    const key = await pin();
    const { keys, items } = await plan(home, cast);
    for (const item of items) await fixture(item);
    const checkpoint = {
      request: cast,
      keys,
      done: 1,
      flagged: 0,
      status: 'running',
      line: 'pip.clocks',
      error: '',
    };
    await saveJson(join(home, 'batch.json'), checkpoint);
    expect((await lastBatch(home))?.status).toBe('paused');
    const runner = new BatchRunner(home);
    await expect(runner.start(cast)).rejects.toThrow(/unfinished/);
    const replacement = await fixture({
      ...audition,
      performance: { ...audition.performance, seed: 13 },
    });
    await choose(home, { action: 'cast', mood: 'default', key: replacement });
    await expect(runner.start({}, true)).rejects.toThrow(/changed/);
    await choose(home, { action: 'cast', mood: 'default', key });
    vi.spyOn(models, 'installed').mockReturnValue(true);
    const running = await runner.start({}, true);
    runner.pause();
    await expect(running.finished).resolves.toMatchObject({ status: 'paused', done: 1 });
    const second = await new BatchRunner(home).start({}, true);
    await expect(second.finished).resolves.toMatchObject({ status: 'complete', done: keys.length });
    expect(await history(home, 'pip.clocks', 0, new Set(keys))).toHaveLength(2);
    expect(await history(home, 'pip.clocks', 1, new Set(keys))).toHaveLength(1);
  });
  it('exports only the approved current line and rejects a replaced or damaged WAV', async () => {
    const key = await pin();
    const draft = await fixture({ ...audition, text: 'Draft.' });
    await expect(choose(home, { action: 'approve', key: draft })).rejects.toThrow(/current script/);
    await choose(home, { action: 'approve', key });
    const other = await fixture({ ...audition, performance: { ...audition.performance, take: 3 } });
    await choose(home, { action: 'approve', key: other });
    expect((await readLibrary(home)).approved).toHaveLength(1);
    const { folder } = await exportApproved(home, 'pip');
    const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
    expect(manifest.clips[0].key).toBe(other);
    expect(await readFile(join(folder, manifest.clips[0].file), 'utf8')).toBe(`test ${other}`);
    await rm(takeFile(home, other, 'wav'));
    await expect(exportApproved(home, 'pip')).rejects.toThrow(/outdated/);
  });
  it('flags suspect transcripts and dead air without rejecting a pronunciation hint', () => {
    const take = {
      ...sample,
      text: 'Meet me on Pelagos.',
      speech: 'Meet me on PELL-ah-goss.',
      duration: 2,
    };
    expect(reviewFlags(take, 'meet me on PELL AH GOSS')).toEqual([]);
    expect(reviewFlags(take, 'meet me meet me')).toEqual([
      'Check wording or pronunciation',
      'Possible repetition',
    ]);
    expect(reviewFlags({ ...take, peaks: [0, 0, 0, 1] }, take.text)).toContain(
      'Low level or long silence',
    );
  });
});
