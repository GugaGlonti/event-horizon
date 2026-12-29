import { useEffect, useMemo, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { trajectorySource } from './catalogue';
import { input, panel } from './presentation';
import type { Report, Route, Side } from './reports';
import { Inspector, SampleTable, seconds, stage, time } from './TrajectoryInspection';
import { heatColor, TrajectoryPlot } from './TrajectoryPlot';
import {
  availableMetrics,
  type Flight,
  flights,
  type HeatMetric,
  heatMetrics,
  inspectSegments,
  type Segment,
} from './trajectory';
import { useTrajectoryStatus } from './trajectoryStatus';

const flightIds = Object.keys(flights) as Flight[];
const sides: Side[] = ['before', 'after'];

interface Selection {
  report: Report;
  flight: Flight;
  side: Side;
  metric: HeatMetric;
  sample: number;
  select: (n: number) => void;
}

function Heatmap({
  report,
  flight,
  side,
  metric,
  sample,
  select,
  segments,
  files,
}: Selection & {
  segments: Segment[];
  files: string[];
}) {
  const rows = useMemo(() => inspectSegments(segments, metric), [segments, metric]);
  const ranked = useMemo(() => rows.toSorted((a, b) => b.value - a.value), [rows]);
  const peak = ranked[0];
  const selected = rows[sample - 1] ?? peak;
  if (!selected || !peak) throw Error('Empty trajectory');
  useTrajectoryStatus(
    { report: report.id, flight, side, metric, sample: selected.sample },
    files,
    rows,
    ranked,
  );
  const dock = flight === 'surface';
  return (
    <section
      data-trajectory-state="ready"
      data-flight={flight}
      data-report={report.id}
      data-side={side}
      data-metric={metric}
      data-sample={selected.sample}
      aria-label="Flight trajectory"
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(21rem,1fr)]">
        <div
          className={`${panel} bg-[radial-gradient(ellipse_at_50%_33%,#153a3255,transparent_72%)]`}
        >
          <TrajectoryPlot {...{ flight, metric, rows, selected, select }} />
          <div className="border-t border-line/60 px-4 py-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label htmlFor="trajectory-sample" className="text-traffic">
                {dock ? 'Sample window' : 'Recorded sample'} · {time(selected)}
              </label>
              <InstrumentButton onClick={() => select(peak.sample)}>Jump to peak</InstrumentButton>
            </div>
            <div
              className="flex h-7 cursor-crosshair items-end gap-px"
              aria-hidden="true"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                const { left, width } = e.currentTarget.getBoundingClientRect();
                select(
                  Math.min(rows.length, 1 + Math.floor(((e.clientX - left) * rows.length) / width)),
                );
              }}
            >
              {rows.map((r) => (
                <div
                  key={r.sample}
                  className={`flex-1 bg-current ${heatColor(metric, r.value)} ${selected === r ? 'outline outline-white' : 'opacity-65'}`}
                  style={{ height: `${Math.max(8, (100 * r.value) / (peak.value || 1))}%` }}
                />
              ))}
            </div>
            <input
              id="trajectory-sample"
              type="range"
              aria-label="Trajectory sample"
              min={1}
              max={rows.length}
              value={selected.sample}
              aria-valuetext={`Sample ${selected.sample} of ${rows.length}, ${time(selected)}, ${stage(selected)}`}
              onChange={(e) => select(e.target.valueAsNumber)}
              className="block h-5 w-full cursor-pointer accent-traffic focus-visible:outline-focus"
            />
            <div className="flex justify-between text-xs text-phosphor-dim">
              <span>0 s · Start</span>
              <span>
                {seconds(rows.at(-1)?.endMs ?? 0)} · {dock ? 'Touchdown' : 'End'}
              </span>
            </div>
          </div>
        </div>
        <Inspector {...{ selected, ranked, metric, select }} />
      </div>
      <p className="mt-3 text-sm text-phosphor-dim">
        {dock
          ? 'Diagnostic run · Positions estimated between ~0.5 s samples. Frame intervals use consecutive render starts. The marker shows the longest interval’s end or the window midpoint for other metrics.'
          : 'Visual capture · Recorded simulation time and geometry only. Draw calls and triangles measure workload. No frame timings were recorded for these positions.'}
      </p>
      <SampleTable {...{ rows, selected, select }} />
    </section>
  );
}

