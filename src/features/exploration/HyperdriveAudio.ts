import { type HyperspaceController, smoothRamp } from '@/engine/navigation/HyperspaceController';
import { HyperdriveRecordings } from '@/features/exploration/audio/HyperdriveRecordings';
import {
  renderHyperdriveBed,
  renderHyperdriveStrike,
} from '@/features/exploration/audio/hyperdriveSynthesis';
import {
  createJumpTurbulenceSample,
  jumpImpactAge,
  sampleJumpTurbulence,
} from '@/features/exploration/hyperspaceVisuals';

interface Bed {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Drive samples reinforced by a quiet converter and airframe bed, with immediate fallback cues. */
export class HyperdriveAudio {
  private readonly recordings = new HyperdriveRecordings();
  private readonly turbulence = createJumpTurbulenceSample();
  private context: AudioContext | null = null;
  private readonly sources: AudioBufferSourceNode[] = [];
  private readonly nodes: AudioNode[] = [];
  private master: GainNode | null = null;
  private canopy: BiquadFilterNode | null = null;
  private mutedInBackground = false;
  private converter: Bed | null = null;
  private field: Bed | null = null;
  private buffers: {
    converter: AudioBuffer;
    field: AudioBuffer;
    entry: AudioBuffer;
    exit: AudioBuffer;
  } | null = null;
  private ignited = false;
  private exited = false;

  set muted(muted: boolean) {
    this.mutedInBackground = muted;
    if (muted && this.master && this.context)
      this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.04);
  }

  prepare() {
    this.recordings.prepare();
    // Synthesize once before a jump gesture, without creating or unlocking a context.
    if (!this.buffers && typeof AudioBuffer !== 'undefined') {
      try {
        this.buffers = this.synthesize(32000);
      } catch {
        // Older browsers can use the context-backed path on engagement.
      }
    }
  }

  start() {
    if (typeof AudioContext === 'undefined') return;
    try {
      this.stop();
      this.context ??= new AudioContext();
      const context = this.context;
      void context.resume().catch(() => {});
      const master = context.createGain();
      master.gain.value = 0;
      this.master = master;
      const canopy = context.createBiquadFilter();
      this.canopy = canopy;
      canopy.type = 'lowpass';
      canopy.frequency.value = 14000;
      canopy.Q.value = 0.65;
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 29;
      highpass.Q.value = 0.6;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.knee.value = 12;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.19;
      this.nodes.push(master, canopy, highpass, limiter);
      master.connect(canopy).connect(highpass).connect(limiter).connect(context.destination);
      const rate = Math.min(32000, context.sampleRate);
      this.buffers ??= this.synthesize(rate, context);
      this.converter = this.voice(context, master, this.buffers.converter, 0, true);
      // Keep structural vibration below the moving detail in the stereo recording.
      const hull = context.createBiquadFilter();
      hull.type = 'lowpass';
      hull.frequency.value = 140;
      hull.Q.value = 0.5;
      hull.connect(master);
      this.nodes.push(hull);
      this.field = this.voice(context, hull, this.buffers.field, 0, true);
      this.recordings.start(context, master);
    } catch {
      this.stop();
    }
  }

  private synthesize(rate: number, context?: AudioContext) {
    const buffer = (samples: Float32Array) => {
      const result = context
        ? context.createBuffer(1, samples.length, rate)
        : new AudioBuffer({ numberOfChannels: 1, length: samples.length, sampleRate: rate });
      result.getChannelData(0).set(samples);
      return result;
    };
    return {
      converter: buffer(renderHyperdriveBed('converter', rate)),
      field: buffer(renderHyperdriveBed('field', rate)),
      entry: buffer(renderHyperdriveStrike(false, rate)),
      exit: buffer(renderHyperdriveStrike(true, rate)),
    };
  }

  private voice(
    context: AudioContext,
    master: AudioNode,
    buffer: AudioBuffer,
    level: number,
    loop: boolean,
  ): Bed {
    const source = context.createBufferSource();
    const gain = context.createGain();
    this.sources.push(source);
    this.nodes.push(gain);
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = level;
    source.connect(gain).connect(master);
    source.start();
    return { source, gain };
  }

  update(jump: HyperspaceController, suspended: boolean, cockpit = false) {
    if (!this.context || !this.master || !this.converter || !this.field || !this.buffers) return;
    const time = this.context.currentTime;
    const aligning = jump.phase === 'ALIGNMENT';
    const fade = aligning ? smoothRamp(0.38, 1, jump.progress) : 1;
    // Keep consuming crossing cues while muted so they never replay on focus.
    this.master.gain.setTargetAtTime(
      suspended || this.mutedInBackground ? 0 : 0.75 * fade,
      time,
      0.04,
    );
    this.recordings.setSuspended(suspended);
    if (suspended) return;
    this.canopy?.frequency.setTargetAtTime(cockpit ? 1350 : 14000, time, 0.1);
    sampleJumpTurbulence(jump, this.turbulence);
    const rumble = this.turbulence.impact;
    this.recordings.update(jump, cockpit, this.turbulence.sway, rumble);
    const reinforcement = this.recordings.ready ? (cockpit ? 0.23 : 0.085) : 1;
    const exiting = jump.phase === 'EXITING';
    const charge = jump.charge;
    const ignition = jump.ignition;
    const release = exiting ? jump.intensity : 1;
    const age = jumpImpactAge(jump);
    const dip =
      jump.phase === 'ACCELERATING'
        ? 1 - smoothRamp(-0.15, -0.05, age) + smoothRamp(0, 0.3, age)
        : 1;
    this.converter.source.playbackRate.setTargetAtTime(0.54 + charge ** 2 * 0.91, time, 0.07);
    this.converter.gain.gain.setTargetAtTime(
      (0.11 + charge * 0.23) * (1 - ignition) * reinforcement * dip,
      time,
      0.05,
    );
    this.field.source.playbackRate.setTargetAtTime(
      0.67 + jump.intensity * 0.17 + release * 0.14 - rumble * 0.18,
      time,
      0.1,
    );
    this.field.gain.gain.setTargetAtTime(
      ((0.032 * charge + 0.48 * ignition) * release * dip + rumble * 0.27) * reinforcement,
      time,
      rumble > 0 ? 0.025 : 0.06,
    );
    const crossing = age >= 0;
    if ((!exiting && crossing && !this.ignited) || (exiting && crossing && !this.exited)) {
      if (!this.recordings.impact(exiting)) {
        this.voice(
          this.context,
          this.master,
          exiting ? this.buffers.exit : this.buffers.entry,
          0.9,
          false,
        );
      }
      if (exiting) this.exited = true;
      else this.ignited = true;
    }
  }

  stop() {
    this.recordings.stop();
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        /* A partial AudioContext setup may not have started this source. */
      }
      source.disconnect();
    }
    for (const node of this.nodes) node.disconnect();
    this.sources.length = 0;
    this.nodes.length = 0;
    this.master = null;
    this.canopy = null;
    this.converter = this.field = null;
    this.ignited = false;
    this.exited = false;
  }

  dispose() {
    this.stop();
    this.recordings.dispose();
    if (this.context) void this.context.close().catch(() => {});
    this.context = null;
    this.buffers = null;
  }
}
