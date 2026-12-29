import { eyebrow, panel } from './presentation';
import { format } from './reports';
import { heatColor } from './TrajectoryPlot';
import { type HeatMetric, heatMetrics, type Observation } from './trajectory';

export const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
const stageName: Record<string, string> = {
  none: 'Free flight',
  aligning: 'Alignment',
  final: 'Final approach',
  landing: 'Landing',
  'taking-off': 'Takeoff',
};
export const stage = (s: Observation) =>
  s.stage
    .split(' → ')
    .map((k) => stageName[k] ?? k)
    .join(' → ');
export const time = (s: Observation) =>
  s.startMs === s.endMs ? seconds(s.startMs) : `${seconds(s.startMs)} – ${seconds(s.endMs)}`;
const unit = (metric: HeatMetric) => (metric.endsWith('Ms') ? ' ms' : '');

export function Inspector({
  selected,
  ranked,
  metric,
  select,
}: {
  selected: Observation;
  ranked: Observation[];
  metric: HeatMetric;
  select: (n: number) => void;
}) {
  const dock = selected.peakMs !== undefined;
  const stats = [
    ...(dock
      ? [
          ['Longest frame', `${format(selected.peakMs)} ms`, 'peakMs'],
          ['Frame time p95', `${format(selected.p95Ms)} ms`, 'p95Ms'],
          ['Over 33.4 ms', `${selected.longFrames} / ${selected.intervals}`],
        ]
      : [['Speed', `${format(selected.speed)} m/s`]]),
    [dock ? 'Peak draw calls' : 'Draw calls', format(selected.calls), 'calls'],
    [dock ? 'Peak triangles' : 'Triangles', format(selected.triangles), 'triangles'],
  ];
  return (
    <aside className={panel} aria-label="Trajectory inspection">
      <div className="p-4" aria-live="polite">
        <div className="flex items-center justify-between gap-2">
          <span className={eyebrow}>
            Sample {selected.sample} / {ranked.length}
          </span>
          <span className="text-sm text-traffic">{time(selected)}</span>
        </div>
        <h2 className="mt-1 text-xl text-white">{stage(selected)}</h2>
        <p className="mb-3 text-sm text-phosphor-dim">
          {dock ? '≈ ' : ''}
          {dock ? Math.round(selected.distanceM) : format(selected.distanceM)} m from{' '}
          {dock ? 'touchdown' : 'end'}
          {' · '}
          {seconds(selected.atMs)}
        </p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          {stats.map(([name, value, key]) => (
            <div key={name}>
              <dt className="text-phosphor-dim">{name}</dt>
              <dd
                className={`text-lg ${key === metric ? heatColor(metric, selected.value) : 'text-traffic'}`}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-sm text-phosphor-dim">
          XYZ {dock ? '≈' : '·'} {selected.position.map((n) => n.toFixed(dock ? 0 : 1)).join(' / ')}{' '}
          m
        </p>
      </div>
      <h3
        className={`${eyebrow} flex justify-between gap-2 border-y border-line/60 bg-space/55 px-4 py-2`}
      >
        <span>Hotspots</span>
        <span>{heatMetrics[metric].label}</span>
      </h3>
      {ranked.slice(0, 5).map((s) => (
        <button
          key={s.sample}
          type="button"
          aria-pressed={s === selected}
          aria-label={`Sample ${s.sample}, ${stage(s)}, ${time(s)}, ${format(s.value)}${unit(metric)}`}
          className="grid w-full cursor-pointer grid-cols-[2rem_1fr_auto] items-center gap-1 border-l-2 border-transparent px-3 py-1.5 text-left text-sm hover:bg-phosphor/5 focus-visible:outline-focus aria-pressed:border-l-phosphor aria-pressed:bg-phosphor/10"
          onClick={() => select(s.sample)}
        >
          <span className="text-phosphor-dim">#{s.sample}</span>
          <span className="text-traffic">
            {seconds(s.atMs)} · {stage(s)}
          </span>
          <span className={heatColor(metric, s.value)}>
            {format(s.value)}
            {unit(metric)}
          </span>
        </button>
      ))}
    </aside>
  );
}

export function SampleTable({
  rows,
  selected,
  select,
}: {
  rows: Observation[];
  selected: Observation;
  select: (n: number) => void;
}) {
  const dock = selected.peakMs !== undefined;
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-traffic focus-visible:outline-focus">
        All {rows.length} samples · chronological
      </summary>
      <div className="mt-2 max-h-80 overflow-auto">
        <table aria-label="Trajectory samples" className="w-full whitespace-nowrap text-right">
          <thead className="sticky top-0 bg-console text-phosphor-dim">
            <tr className="[&>th]:p-2">
              <th>Sample</th>
              <th>Time</th>
              <th className="text-left">Stage</th>
              <th>To end (m)</th>
              {dock && (
                <>
                  <th>Peak ms</th>
                  <th>p95 ms</th>
                  <th>&gt;33.4 ms</th>
                </>
              )}
              <th>{dock ? 'Peak calls' : 'Draw calls'}</th>
              <th>{dock ? 'Peak triangles' : 'Triangles'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.sample}
                data-sample={r.sample}
                className={`border-t border-line/40 [&>td]:px-2 ${r === selected ? 'bg-phosphor/10 text-white' : ''}`}
              >
                <th>
                  <button
                    type="button"
                    aria-label={`Inspect sample ${r.sample}`}
                    aria-pressed={r === selected}
                    className="cursor-pointer px-2 py-1 underline underline-offset-2 focus-visible:outline-focus"
                    onClick={() => select(r.sample)}
                  >
                    {r.sample}
                  </button>
                </th>
                <td>{time(r)}</td>
                <td className="text-left">{stage(r)}</td>
                <td>{format(r.distanceM)}</td>
                {dock && (
                  <>
                    <td>{format(r.peakMs)}</td>
                    <td>{format(r.p95Ms)}</td>
                    <td>
                      {r.longFrames} / {r.intervals}
                    </td>
                  </>
                )}
                <td>{format(r.calls)}</td>
                <td>{format(r.triangles)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
