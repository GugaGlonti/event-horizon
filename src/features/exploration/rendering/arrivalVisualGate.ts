/** A renderer submission after preparation is required before revealing the new system. */
export class ArrivalVisualGate {
  private stage: 'idle' | 'warming' | 'submitted' | 'await-frame' | 'ready' = 'idle';
  private token = 0;
  private since = 0;
  private frame = 0;

  reset() {
    this.stage = 'idle';
    this.token++;
  }

  update(frame: number, now: number, warm: () => Promise<unknown>) {
    if (this.stage === 'idle') {
      this.stage = 'warming';
      this.since = now;
      const token = ++this.token;
      const settled = () => {
        if (this.token === token && this.stage === 'warming') this.stage = 'submitted';
      };
      // The first real render remains the fallback if parallel compilation is unavailable.
      try {
        void warm().then(settled, settled);
      } catch {
        settled();
      }
    }
    if (this.stage === 'warming' && now - this.since > 850) this.stage = 'submitted';
    if (this.stage === 'submitted') {
      this.frame = frame;
      this.stage = 'await-frame';
    } else if (this.stage === 'await-frame' && frame > this.frame) this.stage = 'ready';
    return this.stage === 'ready';
  }
}
