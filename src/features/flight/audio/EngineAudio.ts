import { FlightAudioMix } from '@/engine/audio/FlightAudioMix';
import type { ShipModelId } from '@/engine/fleet/definitions';
import { type EngineSoundInput, EngineSoundModel } from '@/features/flight/audio/EngineSoundModel';
import {
  type EngineAssetLoader,
  type EngineStem,
  loadEngineAssets,
} from '@/features/flight/audio/engineAssets';
import { ThrusterSound } from './thrusterSound';

type Buffers = Record<EngineStem, AudioBuffer>;
interface Voice {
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
  mist: Loop;
  body: Loop;
}

function tune(loop: Loop, gain: number, rate: number, time: number, response = 0.08) {
  // Start at the intended note before fading up, avoiding a pitch slide from 1x.
  if (!loop.tuned) {
    loop.source.playbackRate.value = rate;
    loop.tuned = true;
  }
  loop.gain.gain.setTargetAtTime(gain, time, response);
  loop.source.playbackRate.setTargetAtTime(rate, time, 0.1);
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
  private readonly thrusters = new ThrusterSound();
  private jetDelta: number | null = null;
  private jetFilters: {
    air: BiquadFilterNode;
    flow: BiquadFilterNode;
    body: BiquadFilterNode;
    vent: BiquadFilterNode;
  } | null = null;
  private lastVent = -Infinity;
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
        const filter = (type: BiquadFilterType, q: number, target: AudioNode) => {
          const node = context.createBiquadFilter();
          node.type = type;
          node.Q.value = q;
          node.connect(target);
          this.graph.push(node);
          return node;
        };
        const air = filter('lowpass', 0.65, this.master);
        this.jetFilters = {
          air,
          flow: filter('highpass', 0.65, air),
          body: filter('bandpass', 0.8, this.master),
          vent: filter('lowpass', 0.65, this.master),
        };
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
    this.voices.delete(voice.source);
  }

  /** The valve pass follows the engine update. Schedule the hiss in that same frame. */
  updateJetPressure(pressure: number, model: ShipModelId, pitch: number, commanded: boolean) {
    if (!this.active || !this.machinery || this.context?.state !== 'running') return;
    const delta = this.jetDelta;
    if (delta === null) return;
    this.jetDelta = null;
    try {
      this.thrusters.sample(pressure, model, pitch, commanded);
      this.updateThrusters(this.machinery, delta, this.context.currentTime);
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

  private loop(buffer: AudioBuffer, output: AudioNode | null = this.master): Loop {
    if (!this.context || !output) throw new Error('Engine context unavailable.');
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(output);
    this.own(source, gain);
    source.start();
    return { source, gain, tuned: false };
  }

  private start() {
    this.thrusters.reset();
    this.lastVent = -Infinity;
    this.active = true;
    this.model.reset();
    const generation = ++this.generation;
    this.reactor = this.oscillator(57, 'sine');
    this.winding = this.oscillator(113, 'sine');
    void this.decoded
      ?.then((buffers) => {
        if (!buffers || !this.active || generation !== this.generation || !this.jetFilters) return;
        this.buffers = buffers;
        this.machinery = {
          ironclad: this.loop(buffers.ironclad),
          eclipse: this.loop(buffers.eclipse),
          caldera: this.loop(buffers.caldera),
          simmer: this.loop(buffers.simmer),
          jets: this.loop(buffers.jets, this.jetFilters.flow),
          mist: this.loop(buffers.jetMist, this.jetFilters.flow),
          body: this.loop(buffers.jetHull, this.jetFilters.body),
        };
      })
      .catch(() => {
        if (generation === this.generation) this.stop();
      });
  }

  private updateThrusters(loops: Machinery, delta: number, time: number) {
    const { context, jetFilters: filters, thrusters: sound, buffers } = this;
    if (!context || !filters || !buffers) return;
    const { cabin, jets } = this.model;
    sound.step(delta, cabin, jets);
    filters.air.frequency.setTargetAtTime(sound.cutoff, time, 0.035);
    filters.flow.frequency.setTargetAtTime(sound.maker === 'aster' ? 760 : 380, time, 0.035);
    filters.body.frequency.setTargetAtTime(sound.nozzle.resonance, time, 0.035);
    filters.vent.frequency.setTargetAtTime(1100 - 710 * cabin, time, 0.035);
    tune(loops.jets, sound.flow, sound.rate, time, sound.onset ? 0.004 : 0.018);
    tune(loops.mist, sound.mist, sound.rate * 0.78, time, sound.onset ? 0.005 : 0.022);
    tune(loops.body, sound.body, sound.rate * 0.66, time, 0.04);

    // One soft pressure surge on a deliberate heavy-hull maneuver. Reserve room
    // for the continuous voices even when ended notifications are delayed.
    if (!sound.vent || time - this.lastVent < 0.4 || this.voices.size >= 20) return;
    this.lastVent = time;
    const armored = sound.maker === 'cinder';
    const source = context.createBufferSource();
    source.buffer = armored ? buffers.jetCinder : buffers.jetFoundry;
    source.playbackRate.value = sound.rate * (armored ? 1.76 : 1.13);
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(sound.vent, time, sound.nozzle.attack);
    gain.gain.setTargetAtTime(0, time + (armored ? 0.18 : 0.245), armored ? 0.058 : 0.1);
    source.connect(gain).connect(filters.vent);
    this.own(source, gain);
    source.start();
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
      const { power, rpm, cabin, air } = this.model;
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
        // A hull without a valve pass still needs braking and a fading tail.
        if (this.jetDelta !== null) {
          this.thrusters.release();
          this.updateThrusters(machinery, this.jetDelta, time);
        }
        this.jetDelta = delta;
      }
    } catch {
      this.stop(); // Browser audio failure must never interrupt the flight/render loop.
    }
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.jetDelta = null;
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
    this.jetDelta = null;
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
    this.jetFilters = null;
    this.wind = null;
    this.reactor = this.winding = null;
    this.model.reset();
    if (this.ownsMix) this.mix.dispose();
    this.context = null;
  }
}
