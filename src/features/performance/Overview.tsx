import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { pictures, reports } from './catalogue';
import { Change, eyebrow, MetricPicker, panel, status, target, title } from './presentation';
import {
  format,
  type Metric,
  metricIds,
  metrics,
  type Report,
  type Route,
  routeIds,
  routes,
  score,
  sharedTrials,
  site,
  value,
} from './reports';
import { preferredView } from './Screens';

interface Props {
  report: Report;
  route: Route;
  setRoute: (r: Route) => void;
  metric: Metric;
  setMetric: (m: Metric) => void;
  open: (page: 'History' | 'Frame analysis' | 'Screenshots') => void;
}

export function Overview({ report, route, setRoute, metric, setMetric, open }: Props) {
  const rows = routeIds
    .map((r) => ({
      route: r,
      current: value(score(report, r, 'after'), metric),
      before: value(score(report, r, 'before'), metric),
    }))
    .sort((a, b) => {
      if (a.current === undefined) return b.current === undefined ? 0 : 1;
      if (b.current === undefined) return -1;
      return metric === 'fps' ? a.current - b.current : b.current - a.current;
    });
  const limit = metrics[metric].target;
  const scale = Math.max(limit, ...rows.map((r) => r.current ?? 0), 1) * 1.05;
  const actual = score(report, route, 'after');
  const control = score(report, route, 'before');
  const reused = reports
    .slice(0, reports.indexOf(report))
    .some((r) => sharedTrials(report, r, route) > 0);
  const photo = preferredView(pictures(report.id), route);
  const failures = actual?.peaks.workerFailures ?? actual?.peaks.failures;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
      <section className={panel} aria-label="Scenario comparison">
        <div className="flex items-center justify-between gap-2 p-4">
          <h2 className={title}>Scenario comparison</h2>
          <MetricPicker metric={metric} setMetric={setMetric} />
        </div>
        <div className="flex justify-between gap-2 border-y border-line/60 bg-space/55 px-4 py-2 text-sm text-phosphor-dim">
          <span>Worst first · {metric === 'fps' ? 'Higher' : 'Lower'} is better</span>
          <span className="text-traffic">Target {target(metric)}</span>
        </div>
        <div className="grid grid-cols-[minmax(9rem,1.25fr)_minmax(5rem,1fr)_5rem_4rem] items-center gap-x-3 px-4 pt-3 pb-1 text-right text-xs uppercase tracking-wider text-phosphor-dim">
          <span className="text-left">Location / route</span>
          <span />
          <span>After</span>
          <span>Change</span>
        </div>
        {rows.map(({ route: r, current, before }) => {
          const state = status(metric, current);
          return (
            <button
              type="button"
              key={r}
              aria-pressed={r === route}
              onClick={() => setRoute(r)}
              className="grid w-full cursor-pointer grid-cols-[minmax(9rem,1.25fr)_minmax(5rem,1fr)_5rem_4rem] items-center gap-x-3 border-l-[3px] border-l-transparent py-1.5 [@media(min-height:840px)]:py-2.5 pr-4 pl-[13px] text-right hover:bg-phosphor/6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus aria-pressed:border-l-phosphor aria-pressed:bg-phosphor/10"
            >
              <span className="flex items-center gap-3 text-left">
                <span className={`w-3 text-center text-lg ${state.color}`} aria-hidden="true">
                  {state.icon}
                </span>
                <span>
                  <span className="block text-xs uppercase tracking-[0.12em] text-phosphor-dim">
                    {site(r)}
                  </span>
                  <span className="text-[17px] text-[#d9ffe1]">{routes[r]}</span>
                </span>
              </span>
              <span className="relative my-2 block h-3 bg-[#20302b]" aria-hidden="true">
                <span
                  className={`block h-full bg-current opacity-80 ${state.color}`}
                  style={{ width: `${(100 * (current ?? 0)) / scale}%` }}
                />
                <span
                  className="absolute -top-1.5 h-6 w-px bg-traffic"
                  style={{ left: `${(100 * limit) / scale}%` }}
                />
              </span>
              <span className={`text-lg ${state.color}`}>
                <span className="sr-only">{state.name} </span>
                {format(current)}
              </span>
              <Change metric={metric} from={before} to={current} />
            </button>
          );
        })}
        <div className="border-t border-line/60 px-4 py-3 text-sm text-phosphor-dim">
          <div className="mb-1.5 flex flex-wrap gap-x-5">
            <span className="text-phosphor">✓ Within target</span>
            <span className="text-instrument">△ Miss</span>
            <span className="text-combat">
              !{' '}
              {metric === 'fps'
                ? 'Over 10% below'
                : limit === 0
                  ? 'Any occurrence'
                  : 'Over 25% above'}
            </span>
          </div>
          {metric === 'fps' ? 'The 60 FPS goal allows a measured 59.5 FPS. ' : ''}
          Changes compare this report’s after and before results. Scores use medians of valid
          minutes and resource peaks.
          {report.invalidPairs?.length
            ? ` Excluded pairs · ${report.invalidPairs.join(', ')}.`
            : ''}
        </div>
      </section>
      <section className={panel} aria-label="Selected scenario">
        <div className="relative isolate flex h-28 flex-col justify-end overflow-hidden border-b border-line p-4 [@media(min-height:840px)]:h-40">
          {photo && (
            <img
              src={photo.after}
              className="absolute inset-0 -z-20 size-full object-cover"
              alt={photo.title}
            />
          )}
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#05100f] via-[#05100f]/50 to-transparent" />
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-phosphor">{site(route)}</p>
              <h2 className="text-3xl tracking-tight text-white">{routes[route]}</h2>
            </div>
            {photo && (
              <InstrumentButton onClick={() => open('Screenshots')}>Compare views</InstrumentButton>
            )}
          </div>
        </div>
        <div className="px-4 pt-3">
          <div className="mb-2 flex justify-between gap-2">
            <h3 className={eyebrow}>Performance budgets</h3>
            <span className="text-xs text-phosphor-dim">
              {actual?.valid ?? 0} valid minutes{reused ? ' · Includes reused trials' : ''}
            </span>
          </div>
          <table className="w-full text-right text-sm">
            <thead className="text-phosphor-dim">
              <tr>
                {['Metric', 'Target', 'Before', 'After'].map((h, i) => (
                  <th key={h} className={`py-1 font-normal ${i === 0 ? 'text-left' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metricIds.map((m) => {
                const n = value(actual, m);
                const state = status(m, n);
                return (
                  <tr
                    key={m}
                    className={`border-t border-line/30 ${m === metric ? 'bg-phosphor/5' : ''}`}
                  >
                    <th className="text-left font-normal">
                      <button
                        type="button"
                        onClick={() => setMetric(m)}
                        className="cursor-pointer py-1 [@media(min-height:840px)]:py-1.5 text-[#d9ffe1] hover:underline focus-visible:outline-focus"
                      >
                        {metrics[m].name}
                      </button>
                    </th>
                    <td className="text-phosphor-dim">{target(m)}</td>
                    <td>{format(value(control, m))}</td>
                    <td className={state.color}>
                      <span className="sr-only">{state.name} </span>
                      {format(n)} {state.icon}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {actual && (
            <p className="mt-2 border-t border-line/40 pt-2 text-sm text-phosphor-dim">
              1% low {format(actual.medians.lowOnePercent)} FPS · Worst frame{' '}
              {format(actual.worstMs)} ms · Worker failures {format(failures)}
            </p>
          )}
          {(!actual || !control) && (
            <p className="mt-2 text-sm text-instrument">
              A valid comparison is unavailable. Failed attempts are excluded.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 p-4">
          <InstrumentButton onClick={() => open('Frame analysis')}>
            Frame analysis ↗
          </InstrumentButton>
          <InstrumentButton onClick={() => open('History')}>Compare history ↗</InstrumentButton>
        </div>
      </section>
    </div>
  );
}
