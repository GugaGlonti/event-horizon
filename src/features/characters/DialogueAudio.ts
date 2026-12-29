import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { type SpeechMood, voiceFor } from '@/engine/characters/dialogueContent';
import { type Clip, manifest, voiceSource } from '@/engine/characters/voiceManifest';
import type { Face } from '@/engine/fleet/career';
import { captionTiming, speechTiming, wordFrames } from './speechTiming';
import { VoicePath, type VoiceRoom, type VoiceSpace } from './voiceAcoustics';

export interface SpokenLine {
  id: string;
  text: string;
  mood: SpeechMood;
  audio?: string | undefined;
  laugh?: boolean | undefined;
}
type Recording = { buffer: AudioBuffer; timing: ReturnType<typeof speechTiming> };
const root = `${import.meta.env.BASE_URL}assets/voices/`;
async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}

export class SpeechCue {
  readonly captionSeconds: number;
  readonly path: VoicePath;
  readonly line: SpokenLine;
  readonly serial: number;
  readonly abort = new AbortController();
  state: 'loading' | 'playing' | 'captions' | 'ended' = 'loading';
  private captionStart = performance.now();
  private heldAt: number | null = null;
  private offset = 0;
  private resume: (() => void) | null = null;
  private source: AudioBufferSourceNode | null = null;
  private started = 0;
  timing: Recording['timing'] | null = null;
  characters: Uint16Array | null = null;

  constructor(line: SpokenLine, serial: number, space: VoiceSpace) {
    this.path = new VoicePath(space);
    this.line = line;
    this.captionSeconds = captionTiming(line.text).duration;
    this.serial = serial;
  }
  get interrupted() {
    return this.heldAt !== null;
  }
  get elapsed() {
    if (this.state === 'captions')
      return ((this.heldAt ?? performance.now()) - this.captionStart) / 1000;
    return this.source ? Math.max(0, this.source.context.currentTime - this.started) : this.offset;
  }
  interrupt(hold: boolean) {
    if (this.interrupted === hold || this.state === 'ended') return;
    if (hold) {
      this.heldAt = performance.now();
      if (this.source) {
        this.offset = this.elapsed;
        this.release();
      }
    } else {
      if (this.heldAt !== null) this.captionStart += performance.now() - this.heldAt;
      this.heldAt = null;
      this.resume?.();
    }
  }
  start(
    recording: Recording,
    context: AudioContext,
    connect: () => AudioNode,
    ends?: readonly number[],
  ) {
    this.timing = recording.timing;
    if (ends) this.characters = wordFrames(this.line.text, ends, recording.timing);
    // Sources are single-use. Keep the decoded take and rebuild its route at
    // the same sample offset, including when a warning beat the initial decode.
    this.resume = () => {
      try {
        const source = context.createBufferSource();
        source.buffer = recording.buffer;
        source.connect(connect());
        source.onended = () => {
          source.disconnect();
          this.source = null;
          this.resume = null;
          this.state = 'ended';
          this.path.ended();
        };
        const now = context.currentTime;
        this.started = now - this.offset;
        this.source = source;
        source.start(now, this.offset);
        this.state = 'playing';
      } catch {
        this.finish(true);
      }
    };
    if (!this.interrupted) this.resume();
  }
  reroute(
    context: AudioContext,
    output: GainNode,
    impulses: Map<VoiceRoom, AudioBuffer>,
    sealed: boolean,
  ) {
    if (!this.source) return;
    this.source.disconnect();
    this.path.disconnect();
    this.source.connect(this.path.connect(context, output, impulses, sealed));
  }
  private release() {
    this.path.disconnect();
    if (this.source) {
      this.source.onended = null;
      this.source.disconnect();
      try {
        this.source.stop();
      } catch {
        // A failed start leaves the source disconnected but not stoppable.
      }
      this.source = null;
    }
  }
  finish(fallback = false) {
    this.abort.abort();
    this.resume = null;
    this.release();
    this.state = fallback ? 'captions' : 'ended';
    this.captionStart = this.heldAt ?? performance.now();
  }
}

