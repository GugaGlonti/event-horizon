import { delta, format, type Metric, meets, metricIds, metrics } from './reports';

export const eyebrow = 'text-xs uppercase tracking-[0.16em] text-phosphor-dim';
export const input =
  'cursor-pointer border border-line bg-console px-3 py-2 text-sm text-[#d9ffe1] focus-visible:outline-2 focus-visible:outline-focus';
export const panel = 'min-w-0 border border-line/80 bg-[#081613]/85';
export const title = 'text-2xl tracking-tight text-[#d9ffe1]';

export function MetricPicker({
  metric,
  setMetric,
}: {
  metric: Metric;
  setMetric: (m: Metric) => void;
}) {
  return (
    <select
      className={input}
      aria-label="Performance metric"
      value={metric}
      onChange={(e) => setMetric(e.target.value as Metric)}
    >
      {metricIds.map((m) => (
        <option key={m} value={m}>
          {metrics[m].name}
        </option>
      ))}
    </select>
  );
}

export function target(m: Metric) {
  const { unit, target } = metrics[m];
  return `${m === 'fps' ? '≥' : '≤'} ${format(target)} ${unit}`;
}
export function status(m: Metric, n: number | undefined) {
  if (n === undefined) return { color: 'text-phosphor-dim', icon: '–', name: 'No score' };
  if (meets(m, n)) return { color: 'text-phosphor', icon: '✓', name: 'Within target' };
  const limit = metrics[m].target;
  const severe = m === 'fps' ? n < limit * 0.9 : n > limit * 1.25;
  return severe
    ? { color: 'text-combat', icon: '!', name: 'Critical' }
    : { color: 'text-instrument', icon: '△', name: 'Missed target' };
}
export function Change({
  metric,
  from,
  to,
}: {
  metric: Metric;
  from: number | undefined;
  to: number | undefined;
}) {
  const result = delta(metric, from, to);
  if (!result || result.change === 0)
    return <span className="text-phosphor-dim">{result ? '0' : '—'}</span>;
  return (
    <span className={result.improved ? 'text-phosphor' : 'text-combat'}>
      <span className="sr-only">{result.improved ? 'Improved' : 'Regressed'} </span>
      {result.change > 0 ? '+' : ''}
      {format(result.change)}
    </span>
  );
}
