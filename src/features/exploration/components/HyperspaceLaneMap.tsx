import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { SYSTEMS } from '@/features/exploration/data/systems';
import {
  chartPointStyle,
  galaxyChartPoint,
  galaxyChartRoute,
  horizontalChartPan,
  hyperspaceLaneProgress,
  insideChartViewport,
  orientChartRoute,
  traveledChartRoute,
} from '@/features/exploration/hyperspaceLane';
import { useExplorationStore } from '@/stores/explorationStore';

export function HyperspaceLaneMap() {
  const gridId = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const shipFraction = useRef({ x: 0, y: 0 });
  const jump = useExplorationStore((state) => state.jump);
  const source = SYSTEMS.find((system) => system.id === jump.sourceId);
  const destination = SYSTEMS.find((system) => system.id === jump.destinationId);
  const chart = useMemo(() => {
    if (!source || !destination) return null;
    const route = galaxyChartRoute(source, destination, SYSTEMS);
    if (!route) return null;
    const orientation = orientChartRoute(route);
    const systems = SYSTEMS.map((system) => ({
      system,
      point: orientation.project(galaxyChartPoint(system)),
    })).filter(({ point }) => insideChartViewport(point, orientation.viewport));
    return { route, orientation, systems };
  }, [source, destination]);
  const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
  const traveled = chart && traveledChartRoute(chart.route, progress);
  const shipPoint = chart && traveled && chart.orientation.project(traveled.point);
  const shipX =
    chart && shipPoint
      ? (shipPoint.x - chart.orientation.viewport.x) / chart.orientation.viewport.width
      : 0;
  const shipY =
    chart && shipPoint
      ? (shipPoint.y - chart.orientation.viewport.y) / chart.orientation.viewport.height
      : 0;
  const followShip = useCallback(() => {
    const viewport = viewportRef.current;
    const plot = plotRef.current;
    if (!chart || !viewport || !plot) return;
    // Keep more of the course ahead of the ship in view while it moves upward.
    const height = viewport.clientHeight;
    const offset = shipFraction.current.y * plot.offsetHeight - height * 0.65;
    const limit = Math.max(0, plot.offsetHeight - height);
    const { courseLeft, courseRight, viewport: chartViewport } = chart.orientation;
    const plotWidth = plot.offsetWidth;
    const plotLeft = plot.offsetLeft;
    const chartScale = plotWidth / chartViewport.width;
    const x = horizontalChartPan(
      plotLeft + shipFraction.current.x * plotWidth,
      viewport.clientWidth,
      plotLeft + (courseLeft - chartViewport.x) * chartScale,
      plotLeft + (courseRight - chartViewport.x) * chartScale,
    );
    const y = -Math.max(0, Math.min(offset, limit));
    plot.style.transform = `translate(${x}px, ${y}px)`;
  }, [chart]);

  useLayoutEffect(() => {
    if (!chart) return;
    shipFraction.current.x = shipX;
    shipFraction.current.y = shipY;
    followShip();
  }, [chart, shipX, shipY, followShip]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const plot = plotRef.current;
    if (!chart || !viewport || !plot) return;
    const observer = new ResizeObserver(followShip);
    observer.observe(viewport);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [chart, followShip]);

  if (!source || !destination || !chart || !traveled || !shipPoint) return null;
  const { route, orientation, systems } = chart;
  const { viewport } = orientation;
  const plotWidth = `max(100cqw, ${(135 * viewport.width) / viewport.height}cqh)`;
  const held = jump.suspended || jump.waiting;
  const remaining = Math.max(0, Math.ceil(jump.remainingSeconds));
  const eta = `${Math.floor(remaining / 60)
    .toString()
    .padStart(2, '0')}:${(remaining % 60).toString().padStart(2, '0')}`;
  const phase = held
    ? jump.suspended
      ? 'FLIGHT ON HOLD'
      : 'AWAITING CLEARANCE'
    : jump.phase === 'ALIGNMENT'
      ? 'ALIGNMENT'
      : jump.phase === 'ACCELERATING'
        ? 'ENTERING LANE'
        : jump.phase === 'EXITING'
          ? 'ARRIVAL / DECELERATING'
          : 'IN TRANSIT';

  return (
    <section
      aria-label="Hyperspace lane map"
      className="pointer-events-none absolute top-24 right-5 bottom-12 flex w-[min(56%,64rem)] flex-col font-mono max-[1000px]:right-3"
    >
      <div
        aria-hidden="true"
        className="absolute -inset-y-6 -right-5 -left-24 bg-linear-to-l from-space/85 via-space/65 to-transparent [mask-image:linear-gradient(to_bottom,transparent,black_16%,black_85%,transparent)] max-[1000px]:-right-3"
      />
      <header className="relative flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm tracking-[0.18em] text-instrument">Hyperspace lane</h2>
          <p className="mt-1 text-[11px] tracking-wider text-copy">{phase}</p>
        </div>
        <p className="text-[11px] tracking-wider text-copy">
          <kbd className="text-instrument">Esc</kbd> / Flight menu
        </p>
      </header>
      <div
        ref={viewportRef}
        className="relative min-h-0 flex-1 overflow-clip [container-type:size]"
      >
        <div
          ref={plotRef}
          role="img"
          aria-label={`${source.name} to ${destination.name}. Kestrel at ${Math.round(progress * 100)} percent of the lane.`}
          className="relative"
          style={{
            aspectRatio: viewport.width / viewport.height,
            width: plotWidth,
            marginLeft: `calc(66cqw + ${viewport.x / viewport.width} * ${plotWidth})`,
          }}
        >
          <svg
            viewBox={`${viewport.x} ${viewport.y} ${viewport.width} ${viewport.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 size-full text-phosphor"
          >
            <defs>
              <pattern id={gridId} width="100" height="60" patternUnits="userSpaceOnUse">
                <path
                  d="M100 0H0V60"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              </pattern>
            </defs>
            <rect
              x={viewport.x}
              y={viewport.y}
              width={viewport.width}
              height={viewport.height}
              fill={`url(#${gridId})`}
              className="[mask-image:radial-gradient(ellipse,black_30%,transparent_73%)]"
            />
            <g transform={orientation.transform}>
              <path
                d={route.path}
                fill="none"
                stroke="var(--color-space)"
                strokeWidth="5"
                strokeOpacity="0.8"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={route.path}
                fill="none"
                stroke="var(--color-instrument)"
                strokeWidth="1.5"
                strokeDasharray="4 5"
                vectorEffect="non-scaling-stroke"
              />
              {progress > 0 && (
                <path
                  d={traveled.path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          </svg>
          <div aria-hidden="true">
            {systems.map(({ system, point }) => {
              const arriving = system.id === destination.id;
              const endpoint = arriving || system.id === source.id;
              const labelSide =
                point.x > viewport.x + viewport.width * 0.7 ? 'right-2.5' : 'left-2.5';
              const labelPosition = endpoint
                ? `${arriving ? 'bottom-3' : 'top-3'} left-0 -translate-x-1/2 text-xs tracking-widest`
                : `top-0 -translate-y-1/2 text-[11px] ${labelSide}`;
              return (
                <div
                  key={system.id}
                  className={`absolute ${arriving ? 'text-instrument' : endpoint ? 'text-phosphor' : 'text-phosphor-dim'}`}
                  style={chartPointStyle(point, viewport)}
                >
                  <span
                    className={`absolute -translate-1/2 rounded-full ${endpoint ? 'size-3 border border-current bg-console' : 'size-1.5 bg-current'}`}
                  />
                  <span className={`absolute whitespace-nowrap ${labelPosition}`}>
                    {system.name}
                  </span>
                </div>
              );
            })}
            <div
              className="instrument-glow absolute grid size-6 -translate-1/2 place-items-center rounded-full border border-instrument text-instrument"
              style={chartPointStyle(shipPoint, viewport)}
            >
              <span className="size-1.5 rounded-full bg-current" />
            </div>
          </div>
        </div>
      </div>
      <dl className="relative flex justify-between gap-3 tabular-nums">
        <div>
          <dt className="text-[11px] tracking-widest text-copy">Distance traveled</dt>
          <dd className="mt-1 whitespace-nowrap text-xl leading-none text-phosphor">
            {jump.distanceTraveled.toFixed(1)}{' '}
            <span className="text-sm text-copy">/ {jump.distance.toFixed(1)} LY</span>
          </dd>
        </div>
        <div className="text-right">
          <dt className="text-[11px] tracking-widest text-copy">Arrival ETA</dt>
          <dd className="mt-1 text-xl leading-none text-instrument">{held ? 'HOLD' : eta}</dd>
        </div>
      </dl>
      <progress aria-label="Lane distance traveled" value={progress} max={1} className="sr-only" />
    </section>
  );
}
