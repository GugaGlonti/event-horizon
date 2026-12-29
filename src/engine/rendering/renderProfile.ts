import type { Object3D, Scene, WebGLRenderer } from 'three';
import {
  CompletionFences,
  type CompletionSample,
  checkGpuWindow,
  type GpuScope,
  GpuTimer,
  type GpuTimes,
} from './gpuTimer';
import type { ViewStats } from './viewCulling';

type Pass = Exclude<GpuScope, 'frame'>;
export type ProfileMode = 'cpu' | 'frame' | 'passes';
export type RenderWork =
  | 'advance'
  | 'simulation'
  | 'presentation'
  | 'visibility'
  | 'terrain'
  | 'worker'
  | 'animation'
  | 'react'
  | 'upload'
  | 'compile'
  | 'submit'
  | 'checkpoint';

export interface RenderContext {
  id: number;
  system: string;
  camera: string;
  pilot: string;
  pad: string;
  x: number;
  y: number;
  z: number;
}

interface Draws {
  calls: number;
  triangles: number;
}
type Ledger = Record<string, Draws>;

interface FrameResources {
  calls: number;
  triangles: number;
  visualBytes: number;
  missing: number;
  failures: number;
  blocks: number;
  lights: number;
  shadowSize: number;
  shadowUpdates: number;
  exposure: number;
}

interface RecordFrame extends RenderContext {
  start: number;
  end: number;
  gpu: GpuTimes;
  rawGpu?: GpuTimes;
  completion?: CompletionSample;
  cpu: Partial<Record<RenderWork, number>>;
  passes: Ledger;
  groups: Ledger;
  culling?: ViewStats;
  resources?: FrameResources;
  pending: number;
  visible: number;
  rejected: number;
  events: string[];
}

// Actual WebGLRenderer counters include indexed ranges and instance counts.
// Use differences for each submission so groups and passes can be reconciled.
function add(ledger: Ledger, label: string, calls: number, triangles: number) {
  ledger[label] ??= { calls: 0, triangles: 0 };
  const item = ledger[label];
  item.calls += calls;
  item.triangles += triangles;
}

function category(node: Object3D) {
  for (let parent: Object3D | null = node; parent; parent = parent.parent) {
    const label = parent.userData.profileGroup;
    if (typeof label === 'string') return label;
    if (parent.name === 'lab:port' || parent.name.startsWith('lab:station:')) return 'station';
    if (parent.name === 'lab:visit') return 'ships';
  }
  return 'other';
}

function passFor(scene: Object3D): Pass {
  switch (scene.userData.profilePass) {
    case 'shadow':
      return 'shadow';
    case 'cloud':
      return 'cloud';
    case 'tunnel':
      return 'tunnel';
    default:
      return 'other';
  }
}

const CAPACITY = 8192;

