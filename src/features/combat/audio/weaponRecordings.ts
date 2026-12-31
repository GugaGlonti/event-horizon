const urls = {
  shot: new URL('./assets/gun.wav', import.meta.url).href,
  'missile-launch': new URL('./assets/missile-launch.wav', import.meta.url).href,
  'missile-flight': new URL('./assets/missile-flight.wav', import.meta.url).href,
  'railgun-charge': new URL('./assets/railgun-charge.wav', import.meta.url).href,
  'railgun-shot': new URL('./assets/railgun-shot.wav', import.meta.url).href,
  'flak-shot': new URL('./assets/flak.wav', import.meta.url).href,
  shield: new URL('./assets/shield.wav', import.meta.url).href,
  collapse: new URL('./assets/collapse.wav', import.meta.url).href,
  'shield-online': new URL('./assets/shield-online.wav', import.meta.url).href,
  'shield-full': new URL('./assets/shield-full.wav', import.meta.url).href,
  armor: new URL('./assets/armor.wav', import.meta.url).href,
  explosion: new URL('./assets/explosion.wav', import.meta.url).href,
};

type Recording = keyof typeof urls;
const recordings = Object.keys(urls) as Recording[];

export type WeaponRecordingLoader = (name: Recording, signal: AbortSignal) => Promise<ArrayBuffer>;

const loadRecording: WeaponRecordingLoader = async (name, signal) => {
  const response = await fetch(urls[name], { signal });
  if (!response.ok) throw new Error(`Unable to load weapon recording ${name}: ${response.status}`);
  return response.arrayBuffer();
};

/** Fetch before the gesture and cache decoded recordings for the lifetime of the flight mix. */
export class WeaponRecordings {
  private readonly load: WeaponRecordingLoader;
  private request: AbortController | null = null;
  private context: AudioContext | null = null;
  private readonly encoded = new Map<Recording, Promise<ArrayBuffer | null>>();
  private readonly buffers = new Map<string, AudioBuffer>();

  constructor(load: WeaponRecordingLoader = loadRecording) {
    this.load = load;
  }

  prepare() {
    if (this.request) return;
    const request = new AbortController();
    this.request = request;
    for (const name of recordings) {
      const bytes = Promise.resolve()
        .then(() => this.load(name, request.signal))
        .catch(() => null);
      this.encoded.set(name, bytes);
    }
  }

  decode(context: AudioContext) {
    if (this.context === context) return;
    this.prepare();
    const signal = this.request?.signal;
    this.context = context;
    this.buffers.clear();
    for (const [name, encoded] of this.encoded) {
      void encoded
        .then(async (bytes) => {
          if (!bytes || signal?.aborted || context !== this.context) return;
          const buffer = await context.decodeAudioData(bytes.slice(0));
          if (!signal?.aborted && context === this.context) this.buffers.set(name, buffer);
        })
        .catch(() => {}); // Keep the synthesized shot available if decoding fails.
    }
  }

  get(name: string) {
    return this.buffers.get(name);
  }

  dispose() {
    this.request?.abort();
    this.request = this.context = null;
    this.encoded.clear();
    this.buffers.clear();
  }
}
