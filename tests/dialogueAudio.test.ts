import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { localDialogue } from '@/engine/characters/crewDialogue';
import { voiceFor } from '@/engine/characters/dialogueContent';
import { voiceSource } from '@/engine/characters/voiceManifest';
import { DialogueAudio } from '@/features/characters/DialogueAudio';
import { captionTiming, speechTiming } from '@/features/characters/speechTiming';
import { ContextStub } from './helpers/audioStubs';

const pip = localDialogue('pip', 'orbital');
const line = pip.greeting;
const data = 'Audio bytes';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const checksum = sha(data);
const clip = {
  line: line.id,
  speaker: pip.speaker,
  text: line.text,
  mood: line.mood,
  language: 'en',
  file: `${checksum}.wav`,
  checksum,
  recipe: checksum,
  reference: checksum,
  model: 'sample',
  revision: checksum,
  duration: 3,
  caption: { start: 0, end: 3 },
  source: sha(voiceSource(line, pip.speaker, voiceFor(pip.speaker))),
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const decoded = {
  id: 1,
  duration: 3,
  numberOfChannels: 1,
  sampleRate: 8000,
  getChannelData: () => new Float32Array(24000).fill(0.05),
};

function fixture(entry: object = clip, body = data) {
  const request = vi.fn(async (url: string) =>
    url.endsWith('manifest.json')
      ? Response.json({ version: 1, clips: [entry] })
      : new Response(body),
  );
  vi.stubGlobal('fetch', request);
  const mix = new FlightAudioMix();
  mix.unlock();
  const context = ContextStub.instances[0];
  if (!context) throw new Error('No audio context');
  context.decodeAudioData.mockResolvedValue(decoded);
  const create = context.createBufferSource.bind(context);
  context.createBufferSource = () => Object.assign(create(), { context });
  return { mix, context, request, speech: new DialogueAudio(mix) };
}
beforeEach(() => {
  ContextStub.instances = [];
  vi.stubGlobal('AudioContext', ContextStub);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('NPC speech playback', () => {
  it('runs a single source on the shared voice channel and reuses a verified decode on replay', async () => {
    const { mix, context, request, speech } = fixture();
    speech.play('pip', line, 0.65);
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    const first = context.sources[0];
    expect(first?.connect).toHaveBeenCalledWith(mix.speech);
    expect(mix.speech?.gain.value).toBe(0.65);
    context.currentTime = 1.5;
    expect(speech.current?.elapsed).toBe(1.5);
    speech.play('pip', line, 0.2);
    expect(first?.stop).toHaveBeenCalledOnce();
    expect(first?.disconnect).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(speech.current?.elapsed).toBe(0);
    expect(request).toHaveBeenCalledTimes(2);
    expect(context.decodeAudioData).toHaveBeenCalledOnce();
    context.sources[1]?.onended?.();
    expect(speech.current?.state).toBe('ended');
    expect(context.sources[1]?.disconnect).toHaveBeenCalledOnce();
    speech.dispose();
    expect(context.close).not.toHaveBeenCalled();
    mix.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });
  it('requires an unlocked channel and does not request speech when muted', () => {
    const { mix, request, speech } = fixture();
    speech.play('pip', line, 0);
    expect(speech.current?.state).toBe('captions');
    mix.dispose();
    speech.play('pip', line, 1);
    expect(speech.current?.state).toBe('captions');
    expect(request).not.toHaveBeenCalled();
  });
  it.each([
    ['missing', { ...clip, line: 'pip.unknown' }, data],
    ['changed voice profile', { ...clip, source: sha('old profile') }, data],
    ['wrong speaker', { ...clip, speaker: 'socket' }, data],
    ['rewritten caption', { ...clip, text: 'Old caption' }, data],
    ['wrong mood', { ...clip, mood: 'angry' }, data],
    ['bad path', { ...clip, file: '../other.wav' }, data],
    ['damaged audio', clip, 'broken'],
  ] as const)('uses timed captions for %s', async (_, entry, body) => {
    const { speech, context } = fixture(entry, body);
    speech.play('pip', line, 1);
    await vi.waitFor(() => expect(speech.current?.state).toBe('captions'));
    expect(context.sources).toHaveLength(0);
    expect(context.decodeAudioData).not.toHaveBeenCalled();
  });
  it('aborts a pending fetch on timeout and ignores late arrivals', async () => {
    vi.useFakeTimers();
    const { request, speech, context } = fixture();
    const pending = deferred<Response>();
    request.mockReturnValueOnce(pending.promise);
    speech.play('pip', line, 1);
    const old = speech.current;
    await vi.advanceTimersByTimeAsync(1100);
    expect(old?.state).toBe('captions');
    expect(old?.abort.signal.aborted).toBe(true);
    pending.resolve(Response.json({ version: 1, clips: [clip] }));
    await vi.advanceTimersByTimeAsync(50);
    expect(context.sources).toHaveLength(0);
    expect(request).toHaveBeenCalledOnce();
  });
  it('never starts a late decode after leaving the realm', async () => {
    const { speech, context } = fixture();
    const pending = deferred<typeof decoded>();
    context.decodeAudioData.mockReturnValueOnce(pending.promise);
    speech.play('pip', line, 1);
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledOnce());
    speech.dispose();
    pending.resolve(decoded);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(context.sources).toHaveLength(0);
    expect(speech.current).toBeNull();
  });
  it('holds subtitles and rests the portrait during silence, keeping short gaps in one phrase', () => {
    const samples = new Float32Array(1000);
    samples.fill(0.1, 0, 250);
    samples.fill(0.1, 750);
    const { talking, progress } = speechTiming(samples, 1000);
    expect(talking[10]).toBe(1);
    expect(talking[20]).toBe(0);
    expect(talking[32]).toBe(1);
    expect(progress[12]).toBe(0.5);
    expect(progress[27]).toBe(0.5);
    expect(progress.at(-1)).toBe(1);
    const caption = captionTiming('Hi, Pip!');
    expect(caption.lengthAt(0)).toBe(1);
    expect(caption.lengthAt(1)).toBe(8);
    expect(() => speechTiming(new Float32Array(50), 1000)).toThrow(/Empty/);
  });
});
