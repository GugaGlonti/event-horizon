import { z } from 'zod';

export const routes = {
  surface: 'Surface docking',
  visit: 'Docking visit',
  approach: 'Orbital approach',
  held: 'Arrivals',
  walk: 'Terminal walk',
  capital: 'Capital flyover',
  course: 'Stationary control',
} as const;
export type Route = keyof typeof routes;
export const routeIds = Object.keys(routes) as Route[];
export const site = (route: Route) =>
  route === 'visit' || route === 'approach'
    ? 'Solara Orbital'
    : route === 'course'
      ? 'Flight Range'
      : 'Port Helios';

const number = z.number().nonnegative();
const percentile = z.object({ p95: number });
const stage = z.object({
  label: z.string(),
  n: number,
  startMs: number,
  renderLoopMs: percentile,
  cpuMs: z.record(z.string(), percentile),
});
const profile = z.object({
  n: number,
  gaps: number,
  mismatches: number,
  truncated: z.boolean(),
  collectedAt: number,
  timing: z.string().default('unavailable'),
  cpuMs: z.record(z.string(), percentile),
  stages: z.array(stage),
});
const check = z.object({
  phase: z.string(),
  valid: z.boolean(),
  fps: number,
  p95: number,
  p99: number,
  longFrames: number,
  worstMs: number,
  profile: profile.optional(),
  frames: number.optional(),
  elapsedMs: number.optional(),
  targetsMatch: z.boolean().optional(),
  w: number.optional(),
  h: number.optional(),
  width: number.optional(),
  height: number.optional(),
});
const trial = z.object({
  checks: z.array(check),
  excluded: z.string().optional(),
  power: z.object({ allAC: z.boolean(), from: z.string() }),
});
const summary = z.object({
  runs: z.array(z.string()),
  valid: number,
  failedAttemptsOnly: z.boolean().optional(),
  medians: z.object({
    fps: number,
    lowOnePercent: number,
    p50: number,
    p95: number,
    p99: number,
    longFrames: number,
  }),
  peaks: z.object({
    calls: number,
    triangles: number,
    visualBytes: number,
    missingScenery: number.optional(),
    missing: number.optional(),
    failures: number.optional(),
    workerFailures: number.optional(),
  }),
  worstMs: number,
});
const archive = z.object({
  hardware: z.string(),
  css: z.tuple([number, number]),
  dpr: number,
  graphics: z.string(),
  aggregates: z.record(z.string(), z.object({ before: summary, after: summary })),
  trials: z.record(z.string(), trial),
  invalidPairs: z.array(z.string()).optional(),
  crossings: z.record(z.string(), z.unknown()).optional(),
});
export type Report = z.infer<typeof archive> & { id: string; label: string; folder?: string };
export type Side = 'before' | 'after';
export type Summary = z.infer<typeof summary>;

const editions: Record<string, [string, string]> = {
  '13.11.1-ac': ['Diagnostics', 'ac'],
  '13.11.2': ['Visibility', 'visibility'],
  '13.11.2-ac': ['Retest', 'visibility-ac'],
  '13.11.2-review': ['Review', 'visibility-review'],
  '13.11.3': ['Geometry', 'geometry'],
  '13.11.3-alignment': ['Alignment', 'geometry-alignment'],
  '13.11.4': ['Batching', 'batching'],
  '13.11.5': ['Stability', 'stability'],
  '13.11.5-finish': ['Stability review', 'stability-finish'],
  '13.11.5-hitches': ['Hitch review', 'stability-hitches'],
  '13.11.5-pacing': ['Frame pacing', 'stability-pacing'],
};

export function readReport(id: string, input: unknown): Report | undefined {
  const result = archive.safeParse(input);
  if (!result.success || !routeIds.some((r) => result.data.aggregates[r])) return;
  const edition = editions[id];
  return {
    ...result.data,
    id,
    label: edition ? `${id.split('-')[0]} · ${edition[0]}` : id,
    ...(edition ? { folder: edition[1] } : {}),
  };
}

