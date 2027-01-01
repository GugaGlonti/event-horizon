import { type EngineSoundInput, EngineSoundModel } from '@/features/flight/audio/EngineSoundModel';
import {
  type EngineAssetLoader,
  type EngineStem,
  loadEngineAssets,
} from '@/features/flight/audio/engineAssets';

type Buffers = Record<EngineStem, AudioBuffer>;
interface Voice {
  panner?: StereoPannerNode;
  source: AudioScheduledSourceNode;
  gain: GainNode;
}
interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
  tuned: boolean;
}
interface Machinery {
  ironclad: Loop;
  eclipse: Loop;
  caldera: Loop;
  simmer: Loop;
  jets: Loop;
}

function tune(loop: Loop, gain: number, rate: number, time: number) {
  // Start at the intended note before fading up, avoiding a pitch slide from 1x.
  if (!loop.tuned) {
    loop.source.playbackRate.value = rate;
    loop.tuned = true;
  }
  loop.gain.gain.setTargetAtTime(gain, time, 0.08);
  loop.source.playbackRate.setTargetAtTime(rate, time, 0.1);
}

// One reusable valve strike. The bright seat click dies before the lower hull resonance.
function valveStrike(context: AudioContext) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(rate * 0.14), rate);
  const channel = buffer.getChannelData(0);
  let seed = 127;
  for (let i = 0; i < channel.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const t = i / rate,
      a = t * Math.PI * 2;
    const tick =
      0.27 * Math.sin(1160 * a) + 0.13 * Math.sin(2750 * a) + 0.32 * (seed / 2147483648 - 1);
    const thud = 0.32 * Math.sin((94 - 32 * t) * a) + 0.19 * Math.sin(167 * a);
    channel[i] =
      tick * Math.exp(-t * 213) +
      0.22 * Math.sin(436 * a) * Math.exp(-t * 74) +
      thud * Math.exp(-t * 31);
  }
  return buffer;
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
  private valveBuffer: AudioBuffer | null = null;
  private valveTime = -1;
  private pressure = 0;
  private valvePitch = 1;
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

  private own(source: AudioScheduledSourceNode, gain: GainNode): Voice {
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
    const voice = { source, gain };
    this.voices.set(source, voice);
    source.onended = () => this.disconnect(voice);
    return voice;
  }

  private disconnect(voice: Voice) {
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
    voice.panner?.disconnect();
    this.voices.delete(voice.source);
  }

  /** One stereo hit per bank transition, with headroom reserved for the continuous loops. */
  updateValves(pressure: number, opening: number, closing: number, pan: number, pitch: number) {
    const { context, master } = this;
    if (!this.active || !context || !master || context.state !== 'running') return;
    this.pressure = pressure;
    this.valvePitch = pitch;
    if (
      !(opening || closing) ||
      context.currentTime - this.valveTime < 0.025 ||
      this.voices.size >= 18
    )
      return;
    try {
      this.valveBuffer ??= valveStrike(context);
      const source = context.createBufferSource();
      source.buffer = this.valveBuffer;
      source.playbackRate.value = pitch * (opening ? 1 : 1.32);
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      panner.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      gain.gain.value =
        Math.min(1, Math.sqrt(opening + 0.24 * closing) * 0.7) * (0.21 + 0.1 * this.model.cabin);
      source.connect(gain).connect(panner).connect(master);
      this.own(source, gain).panner = panner;
      source.start();
      this.valveTime = context.currentTime;
    } catch {
      this.stop();
    }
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

  private loop(buffer: AudioBuffer): Loop {
    if (!this.context || !this.master) throw new Error('Engine context unavailable.');
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.master);
    this.own(source, gain);
    source.start();
    return { source, gain, tuned: false };
  }

  private start() {
    this.pressure = 0;
    this.valveTime = -1;
    this.valvePitch = 1;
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
          ironclad: this.loop(buffers.ironclad),
          eclipse: this.loop(buffers.eclipse),
          caldera: this.loop(buffers.caldera),
          simmer: this.loop(buffers.simmer),
          jets: this.loop(buffers.jets),
        };
      })
      .catch(() => {
        if (generation === this.generation) this.stop();
      });
  }

  update(
    input: Readonly<EngineSoundInput>,
    delta: number,
    enabled: boolean,
    level = 1,
    maneuver = false,
  ) {
    if (!enabled) {
      if (this.active) this.stop();
      return;
    }
    if (!this.context || !this.master || !this.filter) return;
    try {
      if (!this.active) this.start();
      this.model.step(input, delta);
      const { power, rpm, jets, cabin, air } = this.model;
      const pitch = 0.91 * rpm + 0.09 * power;
      const time = this.context.currentTime;
      this.master.gain.setTargetAtTime(
        level * 0.55 * (1 - cabin * 0.15),
        time,
        maneuver ? 0.12 : 0.06,
      );
      this.filter.frequency.setTargetAtTime(4700 - cabin * 3130, time, 0.12);
      if (air > 0.005 && this.buffers) this.wind ??= this.loop(this.buffers.airflow);
      this.wind?.gain.gain.setTargetAtTime(air * 0.38 * (1 - cabin * 0.65), time, 0.1);
      this.wind?.source.playbackRate.setTargetAtTime(0.8 + air * 0.35, time, 0.2);
      this.reactor?.gain.gain.setTargetAtTime(0.004 + power * 0.006, time, 0.12);
      this.winding?.gain.gain.setTargetAtTime(
        this.machinery ? 0 : power * 0.018 * (1 - cabin * 0.35),
        time,
        0.08,
      );
      if (this.winding)
        (this.winding.source as OscillatorNode).frequency.setTargetAtTime(
          96 + pitch * 124,
          time,
          0.1,
        );
      const machinery = this.machinery;
      if (machinery) {
        // Perihelion keeps the same rotors turning across views. Let the magnetic
        // note carry speed through braking while the exhaust responds to drive load.
        const pulse = 0.084 + power * (0.25 - 0.17 * rpm);
        const resonance = (0.035 + 0.17 * rpm + 0.12 * power) * (1 + 0.8 * cabin);
        const exhaust = power * (0.15 + 0.42 * rpm) * (1 - 0.67 * cabin);
        tune(machinery.ironclad, pulse, 0.77 + pitch * 0.33, time);
        tune(machinery.eclipse, resonance, 0.45 + pitch * 0.57, time);
        tune(machinery.caldera, exhaust, 0.54 + pitch * 0.5, time);
        tune(machinery.simmer, 0.045 + 0.07 * power, 0.94 + pitch * 0.42, time);
        tune(
          machinery.jets,
          Math.max(jets * 0.34, this.pressure * 0.24) * (1 - cabin * 0.4),
          this.valvePitch * (0.7 + rpm * 0.55),
          time,
        );
      }
    } catch {
      this.stop(); // Browser audio failure must never interrupt the flight/render loop.
    }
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
    this.valveBuffer = null;
    this.context = null;
  }
}

import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
