import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mlxPython } from '../scripts/voiceLab/mlx';
import { download, installed, modelById, modelPath, source } from '../scripts/voiceLab/models';
import { generate, history, lines, recipe, takeFile } from '../scripts/voiceLab/takes';

const request = { line: 'pip.clocks', model: 'kokoro', voice: 'am_puck' };

describe('Local NPC voice lab', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('resolves shared lines once, keeps captions and uses the selected profile for speech', () => {
    expect(lines.filter((l) => l.id === request.line)).toHaveLength(1);
    const line = lines.find((l) => l.id === request.line);
    const { settings } = recipe(request);
    expect(settings.text).toBe(line?.text);
    expect(settings.profile?.id ?? null).toBe(line?.profile);
    const variant = recipe({ ...request, text: 'I’m here.', profile: null, pace: 1.2 }).settings;
    expect(variant.text).toBe('I’m here.');
    expect(variant.speech).toBe("I'm here.");
    expect(variant.profile).toBeNull();
    expect(variant.pace).toBe(1.2);
    expect(recipe({ ...request, line: 'resident.shift' }).settings.text).not.toContain('{');
  });

  it('invalidates only changed recipes and rejects unsafe or unknown inputs before inference', () => {
    const initial = recipe(request);
    for (const edit of [
      { text: 'Another take.' },
      { voice: 'af_heart' },
      { pace: 1.35 },
      { model: 'piper', voice: 'ryan' },
    ])
      expect(recipe({ ...request, ...edit }).key).not.toBe(initial.key);
    expect(recipe(request)).toEqual(initial);
    for (const edit of [
      { model: '../../file' },
      { line: 'unknown' },
      { voice: 'ryan' },
      { pace: -1 },
      { profile: '?' },
      { text: ' ' },
      { text: 'a'.repeat(361) },
      { output: '/tmp/take.wav' },
    ])
      expect(() => recipe({ ...request, ...edit })).toThrow();
    expect(() => takeFile('/tmp', '../etc', 'wav')).toThrow();
  });

  it('compares the same NPC script across runtimes and keeps voice choices model-specific', () => {
    const current = recipe(request);
    const qwen = recipe({ ...request, model: 'qwen3', voice: 'aiden' });
    const turbo = recipe({ ...request, model: 'chatterbox', voice: 'default' });
    for (const trial of [qwen, turbo]) {
      expect(trial.settings).toMatchObject({
        text: current.settings.text,
        speech: current.settings.speech,
        profile: current.settings.profile,
        pace: current.settings.pace,
        runtime: expect.stringMatching(/^mlx-audio@/),
      });
      expect(source(trial.model)).toMatch(
        /^https:\/\/huggingface.co\/mlx-community\/.+\/resolve\/[a-f0-9]{40}$/,
      );
      expect(trial.model.snapshot?.files.some((file) => file.path === 'model.safetensors')).toBe(
        true,
      );
    }
    expect(new Set([current.key, qwen.key, turbo.key]).size).toBe(3);
    expect(recipe({ ...request, model: 'qwen3', voice: 'ryan' }).key).not.toBe(qwen.key);
    expect(() => recipe({ ...request, model: 'chatterbox', voice: 'aiden' })).toThrow(/voice/);
  });

  it('keeps acting notes out of captions and separates directed takes by seed and number', () => {
    const performance = { direction: '  Almost laughing.  ', seed: 1392, take: 1 };
    const custom = { ...request, model: 'qwen3-custom', voice: 'aiden', performance };
    const design = {
      ...request,
      model: 'qwen3-design',
      voice: 'design',
      performance: { ...performance, description: 'Warm baritone.' },
    };
    for (const trial of [custom, design]) {
      const { settings, key, model } = recipe(trial);
      expect(model.snapshot?.repo).toContain('1.7B');
      expect(settings.text).toBe(recipe(request).settings.text);
      expect(settings.speech).toBe(recipe(request).settings.speech);
      expect(settings.performance?.direction).toBe('Almost laughing.');
      expect(recipe(trial).key).toBe(key);
      for (const change of [{ direction: 'Afraid.' }, { seed: 0 }, { take: 5 }]) {
        expect(recipe({ ...trial, performance: { ...trial.performance, ...change } }).key).not.toBe(
          key,
        );
      }
    }
    expect(
      recipe({ ...design, performance: { ...performance, description: 'Raspy tenor.' } }).key,
    ).not.toBe(recipe(design).key);
  });

  it('rejects unsupported acting combinations and invalid batch settings before inference', () => {
    const performance = { direction: 'Whisper.', seed: 0, take: 1 };
    const custom = { ...request, model: 'qwen3-custom', voice: 'ryan' };
    const design = { ...request, model: 'qwen3-design', voice: 'design' };
    for (const invalid of [
      custom,
      design,
      { ...request, performance },
      { ...custom, model: 'qwen3', performance },
      { ...design, performance },
      { ...design, voice: 'ryan', performance: { ...performance, description: 'Low voice.' } },
      { ...custom, performance: { ...performance, description: 'Low voice.' } },
    ])
      expect(() => recipe(invalid)).toThrow();
    for (const edit of [
      { seed: -1 },
      { seed: 0.1 },
      { seed: 100_000_000 },
      { take: 0 },
      { take: 51 },
      { direction: ' ' },
      { direction: 'x'.repeat(321) },
      { temperature: 1 },
    ])
      expect(() => recipe({ ...custom, performance: { ...performance, ...edit } })).toThrow();
  });

  it('checks nested snapshot files before publishing and skips completed downloads', async () => {
    const home = await mkdtemp(join(tmpdir(), 'voice-snapshot-'));
    const python = mlxPython(home);
    const qwen = modelById('qwen3');
    const snapshot = qwen.snapshot;
    if (!snapshot) throw new Error('Missing Qwen snapshot');
    const files = ['config.json', 'speech_tokenizer/model.safetensors'].map((path) => ({
      path,
      bytes: 2,
      sha256: createHash('sha256').update('ok').digest('hex'),
    }));
    const model = { ...qwen, bytes: 4, snapshot: { ...snapshot, files } };
    const fake = vi.fn(async () => new Response('ok'));
    vi.stubGlobal('fetch', fake);
    try {
      await mkdir(dirname(python), { recursive: true });
      await writeFile(python, '');
      await writeFile(join(dirname(python), '..', '.ready'), '');
      fake.mockResolvedValueOnce(new Response('ok')).mockResolvedValueOnce(new Response('no'));
      await expect(download(home, model, () => {})).rejects.toThrow(/checksum/);
      expect(await readdir(join(home, 'models'))).toEqual([]);
      const progress: number[] = [];
      await download(home, model, (n) => progress.push(n));
      expect(progress.at(-1)).toBe(4);
      expect(installed(home, model)).toBe(true);
      await download(home, model, () => {});
      expect(fake).toHaveBeenCalledTimes(4);
      await rm(join(modelPath(home, model), 'speech_tokenizer/model.safetensors'));
      expect(installed(home, model)).toBe(false);
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  });

  it('rejects altered downloads, cleans temporary files and never auto-fetches on generation', async () => {
    const home = await mkdtemp(join(tmpdir(), 'voice-test-'));
    const fake = vi.fn(async () => new Response('bad'));
    vi.stubGlobal('fetch', fake);
    const model = { ...modelById('piper'), bytes: 3 };
    try {
      await expect(download(home, model, () => {})).rejects.toThrow(/checksum/);
      expect(installed(home, model)).toBe(false);
      expect(await readdir(join(home, 'models'))).toEqual([]);
      await expect(generate(home, request)).rejects.toThrow(/Download/);
      expect(fake).toHaveBeenCalledTimes(1);
      expect(await history(home)).toEqual([]);
      const { key } = recipe(request);
      await writeFile(takeFile(home, key, 'json'), 'incomplete');
      expect(await history(home)).toEqual([]);
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  });
});