// Follow the published run list. Standalone profiles, excluded pairs and
// incomplete controls may coexist with scored minutes in the same report.
export function samples(report: Report, route: Route, side: Side) {
  const entry = report.aggregates[route]?.[side];
  if (!entry || entry.failedAttemptsOnly || !entry.valid) return [];
  return entry.runs.flatMap((id) => {
    const trial = report.trials[id];
    if (!trial || trial.excluded || !trial.power.allAC) return [];
    const result = trial.checks.find((c) => c.phase === route);
    if (!result?.valid || result.profile || result.targetsMatch === false) return [];
    return [{ ...result, id, from: trial.power.from }];
  });
}
export function score(report: Report, route: Route, side: Side) {
  const entry = report.aggregates[route]?.[side];
  if (entry?.valid && samples(report, route, side).length === entry.valid) return entry;
}

export function compatible(a: Report, b: Report, route: Route) {
  function size(r: Report) {
    const row = samples(r, route, 'after')[0];
    return row && [row.w ?? row.width, row.h ?? row.height].join('x');
  }
  return (
    a.hardware === b.hardware &&
    a.graphics === b.graphics &&
    a.dpr === b.dpr &&
    a.css[0] === b.css[0] &&
    a.css[1] === b.css[1] &&
    size(a) === size(b)
  );
}

export function profileFor(report: Report, route: Route, side: Side) {
  const location =
    route === 'visit' || route === 'approach'
      ? 'solara'
      : route === 'walk' || route === 'held'
        ? 'helios'
        : route;
  const id = `${side}-frame-${location}`;
  const trial = report.trials[id];
  const row = trial?.checks.find((c) => c.phase === route);
  const p = row?.profile;
  if (
    !trial?.power.allAC ||
    trial.excluded ||
    !row?.valid ||
    row.targetsMatch === false ||
    !p ||
    p.gaps ||
    p.truncated ||
    p.mismatches ||
    !p.n
  )
    return;
  return { ...p, id, file: route === 'surface' ? 'flight' : route };
}

export const metrics = {
  fps: { name: 'Average FPS', target: 59.5, unit: 'FPS', read: (s: Summary) => s.medians.fps },
  p95: { name: 'Frame time p95', target: 16.7, unit: 'ms', read: (s: Summary) => s.medians.p95 },
  p99: { name: 'Frame time p99', target: 20, unit: 'ms', read: (s: Summary) => s.medians.p99 },
  long: {
    name: 'Frames > 33.4 ms',
    target: 0,
    unit: '',
    read: (s: Summary) => s.medians.longFrames,
  },
  calls: { name: 'Peak draws', target: 180, unit: '', read: (s: Summary) => s.peaks.calls },
  triangles: {
    name: 'Peak triangles',
    target: 350000,
    unit: '',
    read: (s: Summary) => s.peaks.triangles,
  },
  memory: {
    name: 'Tracked memory',
    target: 32,
    unit: 'MiB',
    read: (s: Summary) => s.peaks.visualBytes / 1048576,
  },
  missing: {
    name: 'Missing scenery',
    target: 0,
    unit: '',
    read: (s: Summary) => s.peaks.missingScenery ?? s.peaks.missing,
  },
};
export type Metric = keyof typeof metrics;
export const metricIds = Object.keys(metrics) as Metric[];
export const value = (s: Summary | undefined, m: Metric) => s && metrics[m].read(s);
export function format(n: number | undefined) {
  return n === undefined ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
export function meets(m: Metric, n: number) {
  return m === 'fps' ? n >= metrics[m].target : n <= metrics[m].target;
}
export function delta(m: Metric, baseline: number | undefined, current: number | undefined) {
  if (current === undefined || baseline === undefined) return;
  const change = Math.round((current - baseline) * 100) / 100;
  return { change, improved: m === 'fps' ? change > 0 : change < 0 };
}

export function sharedTrials(a: Report, b: Report, route: Route) {
  const times = new Set(samples(a, route, 'after').map((s) => s.from));
  return samples(b, route, 'after').filter((s) => times.has(s.from)).length;
}
