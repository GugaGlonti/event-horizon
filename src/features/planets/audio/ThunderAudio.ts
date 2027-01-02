import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { THUNDER_RANGE } from '@/engine/planetary/lightning';
import type { ThunderCue } from '../lightningPlayback';

const recording = new URL('./thunder.wav', import.meta.url).href;

/** Shared gesture-unlocked mix. No late playback when loading or decoding misses a cue. */
export class ThunderAudio {
  private buffer: AudioBuffer | null = null;
  private request: AbortController | null = null;
  private readonly voices = new Set<() => void>();

  prepare(context: AudioContext) {
    if (this.request || this.buffer) return;
    const request = new AbortController();
    this.request = request;
    void fetch(recording, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw Error('Thunder unavailable');
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes))
      .then((buffer) => {
        if (!request.signal.aborted) this.buffer = buffer;
      })
      .catch(() => {});
  }

  play(mix: FlightAudioMix, cue: ThunderCue, exposure: number) {
    const { context, traffic } = mix;
    if (context?.state !== 'running' || !traffic || !this.buffer || exposure <= 0) return;
    const distance = cue.distance / THUNDER_RANGE;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = this.buffer;
    source.playbackRate.value = 0.9 + (cue.strike.seed & 15) * 0.012;
    filter.type = 'lowpass';
    filter.frequency.value = (550 + 6600 * (1 - distance) ** 2) * (0.4 + exposure * 0.6);
    gain.gain.value = exposure * (1 - distance ** 2) * (cue.strike.kind === 'ground' ? 1.15 : 0.85);
    source.connect(filter).connect(gain).connect(traffic);
    if (this.voices.size >= 2) this.voices.values().next().value?.();
    const release = () => {
      source.onended = null;
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      this.voices.delete(stop);
    };
    const stop = () => {
      source.stop();
      release();
    };
    source.onended = release;
    source.start();
    this.voices.add(stop);
  }

  stop() {
    for (const stop of this.voices) stop();
  }

  dispose() {
    this.stop();
    this.request?.abort();
    this.request = null;
    this.buffer = null;
  }
}
