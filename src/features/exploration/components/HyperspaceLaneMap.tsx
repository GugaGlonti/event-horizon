import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SYSTEMS } from '@/features/exploration/data/systems';
import type { ExplorationSession } from '@/features/exploration/ExplorationSession';
import {
  frameChartCourse,
  galaxyChartPoint,
  galaxyChartRoute,
  headingUpChartView,
  hyperspaceLaneProgress,
  insideChartViewport,
  traveledChartRoute,
} from '@/features/exploration/hyperspaceLane';
import { useExplorationStore } from '@/stores/explorationStore';

const fadeDurationMs = 1600;
const frameIntervalMs = 1000 / 60;
type ExplorationState = ReturnType<typeof useExplorationStore.getState>;

function activeLane({ jump }: ExplorationState) {
  return jump.phase === 'IDLE' || jump.phase === 'COOLDOWN' ? null : jump;
}

export function HyperspaceLaneMap({ exploration }: { exploration: ExplorationSession }) {
  const gridId = useId();
  const routeFadeId = `${gridId}-route-fade`;
  const routeMaskId = `${gridId}-route-mask`;
  const viewportRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<SVGPatternElement>(null);
  const courseRef = useRef<SVGGElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const systemsRef = useRef<HTMLDivElement>(null);
  const displayedProgress = useRef(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const activeJump = useExplorationStore(activeLane);
  const [leavingJump, setLeavingJump] = useState<ExplorationState['jump'] | null>(null);
  const jump = activeJump ?? leavingJump;
  const activePhase = activeJump?.phase;
  const arrived = jump?.phase === 'COOLDOWN';
  const moving = activeJump?.phase === 'HYPERSPACE' && !activeJump.suspended && !activeJump.waiting;
  const source = SYSTEMS.find((system) => system.id === jump?.sourceId);
  const destination = SYSTEMS.find((system) => system.id === jump?.destinationId);
  const chart = useMemo(() => {
    if (!source || !destination) return null;
    const route = galaxyChartRoute(source, destination, SYSTEMS);
    if (!route) return null;
    const frame = frameChartCourse(route);
    const systems = SYSTEMS.map((system) => ({
      system,
      point: galaxyChartPoint(system),
    })).filter(({ point }) => insideChartViewport(frame.project(point), frame.viewport));
    return { route, frame: frame.viewport, systems };
  }, [source, destination]);

  useLayoutEffect(
    () =>
      useExplorationStore.subscribe((state, previous) => {
        const departed = activeLane(previous);
        const active = activeLane(state);
        if (active && !departed) setLeavingJump(null);
        if (departed && !active && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          setLeavingJump(state.jump.phase === 'COOLDOWN' ? state.jump : departed);
        }
      }),
    [],
  );

  useEffect(() => {
    if (!leavingJump) return;
    const timer = window.setTimeout(() => setLeavingJump(null), fadeDurationMs);
    return () => window.clearTimeout(timer);
  }, [leavingJump]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!chart || !viewport) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = viewport;
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [chart]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const course = courseRef.current;
    const trail = trailRef.current;
    const systems = systemsRef.current?.children;
    if (!chart || !grid || !course || !trail || !systems) return;

    const anchor = { x: size.width * 0.64, y: size.height * 0.64 };
    const scale = Math.max(
      size.width / chart.frame.width,
      (1.35 * size.height) / chart.frame.height,
    );
    const position = { x: 0, y: 0 };
    const liveProgress = () =>
      hyperspaceLaneProgress(exploration.jump.distanceTraveled, exploration.jump.distance);
    const draw = (progress: number) => {
      const { path, point, heading } = traveledChartRoute(chart.route, progress);
      const view = headingUpChartView(point, heading, anchor, scale);
      grid.setAttribute('patternTransform', view.transform);
      course.setAttribute('transform', view.transform);
      trail.setAttribute('d', path);
      for (let index = 0; index < chart.systems.length; index += 1) {
        const system = chart.systems[index];
        const marker = systems[index];
        if (!system || !(marker instanceof HTMLElement)) continue;
        view.project(system.point, position);
        marker.style.transform = `translate(${position.x}px, ${position.y}px)`;
        marker.toggleAttribute('data-label-left', position.x > size.width * 0.7);
      }
      displayedProgress.current = progress;
    };

    // On abort, fade from the last drawn pose. Arrival uses the completed course.
    draw(activePhase ? liveProgress() : arrived ? 1 : displayedProgress.current);
    if (!moving) return;

    let nextFrameAt: number | undefined;
    const frame = (timestamp: number) => {
      if (nextFrameAt === undefined || timestamp + 0.5 >= nextFrameAt) {
        if (nextFrameAt === undefined || timestamp - nextFrameAt >= frameIntervalMs)
          nextFrameAt = timestamp;
        nextFrameAt += frameIntervalMs;
        if (exploration.jump.phase === 'HYPERSPACE' && !exploration.isSuspended) {
          const progress = liveProgress();
          if (progress !== displayedProgress.current) draw(progress);
        }
      }
      request = requestAnimationFrame(frame);
    };
    let request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [activePhase, arrived, chart, exploration, moving, size]);

  if (!jump || !source || !destination || !chart) return null;
  const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
  const { route, systems } = chart;
  const anchor = { x: size.width * 0.64, y: size.height * 0.64 };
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
        : jump.phase === 'EXITING' || jump.phase === 'COOLDOWN'
          ? 'ARRIVAL / DECELERATING'
          : 'IN TRANSIT';

  return (
    <section
      aria-label="Hyperspace lane map"
      aria-hidden={activeJump ? undefined : true}
      className={`pointer-events-none absolute top-24 right-5 bottom-12 flex w-[min(56%,64rem)] flex-col font-mono transition-opacity ease-in-out motion-reduce:transition-none max-[1000px]:right-3 ${activeJump ? 'opacity-100 motion-safe:starting:opacity-0' : 'opacity-0'}`}
      style={{ transitionDuration: `${fadeDurationMs}ms` }}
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
        role="img"
        aria-label={`${source.name} to ${destination.name}. Kestrel at ${Math.round(progress * 100)} percent of the lane.`}
        className="relative min-h-0 flex-1 overflow-clip"
      >
        {size.width > 0 && size.height > 0 && (
          <>
            <svg
              viewBox={`0 0 ${size.width} ${size.height}`}
              aria-hidden="true"
              className="absolute inset-0 size-full text-phosphor"
            >
              <defs>
                <linearGradient id={routeFadeId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="64%" stopColor="white" />
                  <stop offset="80%" stopColor="white" stopOpacity="0.18" />
                  <stop offset="94%" stopColor="white" stopOpacity="0" />
                </linearGradient>
                <mask
                  id={routeMaskId}
                  maskUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width={size.width}
                  height={size.height}
                >
                  <rect width={size.width} height={size.height} fill={`url(#${routeFadeId})`} />
                </mask>
                <pattern
                  ref={gridRef}
                  id={gridId}
                  width="100"
                  height="60"
                  patternUnits="userSpaceOnUse"
                >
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
                width={size.width}
                height={size.height}
                fill={`url(#${gridId})`}
                className="[mask-image:radial-gradient(ellipse,black_30%,transparent_73%)]"
              />
              <g mask={`url(#${routeMaskId})`}>
                <g ref={courseRef}>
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
                  <path
                    ref={trailRef}
                    d={route.move}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              </g>
            </svg>
            <div ref={systemsRef} aria-hidden="true">
              {systems.map(({ system }) => {
                const arriving = system.id === destination.id;
                const endpoint = arriving || system.id === source.id;
                const labelPosition = endpoint
                  ? `${arriving ? 'bottom-3' : 'top-3'} left-0 -translate-x-1/2 text-xs tracking-widest`
                  : 'top-0 left-2.5 -translate-y-1/2 text-[11px] group-data-[label-left]:right-2.5 group-data-[label-left]:left-auto';
                return (
                  <div
                    key={system.id}
                    className={`group absolute top-0 left-0 ${arriving ? 'text-instrument' : endpoint ? 'text-phosphor' : 'text-phosphor-dim'}`}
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
            </div>
            <div
              aria-hidden="true"
              className="instrument-glow absolute grid size-6 -translate-1/2 place-items-center rounded-full border border-instrument text-instrument"
              style={{ left: anchor.x, top: anchor.y }}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5 fill-current">
                <path d="M8 1 14 14 8 11 2 14Z" />
              </svg>
            </div>
          </>
        )}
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
