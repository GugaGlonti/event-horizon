import { BoxGeometry, InstancedMesh, MeshBasicMaterial, Scene, type WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrameCapture } from '@/engine/rendering/FrameCapture';
import {
  CompletionFences,
  type CompletionSample,
  checkGpuWindow,
  GpuTimer,
  type GpuTimes,
} from '@/engine/rendering/gpuTimer';
import { emptyRenderContext, trackPlayerShadow } from '@/engine/rendering/renderDiagnostics';
import { RenderProfile } from '@/engine/rendering/renderProfile';

describe('frame delivery', () => {
  it('uses the exact elapsed time and locates a slow second outside the initial window', () => {
    const capture = new FrameCapture();
    capture.start();
    for (let i = 0; i < 80; i++) capture.push(12.5);
    for (let i = 0; i < 10; i++) capture.push(100);
    for (let i = 0; i < 2900; i++) capture.push(20);
    expect(capture.report()).toMatchObject({
      elapsedMs: 60000,
      frames: 2990,
      fps: 49.83,
      lowOnePercent: 21.43,
      over16_7: 2910,
      over20: 10,
      longFrames: 10,
      worstMs: 100,
      worstSecond: { startMs: 1000, frames: 10 },
      valid: true,
      complete: true,
    });
  });
  it('retains the invalidation reasons until reset and bounds sample storage', () => {
    const capture = new FrameCapture();
    capture.start();
    capture.push(251, false);
    capture.push(Number.NaN);
    for (let i = 0; i < 17000; i++) capture.push(1);
    expect(capture.report()).toMatchObject({
      valid: false,
      frames: 16384,
      reasons: ['background', 'gap', 'invalid interval', 'overflow'],
    });
    capture.start();
    capture.push(16.7);
    expect(capture.report()).toMatchObject({
      valid: true,
      complete: false,
      frames: 1,
      over16_7: 0,
      reasons: [],
      worstSecond: null,
    });
  });
});

