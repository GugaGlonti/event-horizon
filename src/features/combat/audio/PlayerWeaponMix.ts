/** Local attacks and armor conduct through the hull. The field resonates around the canopy. */
export class PlayerWeaponMix {
  readonly input: BiquadFilterNode;
  readonly canopy: BiquadFilterNode;
  readonly recovery: BiquadFilterNode;
  private readonly field: GainNode;
  private readonly relay: GainNode;
  private readonly hull: BiquadFilterNode;
  private readonly stereo: GainNode;
  private readonly mono: GainNode;
  private cockpit?: boolean;

  constructor(context: AudioContext, output: GainNode) {
    this.canopy = context.createBiquadFilter();
    this.canopy.type = 'peaking';
    this.canopy.frequency.value = 1450;
    this.canopy.Q.value = 1.4;
    this.canopy.connect(output);

    // Keep the field wide outside and bring the relay forward through the canopy inside.
    this.recovery = context.createBiquadFilter();
    this.recovery.type = 'highshelf';
    this.recovery.frequency.value = 2200;
    this.field = context.createGain();
    this.relay = context.createGain();
    this.relay.channelCount = 1;
    this.relay.channelCountMode = 'explicit';
    this.recovery.connect(this.field).connect(this.canopy);
    this.recovery.connect(this.relay).connect(this.canopy);
    this.input = context.createBiquadFilter();
    this.input.type = 'lowpass';
    this.input.Q.value = -3;
    this.hull = context.createBiquadFilter();
    this.hull.type = 'lowshelf';
    this.hull.frequency.value = 230;
    this.input.connect(this.hull);

    // Blend in a centered hull response without collapsing the stereo discharge.
    this.stereo = context.createGain();
    this.mono = context.createGain();
    this.mono.channelCount = 1;
    this.mono.channelCountMode = 'explicit';
    this.hull.connect(this.stereo).connect(output);
    this.hull.connect(this.mono).connect(output);
  }

  setPerspective(cockpit: boolean, time: number) {
    if (this.cockpit === cockpit) return;
    const tune = (param: AudioParam, value: number) => {
      if (this.cockpit === undefined) param.value = value;
      else param.setTargetAtTime(value, time, 0.055);
    };
    tune(this.canopy.gain, cockpit ? 4 : 0);
    tune(this.recovery.gain, cockpit ? 3 : -2);
    tune(this.field.gain, cockpit ? 0.45 : 1);
    tune(this.relay.gain, cockpit ? 0.65 : 0);
    tune(this.input.frequency, cockpit ? 3800 : 15500);
    tune(this.hull.gain, cockpit ? 3 : 0);
    tune(this.stereo.gain, cockpit ? 0.6 : 1);
    tune(this.mono.gain, cockpit ? 0.4 : 0);
    this.cockpit = cockpit;
  }

  dispose() {
    this.recovery.disconnect();
    this.field.disconnect();
    this.relay.disconnect();
    this.canopy.disconnect();
    this.input.disconnect();
    this.hull.disconnect();
    this.stereo.disconnect();
    this.mono.disconnect();
  }
}
