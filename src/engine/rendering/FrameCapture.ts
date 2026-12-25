/** Bounded foreground frame capture. Background/pause gaps invalidate, rather than improve, it. */
export class FrameCapture {
  private samples = new Float32Array(16384);
  private count = 0;
  private elapsed = 0;
  private invalid = false;
  private longFrames = 0;
  active = false;
  start() {
    this.count = this.elapsed = this.longFrames = 0;
    this.invalid = false;
    this.active = true;
  }
  push(ms: number, foreground = true) {
    if (!this.active) return;
    if (!Number.isFinite(ms) || ms <= 0) return;
    if (ms > 250 || !foreground) this.invalid = true;
    if (ms > 33.4) this.longFrames++;
    if (this.count < this.samples.length) this.samples[this.count++] = ms;
    else this.invalid = true;
    this.elapsed += ms;
    if (this.elapsed >= 60000) this.active = false;
  }
  get complete() {
    return !this.active && this.elapsed >= 60000;
  }
  report() {
    const sorted = this.samples.slice(0, this.count).sort();
    const percentile = (p: number) =>
      Number((sorted[Math.min(this.count - 1, Math.floor(this.count * p))] ?? 0).toFixed(2));
    const tailCount = Math.max(1, Math.ceil(this.count * 0.01));
    const tail = sorted.slice(Math.max(0, this.count - tailCount)).reduce((sum, ms) => sum + ms, 0);
    return {
      fps: this.elapsed ? Number(((1000 * this.count) / this.elapsed).toFixed(2)) : 0,
      lowOnePercent: tail ? Number(((1000 * tailCount) / tail).toFixed(2)) : 0,
      longFrames: this.longFrames,
      seconds: Number((this.elapsed / 1000).toFixed(1)),
      frames: this.count,
      p50: percentile(0.5),
      p95: percentile(0.95),
      p99: percentile(0.99),
      valid: !this.invalid,
      complete: this.complete,
    };
  }
}