/** One foreground conversation per session. Gameplay never waits on the media clock. */
export class DialogueAudio {
  private readonly mix: FlightAudioMix;
  readonly impulses = new Map<VoiceRoom, AudioBuffer>();
  private readonly cache = new Map<string, Recording>();
  private serial = 0;
  private interrupted = false;
  private paused = false;
  setPaused(held: boolean) {
    this.paused = held;
    this.current?.interrupt(this.paused || this.interrupted);
  }
  private sealed = false;
  get helmet() {
    return this.sealed;
  }
  setHelmet(sealed: boolean) {
    if (sealed === this.sealed) return;
    this.sealed = sealed;
    const cue = this.current;
    const { context, speech } = this.mix;
    if (cue && context && speech) cue.reroute(context, speech, this.impulses, sealed);
  }
  interrupt(hold: boolean) {
    this.interrupted = hold;
    this.current?.interrupt(hold || this.paused);
  }
  current: SpeechCue | null = null;
  constructor(mix: FlightAudioMix) {
    this.mix = mix;
  }

  // Refresh once per foreground request. A newly published manifest applies even
  // on replay, while preloads share this exact snapshot and immutable WAV cache.
  private async readIndex(signal: AbortSignal) {
    const response = await fetch(`${root}manifest.json`, { signal, cache: 'no-cache' });
    if (!response.ok) throw new Error('No speech manifest');
    const { clips } = manifest.parse(await response.json());
    signal.throwIfAborted();
    return new Map(clips.map((c) => [c.line, c]));
  }
  private async load(
    clip: Clip | undefined,
    line: SpokenLine,
    speaker: Face,
    context: AudioContext,
    signal: AbortSignal,
  ) {
    if (!clip || clip.speaker !== speaker || clip.text !== line.text || clip.mood !== line.mood)
      throw new Error('Unavailable voice line');
    const input = voiceSource(
      line.audio ? { ...line, id: line.audio } : line,
      speaker,
      voiceFor(speaker),
    );
    if ((await digest(new TextEncoder().encode(input).buffer)) !== clip.source)
      throw new Error('Outdated voice line');
    signal.throwIfAborted();
    const cached = this.cache.get(clip.checksum);
    if (cached) {
      this.cache.delete(clip.checksum);
      this.cache.set(clip.checksum, cached);
      return cached;
    }
    const response = await fetch(root + clip.file, { signal });
    if (!response.ok) throw new Error('No recording');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > 4_000_000 || (await digest(bytes)) !== clip.checksum)
      throw new Error('Damaged recording');
    signal.throwIfAborted();
    const buffer = await context.decodeAudioData(bytes);
    signal.throwIfAborted();
    if (Math.abs(buffer.duration - clip.duration) > 0.02 || buffer.numberOfChannels !== 1)
      throw new Error('Invalid recording');
    const timing = speechTiming(buffer.getChannelData(0), buffer.sampleRate);
    const recording = { buffer, timing };
    if (this.cache.size >= 6) this.cache.delete(this.cache.keys().next().value ?? '');
    this.cache.set(clip.checksum, recording);
    return recording;
  }

  async prepare(speaker: Face, line: SpokenLine, signal: AbortSignal) {
    const context = this.mix.context;
    if (!context) return;
    const index = await this.readIndex(signal);
    signal.throwIfAborted();
    return (await this.load(index.get(line.audio ?? line.id), line, speaker, context, signal))
      .buffer;
  }

  play(
    speaker: Face,
    line: SpokenLine,
    volume: number,
    space: VoiceSpace,
    replies: readonly SpokenLine[] = [],
  ) {
    this.stop();
    const cue = new SpeechCue(line, ++this.serial, space);
    this.current = cue;
    cue.interrupt(this.interrupted || this.paused);
    const { context, speech } = this.mix;
    if (!context || !speech || !(volume > 0)) {
      cue.finish(true);
      return;
    }
    const { signal } = cue.abort;
    const timeout = setTimeout(() => cue.finish(true), 1000);
    signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    void this.readIndex(signal)
      .then(async (index) => {
        const clip = index.get(line.audio ?? line.id);
        const recording = await this.load(clip, line, speaker, context, signal);
        clearTimeout(timeout);
        if (signal.aborted) return;
        if (context.state !== 'running') return cue.finish(true);
        speech.gain.value = Math.min(volume, 1);
        cue.start(
          recording,
          context,
          () => cue.path.connect(context, speech, this.impulses, this.helmet),
          clip?.caption.wordEnds,
        );
        for (const reply of replies.slice(0, 2)) {
          if (reply.id !== line.id)
            void this.load(
              index.get(reply.audio ?? reply.id),
              reply,
              speaker,
              context,
              signal,
            ).catch(() => {});
        }
      })
      .catch(() => {
        if (!signal.aborted) cue.finish(true);
      });
  }
  stop() {
    this.current?.finish();
    this.current = null;
  }
  dispose() {
    this.stop();
    this.cache.clear();
    this.impulses.clear();
  }
}
