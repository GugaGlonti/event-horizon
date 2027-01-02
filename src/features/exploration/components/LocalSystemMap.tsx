import { useLayoutEffect, useMemo, useRef } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { navigationContacts } from '@/engine/navigation/contacts';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';
import { LeadCount } from '@/features/story/MissionContacts';
import { useExplorationStore } from '@/stores/explorationStore';
import { localChart } from '../localChart';
import { bodyLabel, crewLocation } from '../mapContacts';
import { planetWeather } from '../mapWeather';
import { crewDescription, MapCrew } from './MapCrew';
import { type ChartLayout, chartInspector, MapPanel } from './MapPanel';
import { RegionIndicator } from './WeatherIndicators';

export function formatDistance(metres: number) {
  return metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;
}
export function formatBearing(bearing: number | null) {
  return bearing === null ? '—' : `${String(Math.round(bearing) % 360).padStart(3, '0')}°`;
}
export interface SystemChartProps {
  system: StarSystemDefinition;
  preview: boolean;
  targetId: string | null;
  onSelect: (id: string | null) => void;
}

export function LocalSystemMap({
  system,
  preview,
  targetId,
  onSelect,
  survey,
  layout,
}: SystemChartProps & { survey: CelestialDefinition | undefined; layout: ChartLayout }) {
  const crewBodyId = useMemo(() => crewLocation(system)?.body.id, [system]);
  const contacts = useMemo(
    () => navigationContacts(system).filter((contact) => !contact.surface),
    [system],
  );
  // A surface site remains the flight target. Keep its parent selected in this column.
  const selectedId =
    targetId && !contacts.some((contact) => contact.id === targetId) ? survey?.id : targetId;
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (selectedId)
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);
  const time = useExplorationStore((s) =>
    !layout.expanded || layout.expanded === 'local' ? Math.floor(s.chart.time) : null,
  );
  const regions = useMemo(
    () =>
      new Map(
        system.bodies.map((body) => [body.id, time === null ? null : planetWeather(body, time)]),
      ),
    [system, time],
  );
  const live = useExplorationStore((state) => (preview ? null : state.chart));
  // The catalogue epoch gives a stable preview without preparing or entering the destination.
  const bodies = useMemo(() => {
    if (live) return live.bodies;
    const world = new SystemRuntime(system);
    return contacts.map(({ id }) => ({
      id,
      position: world.positions.get(id)?.toArray() ?? ([0, 0, 0] as const),
    }));
  }, [live, contacts, system]);
  const { project, marker } = localChart(bodies);
  const player = live && project(live.ship);
  return (
    <MapPanel
      chart="local"
      layout={layout}
      name={system.name}
      detail={`${preview ? 'Preview / ' : ''}${contacts.length} contacts`}
    >
      <div
        data-map-view="local"
        className="relative overflow-hidden border-y border-line/70 bg-space/80 bg-[radial-gradient(ellipse_at_center,#19535d55,transparent_68%)] [container-type:size]"
      >
        <div className="absolute inset-0">
          <svg
            className="absolute inset-0 size-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <pattern id="local-stars" width="21" height="27" patternUnits="userSpaceOnUse">
                <path
                  d="M1 4h.1M7 16h.1M14 8h.1M4 23h.1M19 19h.1"
                  stroke="white"
                  opacity=".38"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </pattern>
            </defs>
            <rect width="100" height="100" fill="url(#local-stars)" />
            {[9, 18, 27, 36, 45, 54, 63].map((radius) => (
              <circle
                key={radius}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="var(--color-phosphor)"
                strokeOpacity="0.25"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              d="M50 0V100M0 50H100"
              stroke="var(--color-phosphor)"
              strokeOpacity="0.2"
              strokeDasharray="2 6"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            {system.bodies
              .filter((body) => body.kind === 'moon')
              .map((body) => {
                const parent = bodies.find((candidate) => candidate.id === body.parentId);
                const location = project(parent?.position ?? [0, 0, 0]);
                return (
                  <circle
                    key={body.id}
                    cx={location[0]}
                    cy={location[1]}
                    r="7"
                    fill="none"
                    stroke="var(--color-phosphor)"
                    strokeOpacity="0.13"
                    strokeWidth="0.15"
                    strokeDasharray="0.5 1"
                  />
                );
              })}
          </svg>
          {contacts.map((body) => {
            const location = marker(body);
            const world = system.bodies.find((entry) => entry.id === body.id);
            const color = world?.ocean?.color ?? world?.surface.palette[1];
            const small = body.kind === 'moon' || body.kind === 'station';
            return (
              <button
                key={body.id}
                type="button"
                aria-label={`Chart ${preview ? 'preview' : 'target'} ${body.name}`}
                aria-description={
                  [body.id === crewBodyId ? crewDescription : null, regions.get(body.id)?.label]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                data-map-choice
                aria-pressed={selectedId === body.id}
                onClick={() => onSelect(body.id)}
                style={{
                  left: `${location[0]}%`,
                  top: `${location[1]}%`,
                }}
                className="group absolute grid size-6 -translate-1/2 cursor-pointer place-items-center rounded-full text-copy hover:z-10 hover:text-phosphor focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus aria-pressed:text-phosphor"
              >
                <span
                  className={`pointer-events-none border border-white/30 group-hover:ring-1 group-hover:ring-phosphor group-aria-pressed:outline group-aria-pressed:outline-offset-4 group-aria-pressed:outline-phosphor ${
                    body.kind === 'star'
                      ? 'size-[clamp(14px,6cqmin,24px)] rounded-full bg-[radial-gradient(circle,#fffbd0,#ffc472_65%,#f28a39)] shadow-[0_0_16px_#ffb545aa,0_0_48px_#ff9b444d]'
                      : body.kind === 'station'
                        ? 'size-2.5 rotate-45 bg-instrument'
                        : small
                          ? 'rounded-full size-2'
                          : 'rounded-full size-[clamp(10px,4.8cqmin,20px)]'
                  }`}
                  style={
                    color && body.kind !== 'star'
                      ? {
                          background: `radial-gradient(circle at 30% 26%, #f6ffff, ${color} 40%, #071021 85%)`,
                        }
                      : undefined
                  }
                />
                <span
                  className={`pointer-events-none absolute ${body.kind === 'star' || body.kind === 'station' || location[1] < (layout.expanded ? 14 : 23) ? 'top-full mt-2' : 'bottom-full mb-1.5'} whitespace-nowrap bg-space/70 px-1 text-[clamp(10px,4cqmin,14px)] group-hover:block group-focus-visible:block group-aria-pressed:block ${small ? 'hidden' : ''}`}
                >
                  {body.name}
                  <RegionIndicator summary={regions.get(body.id) ?? null} marker />
                </span>
                {body.id === crewBodyId && <MapCrew placement="local" />}
              </button>
            );
          })}
          {player && (
            <div
              role="img"
              aria-label="Your approximate position"
              style={{
                left: `${Math.max(4, Math.min(96, player[0]))}%`,
                top: `${Math.max(4, Math.min(96, player[1]))}%`,
              }}
              className="pointer-events-none absolute -translate-1/2 text-instrument"
            >
              <span className="block text-sm [text-shadow:0_1px_3px_black]">▲</span>
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 py-1">
        <p className="text-xs text-phosphor-dim">
          {preview ? 'Preview' : <span className="text-instrument">▲ Ship</span>}
        </p>
        <InstrumentButton
          variant="quiet"
          onClick={() => onSelect(null)}
          disabled={!targetId}
          className="ml-auto"
        >
          {preview ? 'Clear preview' : 'Clear target'}
        </InstrumentButton>
        {layout.expanded && survey && (
          <InstrumentButton onClick={() => layout.show('planet')}>
            Survey {survey.name} →
          </InstrumentButton>
        )}
      </div>
      <aside className={chartInspector} aria-label="Local celestial bodies">
        <h4 className="flex justify-between border-b border-line/80 py-2 text-xs uppercase tracking-wider text-phosphor-dim">
          <span>Contact / class</span>
          {live && <span>Surface range</span>}
        </h4>
        <div
          ref={list}
          className="grid min-h-0 auto-rows-max gap-1 overflow-y-auto overscroll-contain py-2 pr-1"
        >
          {contacts.map((body) => (
            <button
              key={body.id}
              type="button"
              aria-label={`${preview ? 'Preview' : 'Target'} ${body.name}`}
              aria-description={
                [body.id === crewBodyId ? crewDescription : null, regions.get(body.id)?.label]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              data-map-choice
              aria-pressed={selectedId === body.id}
              onClick={() => onSelect(body.id)}
              className="flex cursor-pointer items-center justify-between gap-3 border-l-2 border-transparent bg-space/45 px-2 py-2 group-data-[expanded]/chart:p-3 text-left hover:bg-phosphor/5 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-phosphor aria-pressed:bg-phosphor/10"
            >
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-sans text-sm font-medium text-copy group-data-[expanded]/chart:text-base">
                  {body.name}
                  <LeadCount system={system.id} place={body.id} />
                </span>
                <span className="font-mono text-[11px] uppercase tracking-wider text-phosphor-dim">
                  {bodyLabel(body)}
                  {body.parentId && body.kind === 'moon'
                    ? ` / ${system.bodies.find((parent) => parent.id === body.parentId)?.name}`
                    : ''}
                </span>
                {body.id === crewBodyId && <MapCrew placement="list" />}
                <RegionIndicator summary={regions.get(body.id) ?? null} />
              </span>
              {live && (
                <span className="whitespace-nowrap font-mono text-[13px] text-phosphor">
                  {formatDistance(
                    live.bodies.find((candidate) => candidate.id === body.id)?.distance ?? 0,
                  )}
                </span>
              )}
            </button>
          ))}
          <p className="mt-1 text-[11px] leading-relaxed normal-case text-phosphor-dim">
            {system.description} Moon orbits are enlarged for legibility.
          </p>
        </div>
      </aside>
    </MapPanel>
  );
}
