import type { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import { ring } from '@/engine/audio/soundSynthesis';
import { type CollisionWarning, collisionSeverity } from '@/engine/simulation/collisionForecast';

const cues = {
  fuel: {
    pitch: 520,
    gain: 0.26,
    decay: 0.13,
    pulseLength: 0.21,
    offsets: [0, 0.26],
    duration: 0.48,
  },
  caution: {
    pitch: 720,
    gain: 0.22,
    decay: 0.13,
    pulseLength: 0.34,
    offsets: [0],
    duration: 0.34,
  },
  imminent: {
    pitch: 940,
    gain: 0.34,
    decay: 0.15,
    pulseLength: 0.12,
    offsets: [0, 0.16, 0.32],
    duration: 0.86,
  },
  critical: {
    pitch: 1175,
    gain: 0.39,
    decay: 0.1,
    pulseLength: 0.082,
    offsets: [0, 0.105, 0.21],
    duration: 0.56,
  },
} as const;
type Cue = keyof typeof cues;

/** Use the same chime timbre at each level. Repeating patterns run on the audio clock. */
function synthesizeCue(context: AudioContext, cue: Cue) {
  const { pitch, gain, decay, pulseLength, offsets, duration } = cues[cue];
  const sampleRate = Math.min(24_000, context.sampleRate);
  const buffer = context.createBuffer(1, Math.ceil(duration * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  const pulseSamples = Math.floor(pulseLength * sampleRate);
  for (const offset of offsets) {
    const start = Math.round(offset * sampleRate);
    for (let index = 0; index < pulseSamples; index++) {
      const time = index / sampleRate;
      const edge = Math.min(1, time / 0.006, (pulseSamples - 1 - index) / (sampleRate * 0.026));
      samples[start + index] =
        gain * edge * (ring(time, pitch, decay) + 0.27 * ring(time, pitch * 1.53, decay * 0.55));
    }
  }
  return buffer;
}

export class FlightAlertAudio {
  private readonly mix: FlightAudioMix;
  private readonly buffers = new Map<Cue, AudioBuffer>();
  private fuelWarning = false;
  private cue: Cue | null = null;
  private source: AudioBufferSourceNode | null = null;

  constructor(mix: FlightAudioMix) {
    this.mix = mix;
  }

  get activity() {
    if (!this.source) return 0;
    return this.cue === 'imminent' || this.cue === 'critical' ? 1 : 0.5;
  }

  update(warning: CollisionWarning | null, fuelWarning = false, audible = true) {
    // Consume the edge even when muted or preempted by a collision alert.
    const fuelOnset = fuelWarning && !this.fuelWarning;
    this.fuelWarning = fuelWarning;
    const { context, alerts } = this.mix;
    const cue = warning ? collisionSeverity(warning) : fuelWarning ? 'fuel' : null;
    if (!audible || context?.state !== 'running' || !alerts) {
      this.stopSource();
      // Muting spends the one-shot. A locked context can still sound it on unlock.
      this.cue = !audible && cue === 'caution' ? cue : null;
      return;
    }
    if (cue === this.cue) return;
    const enteringDanger = this.cue === null || this.cue === 'fuel';
    this.stopSource();
    this.cue = cue;
    if (!cue || (cue === 'fuel' && !fuelOnset)) return;
    if (cue === 'caution' && !enteringDanger) return;

    try {
      let buffer = this.buffers.get(cue);
      if (!buffer) {
        buffer = synthesizeCue(context, cue);
        this.buffers.set(cue, buffer);
      }
      const source = context.createBufferSource();
      this.source = source;
      source.buffer = buffer;
      source.loop = cue === 'imminent' || cue === 'critical';
      source.onended = () => {
        source.disconnect();
        this.source = null;
      };
      source.connect(alerts);
      source.start();
    } catch {
      this.stopSource();
    }
  }

  private stopSource() {
    const source = this.source;
    if (!source) return;
    this.source = null;
    source.onended = null;
    source.disconnect();
    try {
      source.stop();
    } catch {
      // The context may have become unavailable before the source started.
    }
  }

  stop() {
    // Resume an ongoing alarm, but never retrigger the approach chime after pause.
    if (this.cue !== 'caution') this.cue = null;
    this.stopSource();
  }

  dispose() {
    this.stop();
    this.cue = null;
    this.fuelWarning = false;
    this.buffers.clear();
  }
}
