import { type EngineSoundInput, EngineSoundModel } from '@/features/flight/audio/EngineSoundModel';
import {
  type EngineAssetLoader,
  type EngineStem,
  loadEngineAssets,
} from '@/features/flight/audio/engineAssets';

type Buffers = Record<EngineStem, AudioBuffer>;
interface Voice {
  source: AudioScheduledSourceNode;
  gain: GainNode;
  nodes: AudioNode[];
}
interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}
interface Machinery {
  idle: Loop;
  left: Loop;
  right: Loop;
  boost: Loop;
  jets: Loop;
}

/** Player engine adapter. Gesture unlock, cached local samples, bounded voices and explicit fade-out. */
export class EngineAudio {
  private readonly mix: FlightAudioMix;
  private readonly ownsMix: boolean;
  private readonly loader: EngineAssetLoader;
  private readonly model = new EngineSoundModel();
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private readonly graph: AudioNode[] = [];
  private readonly voices = new Map<AudioScheduledSourceNode, Voice>();
  private request: AbortController | null = null;
  private encoded: ReturnType<EngineAssetLoader> | null = null;
  private decoded: Promise<Buffers | null> | null = null;
  private buffers: Buffers | null = null;
  private machinery: Machinery | null = null;
  private reactor: Voice | null = null;
  private winding: Voice | null = null;
  private wind: Loop | null = null;
  private active = false;
  private generation = 0;

  constructor(loader: EngineAssetLoader = loadEngineAssets, mix?: FlightAudioMix) {
    this.loader = loader;
    this.mix = mix ?? new FlightAudioMix();
    this.ownsMix = !mix;
  }

  get trafficBuffer() {
    return this.buffers?.turbine ?? null;
  }

  prepare() {
    if (this.encoded) return;
    const request = new AbortController();
    this.request = request;
    this.encoded = Promise.resolve().then(() => this.loader(request.signal));
    void this.encoded.catch(() => {});
  }

  /** Called by a flight/jump gesture. Fetching and decoding never resumes a context. */
  unlock() {
    try {
      this.mix.unlock();
      if (!this.mix.context || !this.mix.engine) return;
      if (!this.context) {
        const context = this.mix.context;
        this.context = context;
        this.master = context.createGain();
        this.master.gain.value = 0;
        this.filter = context.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 4700;
        this.filter.Q.value = 0.5;
        this.master.connect(this.filter).connect(this.mix.engine);
        this.graph.push(this.master, this.filter);
      }
      this.prepare();
      this.decoded ??= this.decode(this.context);
    } catch {
      this.dispose();
    }
  }

  private async decode(context: AudioContext): Promise<Buffers | null> {
    try {
      const encoded = await this.encoded;
      if (!encoded) return null;
      const entries = await Promise.all(
        Object.entries(encoded).map(
          async ([name, bytes]) => [name, await context.decodeAudioData(bytes.slice(0))] as const,
        ),
      );
      return Object.fromEntries(entries) as Buffers;
    } catch {
      return null; // The quiet reactor/winding synthesis remains usable if samples are unavailable.
    }
  }

  private own(source: AudioScheduledSourceNode, gain: GainNode, nodes: AudioNode[] = []) {
    // Bound fading voices too, even if a suspended context delays its ended callbacks.
    if (this.voices.size >= 24) {
      const oldest = this.voices.values().next().value;
      if (oldest) {
        try {
          oldest.source.stop();
        } catch {
          /* A partial browser setup can leave a voice unstarted. */
        }
        this.disconnect(oldest);
      }
    }
    const voice = { source, gain, nodes };
    this.voices.set(source, voice);
    source.onended = () => this.disconnect(voice);
    return voice;
  }

  private disconnect(voice: Voice) {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
    for (const node of voice.nodes) node.disconnect();
    this.voices.delete(voice.source);
  }

