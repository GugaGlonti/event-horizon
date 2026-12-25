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
  terrainDepth: 0,
  terrainTransitions: 0,
  workersQueued: 0,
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
  subscribed ??=
    typeof location !== 'undefined' && new URLSearchParams(location.search).has('renderDebug');
  if (!subscribed) return;
  if (events.length === LIMIT) events.shift();
  events.push({ kind, resource, ms: performance.now() });
}
