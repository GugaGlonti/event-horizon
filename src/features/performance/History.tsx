import { useState } from 'react';
import { reports } from './catalogue';
import { Change, eyebrow, input, MetricPicker, panel, target, title } from './presentation';
import {
  compatible,
  format,
  type Metric,
  metricIds,
  metrics,
  type Report,
  type Route,
  samples,
  score,
  sharedTrials,
  value,
} from './reports';

export function History({
  report,
  route,
  metric,
  setMetric,
}: {
  report: Report;
  route: Route;
  metric: Metric;
  setMetric: (m: Metric) => void;
}) {
  const [reference, setReference] = useState('');
  const series = reports.filter((r) => compatible(r, report, route));
  const other = series.find((r) => r.id === reference && r !== report);
  const compare = other ?? report;
  const side = other ? 'after' : 'before';
  const base = score(compare, route, side);
  const current = score(report, route, 'after');
  const shared = other ? sharedTrials(report, other, route) : 0;
  const high = Math.max(
    1,
    metrics[metric].target,
    ...series.flatMap((r) => [
      value(score(r, route, 'before'), metric) ?? 0,
      value(score(r, route, 'after'), metric) ?? 0,
    ]),
  );
  const baseline = other?.label ?? 'Report baseline';
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
      <section className={`${panel} p-4`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className={title}>Report history</h2>
          <MetricPicker metric={metric} setMetric={setMetric} />
        </div>
        <div className="flex justify-between gap-4 text-sm">
          <span className="text-traffic">■ Before</span>
          <span className="mr-auto text-phosphor">■ After</span>
          <span>Target {target(metric)}</span>
        </div>
        {series.map((r, i) => {
          const reused = series.slice(0, i).some((prev) => sharedTrials(prev, r, route) > 0);
          return (
            <div key={r.id} className="mt-3 border-t border-line/60 pt-3">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
                <h3 className="text-[#d9ffe1]">
                  {r.label}
                  {r === report ? ' · Selected' : ''}
                </h3>
                <span className="text-xs text-phosphor-dim">
                  {reused ? 'Includes reused trials · ' : ''}
                  {score(r, route, 'after')?.valid ?? 0} after runs
                </span>
              </div>
              {(['before', 'after'] as const).map((s) => {
                const n = value(score(r, route, s), metric);
                return (
                  <div
                    key={s}
                    className={`flex items-center gap-3 text-sm ${s === 'before' ? 'text-traffic' : 'text-phosphor'}`}
                  >
                    <span className="sr-only">{s}</span>
                    <span className="relative h-2 grow bg-line/25">
                      <span
                        className="block h-full bg-current opacity-80"
                        style={{ width: `${((n ?? 0) / high) * 100}%` }}
                      />
                      <span
                        className="absolute -top-1 h-4 border-l border-instrument"
                        style={{ left: `${(100 * metrics[metric].target) / high}%` }}
                      />
                    </span>
                    <span className="w-20 text-right">{format(n)}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
        <p className="mt-4 text-sm text-phosphor-dim">
          Each report uses its own baseline. A dash means no valid score. Repeated trials appear in
          their original reports and are never pooled.
        </p>
      </section>
      <section className={`${panel} p-4`}>
        <h2 className={title}>Compare results</h2>
        <label className="my-3 flex flex-wrap items-center justify-between gap-2 text-sm text-phosphor-dim">
          Compare {report.label} with
          <select
            value={other?.id ?? ''}
            className={input}
            onChange={(e) => setReference(e.target.value)}
          >
            <option value="">Report baseline</option>
            {series
              .filter((r) => r !== report)
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label} · After
                </option>
              ))}
          </select>
        </label>
        {shared > 0 && (
          <p role="status" className="mb-3 text-sm text-instrument">
            These results share {shared} recorded minutes. The comparison is not independent.
          </p>
        )}
        {(!base || !current) && (
          <p className="text-sm text-instrument">
            No valid score on one side. Deltas are unavailable.
          </p>
        )}
        <table className="w-full text-right text-sm">
          <thead className="text-phosphor-dim">
            <tr>
              <th className="text-left font-normal">Metric</th>
              <th>Reference</th>
              <th>Selected</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {metricIds.map((m) => {
              const a = value(base, m),
                b = value(current, m);
              return (
                <tr
                  key={m}
                  className={`border-t border-line/40 ${m === metric ? 'bg-phosphor/10' : ''}`}
                >
                  <th className="text-left font-normal">
                    <button
                      type="button"
                      className="cursor-pointer py-1.5 hover:underline"
                      onClick={() => setMetric(m)}
                    >
                      {metrics[m].name}
                    </button>
                  </th>
                  <td>{format(a)}</td>
                  <td>{format(b)}</td>
                  <td>
                    <Change metric={m} from={a} to={b} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h3 className={`${eyebrow} mt-5 mb-2`}>Individual minutes</h3>
        <div className="grid grid-cols-2 gap-3">
          {([side, 'after'] as const).map((s, i) => {
            const source = i === 0 ? compare : report;
            const trials = samples(source, route, s);
            return (
              <div key={source.id + s}>
                <p className="mb-1 text-sm text-[#d9ffe1]">{i === 0 ? baseline : report.label}</p>
                <table className="w-full text-right text-sm">
                  <thead className="text-phosphor-dim">
                    <tr>
                      <th className="text-left">UTC</th>
                      <th>FPS</th>
                      <th>p95 ms</th>
                      <th>&gt;33.4</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trials.map((t) => (
                      <tr key={t.id} title={`${t.id} · ${t.from}`}>
                        <td className="text-left">{t.from.slice(11, 16)}</td>
                        <td>{format(t.fps)}</td>
                        <td>{format(t.p95)}</td>
                        <td className={t.longFrames ? 'text-instrument' : ''}>{t.longFrames}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!trials.length && <p className="text-sm text-instrument">No valid minutes</p>}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
