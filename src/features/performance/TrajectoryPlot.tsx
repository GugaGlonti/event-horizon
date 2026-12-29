import { useMemo, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { Vector3 } from '@/engine/math/linear';
import { format } from './reports';
import { type Flight, flights, type HeatMetric, heatMetrics, type Observation } from './trajectory';
import { nearestSegment, projectTrack, views } from './trajectoryProjection';

const colors = ['text-phosphor', 'text-[#f6dc75]', 'text-engine-amber', 'text-collision-critical'];
export function heatColor(metric: HeatMetric, n: number) {
  return colors[heatMetrics[metric].cuts.filter((c) => n > c).length];
}
const xy = (p: Vector3) => `${p.x},${p.y}`;
const line = ([a, b]: readonly [Vector3, Vector3]) => `M${xy(a)}L${xy(b)}`;
const presets = Object.keys(views) as (keyof typeof views)[];

export function TrajectoryPlot({
  flight,
  metric,
  rows,
  selected,
  select,
}: {
  flight: Flight;
  metric: HeatMetric;
  rows: Observation[];
  selected: Observation;
  select: (sample: number) => void;
}) {
  const [camera, setCamera] = useState(views['3D']);
  const drag = useRef<{ x: number; y: number; moved: boolean; initial: typeof camera } | null>(
    null,
  );
  const plot = useMemo(() => projectTrack(flight, rows, camera), [flight, rows, camera]);
  const current = plot?.segments[selected.sample - 1];
  const start = plot?.path[0],
    end = plot?.path.at(-1);
  if (!plot || !current || !start || !end) return null;
  const { marker, base } = current;
  const { cuts, label } = heatMetrics[metric];
  const units = metric.endsWith('Ms') ? ' ms' : '';
  const limits = cuts.map((c) => (c >= 1000 ? `${c / 1000}k` : format(c)));
  const above = start.y <= end.y;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-2">
        <fieldset className="flex gap-1" aria-label="Camera">
          {presets.map((preset) => (
            <InstrumentButton
              key={preset}
              variant="hud"
              aria-pressed={camera === views[preset]}
              onClick={() => setCamera(views[preset])}
            >
              {preset}
            </InstrumentButton>
          ))}
        </fieldset>
        <span className="text-sm text-phosphor-dim">
          {plot.step} m grid · Drag to orbit · Click to inspect
        </span>
      </div>
      <svg
        viewBox="0 0 760 360"
        role="img"
        aria-label={`${flights[flight]} · ${label} · Sample ${selected.sample} · ${format(selected.value)}${units}`}
        className="block h-[clamp(16rem,41svh,30rem)] w-full cursor-grab select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, moved: false, initial: camera };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 4) return;
          d.moved = true;
          setCamera({
            yaw: d.initial.yaw + dx * 0.009,
            tilt: Math.max(-1.45, Math.min(1.54, d.initial.tilt + dy * 0.009)),
          });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          const matrix = e.currentTarget.getScreenCTM();
          if (!matrix || !d || d.moved) return;
          const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
          const sample = nearestSegment(plot.segments, point.x, point.y);
          if (sample) select(sample);
        }}
      >
        <path d={plot.grid.map(line).join('')} stroke="currentColor" className="text-line" />
        {camera !== views.Side && camera !== views.Top && (
          <g stroke="currentColor" className="text-traffic" fill="none">
            <polyline points={plot.floor.map(xy).join(' ')} strokeWidth="2" opacity=".32" />
            <path d={plot.drops.map(line).join('')} strokeDasharray="3 5" opacity=".42" />
            <path d={line([marker, base])} strokeDasharray="4 4" strokeWidth="2" />
            <circle cx={base.x} cy={base.y} r="4" />
          </g>
        )}
        {plot.segments
          .toSorted((a, b) => a.marker.z - b.marker.z)
          .map(({ from, to, row }) => (
            <path
              key={row.sample}
              d={line([from, to])}
              stroke="currentColor"
              strokeLinecap="round"
              className={heatColor(metric, row.value)}
              strokeWidth={row === selected ? 16 : 11}
            />
          ))}
        <g fill="currentColor" className="text-console">
          {plot.path.map((p, i) => (
            <circle
              key={rows[i]?.sample ?? 'end'}
              cx={p.x}
              cy={p.y}
              r={p === start || p === end ? 4 : 1.65}
            />
          ))}
        </g>
        <g
          className="fill-traffic stroke-console text-[17px] [paint-order:stroke]"
          strokeWidth="4"
          textAnchor="middle"
        >
          <text x={start.x} y={start.y + (above ? -19 : 30)}>
            Start
          </text>
          {Math.hypot(start.x - end.x, start.y - end.y) > 64 && (
            <text x={end.x} y={end.y + (above ? 30 : -19)}>
              {flight === 'surface' ? 'Touchdown' : 'End'}
            </text>
          )}
        </g>
        <circle
          cx={marker.x}
          cy={marker.y}
          r="12"
          className="stroke-white fill-console"
          strokeWidth="3"
        />
        <circle
          cx={marker.x}
          cy={marker.y}
          r="6"
          fill="currentColor"
          className={heatColor(metric, selected.value)}
        />
      </svg>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 px-2 pb-3 text-sm text-traffic">
        {[
          `≤ ${limits[0]}`,
          `>${limits[0]}–${limits[1]}`,
          `>${limits[1]}–${limits[2]}`,
          `> ${limits[2]}`,
        ].map((name, i) => (
          <span key={name} className="inline-flex items-center gap-2">
            <span className={`h-2 w-5 bg-current ${colors[i]}`} />
            {name}
            {units}
          </span>
        ))}
      </div>
    </>
  );
}
