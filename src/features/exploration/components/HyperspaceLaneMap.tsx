import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { useFlightStore } from '@/stores/flightStore';
import { useSceneStore } from '@/stores/sceneStore';

const fadeDurationMs = 420;

type ExplorationState = ReturnType<typeof useExplorationStore.getState>;

function activeLane({ jump }: ExplorationState) {
  if (jump.phase === 'IDLE' || jump.phase === 'COOLDOWN') return null;
  // Stagger chart layout until the flight instruments have begun to recede.
  return jump.phase === 'ALIGNMENT' && jump.progress < 0.18 ? null : jump;
}

export function HyperspaceLaneMap({ exploration }: { exploration: ExplorationSession }) {
  const display = useSceneStore((state) => state.jumpDisplay);
  const fitted = useFlightStore((state) => state.cameraMode === 'cockpit' && !!state.fittedDeck);
  const expanded = display === 'expanded';
  const recessed = fitted && !expanded;
  const cinematic = display === 'cinematic';
  const anchorX = expanded ? 0.64 : 0.5;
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
  const moving =
    !cinematic &&
    !recessed &&
    activeJump?.phase === 'HYPERSPACE' &&
    !activeJump.suspended &&
    !activeJump.waiting;
  const catalogue = exploration.systems;
  const source = catalogue.find((system) => system.id === jump?.sourceId);
  const destination = catalogue.find((system) => system.id === jump?.destinationId);
  const chart = useMemo(() => {
    if (!source || !destination) return null;
    const route = galaxyChartRoute(source, destination, catalogue);
    if (!route) return null;
    const frame = frameChartCourse(route);
    const visibleSystems = catalogue
      .map((system) => ({
        system,
        point: galaxyChartPoint(system),
      }))
      .filter(({ point }) => insideChartViewport(frame.project(point), frame.viewport));
    return { route, frame: frame.viewport, systems: visibleSystems };
  }, [source, destination, catalogue]);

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

    const anchor = { x: size.width * anchorX, y: size.height * 0.64 };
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

    const frameIntervalMs = 1000 / (expanded ? 60 : 24);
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
  }, [activePhase, arrived, chart, exploration, moving, size, expanded, anchorX]);

  if (!jump || !source || !destination || !chart) return null;
  const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
  const { route, systems } = chart;
  const anchor = { x: size.width * anchorX, y: size.height * 0.64 };
  const held = jump.suspended || jump.waiting;
  const remaining = Math.max(0, Math.ceil(jump.remainingSeconds));
  const eta = `${Math.floor(remaining / 60)
    .toString()
    .padStart(2, '0')}:${(remaining % 60).toString().padStart(2, '0')}`;

  const crossing =
    (jump.phase === 'ACCELERATING' && jump.progress > 0.57) ||
    (jump.phase === 'HYPERSPACE' && (jump.progress < 0.09 || jump.progress > 0.9)) ||
    jump.phase === 'EXITING';
  const visible = held || (!cinematic && (expanded || !crossing));
  return (
    <section
      aria-label="Hyperspace lane map"
      aria-hidden={activeJump ? undefined : true}
      className={`pointer-events-none absolute inset-0 font-mono transition-opacity ease-in-out motion-reduce:transition-none ${activeJump && visible ? 'opacity-100 motion-safe:starting:opacity-0' : 'opacity-0'}`}
      style={{
        transitionDuration: `${fadeDurationMs}ms`,
        transitionDelay: held ? '250ms' : undefined,
      }}
    >
      <div
        className={
          expanded
            ? 'absolute inset-y-0 right-5 w-[min(56%,64rem)] max-[1000px]:right-3'
            : 'absolute top-5 right-6 h-[min(26vh,15rem)] w-[clamp(12rem,16vw,20rem)] opacity-80 [mask-image:radial-gradient(ellipse,black_42%,transparent_72%)]'
        }
        style={{ visibility: cinematic || recessed ? 'hidden' : undefined }}
      >
        <div
          aria-hidden="true"
          className={
            expanded
              ? 'absolute inset-y-0 -right-5 -left-24 bg-linear-to-l from-space/85 via-space/65 to-transparent max-[1000px]:-right-3'
              : 'absolute inset-0 bg-console/70'
          }
        />
        <div
          ref={viewportRef}
          role="img"
          aria-label={`${source.name} to ${destination.name}. Kestrel at ${Math.round(progress * 100)} percent of the lane.`}
          className="absolute inset-0 overflow-clip"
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
                    <stop offset="88%" stopColor="white" stopOpacity="0.36" />
                    <stop offset="100%" stopColor="white" stopOpacity="0" />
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
                  className="[mask-image:linear-gradient(to_right,transparent,black_25%,black_80%,transparent)]"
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
      </div>
      {activeJump && !expanded && (!recessed || held) && (
        <div
          className={`absolute ${recessed ? 'top-[12%] left-1/2 -translate-x-1/2' : 'top-[min(26vh,15rem)] right-6'} w-[clamp(12rem,16vw,20rem)] bg-radial-[ellipse_closest-side] from-console/95 via-console/75 via-50% to-transparent py-5 text-center text-sm tracking-widest [text-shadow:0_1px_3px_black]`}
        >
          <span className="text-instrument">{destination.name}</span>
          <span className="ml-4 tabular-nums text-phosphor">{held ? 'HOLD' : eta}</span>
          <div className="mx-auto mt-2 h-px w-3/5 bg-phosphor/25">
            <div
              className="h-full bg-phosphor"
              style={{ transform: `scaleX(${progress})`, transformOrigin: 'left' }}
            />
          </div>
          <div className="mt-2 text-[10px] text-copy">L / Lane display</div>
        </div>
      )}
      {activeJump && expanded && (
        <dl className="absolute bottom-12 left-8 flex gap-x-8 tabular-nums">
          <div>
            <dt className="text-[11px] tracking-widest text-copy">Distance traveled</dt>
            <dd className="mt-1 whitespace-nowrap text-xl leading-none text-phosphor">
              {jump.distanceTraveled.toFixed(1)}{' '}
              <span className="text-sm text-copy">/ {jump.distance.toFixed(1)} LY</span>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] tracking-widest text-copy">Arrival ETA</dt>
            <dd className="mt-1 text-xl leading-none text-instrument">{held ? 'HOLD' : eta}</dd>
          </div>
        </dl>
      )}
      <progress aria-label="Lane distance traveled" value={progress} max={1} className="sr-only" />
    </section>
  );
}
