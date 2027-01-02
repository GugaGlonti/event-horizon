import { useMemo } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { travelDistance } from '@/engine/navigation/hyperspaceRoute';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { GALAXY_CHART_VIEW_BOX, galaxyChartRoute } from '@/features/exploration/hyperspaceLane';
import type { FlightSession } from '@/features/flight/FlightSession';
import { LeadCount } from '@/features/story/MissionContacts';
import { useExplorationStore } from '@/stores/explorationStore';
import { crewLocation } from '../mapContacts';
import { CapitalName } from './CapitalName';
import { crewDescription, MapCrew, SystemCrew } from './MapCrew';
import { type ChartLayout, chartInspector, MapPanel } from './MapPanel';
import { DestinationWeather } from './WeatherIndicators';

// The chart background is static. A single SVG path keeps the exact circles
// without mounting a separate React element for every star on first use.
const chartStars = Array.from({ length: 90 }, (_, index) => {
  const x = (index * 137 + 59) % 1000;
  const y = (index * 197 + 37) % 600;
  const r = index % 7 === 0 ? 1.4 : 0.6;
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}).join('');

export function GalaxyMap({
  session,
  selected,
  onSelect,
  layout,
}: {
  session: FlightSession;
  selected: StarSystemDefinition;
  onSelect: (id: string) => void;
  layout: ChartLayout;
}) {
  const systems = session.exploration.systems;
  const current = useExplorationStore((state) => state.systemId);
  const selectedId = selected.id;
  const crewBySystem = useMemo(
    () => new Map(systems.map((system) => [system.id, crewLocation(system)])),
    [systems],
  );
  const selectedCrew = crewBySystem.get(selected.id);
  const sound = useExplorationStore((state) => state.soundEnabled);
  const currentSystem = systems.find((system) => system.id === current);
  const route = useMemo(
    () => (currentSystem ? galaxyChartRoute(currentSystem, selected, systems) : null),
    [currentSystem, selected, systems],
  );
  const distance = currentSystem ? travelDistance(currentSystem, selected) : 0;
  const seconds = session.exploration.estimatedJumpSeconds(selected);
  const exploration = session.exploration;
  const highlights = [
    ...selected.bodies.flatMap((body) =>
      (body.settlements ?? []).filter((city) => city.kind === 'capital'),
    ),
    ...(selected.stations ?? []).filter(
      (station) =>
        !station.surfaceAnchor ||
        !selected.bodies.some((body) =>
          body.settlements?.some(
            (city) => city.kind === 'capital' && station.id === `${city.id}-spaceport`,
          ),
        ),
    ),
  ];
  return (
    <MapPanel
      chart="galaxy"
      layout={layout}
      name="Outer Reaches"
      detail={
        layout.expanded ? `Sector 07 / ${systems.length} systems` : `${systems.length} systems`
      }
    >
      <div
        data-map-view="galaxy"
        className="relative overflow-hidden border-y border-line/70 bg-space/80 bg-[radial-gradient(ellipse_at_40%_60%,#16404c66,transparent_72%)] [container-type:size]"
      >
        <svg
          viewBox={GALAXY_CHART_VIEW_BOX}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          aria-hidden="true"
        >
          <defs>
            <pattern id="chart-grid" width="100" height="100" patternUnits="userSpaceOnUse">
              <path
                d="M 100 0 L 0 0 0 100"
                fill="none"
                stroke="var(--color-phosphor)"
                strokeOpacity="0.14"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="1000" height="600" fill="url(#chart-grid)" />
          <ellipse
            cx="500"
            cy="300"
            rx="380"
            ry="200"
            fill="none"
            stroke="var(--color-phosphor)"
            strokeOpacity="0.22"
            strokeDasharray="3 10"
          />
          <path d={chartStars} fill="var(--color-phosphor)" opacity="0.45" />
          <path
            d={`M${systems.map((system) => `${system.chartPosition[0] * 10} ${system.chartPosition[1] * 6}`).join('L')}`}
            fill="none"
            stroke="var(--color-phosphor)"
            strokeOpacity="0.3"
            strokeDasharray="4 8"
          />
          {route && (
            <path
              d={route.path}
              fill="none"
              stroke="var(--color-instrument)"
              strokeOpacity="0.85"
              strokeWidth="1.5"
              strokeDasharray="4 5"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {systems.map((system) => (
          <button
            key={system.id}
            type="button"
            aria-label={`Select ${system.name}`}
            aria-description={crewBySystem.get(system.id) ? crewDescription : undefined}
            data-map-choice
            aria-pressed={selectedId === system.id}
            onClick={() => onSelect(system.id)}
            style={{
              left: `${system.chartPosition[0]}%`,
              top: `${system.chartPosition[1]}%`,
            }}
            aria-current={current === system.id ? 'location' : undefined}
            className="absolute grid size-[clamp(18px,7cqmin,32px)] -translate-1/2 cursor-pointer place-items-center rounded-full border border-phosphor/50 bg-console text-phosphor hover:z-10 hover:border-phosphor focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-[current=location]:aria-[pressed=false]:bg-phosphor aria-[current=location]:text-console aria-pressed:border-instrument aria-pressed:bg-instrument aria-pressed:text-console"
          >
            <svg
              viewBox="0 0 40 40"
              className="size-[80%]"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <circle cx="20" cy="20" r="10" />
              <ellipse cx="20" cy="20" rx="4" ry="10" />
              <path d="M10 20h20M20 2v5m0 26v5M2 20h5m26 0h5" />
            </svg>
            <span className="pointer-events-none absolute top-full mt-0.5 whitespace-nowrap bg-console/85 px-0.5 text-[clamp(10px,3.8cqmin,14px)] text-copy in-aria-pressed:text-instrument">
              {system.name}
              <LeadCount system={system.id} />
            </span>
            {crewBySystem.get(system.id) && <MapCrew placement="galaxy" />}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-1 py-1">
        <p className="text-xs text-phosphor-dim">
          <span className="text-phosphor">■</span> Here / {currentSystem?.name}
        </p>
        <InstrumentButton
          variant="hud"
          className="px-1! tracking-normal!"
          aria-pressed={sound}
          onClick={exploration.toggleSound}
        >
          Jump audio {sound ? 'on' : 'off'}
        </InstrumentButton>
      </div>
      <aside className={chartInspector} aria-label="Destination information">
        <h4 className="flex justify-between border-b border-line/80 py-2 text-xs uppercase tracking-wider text-phosphor-dim">
          System data
          <span aria-live="polite" className="text-instrument">
            {selected.name}
          </span>
        </h4>
        <div
          key={selectedId}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2 pr-1 text-xs"
        >
          <dl className="mb-2 flex flex-wrap justify-between gap-x-2 text-[11px]">
            <div>
              <dt className="text-phosphor-dim">Distance</dt>
              <dd className="text-instrument">{distance.toFixed(1)} LY</dd>
            </div>
            <div>
              <dt className="text-phosphor-dim">Jump</dt>
              <dd className="text-instrument">
                {distance > 0 ? `${Math.ceil(seconds)} SEC` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-phosphor-dim">Worlds</dt>
              <dd>
                {
                  selected.bodies.filter((body) => body.kind !== 'star' && body.kind !== 'moon')
                    .length
                }
              </dd>
            </div>
            <div>
              <dt className="text-phosphor-dim">Moons</dt>
              <dd>{selected.bodies.filter((body) => body.kind === 'moon').length}</dd>
            </div>
          </dl>
          {selectedCrew && <SystemCrew location={selectedCrew} />}
          <p className="leading-relaxed normal-case text-phosphor-dim">{selected.description}</p>
          <dl className="mt-2 grid gap-2 text-[11px]">
            <div>
              <dt className="text-[10px] text-phosphor-dim">CIVILIZATION / POINTS OF INTEREST</dt>
              <dd className="mt-1 text-xs leading-5">
                {selected.civilization?.replaceAll('_', ' ')} ·{' '}
                {selected.bodies.flatMap((b) => b.settlements ?? []).length} settlements
              </dd>
              <dd className="mt-1 grid gap-1 text-sm leading-5 normal-case text-phosphor-dim">
                {highlights.length === 0 && 'Uninhabited survey worlds'}
                {highlights.map((site) => (
                  <span
                    key={site.id}
                    className="flex flex-wrap items-center justify-between gap-x-2"
                  >
                    <span>
                      {'kind' in site && site.kind === 'capital' ? (
                        <CapitalName name={site.name} />
                      ) : (
                        site.name
                      )}
                    </span>
                    <DestinationWeather system={selected} id={site.id} />
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        </div>
        {layout.expanded && (
          <InstrumentButton onClick={() => layout.show('local')} className="mt-2">
            Explore {selected.name} →
          </InstrumentButton>
        )}
      </aside>
    </MapPanel>
  );
}
