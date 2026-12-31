import type { Scene, WebGLRenderer } from 'three';
import type { RenderContext, RenderProfile } from './renderProfile';

export function emptyRenderContext(): RenderContext {
  return { id: 0, camera: '', system: '', pilot: '', pad: '', x: 0, y: 0, z: 0 };
}

type RenderEventKind =
  | 'terrain-request'
  | 'terrain-ready'
  | 'terrain-split'
  | 'terrain-merge'
  | 'terrain-handoff'
  | 'district-change'
  | 'station-detail'
  | 'origin-rebase'
  | 'destination-ready';

interface RenderEvent {
  kind: RenderEventKind;
  resource: string;
  ms: number;
}

const events: RenderEvent[] = [];
const LIMIT = 96;
let subscribed: boolean | undefined;
export const renderDiagnostics = {
  context: emptyRenderContext(),
  profile: null as RenderProfile | null,
  frame: {
    main: 0,
    shadow: 0,
    other: 0,
    calls: 0,
    mainTriangles: 0,
    shadowTriangles: 0,
    otherTriangles: 0,
    triangles: 0,
    visualBytes: 0,
    missing: 0,
    failures: 0,
  },
  fixtures: { limit: 0, active: 0, safety: 0, output: 0, changes: 0, programs: 0 },
  starShadow: {
    size: 0,
    bytes: 0,
    draws: 0,
    triangles: 0,
    updates: 0,
    casters: 0,
    reason: 'inactive',
  },
  starVisibility: 1,
  starIntensity: 0,
  reflector: 0,
  skyFill: 0,
  exposure: 1,
  exposureTarget: 1,
  fogDensity: 0,
  shelter: 0,
  lampLevel: 0,
  cloudShade: 0,
  groundFill: 0,
  terrainDepth: 0,
  terrainTransitions: 0,
  workersQueued: 0,
  oldestJobMs: 0,
  workersRunning: 0,
  stationDetails: 0,
  origin: [0, 0, 0],
  events,
};

export function setRenderTracing(enabled: boolean) {
  subscribed = import.meta.env.DEV && enabled;
  if (!enabled) events.length = 0;
}

export function traceRendering(kind: RenderEventKind, resource: string) {
  if (!import.meta.env.DEV) return;
  renderDiagnostics.profile?.event(`${kind}:${resource}`);
  subscribed ??=
    typeof location !== 'undefined' && new URLSearchParams(location.search).has('renderDebug');
  if (!subscribed) return;
  if (events.length === LIMIT) events.shift();
  events.push({ kind, resource, ms: performance.now() });
}

// Three clears info after its built-in shadow map, before drawing the world.
// Capture just the delta for the tunnel's player light, excluding custom passes.
export function trackPlayerShadow(
  renderer: WebGLRenderer,
  world: Scene,
  counts: { calls: number; triangles: number },
) {
  const map = renderer.shadowMap;
  const render = map.render;
  map.render = function (lights, scene, camera) {
    if (scene !== world) return render.call(this, lights, scene, camera);
    const info = renderer.info.render;
    const { calls, triangles } = info;
    render.call(this, lights, scene, camera);
    counts.calls = info.calls - calls;
    counts.triangles = info.triangles - triangles;
  };
  return () => {
    map.render = render;
    counts.calls = counts.triangles = 0;
  };
}
