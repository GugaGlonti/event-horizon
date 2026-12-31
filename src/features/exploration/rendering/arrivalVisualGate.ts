/** Observe a completed destination draw, independently of tunnel and shadow passes. */
export class ArrivalVisualGate {
  private start: number | null = null;

  reset() {
    this.start = null;
  }

  update(mainFrames: number) {
    this.start ??= mainFrames;
    return mainFrames > this.start;
  }
}