// Only installed for an explicit Test Realm profile. The ring retains numbers
// and strings, never Three objects, sessions, materials or query handles.
export class RenderProfile {
  private frames: RecordFrame[] = [];
  private written = 0;
  private lostAt = -Infinity;
  private current: RecordFrame | undefined;
  private timer: GpuTimer | undefined;
  private fences: CompletionFences | undefined;
  private restore: (() => void)[] = [];
  private whole = false;
  private main = false;
  private mode: ProfileMode;
  private pass: Pass = 'main';
  constructor(renderer: WebGLRenderer, world: Scene, mode: ProfileMode) {
    this.mode = mode;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const lost = () => {
      this.timer?.dispose();
      this.fences?.dispose();
      // A replacement context has a different clock and timer verdict.
      // Refuse a partial trace spanning the loss, even after restoration.
      this.lostAt = performance.now();
      this.current = undefined;
      this.main = this.whole = false;
      this.frames.length = this.written = 0;
    };
    const restored = () => {
      if (mode === 'cpu') return;
      this.timer = new GpuTimer(gl);
      this.fences = new CompletionFences(gl);
    };
    restored();
    gl.canvas.addEventListener('webglcontextlost', lost);
    gl.canvas.addEventListener('webglcontextrestored', restored);
    this.restore.push(() => {
      gl.canvas.removeEventListener('webglcontextlost', lost);
      gl.canvas.removeEventListener('webglcontextrestored', restored);
    });
    this.trackCommands(gl);
    const render = renderer.render;
    const draw = renderer.renderBufferDirect;
    renderer.render = (scene, camera) => {
      const frame = this.current;
      if (!frame || frame.end) return render.call(renderer, scene, camera);
      const primary = scene === world && !renderer.getRenderTarget();
      const previous = this.pass;
      const pass = primary ? 'main' : passFor(scene);
      this.pass = pass;
      if (mode === 'frame' && !this.whole) this.whole = !!this.timer?.begin('frame', frame.gpu);
      // The main render nests the star pass in scene.onBeforeRender.
      // Delay its timer until the nested pass has returned.
      const timed = !primary && mode === 'passes' && this.timer?.begin(pass, frame.gpu);
      const start = performance.now();
      try {
        render.call(renderer, scene, camera);
        const info = renderer.info.render;
        add(frame.passes, pass, info.calls, info.triangles);
      } finally {
        this.pass = previous;
        if (timed) this.timer?.end();
        if (primary) {
          if (this.main || this.whole) this.timer?.end();
          this.main = this.whole = false;
          frame.end = performance.now();
          if (this.fences) {
            frame.completion = {};
            this.fences.insert(frame.completion);
          }
        }
        // Exclude the nested star render already included in the parent.
        if (pass !== 'shadow') this.time('submit', performance.now() - start);
      }
    };
    renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const info = renderer.info.render;
      const { calls, triangles } = info;
      draw.call(renderer, camera, scene, geometry, material, object, group);
      const frame = this.current;
      if (frame && !frame.end && info.calls > calls) {
        // Three submits built-in shadow draws with a null scene. Its reset
        // excludes them from main statistics, but the main GPU query spans them.
        if (this.pass === 'main' && !scene) {
          add(frame.passes, 'playerShadow', info.calls - calls, info.triangles - triangles);
          add(frame.groups, 'playerShadow', info.calls - calls, info.triangles - triangles);
          return;
        }
        add(
          frame.groups,
          this.pass === 'main' ? category(object) : this.pass,
          info.calls - calls,
          info.triangles - triangles,
        );
      }
    };
    this.restore.push(() => {
      renderer.render = render;
      renderer.renderBufferDirect = draw;
    });
  }

  private trackCommands(gl: WebGL2RenderingContext) {
    // Measure CPU API time only. GPU execution is reported by elapsed queries.
    for (const key of [
      'bufferData',
      'bufferSubData',
      'texImage2D',
      'texSubImage2D',
      'texImage3D',
      'texSubImage3D',
      'compressedTexImage2D',
      'compileShader',
      'linkProgram',
    ] as const) {
      const original = gl[key];
      const own = Object.getOwnPropertyDescriptor(gl, key);
      const compile = key === 'compileShader' || key === 'linkProgram';
      if (typeof original !== 'function') continue;
      const profile = this;
      Object.defineProperty(gl, key, {
        configurable: true,
        writable: true,
        value: new Proxy(original, {
          apply(fn, receiver, args) {
            const start = performance.now();
            const result = Reflect.apply(fn, receiver, args);
            profile.time(compile ? 'compile' : 'upload', performance.now() - start);
            if (compile) profile.event(key);
            return result;
          },
        }),
      });
      this.restore.push(() => {
        if (own) Object.defineProperty(gl, key, own);
        else Reflect.deleteProperty(gl, key);
      });
    }
  }

  begin(context: RenderContext) {
    if (this.whole || this.main) this.timer?.end();
    this.main = this.whole = false;
    this.fences?.poll();
    this.timer?.poll();
    this.current = {
      ...context,
      start: performance.now(),
      end: 0,
      gpu: {},
      cpu: {},
      passes: {},
      groups: Object.create(null),
      events: [],
      visible: 0,
      rejected: 0,
      pending: 0,
    };
    this.frames[this.written++ % CAPACITY] = this.current;
  }
  afterShadows() {
    if (this.mode === 'passes' && this.current && !this.main)
      this.main = !!this.timer?.begin('main', this.current.gpu);
  }
  // FlightWorld reads the completed renderer totals on the next turn,
  // before beginning another frame. Retain the same ID as the GPU result.
  complete(resources: FrameResources) {
    if (this.current?.end) this.current.resources = resources;
  }
  scene(context: RenderContext, pending: number) {
    if (!this.current) return;
    Object.assign(this.current, context);
    this.current.pending = pending;
  }
  culling(stats: ViewStats, ms: number) {
    if (!this.current) return;
    this.current.culling = { ...stats };
    this.time('visibility', ms);
  }
  visibility(visible: boolean) {
    if (!this.current) return;
    if (visible) this.current.visible++;
    else this.current.rejected++;
  }
  time(kind: RenderWork, ms: number) {
    const cpu = this.current?.cpu;
    if (cpu) cpu[kind] = (cpu[kind] ?? 0) + ms;
  }
  event(label: string) {
    const events = this.current?.events;
    if (events && events.length < 24) events.push(label);
  }
  report(start: number, end: number) {
    const frames = structuredClone(
      this.frames
        .filter((f) => f.end && f.start >= start && f.start < end)
        .sort((a, b) => a.id - b.id),
    );
    const collectedAt = performance.now();
    const timerCheck = checkGpuWindow(frames, collectedAt);
    const fault = this.timer?.fault;
    const timing =
      this.mode === 'cpu'
        ? 'disabled'
        : fault || timerCheck?.exceedsWallTime
          ? 'rejected'
          : !this.timer?.supported
            ? 'unsupported'
            : !timerCheck
              ? 'unavailable'
              : 'plausible';
    // Never publish known-bad samples to either the full-window or the
    // per-stage distributions. Keep raw values in the trace for diagnosis.
    if (timing === 'rejected') {
      for (const frame of frames) {
        frame.rawGpu = frame.gpu;
        frame.gpu = {};
      }
    }
    return {
      mode: this.mode,
      supported: this.timer?.supported ?? null,
      queries: this.timer && { ...this.timer.stats },
      frames,
      collectedAt,
      timing,
      fault,
      timerCheck,
      fences: this.fences && { ...this.fences.stats },
      truncated:
        start <= this.lostAt ||
        (this.written > CAPACITY && (this.frames[this.written % CAPACITY]?.start ?? 0) > start),
    };
  }
  dispose() {
    this.timer?.dispose();
    this.fences?.dispose();
    for (const restore of this.restore) restore();
    this.restore.length = this.frames.length = 0;
    this.current = undefined;
  }
}
