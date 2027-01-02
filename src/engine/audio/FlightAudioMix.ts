/** One context and headroom budget for normal-flight engines, weapons, traffic, alerts and dialogue. */
export class FlightAudioMix {
  context: AudioContext | null = null;
  engine: GainNode | null = null;
  weapons: GainNode | null = null;
  traffic: GainNode | null = null;
  alerts: GainNode | null = null;
  music: GainNode | null = null;
  speech: GainNode | null = null;
  private readonly nodes: AudioNode[] = [];
  private activity = 0;
  private ducked = false;

  /** Keep the collision rhythm running under the corresponding spoken instruction. */
  duckAlerts(speaking: boolean) {
    if (!this.context || !this.alerts || speaking === this.ducked) return;
    this.ducked = speaking;
    this.alerts.gain.setTargetAtTime(speaking ? 0.27 : 0.9, this.context.currentTime, 0.035);
  }
  private hearing: BiquadFilterNode | null = null;
  private filterInput: BiquadFilterNode | null = null;
  private filterOutput: DynamicsCompressorNode | null = null;
  private muffling = 0;
  setImpairment(amount: number) {
    const { context, filterInput, filterOutput } = this;
    if (!context || !filterInput || !filterOutput || this.muffling === amount) return;
    this.muffling = amount;
    if (!amount) {
      this.hearing?.disconnect();
      this.hearing = null;
      filterInput.disconnect();
      filterInput.connect(filterOutput);
      return;
    }
    if (!this.hearing) {
      this.hearing = context.createBiquadFilter();
      this.hearing.type = 'lowpass';
      this.hearing.Q.value = 0;
      filterInput.disconnect();
      filterInput.connect(this.hearing).connect(filterOutput);
    }
    this.hearing.frequency.setTargetAtTime(
      22000 * Math.exp(-4.2 * amount),
      context.currentTime,
      0.045,
    );
  }

  unlock() {
    if (typeof AudioContext === 'undefined') return;
    try {
      if (!this.context) {
        const context = new AudioContext();
        this.context = context;
        const master = context.createGain();
        master.gain.value = 0.82;
        const highpass = context.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 28;
        highpass.Q.value = 0.5;
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 12;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.18;
        master.connect(highpass).connect(compressor).connect(context.destination);
        this.filterInput = highpass;
        this.filterOutput = compressor;
        this.engine = context.createGain();
        this.weapons = context.createGain();
        this.traffic = context.createGain();
        this.alerts = context.createGain();
        this.speech = context.createGain();
        this.music = context.createGain();
        this.engine.gain.value = 0.8;
        this.weapons.gain.value = 0.75;
        this.traffic.gain.value = 0.65;
        this.alerts.gain.value = 0.9;
        const channels = [
          this.engine,
          this.weapons,
          this.traffic,
          this.alerts,
          this.speech,
          this.music,
        ];
        for (const channel of channels) channel.connect(master);
        this.nodes.push(...channels, master, highpass, compressor);
      }
      void this.context.resume().catch(() => {});
    } catch {
      this.dispose();
    }
  }

  /** Called once per presentation frame; fast attack and a slower release preserve cue clarity. */
  update(cueActivity: number, delta: number) {
    if (!this.context) return;
    const dt = Number.isFinite(delta) ? Math.max(0, Math.min(delta, 0.1)) : 0;
    const target = Number.isFinite(cueActivity) ? Math.max(0, Math.min(cueActivity, 1)) : 0;
    const response = target > this.activity ? 0.018 : 0.24;
    this.activity += (target - this.activity) * (1 - Math.exp(-dt / response));
    this.engine?.gain.setTargetAtTime(0.8 - this.activity * 0.38, this.context.currentTime, 0.025);
    this.music?.gain.setTargetAtTime(1 - this.activity * 0.8, this.context.currentTime, 0.025);
    this.traffic?.gain.setTargetAtTime(0.65 - this.activity * 0.4, this.context.currentTime, 0.025);
  }

  dispose() {
    for (const node of this.nodes) node.disconnect();
    this.nodes.length = 0;
    void this.context?.close().catch(() => {});
    this.filterInput = null;
    this.filterOutput = null;
    this.hearing?.disconnect();
    this.hearing = null;
    this.muffling = 0;
    this.ducked = false;
    this.context = null;
    this.engine = this.weapons = this.traffic = this.alerts = this.speech = this.music = null;
    this.activity = 0;
  }
}
