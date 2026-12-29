import { z } from 'zod';
import { Vector3 } from '@/engine/math/linear';
import { metrics, profileFor, type Report, type Side } from './reports';
import { intervalStats, intervals, parseTrace } from './trace';

export const flights = {
  surface: 'Port Helios · Surface docking',
  approach: 'Solara Orbital · Hangar approach',
  takeoff: 'Solara Orbital · Takeoff',
};
export type Flight = keyof typeof flights;
export const heatMetrics = {
  peakMs: { label: 'Longest frame', cuts: [metrics.p95.target, metrics.p99.target, 33.4] },
  p95Ms: { label: 'Frame time p95', cuts: [metrics.p95.target, metrics.p99.target, 33.4] },
  triangles: { label: 'Triangles', cuts: [metrics.triangles.target, 525000, 700000] },
  calls: { label: 'Draw calls', cuts: [metrics.calls.target, 190, 200] },
};
export type HeatMetric = keyof typeof heatMetrics;
export function availableMetrics(flight: Flight): HeatMetric[] {
  return flight === 'surface' ? ['peakMs', 'p95Ms', 'triangles', 'calls'] : ['triangles', 'calls'];
}

const coordinate = z.number().min(-20_000_000).max(20_000_000);
const position = z.tuple([coordinate, coordinate, coordinate]);
export type Position = z.infer<typeof position>;
const count = z.int().nonnegative();
const sample = z.object({ position, padStatus: z.string(), speed: z.number().nonnegative() });
const docking = z.object({
  realmId: z.literal('docking-lab'),
  scenarioId: z.literal('surface'),
  route: z.literal('dock'),
  setup: z.object({ location: z.object({ station: z.literal('pelagos-capital-0-spaceport') }) }),
  metrics: z.object({
    valid: z.literal(true),
    complete: z.literal(true),
    frames: count,
    elapsedMs: z.number(),
  }),
  flightSamples: z
    .array(sample.extend({ ms: count, system: z.literal('solara') }))
    .min(2)
    .max(180),
});
const crossing = z.object({
  samples: count,
  seconds: z.number(),
  path: z.tuple([position, position]),
});
const bay = z
  .array(
    sample.extend({
      worldSeconds: z.number(),
      frame: z.object({ triangles: count, calls: count }),
    }),
  )
  .min(2)
  .max(512);

export interface Segment {
  startMs: number;
  endMs: number;
  from: Position;
  to: Position;
  stage: string;
  speed: number;
  triangles: number;
  calls: number;
  peakMs?: number;
  peakAtMs?: number;
  p95Ms?: number;
  intervals?: number;
  longFrames?: number;
}

// The report rounds times and coordinates to three decimal places.
const close = (x: number, y: number) => Math.abs(x - y) < 0.001;
const matches = (a: Position, b: Position) => a.every((v, i) => close(v, b[i] ?? NaN));
export function baySegments(data: unknown, reference: unknown): Segment[] | undefined {
  const rows = bay.safeParse(data).data;
  const ref = crossing.safeParse(reference).data;
  const first = rows?.[0],
    last = rows?.at(-1);
  if (
    !rows ||
    !first ||
    !last ||
    !ref ||
    ref.samples !== rows.length ||
    !close(last.worldSeconds - first.worldSeconds, ref.seconds) ||
    !matches(first.position, ref.path[0]) ||
    !matches(last.position, ref.path[1]) ||
    rows.some((r, i) => i > 0 && r.worldSeconds <= (rows[i - 1]?.worldSeconds ?? Infinity))
  )
    return;
  // This clock measures simulation time. Never use adjacent samples as frame intervals.
  return rows.map((r) => {
    const ms = (r.worldSeconds - first.worldSeconds) * 1000;
    return {
      startMs: ms,
      endMs: ms,
      from: r.position,
      to: r.position,
      stage: r.padStatus,
      speed: r.speed,
      ...r.frame,
    };
  });
}