it('flags impossible timer totals even when the driver reports no disjoint event', () => {
  const frames = [
    { start: 100, gpu: { main: 17, shadow: 3 } },
    { start: 116, gpu: { main: 15, cloud: 5 } },
  ];
  expect(checkGpuWindow(frames, 132)).toEqual({ wallMs: 32, queryMs: 40, exceedsWallTime: true });
  expect(checkGpuWindow(frames, 150)?.exceedsWallTime).toBe(false);
  expect(checkGpuWindow([{ start: 0, gpu: {} }], 100)).toBeNull();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function fakeGL() {
  const state = { available: false, disjoint: false, lost: false, enabled: true };
  const ext = { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 };
  const gl = {
    canvas: new EventTarget(),
    SYNC_GPU_COMMANDS_COMPLETE: 9,
    ALREADY_SIGNALED: 10,
    TIMEOUT_EXPIRED: 11,
    WAIT_FAILED: 12,
    fenceSync: vi.fn(() => ({})),
    clientWaitSync: vi.fn((): number => (state.available ? 10 : 11)),
    deleteSync: vi.fn(),
    QUERY_RESULT_AVAILABLE: 3,
    QUERY_RESULT: 4,
    getExtension: () => (state.enabled ? ext : null),
    createQuery: vi.fn(() => ({})),
    deleteQuery: vi.fn(),
    beginQuery: vi.fn(),
    endQuery: vi.fn(),
    isContextLost: () => state.lost,
    getParameter: () => state.disjoint,
    getQueryParameter: vi.fn((_: WebGLQuery, key: number) =>
      key === 3 ? state.available : 2500000,
    ),
    bufferData: vi.fn(),
  };
  return { state, gl, context: gl as unknown as WebGL2RenderingContext };
}

describe('asynchronous GPU timing', () => {
  it('rejects an impossible burst even when the preceding interval was idle', () => {
    const { state, context, gl } = fakeGL();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const timer = new GpuTimer(context);
    state.available = true;
    timer.begin('frame', {});
    timer.end();
    clock.mockReturnValue(100);
    timer.poll();
    expect(timer.fault).toBeNull();
    for (const scope of ['cloud', 'shadow', 'main'] as const) {
      timer.begin(scope, {});
      timer.end();
    }
    clock.mockReturnValue(105);
    timer.poll();
    expect(timer.fault).toMatchObject({ scope: 'main', excessMs: 2.5 });
    expect(timer.begin('frame', {})).toBe(false);
    expect(gl.deleteQuery).toHaveBeenCalledTimes(4);
  });
  it('polls independent completion fences without a wait and retires every handle', () => {
    const { state, gl, context } = fakeGL();
    state.enabled = false;
    const queue = new CompletionFences(context);
    const sample: CompletionSample = {};
    queue.insert(sample);
    queue.poll();
    expect(gl.clientWaitSync).toHaveBeenCalledWith(expect.anything(), 0, 0);
    expect(sample).toEqual({});
    state.available = true;
    queue.poll();
    expect(sample.polls).toBe(2);
    expect(sample.observedMs).toBeGreaterThanOrEqual(0);
    state.available = false;
    queue.insert({});
    gl.clientWaitSync.mockReturnValueOnce(gl.WAIT_FAILED);
    queue.poll();
    for (let i = 0; i < 33; i++) queue.insert({});
    for (let i = 0; i < 120; i++) queue.poll();
    queue.insert({});
    state.lost = true;
    queue.poll();
    queue.dispose();
    expect(queue.stats).toEqual({ issued: 35, skipped: 1, resolved: 1, dropped: 34 });
    expect(gl.deleteSync).toHaveBeenCalledTimes(35);
  });
  it('never waits, nests queries or attributes a delayed result to the next frame', () => {
    const { state, gl, context } = fakeGL();
    const timer = new GpuTimer(context);
    const first: GpuTimes = {},
      second: GpuTimes = {};
    expect(timer.begin('main', first)).toBe(true);
    expect(timer.begin('shadow', first)).toBe(false);
    timer.end();
    timer.poll();
    expect(gl.getQueryParameter).toHaveBeenCalledTimes(1);
    expect(first).toEqual({});
    timer.begin('cloud', second);
    timer.end();
    state.available = true;
    timer.poll();
    expect(first).toEqual({ main: 2.5 });
    expect(second).toEqual({ cloud: 2.5 });
    expect(gl.deleteQuery).toHaveBeenCalledTimes(2);
    expect(timer.stats).toMatchObject({ resolved: 2, skipped: 1 });
  });
  it('drops disjoint samples, times out a stuck driver and cleans up active queries', () => {
    const { state, gl, context } = fakeGL();
    const timer = new GpuTimer(context);
    const times = {};
    for (let i = 0; i < 35; i++) {
      if (timer.begin('frame', times)) timer.end();
    }
    expect(timer.stats).toMatchObject({ issued: 32, skipped: 3 });
    state.disjoint = true;
    timer.poll();
    state.disjoint = false;
    expect(gl.getQueryParameter).not.toHaveBeenCalled();
    timer.begin('main', times);
    timer.end();
    for (let i = 0; i < 120; i++) timer.poll();
    expect(timer.stats).toMatchObject({ disjoint: 1, dropped: 33 });
    timer.begin('frame', times);
    timer.dispose();
    timer.dispose();
    expect(times).toEqual({});
    expect(gl.deleteQuery).toHaveBeenCalledTimes(34);
  });
  it('leaves unavailable or lost timers unmeasured', () => {
    const { state, gl, context } = fakeGL();
    state.enabled = false;
    expect(new GpuTimer(context).begin('frame', {})).toBe(false);
    state.enabled = true;
    const timer = new GpuTimer(context);
    timer.begin('frame', {});
    state.lost = true;
    timer.dispose();
    expect(gl.endQuery).not.toHaveBeenCalled();
    expect(timer.stats.dropped).toBe(1);
  });
});

it.each(['frame', 'passes', 'cpu'] as const)(
  'reconciles nested draws and restores the renderer in %s mode',
  (mode) => {
    const { state, gl, context } = fakeGL();
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const world = new Scene(),
      shadow = new Scene(),
      cloud = new Scene();
    shadow.userData.profilePass = 'shadow';
    cloud.userData.profilePass = 'cloud';
    const geometry = new BoxGeometry();
    geometry.setDrawRange(6, 12);
    const object = new InstancedMesh(geometry, new MeshBasicMaterial(), 5);
    object.userData.profileGroup = 'terrain';
    const info = { calls: 0, triangles: 0 };
    const submit = () => {
      info.calls++;
      info.triangles += (object.count * geometry.drawRange.count) / 3;
    };
    const upload = gl.bufferData;
    const render = (scene: Scene) => {
      if (scene === world) {
        renderer.render(shadow);
        profile.afterShadows();
        renderer.shadowMap.render([], world);
      }
      info.calls = info.triangles = 0;
      gl.bufferData();
      renderer.renderBufferDirect(null, scene, geometry, object.material, object, null);
    };
    const renderer = {
      shadowMap: {
        render: (_lights: never[], _world: Scene) => {
          renderer.renderBufferDirect(null, null, geometry, object.material, object, null);
        },
      },
      getContext: () => context,
      getRenderTarget: () => null,
      info: { render: info },
      render,
      renderBufferDirect: (
        _camera: null,
        _scene: Scene | null,
        _geometry: BoxGeometry,
        _material: MeshBasicMaterial,
        _object: InstancedMesh,
        _group: null,
      ) => submit(),
    };
    const shadowRender = renderer.shadowMap.render;
    const builtin = { calls: 0, triangles: 0 };
    const untrack = trackPlayerShadow(renderer as unknown as WebGLRenderer, world, builtin);
    const profile = new RenderProfile(renderer as unknown as WebGLRenderer, world, mode);
    const stamp = emptyRenderContext();
    stamp.id = 42;
    profile.begin(stamp);
    now += 1;
    renderer.render(cloud);
    renderer.render(world);
    now += 16;
    profile.complete({
      calls: 4,
      triangles: 80,
      visualBytes: 123,
      missing: 0,
      failures: 0,
      blocks: 1,
      lights: 6,
      shadowSize: 1024,
      shadowUpdates: 2,
      exposure: 1,
    });
    const early = profile.report(0, Infinity);
    expect(early.frames[0]?.gpu).toEqual({});
    stamp.id++;
    state.available = true;
    profile.begin(stamp);
    const result = profile.report(0, Infinity);
    expect(result.frames).toHaveLength(1);
    const part = { calls: 1, triangles: 20 };
    expect(builtin).toEqual(part);
    expect(result.frames[0]).toMatchObject({
      id: 42,
      passes: { main: part, cloud: part, shadow: part, playerShadow: part },
      groups: { terrain: part, cloud: part, shadow: part, playerShadow: part },
      resources: { calls: 4, triangles: 80, visualBytes: 123 },
    });
    expect(early.frames[0]?.gpu).toEqual({});
    expect(result.frames[0]?.gpu).toEqual(
      mode === 'frame'
        ? { frame: 2.5 }
        : mode === 'passes'
          ? { main: 2.5, shadow: 2.5, cloud: 2.5 }
          : {},
    );
    if (mode !== 'cpu') {
      expect(result.timing).toBe('plausible');
      expect(result.frames[0]?.completion?.polls).toBe(1);
      renderer.render(world);
      profile.begin({ ...stamp, id: 44 });
      const invalid = profile.report(0, Infinity);
      expect(invalid.timing).toBe('rejected');
      expect(invalid.frames.every((f) => !Object.keys(f.gpu).length)).toBe(true);
      expect(invalid.frames[0]?.rawGpu).toEqual(result.frames[0]?.gpu);
    } else expect(gl.fenceSync).not.toHaveBeenCalled();
    gl.canvas.dispatchEvent(new Event('webglcontextlost'));
    gl.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(profile.report(0, Infinity)).toMatchObject({ truncated: true, frames: [] });
    now++;
    const fresh = now;
    expect(profile.report(fresh, Infinity).truncated).toBe(false);
    for (let i = 0; i < 8192; i++) {
      stamp.id++;
      now++;
      profile.begin(stamp);
    }
    profile.begin(stamp);
    expect(profile.report(fresh, Infinity)).toMatchObject({ truncated: true, frames: [] });
    profile.dispose();
    untrack();
    expect(renderer.shadowMap.render).toBe(shadowRender);
    expect(builtin).toEqual({ calls: 0, triangles: 0 });
    expect(profile.report(0, Infinity).frames).toHaveLength(0);
    expect(renderer.render).toBe(render);
    expect(renderer.renderBufferDirect).toBeDefined();
    expect(gl.bufferData).toBe(upload);
    geometry.dispose();
    object.material.dispose();
    object.dispose();
  },
);
