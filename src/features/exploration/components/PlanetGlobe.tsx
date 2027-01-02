import {
  createRef,
  type Ref,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { Face } from '@/engine/fleet/career';
import type { Vector3 } from '@/engine/math/linear';
import { surfaceArc, surfaceCircle, surfaceDirection } from '@/engine/planetary/coordinates';
import { planetaryRivers } from '@/engine/planetary/rivers';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { Portrait } from '@/features/fleet/Portrait';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { type GlobeCenter, GlobeProjection, placeGlobePin } from '../globeProjection';
import { type SiteReading, severeRisk } from '../mapWeather';
import { SurveySphere } from '../rendering/SurveySphere';
import { radarCells } from '../stormRadar';
import { availableLayers, type SurveyLayer } from '../surveyLayers';
import { riskColors } from '../surveyWeather';
import { ForecastTimeline } from './ForecastTimeline';
import { SurveyLegend } from './SurveyLegend';
import { WeatherIcon, weatherDescription } from './WeatherIndicators';

export interface GlobeLocation extends GlobeCenter {
  id: string;
  name: string;
  symbol: string;
  spaceport: string | null;
  crew: readonly { face: Face; name: string; x: number; y: number }[] | null;
}

function tracksFor(body: CelestialDefinition) {
  return [
    ...planetaryRivers(body).map(({ id, knots }) => ({
      id,
      points: knots.map((knot) => knot.direction),
      color: '#80e9ff',
    })),
    ...(body.restrictedZones ?? []).map((zone) => ({
      id: zone.id,
      points: surfaceCircle(zone.latitude, zone.longitude, zone.radius / body.radius),
      color: '#ffbd66',
    })),
  ].map((track) => ({ ...track, path: createRef<SVGPathElement>() }));
}

function position(node: HTMLElement, x: number, y: number) {
  node.style.transform = `translate(${x}px,${y}px)`;
}

export function PlanetGlobe({
  ref,
  body,
  locations,
  player,
  targetId,
  onSelect,
  weatherTime,
  readings,
  sun,
  minutes,
  onMinutes,
  toggleWeather,
}: {
  ref: Ref<(point: GlobeCenter) => void>;
  body: CelestialDefinition;
  locations: readonly GlobeLocation[];
  player: GlobeCenter | null;
  targetId: string | null;
  onSelect: (location: GlobeLocation) => void;
  weatherTime: number | null;
  readings: ReadonlyMap<string, SiteReading>;
  sun: Vector3;
  minutes: number;
  onMinutes: (minutes: number) => void;
  toggleWeather: () => void;
}) {
  const home = player ?? locations[0] ?? { latitude: 0, longitude: 0 };
  const [view] = useState(() => new GlobeProjection(home));
  const [weatherAvailable, setWeatherAvailable] = useState(true);
  const reducedMotion = useReducedMotion();
  const tracks = useMemo(() => tracksFor(body), [body]);
  const layers = useMemo(() => availableLayers(body), [body]);
  const [selection, setSelection] = useState<SurveyLayer>('Weather');
  const layer = layers.includes(selection) ? selection : 'Day / night';
  const radarTime = layer === 'Weather' ? weatherTime : null;
  const cells = useMemo(
    () =>
      radarTime === null
        ? []
        : radarCells(body, radarTime).map((cell) => ({
            ...cell,
            outline: createRef<SVGPathElement>(),
            vector: createRef<SVGPathElement>(),
          })),
    [body, radarTime],
  );
  const [cellId, setCellId] = useState('');
  const inspected = cells.find((cell) => cell.id === cellId) ?? cells[0];
  const pins = useMemo(
    () =>
      locations.map((location) => {
        const direction = surfaceDirection(location.latitude, location.longitude);
        const restricted = body.restrictedZones?.some(
          (zone) =>
            surfaceArc(direction, surfaceDirection(zone.latitude, zone.longitude)) * body.radius <=
            zone.radius,
        );
        return {
          location,
          direction,
          restricted,
          button: createRef<HTMLButtonElement>(),
          leader: createRef<SVGLineElement>(),
        };
      }),
    [body, locations],
  );
  const selected = locations.find(
    (site) => site.id === targetId || (targetId && site.spaceport === targetId),
  );
  const ship = useRef<HTMLSpanElement>(null);
  const scope = useRef<HTMLDivElement>(null);
  const radius = useRef(0);
  const invalidate = useRef<(() => void) | null>(null);
  const motion = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const moved = useRef(false);
  const shipDirection = useMemo(
    () => player && surfaceDirection(player.latitude, player.longitude),
    [player],
  );

  // Keep the DOM hit targets and shader on one projection, without rendering React on drag.
  const paint = useCallback(() => {
    const r = radius.current;
    if (!r) return;
    invalidate.current?.();
    for (const track of tracks) track.path.current?.setAttribute('d', view.track(track.points));
    for (const cell of cells) {
      cell.outline.current?.setAttribute('d', view.track(cell.ring));
      cell.vector.current?.setAttribute('d', view.track(cell.arrow));
    }
    const occupied: { x: number; y: number }[] = [];
    if (ship.current && shipDirection) {
      const pilot = view.project(shipDirection);
      ship.current.hidden = !pilot.visible;
      if (pilot.visible) {
        position(ship.current, pilot.x * r, pilot.y * r);
        occupied.push({ x: pilot.x * r, y: pilot.y * r });
      }
    }
    for (const { direction, button, leader, location } of pins) {
      const pin = button.current,
        line = leader.current;
      if (!pin || !line) continue;
      const p = view.project(direction);
      pin.disabled = !p.visible;
      if (!p.visible) {
        line.style.visibility = 'hidden';
        continue;
      }
      const x = p.x * r,
        y = p.y * r;
      // Leave space for the offset weather badge without moving the geographic anchor.
      const slot = placeGlobePin(
        x,
        y,
        occupied,
        r,
        location.crew ?? undefined,
        body.atmosphere ? 36 : 26,
      );
      occupied.push(slot);
      if (location.crew) {
        const side = slot.side ?? 1;
        pin.style.setProperty('--crew-side', String(side));
        for (const offset of location.crew) {
          occupied.push({ x: slot.x + side * offset.x, y: slot.y + offset.y });
        }
      }
      position(pin, slot.x, slot.y);
      pin.toggleAttribute('data-below', location.crew ? slot.y > -r * 0.65 : slot.y > r * 0.65);
      line.style.visibility = slot.x === x && slot.y === y ? 'hidden' : 'visible';
      line.setAttribute('x1', String(x + r));
      line.setAttribute('y1', String(y + r));
      line.setAttribute('x2', String(slot.x + r));
      line.setAttribute('y2', String(slot.y + r));
    }
  }, [view, pins, tracks, cells, shipDirection, body.atmosphere]);

  // A rotation may straddle a weather refresh. Always project the latest frame.
  const currentPaint = useRef(paint);
  const lastBody = useRef<CelestialDefinition | null>(null);
  useLayoutEffect(() => {
    currentPaint.current = paint;
    if (body !== lastBody.current) {
      cancelAnimationFrame(motion.current);
      lastBody.current = body;
      const center = selected ?? home;
      view.face(center.latitude, center.longitude);
      drag.current = null;
    }
    paint();
  }, [body, view, home, selected, paint]);

  useLayoutEffect(() => {
    const element = scope.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      radius.current = entry.contentRect.width / 2;
      paint();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [paint]);

  useLayoutEffect(() => () => cancelAnimationFrame(motion.current), []);
  const face = (point: GlobeCenter) => {
    cancelAnimationFrame(motion.current);
    const { latitude, longitude } = view;
    const delta = point.longitude - longitude;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const start = performance.now();
    const update = (now: number) => {
      const t = reducedMotion ? 1 : Math.min(1, Math.max(0, now - start) / 420);
      const ease = t * t * (3 - 2 * t);
      view.face(latitude + (point.latitude - latitude) * ease, longitude + turn * ease);
      currentPaint.current();
      if (t < 1) motion.current = requestAnimationFrame(update);
    };
    update(start);
  };
  useImperativeHandle(ref, () => face);

  return (
    <>
      <div
        className="relative grid min-h-0 [container-type:size] place-items-center overflow-hidden border-y border-line/70 crt-grid bg-space/80 select-none"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          cancelAnimationFrame(motion.current);
          moved.current = false;
          if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const last = drag.current;
          if (!last || last.id !== event.pointerId || !radius.current) return;
          const dx = event.clientX - last.x,
            dy = event.clientY - last.y;
          if (!moved.current && Math.hypot(dx, dy) < 4) return;
          moved.current = true;
          view.face(view.latitude + dy / radius.current, view.longitude - dx / radius.current);
          last.x = event.clientX;
          last.y = event.clientY;
          paint();
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,#238da232,transparent_72%)]" />
        <div
          ref={scope}
          className="pointer-events-none absolute aspect-square w-[min(86cqh,86cqw)]"
        >
          <div className="absolute inset-0 overflow-hidden rounded-full shadow-[0_0_2px_1px_#affff4,0_0_18px_#48ffd75c,0_0_48px_#28f9b529]">
            <SceneCanvas frameloop="demand" label={`3D globe of ${body.name}`}>
              <SurveySphere
                body={body}
                projection={view}
                invalidateRef={invalidate}
                weatherTime={weatherTime}
                layer={layer}
                sun={sun}
                onWeatherAvailable={setWeatherAvailable}
              />
            </SceneCanvas>
            <div className="absolute inset-0 bg-[repeating-linear-gradient(transparent_0_2px,#001c161a_2px_3px)]" />
          </div>
          <svg
            aria-hidden="true"
            viewBox="-100 -100 200 200"
            className="absolute inset-0 size-full overflow-visible"
            fill="none"
          >
            <circle
              r="105"
              stroke="#77ebba"
              strokeWidth="2"
              strokeDasharray=".41 4.17"
              opacity=".48"
            />
            <circle
              r="106"
              stroke="#8affc5"
              strokeWidth=".55"
              strokeDasharray="12 71.252"
              strokeDashoffset="6"
              opacity=".8"
            />
            <path d="M-112 0h8M104 0h8M0 -112v8M0 104v8" stroke="#8affc5" strokeWidth=".7" />
            {cells.map((cell) => (
              <g key={cell.id} stroke={riskColors[cell.risk]} strokeLinejoin="round">
                <path
                  ref={cell.outline}
                  strokeWidth={cell === inspected ? 2.5 : 1.5}
                  strokeDasharray={cell === inspected ? '8 3' : '3 3'}
                  vectorEffect="non-scaling-stroke"
                />
                <path ref={cell.vector} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              </g>
            ))}
            {tracks.map(({ id, path, color }) => (
              <path
                key={id}
                ref={path}
                stroke={color}
                strokeWidth="1.7"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
            {pins.map(({ location, leader }) => (
              <line key={location.id} ref={leader} stroke="#d4ffe5" strokeWidth="1" />
            ))}
          </svg>
        </div>
        <button
          type="button"
          className="absolute inset-0 cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
          aria-label={`Rotate ${body.name}. Drag or use arrow keys. Home ${player ? 'centers your ship' : 'resets the view'}.`}
          onClick={(event) => {
            if (!event.detail) face(home);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Home') {
              event.preventDefault();
              face(home);
              return;
            }
            const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
            const y = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown');
            if (!x && !y) return;
            event.preventDefault();
            cancelAnimationFrame(motion.current);
            view.face(view.latitude + (y * Math.PI) / 12, view.longitude + (x * Math.PI) / 12);
            paint();
          }}
        />
        {pins.map(({ location, button, restricted }) => {
          const reading = readings.get(location.id);
          const description = reading ? weatherDescription(reading) : undefined;
          return (
            <button
              key={location.id}
              ref={button}
              type="button"
              title={description}
              aria-label={`Chart ${location.name}`}
              aria-description={
                [
                  description,
                  location.crew
                    ? `Crew in Arrivals: ${location.crew.map(({ name }) => name).join(', ')}`
                    : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              data-map-choice
              aria-pressed={selected === location}
              data-restricted={restricted || undefined}
              className="group absolute top-1/2 left-1/2 grid size-6 -translate-1/2 cursor-pointer place-items-center text-base text-phosphor hover:z-20 hover:text-white focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-focus disabled:hidden aria-pressed:z-10 aria-pressed:text-instrument"
              onClick={(event) => {
                if (!event.detail || !moved.current) onSelect(location);
              }}
            >
              <span
                style={{ color: reading && riskColors[reading.risk] }}
                className="grid size-5 place-items-center rounded-full border border-current bg-console/90 leading-none group-data-restricted:outline group-data-restricted:outline-offset-2 group-data-restricted:outline-dashed group-data-restricted:outline-instrument group-aria-pressed:ring-2 group-aria-pressed:ring-instrument/60"
              >
                {location.symbol}
              </span>
              {reading && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2 grid size-[18px] place-items-center rounded-full bg-console ring-1 ring-space"
                  style={{
                    color: riskColors[reading.risk],
                    left: 'calc(50% - 9px - 11px * var(--crew-side, 1))',
                  }}
                >
                  {severeRisk(reading.risk) && (
                    <span className="absolute inset-0 rounded-full ring-1 ring-current motion-safe:animate-pulse" />
                  )}
                  <WeatherIcon reading={reading} />
                </span>
              )}
              {location.crew?.map(({ face, name, x, y }) => (
                <span
                  key={face}
                  title={name}
                  style={{
                    left: `calc(50% + ${x}px * var(--crew-side))`,
                    top: `calc(50% + ${y}px)`,
                  }}
                  className="absolute size-[26px] -translate-1/2 overflow-hidden rounded-full border border-current bg-console shadow-sm shadow-black hover:z-10 hover:ring-2 group-aria-pressed:ring-1 group-aria-pressed:ring-instrument"
                >
                  <Portrait face={face} size={24} />
                </span>
              ))}
              <span className="pointer-events-none absolute top-full mt-1 hidden w-max max-w-44 bg-console px-2 py-1 text-[11px] uppercase group-hover:block group-focus-visible:block group-data-below:top-auto group-data-below:bottom-full group-data-below:mb-1 group-has-[img]:border group-has-[img]:border-current">
                {location.name}
                {description && ` / ${description}`}
              </span>
            </button>
          );
        })}
        {player && (
          <span
            ref={ship}
            role="img"
            aria-label="Your body-relative position"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 text-xl text-instrument"
          >
            ▲
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-2 py-1">
          {body.kind !== 'gas-giant' && (
            <InstrumentButton
              aria-pressed={weatherTime !== null}
              className="shrink-0 px-1.5! tracking-normal!"
              onClick={toggleWeather}
            >
              Weather
            </InstrumentButton>
          )}
          {weatherTime !== null ? (
            <select
              aria-label="Planet overlay"
              value={layer}
              className="min-w-0 cursor-pointer border border-line bg-console px-1 py-2 text-xs text-phosphor focus-visible:outline-2 focus-visible:outline-focus"
              onChange={(event) => {
                const next = layers.find((item) => item === event.target.value);
                if (next) setSelection(next);
              }}
            >
              {layers.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          ) : (
            <p className="flex flex-wrap gap-x-4 text-xs text-phosphor-dim">
              <span className="hidden group-data-[expanded]/chart:block">
                Drag or use arrows to rotate
              </span>
              <span className="group-data-[expanded]/chart:hidden">Drag or use arrows</span>
              {player && (
                <span>
                  <span className="text-instrument">▲ Ship</span>{' '}
                  {((player.latitude * 180) / Math.PI).toFixed(2)}° /{' '}
                  {((player.longitude * 180) / Math.PI).toFixed(2)}°
                </span>
              )}
            </p>
          )}
          <InstrumentButton
            className="shrink-0 px-1.5! tracking-normal!"
            onClick={() => face(home)}
          >
            {player ? 'Center ship' : 'Reset view'}
          </InstrumentButton>
        </div>
        {weatherTime !== null && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 pb-1 text-[11px] text-phosphor-dim">
            <span>
              Obs {weatherTime - minutes * 60} s · {minutes ? `+${minutes} min` : 'Live'}
            </span>
            {weatherAvailable ? (
              <SurveyLegend body={body} layer={layer} time={weatherTime} />
            ) : inspected ? (
              'Cell tracks and sites only'
            ) : (
              'Site forecasts only'
            )}
          </div>
        )}
        {inspected && (
          <div className="flex items-center justify-center gap-1 pb-1 text-xs tabular-nums max-xl:text-[11px]">
            <select
              aria-label="Storm cell radar"
              title={`${inspected.id} · ${inspected.stage} · Direction of travel and height above ground`}
              className="min-w-0 cursor-pointer border border-line bg-console px-1 py-1 text-copy focus-visible:outline-2 focus-visible:outline-focus"
              value={inspected.id}
              onChange={(event) => {
                const cell = cells.find((entry) => entry.id === event.target.value);
                if (cell) {
                  setCellId(cell.id);
                  face(cell.location);
                }
              }}
            >
              {cells.map((cell) => (
                <option key={cell.id} value={cell.id}>
                  Cell {cell.id.split('-').at(-1)} · {cell.risk} · {cell.heading}{' '}
                  {Math.round(cell.speed)} m/s · 0–{(cell.height / 1000).toFixed(1)} km
                </option>
              ))}
            </select>
            <InstrumentButton
              className="min-h-7! shrink-0 px-1.5! py-1! tracking-normal!"
              onClick={() => face(inspected.location)}
            >
              Locate
            </InstrumentButton>
          </div>
        )}
        {weatherTime !== null && <ForecastTimeline minutes={minutes} onChange={onMinutes} />}
      </div>
    </>
  );
}
