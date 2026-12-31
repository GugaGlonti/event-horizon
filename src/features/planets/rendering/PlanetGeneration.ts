import { SURFACE_GENERATION_REVISION } from '@/engine/planetary/surfaceNoise';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import type { PlanetJob, PlanetWorkerRequest, PlanetWorkerResponse } from './planetGenerationJobs';
import { visualMetrics } from './visualBudget';
export interface PlanetWorker {
  onmessage: ((event: MessageEvent<PlanetWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: PlanetWorkerRequest): void;
  terminate(): void;
}
interface Listener {
  done: (response: PlanetWorkerResponse) => void;
  failed: () => void;
}
interface Pending {
  id: number;
  key: string;
  priority: number;
  queuedAt: number;
  job: PlanetJob;
  attempts: number;
  listeners: Set<Listener>;
}
interface Slot {
  worker: PlanetWorker;
  id: number | null;
}
/** Scene-owned two-worker queue. Jobs are short, prioritized and cancelled with their owner. */
export class PlanetGeneration {
  private slots: Slot[] = [];
  private pending = new Map<number, Pending>();
  private keyed = new Map<string, Pending>();
  private queue: Pending[] = [];
  private serial = 0;
  private stopped = false;
  private factory: () => PlanetWorker;
  failures = 0;
  constructor(
    factory: () => PlanetWorker = () =>
      new Worker(new URL('./terrainWorker.ts', import.meta.url), { type: 'module' }),
  ) {
    this.factory = factory;
  }
  start() {
    this.stopped = false;
    if (this.slots.length) return;
    this.failures = 0;
    for (let i = 0; i < 2; i++) {
      const slot: Slot = { worker: this.factory(), id: null };
      this.bind(slot);
      this.slots.push(slot);
    }
    this.pump();
  }
  private bind(slot: Slot) {
    slot.worker.onmessage = (event: MessageEvent<PlanetWorkerResponse>) => {
      const response = event.data;
      if (this.stopped || slot.id !== response.id) return;
      const profile = import.meta.env.DEV ? renderDiagnostics.profile : null;
      const start = profile ? performance.now() : 0;
      slot.id = null;
      const pending = this.pending.get(response.id);
      if (pending) {
        this.forget(pending);
        for (const listener of pending.listeners) {
          if (response.revision === SURFACE_GENERATION_REVISION) listener.done(response);
          else listener.failed();
        }
      }
      this.pump();
      profile?.time('worker', performance.now() - start);
    };
    slot.worker.onerror = () => {
      if (this.stopped) return;
      this.failures++;
      visualMetrics.workerFailures++;
      slot.worker.terminate();
      if (slot.id !== null) {
        const pending = this.pending.get(slot.id);
        if (pending?.listeners.size && pending.attempts++ === 0 && this.failures < 4)
          this.queue.unshift(pending);
        else if (pending) this.fail(pending);
      }
      slot.id = null;
      if (this.failures < 4) {
        slot.worker = this.factory();
        this.bind(slot);
      } else {
        this.slots = this.slots.filter((candidate) => candidate !== slot);
        if (!this.slots.length) {
          const abandoned = this.queue;
          this.queue = [];
          for (const pending of abandoned) this.fail(pending);
        }
      }
      this.pump();
    };
  }
  private forget(pending: Pending) {
    this.pending.delete(pending.id);
    this.keyed.delete(pending.key);
  }
  private fail(pending: Pending) {
    this.forget(pending);
    for (const listener of pending.listeners) listener.failed();
  }
  request(
    key: string,
    priority: number,
    job: PlanetJob,
    done: Listener['done'],
    failed: () => void = () => {},
  ) {
    const listener = { done, failed };
    const qualified = `${SURFACE_GENERATION_REVISION}/${key}`;
    let pending = this.keyed.get(qualified);
    if (!pending) {
      if (this.queue.length >= 96 || (this.failures >= 4 && !this.slots.length)) {
        failed();
        return () => {};
      }
      pending = {
        id: ++this.serial,
        key: qualified,
        priority,
        queuedAt: performance.now(),
        job,
        attempts: 0,
        listeners: new Set(),
      };
      this.pending.set(pending.id, pending);
      this.keyed.set(qualified, pending);
      this.queue.push(pending);
    }
    const request = pending;
    request.priority = Math.min(request.priority, priority);
    request.listeners.add(listener);
    this.pump();
    return () => {
      request.listeners.delete(listener);
      // A returning owner can adopt a strip already running on a worker.
      const queued = this.queue.indexOf(request);
      if (!request.listeners.size && queued !== -1) {
        this.queue.splice(queued, 1);
        this.forget(request);
      }
    };
  }
  private pump() {
    if (this.stopped) return;
    if (!this.queue.length || !this.slots.some((slot) => slot.id === null)) return;
    if (this.queue.length > 1) {
      // Preserve required terrain, local scenery and street handoffs. Behind
      // those, let an old atlas strip progress ahead of new optional detail.
      const now = performance.now();
      const rank = (p: Pending) =>
        now - p.queuedAt >= 500 ? Math.min(2.5, p.priority) : p.priority;
      this.queue.sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    }
    for (const slot of this.slots) {
      if (slot.id !== null) continue;
      const next = this.queue.shift();
      if (!next) return;
      slot.id = next.id;
      slot.worker.postMessage({
        id: next.id,
        revision: SURFACE_GENERATION_REVISION,
        job: next.job,
      });
    }
  }
  publishMetrics() {
    if (!import.meta.env.DEV) return;
    const now = performance.now();
    let oldest = now;
    for (const job of this.queue) oldest = Math.min(oldest, job.queuedAt);
    renderDiagnostics.oldestJobMs = Math.round(now - oldest);
    renderDiagnostics.workersQueued = this.queue.length;
    renderDiagnostics.workersRunning = this.slots.filter(({ id }) => id !== null).length;
  }
  dispose() {
    this.stopped = true;
    for (const slot of this.slots) slot.worker.terminate();
    this.slots = [];
    this.pending.clear();
    this.keyed.clear();
    this.queue = [];
  }
}