type Source = NonNullable<ReturnType<typeof trajectorySource>>;
function Recording({ source, ...selection }: Selection & { source: Source }) {
  const [rows, setRows] = useState<Segment[] | null>();
  useEffect(() => {
    const request = new AbortController();
    void source
      .load(request.signal)
      .then((result) => {
        if (!request.signal.aborted) setRows(result ?? null);
      })
      .catch(() => {
        if (!request.signal.aborted) setRows(null);
      });
    return () => request.abort();
  }, [source]);
  if (!rows)
    return (
      <p
        role="status"
        data-trajectory-state={rows === null ? 'unavailable' : 'loading'}
        className={`${panel} p-5`}
      >
        {rows === null
          ? 'The local recording is incomplete or does not match this report. Choose another capture.'
          : 'Loading recorded trajectory…'}
      </p>
    );
  return <Heatmap {...selection} segments={rows} files={source.files} />;
}

export function Trajectories({
  report,
  route,
  link,
}: {
  report: Report;
  route: Route;
  link: URLSearchParams;
}) {
  const sources = useMemo(
    () =>
      flightIds.map((id) => ({
        id,
        before: trajectorySource(report, id, 'before'),
        after: trajectorySource(report, id, 'after'),
      })),
    [report],
  );
  const [flight, setFlight] = useState<Flight>(
    () =>
      flightIds.find((id) => id === link.get('trajectory')) ??
      (route === 'approach' || route === 'visit' ? 'approach' : 'surface'),
  );
  const choice = sources.find((s) => s.id === flight);
  const [side, setSide] = useState<Side>(
    () =>
      sides.find((id) => id === link.get('perfSide')) ??
      (choice?.after || !choice?.before ? 'after' : 'before'),
  );
  const metrics = availableMetrics(flight);
  const [metric, setMetric] = useState<HeatMetric>(
    () =>
      metrics.find((m) => m === link.get('perfMetric')) ??
      (flight === 'surface' ? 'peakMs' : 'triangles'),
  );
  const [sample, select] = useState(() => Number(link.get('perfSample')));
  const source = choice?.[side];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <select
          aria-label="Flight trajectory"
          className={input}
          value={flight}
          onChange={(e) => {
            const next = e.target.value as Flight;
            setFlight(next);
            const pair = sources.find((s) => s.id === next);
            if (!pair?.[side]) setSide(pair?.after ? 'after' : 'before');
            setMetric(next === 'surface' ? 'peakMs' : 'triangles');
            select(0);
          }}
        >
          {sources.map((s) => (
            <option key={s.id} value={s.id} disabled={!s.before && !s.after}>
              {flights[s.id]}
              {!s.before && !s.after ? ' · unavailable' : ''}
            </option>
          ))}
        </select>
        <div className="flex gap-1">
          {sides.map((s) => (
            <InstrumentButton
              key={s}
              disabled={!choice?.[s]}
              aria-pressed={side === s}
              onClick={() => {
                setSide(s);
                select(0);
              }}
            >
              {s}
            </InstrumentButton>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm text-phosphor-dim">
          Color by
          <select
            aria-label="Heatmap metric"
            className={input}
            value={metric}
            onChange={(e) => {
              setMetric(e.target.value as HeatMetric);
              select(0);
            }}
          >
            {metrics.map((m) => (
              <option key={m} value={m}>
                {flight === 'surface' && !m.endsWith('Ms')
                  ? `Peak ${heatMetrics[m].label.toLowerCase()}`
                  : heatMetrics[m].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {source ? (
        <Recording
          key={flight + side}
          {...{ report, flight, side, metric, sample, select, source }}
        />
      ) : (
        <p role="status" data-trajectory-state="unavailable" className={`${panel} p-5`}>
          No matching local recording for this flight and report. Choose another side, flight or
          report.
        </p>
      )}
    </>
  );
}
