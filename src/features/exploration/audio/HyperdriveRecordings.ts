import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import {
  type EncodedHyperdrive,
  type HyperdriveAssetLoader,
  type HyperdriveStem,
  loadHyperdriveAssets,
} from '@/features/exploration/audio/hyperdriveAssets';

// Separate the last rising note from the pressure strike at the visual lunge.
const PRE_IMPACT_GAP = 0.05;

type Stems = Record<HyperdriveStem, AudioBuffer>;
interface Track {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** Feature-owned recordings. Fetching/decoding never controls the journey clock. */
export class HyperdriveRecordings {
  private readonly loader: HyperdriveAssetLoader;
  private request: AbortController | null = null;
  private encoded: Promise<EncodedHyperdrive | null> | null = null;
  private decoded: Promise<Stems | null> | null = null;
  private decodeContext: AudioContext | null = null;
  private buffers: Stems | null = null;
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private spool: Track | null = null;
  private transit: Track | null = null;
  private pan: StereoPannerNode | null = null;
  private charging = false;
  private paused = false;
  private readonly sources: AudioBufferSourceNode[] = [];
  private readonly gains: GainNode[] = [];
  private generation = 0;

  constructor(loader: HyperdriveAssetLoader = loadHyperdriveAssets) {
    this.loader = loader;
  }

  get ready() {
    return this.spool !== null && this.transit !== null;
  }

  /** Fetch ahead of the gesture, without creating or resuming an AudioContext. */
  prepare() {
    if (this.encoded) return;
    const request = new AbortController();
    this.request = request;
    this.encoded = Promise.resolve()
      .then(() => this.loader(request.signal))
      .catch(() => null); // Optional sound: the synthesized fallback stays available offline/on failure.
  }

  start(context: AudioContext, output: AudioNode) {
    this.stop();
    this.context = context;
    this.output = output;
    const generation = this.generation;
    this.prepare();
    if (!this.decoded || this.decodeContext !== context) {
      this.decodeContext = context;
      this.decoded = this.decode(context);
    }
    void this.decoded
      .then((buffers) => {
        if (!buffers || generation !== this.generation || this.context !== context) return;
        this.buffers = buffers;
        this.pan = context.createStereoPanner();
        this.pan.connect(output);
        this.spool = this.track(context, buffers.spool, output);
        this.transit = this.track(context, buffers.transit, this.pan);
        this.transit.source.loop = true;
        this.transit.source.start();
      })
      .catch(() => {
        if (generation === this.generation) this.stop();
      });
  }

  private async decode(context: AudioContext): Promise<Stems | null> {
    try {
      const encoded = await this.encoded;
      if (!encoded) return null;
      // decodeAudioData detaches its input in some browsers. Keep encoded bytes reusable.
      const [spool, transit, entry, exit] = await Promise.all(
        [encoded.spool, encoded.transit, encoded.entry, encoded.exit].map((bytes) =>
          context.decodeAudioData(bytes.slice(0)),
        ),
      );
      return spool && transit && entry && exit ? { spool, transit, entry, exit } : null;
    } catch {
      return null;
    }
  }

  private track(context: AudioContext, buffer: AudioBuffer, output: AudioNode): Track {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = 0;
    source.connect(gain).connect(output);
    this.sources.push(source);
    this.gains.push(gain);
    return { source, gain };
  }

  setSuspended(paused: boolean) {
    if (this.paused === paused || !this.context) return;
    this.paused = paused;
    // Keep the recorded rise and impact tails in place while the pilot holds a solo jump.
    for (const source of this.sources) {
      if (!source.loop)
        source.playbackRate.setValueAtTime(paused ? 0 : 1, this.context.currentTime);
    }
  }

  update(jump: HyperspaceController, cockpit = false, sway = 0, crest = 0) {
    if (!this.context || !this.spool || !this.transit || !this.buffers) return;
    const time = this.context.currentTime;
    // Redshift's charge already climbs in pitch. Join it in progress for short
    // turns or late decoding, and leave the last 50 ms clear for the launch hit.
    const departing = jump.phase === 'ALIGNMENT' || jump.phase === 'ACCELERATING';
    const remaining =
      (jump.phase === 'ALIGNMENT' ? jump.duration('ALIGNMENT') : 0) +
      HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart -
      jump.elapsed;
    if (departing && !this.charging && remaining > PRE_IMPACT_GAP) {
      const offset = this.buffers.spool.duration + PRE_IMPACT_GAP - remaining;
      if (offset >= 0) {
        this.spool.source.start(0, offset);
        this.charging = true;
      }
    }
    const spool =
      departing && this.charging
        ? (0.32 + 0.23 * jump.charge) * smoothRamp(0.04, 0.14, remaining)
        : 0;
    this.spool.gain.gain.setTargetAtTime(spool, time, 0.025);

    // The whiteout and any destination hold stay under the tunnel. Let the
    // braking strike take over once the destination has been revealed.
    const exiting = jump.phase === 'EXITING';
    const release = exiting ? jump.intensity : 1;
    const approach = exiting ? smoothRamp(0, HYPERSPACE_EXIT.brakingStart, jump.progress) : 0;
    const transit = (0.2 + 0.24 * approach + 0.1 * crest) * jump.ignition * release;
    this.transit.gain.gain.setTargetAtTime(transit, time, 0.06);
    this.transit.source.playbackRate.setTargetAtTime(
      0.89 + jump.intensity * 0.11 + 0.15 * approach - 0.055 * crest,
      time,
      0.09,
    );
    this.pan?.pan.setTargetAtTime(sway * (cockpit ? 0.1 : 0.42), time, 0.12);
  }

  /** A missed cue uses synthesis immediately; decoded assets never replay stale impacts. */
  impact(exiting: boolean) {
    if (!this.context || !this.output || !this.buffers) return false;
    const { source, gain } = this.track(
      this.context,
      exiting ? this.buffers.exit : this.buffers.entry,
      this.output,
    );
    gain.gain.value = exiting ? 0.6 : 0.68;
    source.start();
    return true;
  }

  stop() {
    this.generation += 1;
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // A failed browser setup may have allocated a voice without starting it.
      }
      source.disconnect();
    }
    for (const gain of this.gains) gain.disconnect();
    this.sources.length = 0;
    this.gains.length = 0;
    this.pan?.disconnect();
    this.pan = null;
    this.charging = this.paused = false;
    this.context = null;
    this.output = null;
    this.buffers = null;
    this.spool = null;
    this.transit = null;
  }

  dispose() {
    this.stop();
    this.request?.abort();
    this.request = null;
    this.encoded = null;
    this.decoded = null;
    this.decodeContext = null;
  }
}
