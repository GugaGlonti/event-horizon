/** A sliding one-second window, anchored at each completed frame. */
function worstSecond(intervals: Float64Array) {
  let left = 0,
    span = 0,
    elapsed = 0,
    count = Infinity,
    startMs = 0;
  for (let right = 0; right < intervals.length; right++) {
    const dt = intervals[right] ?? 0;
    elapsed += dt;
    span += dt;
    if (span < 1000) continue;
    while (span - (intervals[left] ?? 0) >= 1000) span -= intervals[left++] ?? 0;
    const frames = right - left + 1;
    if (frames < count) {
      count = frames;
      startMs = elapsed - 1000;
    }
  }
  return Number.isFinite(count) ? { startMs, frames: count } : null;
}

/** Bounded foreground frame capture. Background/pause gaps invalidate the entire run. */
export class FrameCapture {
  private samples = new Float64Array(16384);
  private count = 0;
  private elapsed = 0;
  private reasons = new Set<string>();
  active = false;
  start() {
    this.count = this.elapsed = 0;
    this.reasons.clear();
    this.active = true;
  }
  push(ms: number, foreground = true) {
    if (!this.active) return;
    if (!foreground) this.reasons.add('background');
    if (!Number.isFinite(ms) || ms <= 0) {
      this.reasons.add('invalid interval');
      return;
    }
    if (ms > 250) this.reasons.add('gap');
    if (this.count < this.samples.length) this.samples[this.count++] = ms;
    else this.reasons.add('overflow');
    this.elapsed += ms;
    if (this.elapsed >= 60000) this.active = false;
  }
  get complete() {
    return !this.active && this.elapsed >= 60000;
  }
  report() {
    const ordered = this.samples.subarray(0, this.count);
    const sorted = ordered.slice().sort();
    const percentile = (p: number) =>
      Number((sorted[Math.ceil(this.count * p) - 1] ?? 0).toFixed(2));
    const tailCount = Math.max(1, Math.ceil(this.count * 0.01));
    const tail = sorted.slice(Math.max(0, this.count - tailCount)).reduce((sum, ms) => sum + ms, 0);
    const over = (limit: number) => sorted.reduce((n, dt) => n + Number(dt > limit), 0);
    return {
      fps: this.elapsed ? Number(((1000 * this.count) / this.elapsed).toFixed(2)) : 0,
      lowOnePercent: tail ? Number(((1000 * tailCount) / tail).toFixed(2)) : 0,
      longFrames: over(33.4),
      over16_7: over(16.7),
      over20: over(20),
      worstMs: sorted.at(-1) ?? 0,
      worstSecond: worstSecond(ordered),
      elapsedMs: this.elapsed,
      seconds: Number((this.elapsed / 1000).toFixed(1)),
      frames: this.count,
      p50: percentile(0.5),
      p95: percentile(0.95),
      p99: percentile(0.99),
      valid: !this.reasons.size,
      reasons: [...this.reasons],
      complete: this.complete,
    };
  }
}