function interpolate(from: Position, to: Position, t: number) {
  return new Vector3(...from).lerp(new Vector3(...to), t).toArray();
}

export function surfaceSegments(
  report: Report,
  side: Side,
  data: unknown,
  raw: unknown,
): Segment[] | undefined {
  const profile = profileFor(report, 'surface', side);
  const capture = docking.safeParse(data).data;
  if (!profile || !capture) return;
  const check = report.trials[profile.id]?.checks.find((c) => c.phase === 'surface');
  if (
    check?.frames !== capture.metrics.frames ||
    !close(check.elapsedMs ?? NaN, capture.metrics.elapsedMs)
  )
    return;
  const frames = parseTrace(raw, profile);
  const start = profile.stages[0]?.startMs;
  const touchdown = profile.stages.find((s) => s.label === 'landed/flight')?.startMs;
  if (!frames?.[0] || start === undefined || !touchdown) return;
  // collectProfile and flightSamples share the harness clock. The frame x/y/z
  // fields are the rebased render origin and must never be treated as ship positions.
  const origin = frames[0].start - start;
  // Match the precision of the published stage clock. A floating-point residue
  // must not pull the first parked frame into the final airborne window.
  const relativeMs = (timestamp: number) => Math.round((timestamp - origin) * 1000) / 1000;
  let offset = 0;
  for (const stage of profile.stages) {
    if (!close((frames[offset]?.start ?? NaN) - origin, stage.startMs)) return;
    offset += stage.n;
  }
  const { points } = intervals(frames);
  const rows = capture.flightSamples;
  if (rows[0]?.ms !== 0) return;
  const segments: Segment[] = [];
  let cursor = 0;
  for (const [i, a] of rows.entries()) {
    const b = rows[i + 1];
    if (!b || b.ms <= a.ms || b.ms - a.ms > 750 || a.padStatus === 'landed') return;
    // Clip the last window at touchdown. A parked ship still moves with Pelagos.
    const endMs = Math.min(touchdown, b.ms);
    const begin = cursor;
    while (cursor < points.length && relativeMs(points[cursor]?.frame.start ?? Infinity) < endMs)
      cursor++;
    const window = points.slice(begin, cursor);
    const { p95, long } = intervalStats(window);
    if (p95 === undefined) return;
    const peak = window.reduce((p, q) => (q.ms > p.ms ? q : p));
    segments.push({
      from: a.position,
      to: interpolate(a.position, b.position, (endMs - a.ms) / (b.ms - a.ms)),
      startMs: a.ms,
      endMs,
      speed: a.speed,
      stage: [...new Set(window.map((p) => p.frame.pad))].join(' → '),
      peakMs: peak.ms,
      peakAtMs: relativeMs(peak.frame.start),
      p95Ms: p95,
      longFrames: long,
      intervals: window.length,
      triangles: Math.max(...window.map((p) => p.frame.resources.triangles)),
      calls: Math.max(...window.map((p) => p.frame.resources.calls)),
    });
    if (endMs === touchdown) return b.padStatus === 'landed' ? segments : undefined;
  }
}

export function inspectSegments(rows: Segment[], metric: HeatMetric) {
  const end = rows.at(-1)?.to;
  if (!end) return [];
  return rows.map((row, i) => {
    const atMs =
      metric === 'peakMs' && row.peakAtMs !== undefined
        ? row.peakAtMs
        : (row.startMs + row.endMs) / 2;
    const position = interpolate(
      row.from,
      row.to,
      (atMs - row.startMs) / (row.endMs - row.startMs || 1),
    );
    const distanceM = new Vector3(...position).distanceTo(new Vector3(...end));
    const value = row[metric];
    if (value === undefined) throw Error('Unsupported trajectory metric');
    return { ...row, sample: i + 1, atMs, position, distanceM, value };
  });
}
export type Observation = ReturnType<typeof inspectSegments>[number];
