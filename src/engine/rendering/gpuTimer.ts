export type GpuScope = 'frame' | 'main' | 'shadow' | 'cloud' | 'tunnel' | 'other';
export type GpuTimes = Partial<Record<GpuScope, number>>;

// A resolved query fits between its CPU submission and the read of its
// result. Even with many frames in flight, disjoint elapsed scopes cannot
// collectively occupy more than this interval. Passing is not calibration.
export function checkGpuWindow(
  frames: readonly { start: number; gpu: GpuTimes }[],
  collectedAt: number,
) {
  const first = frames[0];
  if (!first) return null;
  const wallMs = collectedAt - first.start;
  let queryMs = 0;
  for (const frame of frames) for (const elapsed of Object.values(frame.gpu)) queryMs += elapsed;
  if (!queryMs) return null;
  return { wallMs, queryMs, exceedsWallTime: queryMs > wallMs + 1 };
}

interface TimerExtension {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

interface Sample {
  query: WebGLQuery;
  target: GpuTimes;
  scope: GpuScope;
  issued: number;
  start: number;
}

// One elapsed query per context at a time. Never wait for the GPU or recycle a
// result into a newer frame. A disjoint interval invalidates the entire queue.
export class GpuTimer {
  private ext: TimerExtension | null;
  private active: Sample | undefined;
  private readonly pending: Sample[] = [];
  private tick = 0;
  private earliestEnd = 0;
  // Elapsed queries cannot overlap. Advance the earliest possible GPU end
  // in submission order, even when several results arrive on one poll.
  // This catches impossible bursts hidden by idle time in a minute's total.
  fault: { scope: GpuScope; excessMs: number; tick: number } | null = null;
  readonly stats = { issued: 0, resolved: 0, dropped: 0, skipped: 0, disjoint: 0 };
  private readonly gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  get supported() {
    return !!this.ext;
  }

  begin(scope: GpuScope, target: GpuTimes) {
    const { gl, ext } = this;
    if (!ext || this.fault) return false;
    if (this.active || this.pending.length >= 32 || gl.isContextLost()) {
      this.stats.skipped++;
      return false;
    }
    const query = gl.createQuery();
    if (!query) {
      this.stats.skipped++;
      return false;
    }
    this.active = { query, target, scope, issued: this.tick, start: performance.now() };
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    this.stats.issued++;
    return true;
  }

  end() {
    if (!this.ext || !this.active) return;
    if (!this.gl.isContextLost()) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.active);
    this.active = undefined;
  }

  poll() {
    const { gl, ext, pending } = this;
    if (!ext || (this.fault && !pending.length)) return;
    this.tick++;
    if (gl.isContextLost()) {
      this.dispose();
      return;
    }
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    if (disjoint) {
      this.stats.disjoint++;
      this.earliestEnd = 0;
    }
    while (pending.length) {
      const sample = pending[0];
      if (!sample) break;
      const { query, target, scope } = sample;
      const available = !disjoint && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE);
      if (!available && !disjoint && this.tick - sample.issued < 120) break;
      pending.shift();
      const elapsed = available ? gl.getQueryParameter(query, gl.QUERY_RESULT) : null;
      if (typeof elapsed === 'number' && Number.isFinite(elapsed) && elapsed > 0) {
        const ms = elapsed / 1e6;
        this.earliestEnd = Math.max(this.earliestEnd, sample.start) + ms;
        const excessMs = this.earliestEnd - performance.now();
        // Allow one millisecond for browser clock quantization. Quarantine
        // this context on first contradiction, but retire outstanding handles.
        if (excessMs > 1 && !this.fault) this.fault = { scope, excessMs, tick: this.tick };
        target[scope] = (target[scope] ?? 0) + ms;
        this.stats.resolved++;
      } else this.stats.dropped++;
      gl.deleteQuery(query);
    }
  }

  dispose() {
    this.end();
    this.stats.dropped += this.pending.length;
    for (const { query } of this.pending) this.gl.deleteQuery(query);
    this.pending.length = 0;
    this.ext = null;
  }
}

// Independent completion evidence, even if elapsed queries are unavailable.
// Poll at later frame starts, never wait. Scheduling and queueing are included,
// so this is a latency upper bound, not a measure of shader execution time.
export interface CompletionSample {
  observedMs?: number;
  polls?: number;
}

export class CompletionFences {
  private pending: { sync: WebGLSync; start: number; result: CompletionSample; tick: number }[] =
    [];
  private tick = 0;
  private readonly gl: WebGL2RenderingContext;
  readonly stats = { issued: 0, resolved: 0, dropped: 0, skipped: 0 };

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  insert(result: CompletionSample) {
    const gl = this.gl;
    const start = performance.now();
    const sync =
      this.pending.length >= 32 || gl.isContextLost()
        ? null
        : gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.stats.skipped++;
      return;
    }
    this.pending.push({ sync, start, result, tick: this.tick });
    this.stats.issued++;
  }

  poll() {
    this.tick++;
    const gl = this.gl;
    if (gl.isContextLost()) return this.dispose();
    while (this.pending.length) {
      const item = this.pending[0];
      if (!item) break;
      const { sync, start, result, tick } = item;
      const status = gl.clientWaitSync(sync, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED && this.tick - tick < 120) break;
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
        result.observedMs = performance.now() - start;
        result.polls = this.tick - tick;
        this.stats.resolved++;
      } else this.stats.dropped++;
      this.pending.shift();
      gl.deleteSync(sync);
    }
  }

  dispose() {
    this.stats.dropped += this.pending.length;
    for (const { sync } of this.pending) this.gl.deleteSync(sync);
    this.pending.length = 0;
  }
}
