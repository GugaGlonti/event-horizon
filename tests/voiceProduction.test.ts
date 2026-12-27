import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { validWordEnds } from '@/engine/characters/voiceManifest';
import * as alignment from '../scripts/voiceLab/align';
import { BatchRunner, plan } from '../scripts/voiceLab/batch';
import { saveJson } from '../scripts/voiceLab/files';
import { choose, readLibrary } from '../scripts/voiceLab/library';
import * as models from '../scripts/voiceLab/models';
import {
  production,
  publish,
  readManifest,
  recordRenders,
  verifyPublished,
} from '../scripts/voiceLab/production';
import { lines, profiles, recipe, takeFile } from '../scripts/voiceLab/takes';
import * as embeddings from '../scripts/voiceLab/voiceprint';

let home: string;
let game: string;

async function render(raw: unknown) {
  const { settings, key } = recipe(raw);
  const wav = Buffer.alloc(244);
  wav.write('RIFF');
  wav.writeUInt32LE(236, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24);
  wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(200, 40);
  wav.write(key, 44);
  await writeFile(takeFile(home, key, 'wav'), wav);
  await saveJson(takeFile(home, key, 'json'), {
    ...settings,
    key,
    created: new Date().toISOString(),
    duration: 100 / 24000,
    sampleRate: 24000,
    bytes: wav.length,
    checksum: createHash('sha256').update(wav).digest('hex'),
    peaks: Array(112).fill(10),
    loadMs: 1,
    generateMs: 1,
    peakKiB: 1,
  });
  return key;
}

async function cast(line = 'pip.clocks', seed = 1, mood = 'default') {
  const key = await render({
    line,
    model: 'qwen3-design-bf16',
    voice: 'design',
    performance: { seed, take: 1, description: 'Clear and bright.', direction: 'Playful.' },
  });
  await choose(home, { action: 'cast', key, mood });
  return key;
}
const approve = (key: string) => choose(home, { action: 'approve', key });
const scan = (speaker = 'pip') => production(home, game, speaker);
const publishNow = async (speaker = 'pip') =>
  publish(home, game, speaker, (await scan(speaker)).revision);
const request = { kind: 'cast', speaker: 'pip', count: 1, seed: 543, screen: false };

