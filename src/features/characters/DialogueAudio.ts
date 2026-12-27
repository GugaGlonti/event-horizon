import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { type SpeechMood, voiceFor } from '@/engine/characters/dialogueContent';
import { type Clip, manifest, voiceSource } from '@/engine/characters/voiceManifest';
import type { Face } from '@/engine/fleet/career';
import { speechTiming } from './speechTiming';

export interface SpokenLine {
  id: string;
  text: string;
  mood: SpeechMood;
}
type Recording = { buffer: AudioBuffer; timing: ReturnType<typeof speechTiming> };
const root = `${import.meta.env.BASE_URL}assets/voices/`;
async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}

export class SpeechCue {
  readonly line: SpokenLine;
  readonly serial: number;
  readonly abort = new AbortController();
  state: 'loading' | 'playing' | 'captions' | 'ended' = 'loading';
  captionStart = performance.now();
  private source: AudioBufferSourceNode | null = null;
  private started = 0;
  timing: Recording['timing'] | null = null;

  constructor(line: SpokenLine, serial: number) {
    this.line = line;
    this.serial = serial;
  }
  get elapsed() {
    return this.source ? Math.max(0, this.source.context.currentTime - this.started) : 0;
  }
  start(recording: Recording, context: AudioContext, channel: GainNode) {
    this.timing = recording.timing;
    const source = context.createBufferSource();
    source.buffer = recording.buffer;
    source.connect(channel);
    source.onended = () => {
      source.disconnect();
      this.source = null;
      this.state = 'ended';
    };
    this.started = context.currentTime;
    try {
      source.start(this.started);
    } catch (error) {
      source.disconnect();
      throw error;
    }
    this.source = source;
    this.state = 'playing';
  }
  finish(fallback = false) {
    this.abort.abort();
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    this.state = fallback ? 'captions' : 'ended';
    this.captionStart = performance.now();
  }
}

/** One foreground conversation per session. Gameplay never waits on the media clock. */
export class DialogueAudio {
  private readonly mix: FlightAudioMix;
  private index: Map<string, Clip> | null = null;
  private readonly cache = new Map<string, Recording>();
  private serial = 0;
  current: SpeechCue | null = null;
  constructor(mix: FlightAudioMix) {
    this.mix = mix;
  }

  private async load(line: SpokenLine, speaker: Face, context: AudioContext, signal: AbortSignal) {
    if (!this.index) {
      const response = await fetch(`${root}manifest.json`, { signal, cache: 'no-cache' });
      if (!response.ok) throw new Error('No speech manifest');
      const { clips } = manifest.parse(await response.json());
      signal.throwIfAborted();
      const index = new Map(clips.map((c) => [c.line, c]));
      if (index.size !== clips.length) throw new Error('Duplicate voice line');
      this.index = index;
    }
    const clip = this.index.get(line.id);
    if (
      !clip ||
      clip.speaker !== speaker ||
      clip.text !== line.text ||
      clip.mood !== line.mood ||
      clip.file !== `${clip.checksum}.wav` ||
      clip.duration > 30 ||
      clip.caption.end !== clip.duration
    )
      throw new Error('Unavailable voice line');
    const input = voiceSource(line, speaker, voiceFor(speaker));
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

  play(speaker: Face, line: SpokenLine, volume: number, replies: readonly SpokenLine[] = []) {
    this.stop();
    const cue = new SpeechCue(line, ++this.serial);
    this.current = cue;
    const { context, speech } = this.mix;
    if (!context || !speech || !(volume > 0)) {
      cue.finish(true);
      return;
    }
    const { signal } = cue.abort;
    const timeout = setTimeout(() => cue.finish(true), 1000);
    signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
    void this.load(line, speaker, context, signal)
      .then((recording) => {
        clearTimeout(timeout);
        if (signal.aborted) return;
        if (context.state !== 'running') return cue.finish(true);
        speech.gain.value = Math.min(volume, 1);
        cue.start(recording, context, speech);
        for (const reply of replies.slice(0, 2)) {
          if (reply.id !== line.id) void this.load(reply, speaker, context, signal).catch(() => {});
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
    this.index = null;
    this.cache.clear();
  }
}
