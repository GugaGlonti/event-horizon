import { useEffect, useMemo, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { tracePath } from './catalogue';
import { eyebrow, input, panel, title } from './presentation';
import { format, profileFor, type Report, type Route, type Side } from './reports';
import { byStage, type Frame, geometryGroups, intervals, type Profile, parseTrace } from './trace';

function Timeline({ frames, origin }: { frames: Frame[]; origin: number }) {
  const [cursor, setCursor] = useState<number>();
  const plot = useMemo(() => {
    const { points } = intervals(frames);
    const slowest = Math.max(0, ...points.map((p) => p.ms));
    const worst = points.findIndex((p) => p.ms === slowest);
    const max = Math.max(40, slowest);
    const begin = points[0]?.frame.start ?? 0;
    const duration = (points.at(-1)?.frame.start ?? 0) - begin;
    const x = (t: number) => (1000 * (t - begin)) / (duration || 1);
    const y = (ms: number) => 180 - (175 * ms) / max;
    const line = points
      .map(({ frame, ms }) => `${x(frame.start).toFixed(2)},${y(ms).toFixed(2)}`)
      .join(' ');
    const spikes = points
      .filter((p) => p.ms > 33.4)
      .map(({ frame, ms }) => `M${x(frame.start)} 180 V${y(ms)}`)
      .join('');
    return { points, begin, duration, x, y, line, spikes, max, worst };
  }, [frames]);
  const { points, begin, duration, x, y, line, spikes, max } = plot;
  const active = points[cursor ?? plot.worst];
  if (!active) return <p>One frame in this stage. No interval to plot.</p>;
  const { ms, frame } = active;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-3">
          <h2 className={title}>Frame intervals</h2>
          <InstrumentButton
            variant="hud"
            aria-pressed={cursor === undefined || cursor === plot.worst}
            onClick={() => setCursor(undefined)}
          >
            Slowest frame
          </InstrumentButton>
        </div>
        <output className="text-sm text-traffic" aria-live="off">
          {((frame.start - origin) / 1000).toFixed(2)} s · {frame.pad} / {frame.pilot} ·{' '}
          <strong className={ms > 33.4 ? 'text-combat' : 'text-phosphor'}>{format(ms)} ms</strong> ·{' '}
          {format(frame.resources.calls)} draws · {format(frame.resources.triangles)} triangles
        </output>
      </div>
      <div className="relative ml-14 h-36 [@media(min-height:840px)]:h-44 border-b border-l border-line bg-[linear-gradient(to_right,#39694733_1px,transparent_1px)] bg-size-[10%_100%]">
        {[16.7, 33.4, max].map((limit) => (
          <div
            key={limit}
            style={{ top: `${y(limit) / 1.8}%` }}
            className={`absolute right-0 left-0 border-t border-dashed ${limit === 33.4 ? 'border-combat/50 text-combat' : limit === 16.7 ? 'border-instrument/70 text-instrument' : 'border-line/50 text-phosphor-dim'}`}
          >
            <span className="absolute right-full -translate-y-1/2 pr-2 text-sm">
              {format(limit)}
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 1000 180"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          role="img"
          aria-label="Frame intervals in milliseconds. Red spikes exceed 33.4 milliseconds."
        >
          <polyline
            points={line}
            fill="none"
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
            className="text-phosphor"
          />
          <path
            d={spikes}
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
            className="text-combat"
          />
        </svg>
        <div
          className="absolute inset-y-0 border-l border-traffic"
          style={{ left: `${x(frame.start) / 10}%` }}
        >
          <div
            className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
            style={{ top: `${y(ms) / 1.8}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={points.length - 1}
          aria-label="Inspect frame"
          value={cursor ?? plot.worst}
          aria-valuetext={`Frame ${frame.id}, ${format(ms)} milliseconds`}
          onChange={(e) => setCursor(e.target.valueAsNumber)}
          className="absolute inset-0 size-full cursor-crosshair opacity-0 focus-visible:opacity-15"
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const t = begin + (duration * (e.clientX - rect.left)) / rect.width;
            const i = points.findIndex((p) => p.frame.start >= t);
            setCursor(i < 0 ? points.length - 1 : i);
          }}
        />
      </div>
      <div className="mt-1 ml-14 flex justify-between text-xs text-phosphor-dim">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i}>{((begin - origin + (duration * i) / 5) / 1000).toFixed(2)} s</span>
        ))}
      </div>
    </>
  );
}

function Details({ profile, folder }: { profile: Profile; folder: string | undefined }) {
  const [raw, setRaw] = useState<Frame[] | null>();
  const [index, setIndex] = useState(-1);
  const [metric, setMetric] = useState<'calls' | 'triangles' | 'cpu'>('triangles');
  const url = tracePath(folder, profile.id, profile.file);
  useEffect(() => {
    if (!url) return;
    const request = new AbortController();
    void fetch(url, { signal: request.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!request.signal.aborted) setRaw(parseTrace(data, profile) ?? null);
      })
      .catch(() => {
        if (!request.signal.aborted) setRaw(null);
      });
    return () => request.abort();
  }, [url, profile]);
  const stages = useMemo(() => byStage(profile, raw ?? undefined), [profile, raw]);
  const selected = stages[index];
  const frames = selected?.frames ?? raw;
  const mode = frames ? metric : 'cpu';
  const groups = useMemo(() => {
    if (mode !== 'cpu' && frames) return geometryGroups(frames, mode);
    return Object.entries((selected ?? profile).cpuMs)
      .map(([name, s]) => ({ name, amount: s.p95 }))
      .sort((a, b) => b.amount - a.amount);
  }, [frames, mode, profile, selected]);
  const peak = groups[0]?.amount || 1;
  return (
    <>
      <div className={`${panel} my-4 p-4`}>
        {frames ? (
          <Timeline key={index} frames={frames} origin={raw?.[0]?.start ?? 0} />
        ) : (
          <p className="text-phosphor-dim">
            {!url || raw === null
              ? 'Matching local trace unavailable. Showing published CPU statistics.'
              : 'Loading saved trace…'}
          </p>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1.65fr_1fr]">
        <section className={`${panel} p-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className={title}>Flight stages</h2>
            <InstrumentButton onClick={() => setIndex(-1)} aria-pressed={!selected}>
              Full minute
            </InstrumentButton>
          </div>
          <table className="mt-2 w-full text-right text-sm">
            <thead className="text-phosphor-dim">
              <tr>
                <th className="text-left">Stage</th>
                <th>Start</th>
                <th>Frames</th>
                <th>p95 ms</th>
                <th>&gt;33.4</th>
                <th>CPU p95</th>
                <th>Submit p95</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((s, i) => (
                <tr
                  key={s.startMs}
                  className={`border-t border-line/40 ${index === i ? 'bg-phosphor/10' : ''}`}
                >
                  <th className="text-left font-normal">
                    <button
                      type="button"
                      aria-pressed={i === index}
                      className="py-2 text-[#d9ffe1] enabled:cursor-pointer enabled:hover:underline focus-visible:outline-focus"
                      onClick={() => setIndex(i)}
                    >
                      {s.label.replace('/', ' · ')}
                    </button>
                  </th>
                  <td>{format(s.startMs / 1000)} s</td>
                  <td>{s.n}</td>
                  <td className={(s.stats?.p95 ?? 0) > 16.7 ? 'text-instrument' : ''}>
                    {format(s.stats?.p95)}
                  </td>
                  <td className={s.stats?.long ? 'text-combat' : ''}>{format(s.stats?.long)}</td>
                  <td>{format(s.renderLoopMs.p95)}</td>
                  <td>{format(s.cpuMs.submit?.p95)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-sm text-phosphor-dim">
            Select a stage to inspect it. Intervals use consecutive render starts within the stage.
            CPU times overlap. Durations in ms. GPU timing {profile.timing}.
          </p>
        </section>
        <section className={`${panel} p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={title}>Scene cost</h2>
            <select
              className={input}
              aria-label="Scene metric"
              value={mode}
              onChange={(e) => setMetric(e.target.value as typeof metric)}
            >
              <option value="cpu">CPU p95</option>
              <option disabled={!frames} value="triangles">
                Triangles
              </option>
              <option disabled={!frames} value="calls">
                Draws
              </option>
            </select>
          </div>
          <h3 className={`${eyebrow} my-3`}>
            {mode === 'cpu' ? 'Milliseconds' : 'Mean per frame'} · {selected?.label ?? 'All stages'}
          </h3>
          {groups.map((g) => (
            <div
              key={g.name}
              className="grid grid-cols-[6rem_1fr_5.75rem] items-center gap-2 py-1 text-sm"
            >
              <span>{g.name}</span>
              <div className="h-2 bg-line/25">
                <div
                  className={g.amount === peak ? 'h-full bg-instrument' : 'h-full bg-traffic'}
                  style={{ width: `${(100 * g.amount) / peak}%` }}
                />
              </div>
              <span className="text-right">{format(g.amount)}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}

export function FrameAnalysis({ report, route }: { report: Report; route: Route }) {
  const profiles = useMemo(
    () => ({
      after: profileFor(report, route, 'after'),
      before: profileFor(report, route, 'before'),
    }),
    [report, route],
  );
  const [side, setSide] = useState<Side>(profiles.after ? 'after' : 'before');
  const profile = profiles[side];
  if (!profile)
    return (
      <p className={`${panel} p-5`}>
        No valid frame profile was saved for this route and report. History shows the recorded
        minutes.
      </p>
    );
  return (
    <section>
      <div className="flex flex-wrap items-center gap-2">
        {(['before', 'after'] as const).map((s) => (
          <InstrumentButton
            key={s}
            disabled={!profiles[s]}
            aria-pressed={side === s}
            onClick={() => setSide(s)}
          >
            {s}
          </InstrumentButton>
        ))}
        <p className="ml-1 text-sm text-phosphor-dim">
          Single diagnostic run · {format(profile.n)} frames · Separate from scored minutes
        </p>
      </div>
      <Details key={side} profile={profile} folder={report.folder} />
    </section>
  );
}
