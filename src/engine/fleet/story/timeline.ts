type Phase = 'playing' | 'prompt' | 'reaction' | 'miss' | 'gameplay';
export class Timeline<
  C extends { at: number },
  S extends {
    cues: readonly C[];
    prompt: { at: number; key: string; window: number };
    exit: { at: number };
  },
> {
  readonly scene: S;
  phase: Phase = 'playing';
  time = 0;
  remaining = 0;
  visible = false;
  private index = 0;
  private pressed = false;
  private skip = false;
  private readonly emit: (cue: C, seek: boolean) => void;
  constructor(scene: S, emit: (cue: C, seek: boolean) => void) {
    this.scene = scene;
    this.emit = emit;
    this.cross(0, false);
    if (scene.prompt.at === 0) this.arm();
  }
  private cross(end: number, seek: boolean) {
    this.time = end;
    let next = this.scene.cues[this.index];
    while (next && next.at <= end) {
      this.index++;
      this.emit(next, seek);
      next = this.scene.cues[this.index];
    }
  }
  input(code: string, repeat = false) {
    if (repeat) return;
    if (this.phase === 'prompt' && this.visible && code === this.scene.prompt.key)
      this.pressed = true;
    if (code === 'Enter' && (this.phase === 'playing' || this.phase === 'reaction'))
      this.skip = true;
    if (code === 'KeyR' && this.phase === 'miss') this.arm();
  }
  private arm() {
    this.phase = 'prompt';
    this.remaining = this.scene.prompt.window;
    this.visible = false;
    this.pressed = false;
  }
  // Only active fixed ticks count. The presentation acknowledges a painted prompt first.
  step() {
    if (this.phase === 'miss' || this.phase === 'gameplay') return;
    if (this.phase === 'prompt') {
      if (!this.visible) return;
      if (this.pressed) {
        this.phase = 'reaction';
        this.pressed = false;
      } else if (--this.remaining === 0) this.phase = 'miss';
      return;
    }
    const stop = this.phase === 'playing' ? this.scene.prompt.at : this.scene.exit.at;
    this.cross(this.skip ? stop : this.time + 1, this.skip);
    this.skip = false;
    if (this.time === stop) {
      if (this.phase === 'playing') this.arm();
      else this.phase = 'gameplay';
    }
  }
}
