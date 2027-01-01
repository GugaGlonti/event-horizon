export const computerVoices = ['SERENA', 'ATHENA', 'ATLAS', 'ECHO'] as const;
export type ComputerVoice = (typeof computerVoices)[number];
export const defaultComputerVoice = computerVoices[0];

/** Close, full-band speech in the cabin. Exterior cameras hear a narrower radio feed. */
export class ComputerVoicePath {
  readonly input: BiquadFilterNode;
  private readonly lowpass: BiquadFilterNode;
  private readonly level: GainNode;
  private cockpit?: boolean;

  constructor(context: AudioContext, output: GainNode) {
    this.input = context.createBiquadFilter();
    this.input.type = 'highpass';
    this.lowpass = context.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.level = context.createGain();
    this.input.connect(this.lowpass).connect(this.level).connect(output);
  }

  setPerspective(cockpit: boolean, time: number) {
    if (this.cockpit === cockpit) return;
    const tune = (param: AudioParam, value: number) => {
      if (this.cockpit === undefined) param.value = value;
      else param.setTargetAtTime(value, time, 0.045);
    };
    tune(this.input.frequency, cockpit ? 75 : 250);
    tune(this.lowpass.frequency, cockpit ? 12500 : 4250);
    tune(this.level.gain, cockpit ? 1 : 0.88);
    this.cockpit = cockpit;
  }

  disconnect() {
    this.input.disconnect();
    this.lowpass.disconnect();
    this.level.disconnect();
  }
}
