import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { Concourse } from '@/engine/characters/concourse';
import { localDialogue } from '@/engine/characters/crewDialogue';
import { voiceFor } from '@/engine/characters/dialogueContent';
import { voiceSource } from '@/engine/characters/voiceManifest';
import { Vector3 } from '@/engine/math/linear';
import { CommsAudio } from '@/features/characters/CommsAudio';
import { DialogueAudio } from '@/features/characters/DialogueAudio';
import { captionTiming, speechTiming, wordFrames } from '@/features/characters/speechTiming';
import { projectVoice, voiceRoom } from '@/features/characters/voiceAcoustics';
import { MissionRadio } from '@/features/story/MissionRadio';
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
  it('plays a verified alias, ducks the score and silences it on interruption', async () => {
    const { speech, mix, context } = fixture();
    const radio = new MissionRadio(speech, mix);
    radio.enqueue(1, {
      ...line,
      id: 'pip.mission',
      speaker: 'pip',
      priority: 'story',
      audio: line.id,
    });
    radio.update(0.1, false, 0.65);
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(speech.current?.line.id).toBe('pip.mission');
    expect(mix.speech?.gain.value).toBe(0.65);
    const comms = new CommsAudio(mix, speech);
    mix.update(comms.activity, 0.1);
    expect(mix.music?.gain.setTargetAtTime).toHaveBeenCalledWith(expect.closeTo(0.36, 2), 0, 0.025);
    expect(context.sources).toHaveLength(3);
    radio.update(0.1, true, 0.65);
    expect(radio.snapshot()).toBeNull();
    for (const node of context.sources) expect(node.disconnect).toHaveBeenCalled();
    radio.stop(true);
    expect(speech.current).toBeNull();
    mix.dispose();
  });
  it('runs a single source on the shared voice channel and reuses a verified decode on replay', async () => {
    const { mix, context, request, speech } = fixture();
    speech.play('pip', line, 0.65, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    const first = context.sources[0];
    const [high, presence, low] = context.filters.slice(1);
    expect(first?.connect).toHaveBeenCalledWith(high);
    expect(high?.type).toBe('highpass');
    expect(high?.connect).toHaveBeenCalledWith(presence);
    expect(presence?.connect).toHaveBeenCalledWith(context.shapers[0]);
    expect(context.shapers[0]?.curve?.[1024]).toBe(0);
    expect(context.shapers[0]?.curve?.at(-1)).toBeLessThan(0.3);
    expect(context.shapers[0]?.connect).toHaveBeenCalledWith(low);
    expect(low?.type).toBe('lowpass');
    expect(low?.connect).toHaveBeenCalledWith(mix.speech);
    expect(context.panners).toHaveLength(0);
    expect(context.convolvers).toHaveLength(0);
    expect(mix.speech?.gain.value).toBe(0.65);
    context.currentTime = 1.5;
    expect(speech.current?.elapsed).toBe(1.5);
    speech.play('pip', line, 0.2, 'radio');
    expect(first?.stop).toHaveBeenCalledOnce();
    expect(context.shapers[0]?.disconnect).toHaveBeenCalledOnce();
    expect(first?.disconnect).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(speech.current?.elapsed).toBe(0);
    expect(request.mock.calls.map(([url]) => url.split('/').at(-1))).toEqual([
      'manifest.json',
      clip.file,
      'manifest.json',
    ]);
    expect(context.decodeAudioData).toHaveBeenCalledOnce();
    context.sources[1]?.onended?.();
    expect(speech.current?.state).toBe('ended');
    expect(context.sources[1]?.disconnect).toHaveBeenCalledOnce();
    speech.dispose();
    expect(context.close).not.toHaveBeenCalled();
    mix.dispose();
    expect(context.close).toHaveBeenCalledOnce();
  });
  it('places a single speaker relative to the pilot and close-up, without moving the shared listener', async () => {
    const { speech, context, mix } = fixture();
    const actor = new Concourse('helios').contacts.find((actor) => actor.id === 'pip');
    if (actor?.verb !== 'talk') throw Error('Missing Pip');
    const origin = actor.body.center;
    const floor = origin.y - actor.body.half.y;
    const pilot = new Vector3(origin.x - 1, floor, origin.z + 1);
    const eye = new Vector3(0, 0, 1);
    const target = new Vector3();
    speech.play('pip', line, 1, 'hangar');
    speech.current?.path.place(actor, pilot, eye, target);
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    const pan = context.panners[0];
    const room = context.convolvers[0];
    expect(pan?.panningModel).toBe('HRTF');
    expect(pan?.rolloffFactor).toBeGreaterThan(0);
    expect(pan?.positionX.value).toBeCloseTo(1);
    expect(pan?.positionY.value).toBeCloseTo(actor.height - 0.61);
    expect(pan?.positionZ.value).toBeCloseTo(-1);
    expect(pan?.connect).toHaveBeenCalledWith(mix.speech);
    expect(room?.connect).toHaveBeenCalledWith(mix.speech);
    expect(room?.normalize).toBe(false);
    expect(room?.buffer?.duration).toBeGreaterThan(1);
    expect(context.shapers).toHaveLength(0);
    pilot.x += 2;
    speech.current?.path.place(actor, pilot, eye, target);
    expect(pan?.positionX.setTargetAtTime).toHaveBeenCalledWith(
      expect.closeTo(-1),
      0,
      expect.any(Number),
    );
    const rotated = projectVoice(new Vector3(), actor, pilot, eye.set(1, 0, 0), target);
    expect(rotated.x).toBeCloseTo(1);
    expect(rotated.z).toBeCloseTo(-1);
    context.sources[0]?.onended?.();
    expect(room?.disconnect).not.toHaveBeenCalled();
    speech.play('pip', line, 1, 'hangar');
    expect(room?.disconnect).toHaveBeenCalledOnce();
    expect(pan?.disconnect).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(context.convolvers[1]?.buffer).toBe(room?.buffer);
    speech.dispose();
    expect(context.convolvers[1]?.disconnect).toHaveBeenCalledOnce();
  });
  it('uses the actual station contact and shelter, with shorter tails inside surface buildings', async () => {
    const helios = new Concourse('helios');
    const crew = helios.contacts.filter((actor) => actor.verb === 'talk');
    expect(crew).toHaveLength(3);
    for (const actor of crew) {
      expect(voiceRoom(helios, actor)).toBe('lounge');
      expect(voiceRoom(null, actor)).toBe('outside');
    }
    const { context, speech } = fixture();
    for (const space of ['lounge', 'workshop', 'outside', 'radio'] as const) {
      speech.play('pip', line, 1, space);
      await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    }
    expect(context.convolvers).toHaveLength(2);
    expect(context.convolvers[0]?.buffer?.duration).toBeCloseTo(0.384);
    expect(context.convolvers[1]?.buffer?.duration).toBeCloseTo(0.589);
    expect(context.panners).toHaveLength(3);
    expect(context.decodeAudioData).toHaveBeenCalledOnce();
    expect(context.shapers).toHaveLength(1);
    speech.dispose();
  });
  it('keeps speech and captions available if the browser cannot create effects', async () => {
    const { context, speech, mix } = fixture();
    vi.spyOn(context, 'createWaveShaper').mockImplementation(() => {
      throw new Error('unavailable');
    });
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(context.sources[0]?.connect).toHaveBeenCalledWith(mix.speech);
    expect(context.filters[1]?.disconnect).toHaveBeenCalledOnce();
    speech.dispose();
  });
  it('picks up a replacement and a withdrawal on replay in the same session', async () => {
    const { speech, request, context } = fixture();
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    const bytes = 'Second take';
    const checksum = sha(bytes);
    const wordEnds = line.text.split(/\s+/).map((_, i) => (i + 1) * 0.15);
    const replacement = {
      ...clip,
      file: `${checksum}.wav`,
      checksum,
      caption: { ...clip.caption, wordEnds },
    };
    request
      .mockResolvedValueOnce(Response.json({ version: 1, clips: [replacement] }))
      .mockResolvedValueOnce(new Response(bytes));
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(context.sources[0]?.stop).toHaveBeenCalledOnce();
    expect(context.decodeAudioData).toHaveBeenCalledTimes(2);
    expect(request.mock.calls.at(-1)?.[0]).toContain(replacement.file);
    expect(speech.current?.characters?.at(-1)).toBe(Array.from(line.text).length);
    request.mockResolvedValueOnce(Response.json({ version: 1, clips: [] }));
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('captions'));
    expect(context.sources).toHaveLength(2);
  });
  it('adopts new word timing on a cached recording without a second decode', async () => {
    const { speech, request, context } = fixture();
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(speech.current?.characters).toBeNull();
    const wordEnds = line.text.split(/\s+/).map((_, i) => (i + 1) * 0.15);
    request.mockResolvedValueOnce(
      Response.json({ version: 1, clips: [{ ...clip, caption: { ...clip.caption, wordEnds } }] }),
    );
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    expect(speech.current?.characters?.[5]).toBe(3);
    expect(context.decodeAudioData).toHaveBeenCalledOnce();
  });
  it('requires an unlocked channel and does not request speech when muted', () => {
    const { mix, request, speech } = fixture();
    speech.play('pip', line, 0, 'radio');
    expect(speech.current?.state).toBe('captions');
    mix.dispose();
    speech.play('pip', line, 1, 'radio');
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
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('captions'));
    expect(context.sources).toHaveLength(0);
    expect(context.decodeAudioData).not.toHaveBeenCalled();
  });
  it('aborts a pending fetch on timeout and ignores late arrivals', async () => {
    vi.useFakeTimers();
    const { request, speech, context } = fixture();
    const pending = deferred<Response>();
    request.mockReturnValueOnce(pending.promise);
    speech.play('pip', line, 1, 'radio');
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
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledOnce());
    speech.dispose();
    pending.resolve(decoded);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(context.sources).toHaveLength(0);
    expect(speech.current).toBeNull();
  });
  it('tracks word boundaries and holds the exact printed phrase across a long pause', () => {
    const samples = new Float32Array(1500);
    samples.fill(0.1, 100, 300);
    samples.fill(0.1, 900, 1400);
    const timing = speechTiming(samples, 1000);
    const counts = wordFrames('Hi!  🐾 Pip.', [0.3, 1, 1.4], timing);
    expect(counts[0]).toBe(0);
    expect(counts[11]).toBe(3);
    expect(counts[30]).toBe(3);
    expect(timing.talking[30]).toBe(0);
    expect(counts[39]).toBe(6);
    expect(counts.at(-1)).toBe(11);
    expect([...counts].every((v, i) => v >= (counts[i - 1] ?? 0))).toBe(true);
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

describe('emergency interruptions', () => {
  it('interrupts a height with terrain and climb, then withdraws unsupported advice without replay', async () => {
    const { speech, mix, context } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.enabled = true;
    comms.volume = 0.9;
    comms.update(undefined, 0);
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(22));
    comms.proximity = 'height100';
    comms.update(undefined, 1);
    expect(comms.notice()).toMatchObject({ kind: 'altitude', text: '100 m' });
    comms.proximity = 'height50';
    comms.update(undefined, 1.4);
    expect(context.sources[0]?.stop).toHaveBeenCalledOnce();
    comms.chime = true;
    comms.proximity = 'terrain';
    comms.update(undefined, 1.8);
    expect(context.sources[1]?.stop).toHaveBeenCalledOnce();
    expect(comms.notice()?.text).toBe('Terrain ahead.');
    expect(context.sources[2]?.start).toHaveBeenCalledWith(0.18);
    comms.cockpit = true;
    comms.update(undefined, 1.9);
    expect(context.sources).toHaveLength(3);
    comms.proximity = 'pullUp';
    comms.update(undefined, 2);
    expect(context.sources[2]?.stop).toHaveBeenCalledOnce();
    expect(comms.notice()?.text).toBe('Pull up!');
    expect(comms.speakingAlert).toBe(true);
    comms.update(undefined, 6);
    expect(comms.speakingAlert).toBe(false);
    expect(comms.notice()?.text).toBe('Pull up!');
    comms.proximity = 'terrain';
    comms.update(undefined, 7);
    expect(comms.notice()?.text).toBe('Terrain ahead.');
    // A flicker back across the climb threshold must not replay even after cooldown.
    comms.proximity = 'pullUp';
    comms.update(undefined, 8);
    expect(comms.notice()?.text).toBe('Pull up!');
    comms.proximity = null;
    comms.chime = false;
    comms.update(undefined, 8.1);
    expect(comms.notice()).toBeNull();
    expect(context.sources).toHaveLength(4);
    comms.proximity = 'pullUp';
    comms.update(undefined, 14);
    expect(context.sources).toHaveLength(5);
    comms.dispose();
  });

  it('restores a sustained caption after pause without replaying speech or missed heights', async () => {
    const { speech, mix, context } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.enabled = true;
    comms.volume = 1;
    comms.update(undefined, 0);
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(22));
    comms.proximity = 'bankAngle';
    comms.alertSound = false;
    comms.update(undefined, 1);
    expect(comms.notice()?.text).toBe('Bank angle.');
    comms.alertSound = true;
    comms.update(undefined, 2);
    expect(context.sources).toHaveLength(0);
    comms.proximity = 'sinkRate';
    comms.update(undefined, 3);
    expect(comms.notice()?.text).toBe('Sink rate.');
    comms.enabled = false;
    comms.proximity = null;
    comms.update(undefined, 3.2);
    expect(context.sources[0]?.stop).toHaveBeenCalledOnce();
    expect(comms.notice()).toBeNull();
    comms.enabled = true;
    comms.proximity = 'sinkRate';
    comms.update(undefined, 13);
    expect(comms.notice()?.text).toBe('Sink rate.');
    comms.proximity = 'height20';
    comms.volume = 0;
    comms.update(undefined, 14);
    expect(comms.notice()?.text).toBe('20 m');
    comms.volume = 1;
    comms.update(undefined, 19);
    expect(comms.notice()).toBeNull();
    expect(context.sources).toHaveLength(1);
    comms.dispose();
  });

  it('previews only the latest computer, keeps other voices cached and retunes live speech', async () => {
    const { speech, mix, request, context } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.volume = 0.8;
    comms.update(undefined, 0);
    expect(request.mock.calls.filter(([url]) => url.includes('/serena/'))).toHaveLength(19);
    const first = comms.preview('ATLAS', false, 0.7);
    const last = comms.preview('ECHO', true, 0.7);
    await Promise.all([first, last]);
    expect(context.sources).toHaveLength(1);
    expect(request.mock.calls.filter(([url]) => url.endsWith('/seal.wav'))).toHaveLength(1);
    expect(request.mock.calls.filter(([url]) => url.includes('/echo/'))).toHaveLength(19);
    expect(comms.notice()).toBeNull();
    comms.stopPreview();
    expect(context.sources[0]?.stop).toHaveBeenCalledOnce();
    comms.enabled = true;
    comms.shieldsDown = true;
    comms.update(undefined, 1);
    const source = context.sources[1];
    const high = source?.connect.mock.lastCall?.[0];
    const low = high?.connect.mock.lastCall?.[0];
    expect(high?.frequency.value).toBe(75);
    expect(low?.frequency.value).toBe(12500);
    comms.cockpit = false;
    comms.update(undefined, 1.2);
    expect(high?.frequency.setTargetAtTime).toHaveBeenCalledWith(250, 0, 0.045);
    expect(low?.frequency.setTargetAtTime).toHaveBeenCalledWith(4250, 0, 0.045);
    expect(context.sources).toHaveLength(2);
    comms.dispose();
    expect(source?.stop).toHaveBeenCalledOnce();
    expect(low?.disconnect).toHaveBeenCalledOnce();
  });

  it('cancels a pending menu preview without replaying muted warnings on resume', async () => {
    const { speech, mix, context } = fixture();
    const comms = new CommsAudio(mix, speech);
    const loading = comms.preview('ATLAS', false, 0.8);
    comms.inbound = true;
    comms.update(undefined, 0);
    comms.stopPreview();
    await loading;
    comms.enabled = true;
    comms.update(undefined, 1);
    expect(context.sources).toHaveLength(0);
    expect(comms.notice()).toBeNull();
    comms.dispose();
  });

  it('resumes the same take, caption clock and spatial path after a sustained warning', async () => {
    const { speech, context, mix, request } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.enabled = true;
    comms.volume = 0.8;
    comms.update(undefined, 0);
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(22));
    speech.play('pip', line, 0.8, 'hangar');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    const cue = speech.current;
    const voice = context.sources[0];
    context.currentTime = 1.15;
    comms.lowFuel = true;
    comms.update(undefined, 1.15);
    expect(comms.notice()?.text).toBe('Insufficient fuel.');
    expect(voice?.stop).toHaveBeenCalledOnce();
    expect(context.convolvers[0]?.disconnect).toHaveBeenCalledOnce();
    expect(cue?.interrupted).toBe(true);
    comms.chime = true;
    comms.proximity = 'collision';
    comms.update(undefined, 1.25);
    expect(comms.notice()?.text).toBe('Collision!');
    expect(context.sources[1]?.stop).toHaveBeenCalledOnce();
    context.currentTime = 6;
    comms.update(undefined, 6);
    expect(context.sources).toHaveLength(3);
    expect(cue?.elapsed).toBeCloseTo(1.15);
    comms.chime = false;
    comms.proximity = null;
    comms.update(undefined, 6.1);
    expect(cue?.interrupted).toBe(false);
    expect(speech.current).toBe(cue);
    expect(context.sources[3]?.start).toHaveBeenCalledWith(6, expect.closeTo(1.15));
    expect(context.sources[3]?.buffer).toBe(voice?.buffer);
    expect(context.panners).toHaveLength(2);
    context.currentTime = 6.5;
    expect(cue?.elapsed).toBeCloseTo(1.65);
    expect(request.mock.calls.filter(([url]) => url.endsWith('manifest.json'))).toHaveLength(1);
    comms.dispose();
    speech.dispose();
  });

  it('changes the helmet path mid-call without restarting the current line', async () => {
    const { speech, context } = fixture();
    speech.play('pip', line, 0.75, 'radio');
    await vi.waitFor(() => expect(speech.current?.state).toBe('playing'));
    const voice = context.sources[0];
    context.currentTime = 0.8;
    speech.setHelmet(true);
    expect(context.shapers[0]?.disconnect).toHaveBeenCalledOnce();
    const seal = context.filters.find((filter) => filter.frequency.value === 580);
    expect(seal?.gain.value).toBeGreaterThan(0);
    expect(speech.current?.elapsed).toBeCloseTo(0.8);
    speech.setHelmet(false);
    expect(seal?.disconnect).toHaveBeenCalledOnce();
    expect(context.sources).toHaveLength(1);
    expect(voice?.start).toHaveBeenCalledOnce();
    expect(voice?.stop).not.toHaveBeenCalled();
    speech.dispose();
  });

  it('consumes concurrent fuel and shield failures behind a critical hull alert', () => {
    const { speech, mix } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.enabled = true;
    comms.shieldsDown = comms.criticalHull = comms.lowFuel = true;
    comms.update(undefined, 0);
    expect(comms.notice()?.text).toBe('Hull critical.');
    comms.update(undefined, 4);
    expect(comms.notice()).toBeNull();
    comms.lowFuel = false;
    comms.update(undefined, 5);
    comms.alertSound = false;
    comms.lowFuel = true;
    comms.update(undefined, 6);
    comms.alertSound = true;
    comms.update(undefined, 7);
    expect(comms.notice()).toBeNull();
  });

  it('holds a new line through decoding and never revives a cancelled conversation', async () => {
    const { speech, context } = fixture();
    speech.interrupt(true);
    speech.play('pip', line, 1, 'radio');
    await vi.waitFor(() => expect(speech.current?.timing).toBeTruthy());
    expect(context.sources).toHaveLength(0);
    speech.interrupt(false);
    expect(context.sources).toHaveLength(1);
    speech.interrupt(true);
    speech.stop();
    speech.interrupt(false);
    expect(context.sources).toHaveLength(1);
    expect(context.shapers[0]?.disconnect).toHaveBeenCalledOnce();
  });

  it('holds fallback text too and consumes muted or superseded combat events', () => {
    vi.useFakeTimers();
    const { speech, mix, context } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.shieldsDown = true;
    comms.update(undefined, 0);
    comms.enabled = true;
    comms.update(undefined, 1);
    expect(comms.notice()).toBeNull();
    speech.play('pip', line, 0, 'radio');
    vi.advanceTimersByTime(600);
    comms.criticalHull = true;
    comms.update(undefined, 2);
    expect(comms.notice()?.text).toMatch(/Hull/);
    vi.advanceTimersByTime(3200);
    expect(speech.current?.elapsed).toBeCloseTo(0.6);
    comms.update(undefined, 5.2);
    vi.advanceTimersByTime(200);
    expect(speech.current?.elapsed).toBeCloseTo(0.8);
    expect(context.sources).toHaveLength(0);
    expect(comms.notice()).toBeNull();
  });

  it('never plays an overdue warning on late decode, and aborts the pack on disposal', async () => {
    const { speech, mix, context, request } = fixture();
    const comms = new CommsAudio(mix, speech);
    comms.enabled = true;
    comms.volume = 0.7;
    comms.shieldsDown = true;
    comms.update(undefined, 1);
    expect(comms.notice()?.text).toBe('Shields down.');
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(22));
    comms.update(undefined, 2);
    expect(context.sources).toHaveLength(0);
    const [, options] = request.mock.calls[0] as [string, RequestInit?];
    comms.dispose();
    expect(options?.signal?.aborted).toBe(true);
    expect(comms.notice()).toBeNull();
  });
});