  private oscillator(frequency: number, type: OscillatorType) {
    const context = this.context;
    if (!context || !this.master) return null;
    const source = context.createOscillator();
    source.type = type;
    source.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.master);
    const voice = this.own(source, gain);
    source.start();
    return voice;
  }

  private loop(buffer: AudioBuffer, pan = 0, offset = 0): Loop {
    if (!this.context || !this.master) throw new Error('Engine context unavailable.');
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.context.createGain();
    const panner = this.context.createStereoPanner();
    panner.pan.value = pan;
    gain.gain.value = 0;
    source.connect(gain).connect(panner).connect(this.master);
    this.own(source, gain, [panner]);
    source.start(0, offset);
    return { source, gain };
  }

  private start() {
    this.active = true;
    this.model.reset();
    const generation = ++this.generation;
    this.reactor = this.oscillator(57, 'sine');
    this.winding = this.oscillator(113, 'sine');
    void this.decoded
      ?.then((buffers) => {
        if (!buffers || !this.active || generation !== this.generation) return;
        this.buffers = buffers;
        this.machinery = {
          idle: this.loop(buffers.idle),
          left: this.loop(buffers.turbine, -0.55),
          right: this.loop(buffers.turbine, 0.55, 0.31),
          boost: this.loop(buffers.boost),
          jets: this.loop(buffers.jets),
        };
      })
      .catch(() => {
        if (generation === this.generation) this.stop();
      });
  }

  update(input: Readonly<EngineSoundInput>, delta: number, enabled: boolean) {
    if (!enabled) {
      if (this.active) this.stop();
      return;
    }
    if (!this.context || !this.master || !this.filter) return;
    try {
      if (!this.active) this.start();
      this.model.step(input, delta);
      const { power, boost, jets, cabin, strain, pulse, air } = this.model;
      const time = this.context.currentTime;
      this.master.gain.setTargetAtTime(0.55 * (1 - cabin * 0.15), time, 0.06);
      this.filter.frequency.setTargetAtTime(4700 - cabin * 3130, time, 0.12);
      if (air > 0.005 && this.buffers) this.wind ??= this.loop(this.buffers.airflow);
      this.wind?.gain.gain.setTargetAtTime(air * 0.38 * (1 - cabin * 0.58), time, 0.1);
      this.wind?.source.playbackRate.setTargetAtTime(0.72 + air * 0.58, time, 0.2);
      this.reactor?.gain.gain.setTargetAtTime(0.004 + power * 0.006, time, 0.12);
      this.winding?.gain.gain.setTargetAtTime(
        power * (this.machinery ? 0.0012 : 0.018) * (1 - cabin * 0.35),
        time,
        0.08,
      );
      if (this.winding)
        (this.winding.source as OscillatorNode).frequency.setTargetAtTime(
          113 + power * 91 + boost * 17,
          time,
          0.1,
        );
      const machinery = this.machinery;
      if (machinery) {
        machinery.idle.gain.gain.setTargetAtTime(0.095 + power * 0.018, time, 0.12);
        machinery.idle.source.playbackRate.setTargetAtTime(0.97 + power * 0.026, time, 0.15);
        machinery.left.gain.gain.setTargetAtTime(power * 0.24, time, 0.08);
        machinery.right.gain.gain.setTargetAtTime(power * 0.24, time, 0.08);
        machinery.left.source.playbackRate.setTargetAtTime(
          0.69 + power * 0.51 + boost * 0.08,
          time,
          0.08,
        );
        machinery.right.source.playbackRate.setTargetAtTime(
          0.711 + power * 0.502 + boost * 0.085,
          time,
          0.08,
        );
        machinery.boost.gain.gain.setTargetAtTime(
          boost * 0.49 * (1 - strain * (1 - pulse) * 2),
          time,
          0.025,
        );
        machinery.boost.source.playbackRate.setTargetAtTime(
          0.86 + power * 0.19 - strain * 0.08,
          time,
          0.08,
        );
        machinery.jets.gain.gain.setTargetAtTime(jets * 0.31 * pulse, time, 0.06);
        machinery.jets.source.playbackRate.setTargetAtTime(input.braking ? 1.03 : 0.89, time, 0.08);
      }
      if (this.model.engage) this.impact('engage', 0.32);
      if (this.model.release) this.impact('release', 0.24);
    } catch {
      this.stop(); // Browser audio failure must never interrupt the flight/render loop.
    }
  }

  private impact(stem: 'engage' | 'release', level: number) {
    if (!this.context || !this.master || !this.buffers || this.voices.size >= 12) return;
    const source = this.context.createBufferSource();
    source.buffer = this.buffers[stem];
    const gain = this.context.createGain();
    gain.gain.value = level;
    source.connect(gain).connect(this.master);
    this.own(source, gain);
    source.start();
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.generation += 1;
    this.model.reset();
    this.machinery = null;
    this.wind = null;
    this.buffers = null;
    this.reactor = this.winding = null;
    const time = this.context?.currentTime ?? 0;
    for (const voice of this.voices.values()) {
      voice.gain.gain.cancelScheduledValues(time);
      voice.gain.gain.setTargetAtTime(0, time, 0.018);
      try {
        voice.source.stop(time + 0.1);
      } catch {
        this.disconnect(voice);
      }
    }
  }

  dispose() {
    this.active = false;
    this.generation += 1;
    for (const voice of this.voices.values()) {
      try {
        voice.source.stop();
      } catch {
        /* Partially started Web Audio voice. */
      }
      this.disconnect(voice);
    }
    for (const node of this.graph) node.disconnect();
    this.graph.length = 0;
    this.request?.abort();
    this.request = null;
    this.encoded = this.decoded = null;
    this.machinery = null;
    this.buffers = null;
    this.master = this.filter = null;
    this.wind = null;
    this.reactor = this.winding = null;
    this.model.reset();
    if (this.ownsMix) this.mix.dispose();
    this.context = null;
  }
}

import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