describe('Production review and game publishing', () => {
  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), 'voice-production-'));
    game = join(home, 'public');
    await mkdir(join(home, 'takes'));
    vi.spyOn(embeddings, 'voiceprint').mockResolvedValue([1, 0]);
    vi.spyOn(models, 'installed').mockReturnValue(true);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(home, { recursive: true, force: true });
  });
  it('publishes approved PCM and timing, preserves other speakers and repairs damaged output without rendering', async () => {
    await approve(await cast());
    await approve(await cast('socket.radio'));
    await publishNow();
    const first = (await readManifest(game))[0];
    expect(first).toMatchObject({
      line: 'pip.clocks',
      speaker: 'pip',
      language: 'en',
      caption: { start: 0, end: 100 / 24000 },
    });
    if (!first) throw new Error('Missing published recording');
    const otherLibrary = await production(join(home, 'new-library'), game, 'pip');
    expect(otherLibrary.rows.find((r) => r.id === first.line)).toMatchObject({
      state: 'In game',
      inGame: true,
      render: false,
    });
    expect(otherLibrary.clips).toHaveLength(0);
    const file = join(game, first.file);
    const written = (await stat(file)).mtimeMs;
    await publishNow('socket');
    await publishNow();
    expect(await verifyPublished(game)).toBe(2);
    expect((await stat(file)).mtimeMs).toEqual(written);
    expect(await readFile(join(game, 'manifest.json'), 'utf8')).not.toMatch(
      /description|hardware|voiceprint|direction|transcript/,
    );
    await writeFile(file, 'bad');
    await expect(verifyPublished(game)).rejects.toThrow(/missing/);
    expect((await scan()).rows.find((r) => r.id === first.line)).toMatchObject({
      state: 'Ready',
      render: false,
    });
    await publishNow();
    expect(await verifyPublished(game)).toBe(2);
    await choose(home, { action: 'unapprove', key: first.recipe });
    await publishNow();
    expect((await readManifest(game)).map((c) => c.speaker)).toEqual(['socket']);
  });
  it('publishes one approved line without withdrawing other clips and reuses alignment only for the same reading', async () => {
    await cast();
    const batch = await plan(home, request);
    for (const item of batch.items) await approve(await render(item));
    vi.spyOn(alignment, 'alignClips').mockImplementation(async (_home, _dir, clips) => {
      for (const clip of clips) {
        const words = clip.text.split(/\s+/);
        clip.caption.wordEnds = words.map((_, i) => clip.duration * ((i + 1) / words.length));
      }
    });
    await publishNow();
    const before = await scan();
    expect(before.rows.every((row) => row.state === 'Published')).toBe(true);
    await approve(await cast('pip.clocks', 92));
    const updated = await scan();
    expect(updated.withdrawn).toHaveLength(before.existing.length - 1);
    expect(updated.clips[0]?.caption.wordEnds).toBeUndefined();
    await expect(publish(home, game, 'pip', before.revision, 'pip.clocks')).rejects.toThrow(
      /changed/,
    );
    await expect(publish(home, game, 'pip', updated.revision, 'pip.radio')).rejects.toThrow(
      /approval/,
    );
    await expect(publish(home, game, 'pip', updated.revision, 'pip.clocks')).resolves.toEqual({
      count: 1,
      withdrawn: 0,
      aligned: 1,
    });
    const after = await readManifest(game);
    expect(after.filter((c) => c.line !== 'pip.clocks')).toEqual(
      before.existing.filter((c) => c.line !== 'pip.clocks'),
    );
    const current = after.find((c) => c.line === 'pip.clocks');
    expect(current?.checksum).not.toBe(
      before.existing.find((c) => c.line === 'pip.clocks')?.checksum,
    );
    expect(current?.caption.wordEnds?.length).toBe(current?.text.split(/\s+/).length);
    expect(await verifyPublished(game)).toBe(before.existing.length);
  });
  it('requires an ordered word boundary for each caption word inside the clip', () => {
    for (const ends of [[0.2], [0, 0.4], [0.4, 0.4], [0.5, 0.4], [0.2, 1.1], [0.2, NaN]]) {
      expect(validWordEnds('Hello, Pip!', 1, ends)).toBe(false);
    }
    expect(validWordEnds('Hello,  Pip!', 1, [0.25, 1])).toBe(true);
  });
  it('limits regeneration to changed lines, queues reviewed takes and preserves prior approval until replacement', async () => {
    await cast();
    const original = await plan(home, request);
    for (const item of original.items) await approve(await render(item));
    await publishNow();
    const before = await scan();
    const line = lines.find((l) => l.id === 'pip.clocks');
    if (!line) throw new Error('Missing line');
    vi.spyOn(line, 'text', 'get').mockReturnValue('Changed delivery.');
    await expect(verifyPublished(game)).rejects.toThrow(/pip.clocks/);
    const changed = await scan();
    const only = changed.rows.filter((r) => r.render).map((r) => r.id);
    expect(only).toEqual([line.id]);
    await expect(publish(home, game, 'pip', before.revision)).rejects.toThrow(/changed/);
    expect(await readManifest(game)).toEqual(before.existing);
    const update = { ...request, only };
    const { items } = await plan(home, update);
    expect(items).toHaveLength(1);
    const replacement = await render(items[0]);
    const job = await new BatchRunner(home).start(update);
    expect(await job.finished).toMatchObject({ status: 'complete', done: 1 });
    const pending = await scan();
    expect(pending.rows.find((r) => r.id === line.id)).toMatchObject({
      state: 'Review',
      render: false,
    });
    expect((await readLibrary(home)).approved.map((a) => a.key)).not.toContain(replacement);
    await approve(replacement);
    await publishNow();
    const after = await readManifest(game);
    expect(after.filter((c) => c.line !== line.id)).toEqual(
      before.existing.filter((c) => c.line !== line.id),
    );
    expect(await verifyPublished(game)).toBe(before.existing.length);
  });
  it('selects by current mood reference and profile and avoids replacing unrelated voices', async () => {
    await cast();
    await approve(await cast('socket.radio'));
    const batch = await plan(home, request);
    for (const item of batch.items) await approve(await render(item));
    await cast('pip.clocks', 2, 'happy');
    const happy = lines.filter((l) => l.speaker === 'pip' && l.mood === 'happy').map((l) => l.id);
    expect((await scan()).rows.filter((r) => r.render).map((r) => r.id)).toEqual(happy);
    const profile = profiles.find((p) => p.id === 'quick-courier');
    if (!profile) throw new Error('Missing profile');
    vi.spyOn(profile, 'delivery', 'get').mockReturnValue('Very serious.');
    expect((await scan()).rows.filter((r) => r.render)).toHaveLength(batch.items.length);
    expect((await scan('socket')).clips).toHaveLength(1);
  });
  it('rejects broken approvals, corrupted manifests, sample dialogue and variable shifts', async () => {
    await cast();
    const rendered = await plan(home, { ...request, line: 'pip.radio' });
    const key = await render(rendered.items[0]);
    await approve(key);
    await recordRenders(home, ['pip.radio'], [key]);
    await writeFile(takeFile(home, key, 'wav'), 'bad');
    expect((await scan()).rows[0]).toMatchObject({ state: 'Outdated', render: true });
    await expect(publishNow()).rejects.toThrow(/No approved/);
    for (const line of ['voss.sample', 'resident.shift']) {
      await approve(await cast(line));
      await expect(publishNow(line.split('.')[0])).rejects.toThrow(/No approved/);
    }
    await mkdir(game);
    await saveJson(join(game, 'manifest.json'), {
      version: 1,
      clips: [{ file: '../outside.wav' }],
    });
    await expect(publishNow()).rejects.toThrow();
  });
});
