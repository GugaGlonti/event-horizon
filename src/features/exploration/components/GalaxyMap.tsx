import { useMemo } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { arrivalTarget } from '@/engine/navigation/contacts';
import { HYPERSPACE_TIMING, hyperspaceDuration } from '@/engine/navigation/HyperspaceController';
import { travelDistance } from '@/engine/navigation/hyperspaceRoute';
import { stationForTarget } from '@/engine/stations/stationTypes';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { MapHeading } from '@/features/exploration/components/MapHeading';
import { GALAXY_CHART_VIEW_BOX, galaxyChartRoute } from '@/features/exploration/hyperspaceLane';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const chartStars = Array.from({ length: 90 }, (_, index) => ({
  x: (index * 137 + 59) % 1000,
  y: (index * 197 + 37) % 600,
  r: index % 7 === 0 ? 1.4 : 0.6,
}));

export function GalaxyMap({
  session,
  selected,
  contactId,
  onSelect,
}: {
  session: FlightSession;
  selected: StarSystemDefinition | undefined;
  contactId: string | null;
  onSelect: (id: string) => void;
}) {
  const systems = session.exploration.systems;
  const current = useExplorationStore((state) => state.systemId);
  const selectedId = selected?.id;
  const target = useMemo(
    () => (selected && contactId ? arrivalTarget(selected, contactId) : null),
    [selected, contactId],
  );
  const anchor =
    target?.body ?? selected?.bodies.find((body) => body.id === selected.defaultTargetId);
  const approach = stationForTarget(selected?.stations, contactId)
    ? 'Dock at'
    : target?.contact.kind === 'landing-zone'
      ? 'Land at'
      : 'Hold near';
  const phase = useExplorationStore((state) => state.jump.phase);
  const error = useExplorationStore((state) => state.error);
  const sound = useExplorationStore((state) => state.soundEnabled);
  const ready = useFlightStore((state) => state.rendererReady);
  const currentSystem = systems.find((system) => system.id === current);
  const route = useMemo(
    () => (currentSystem && selected ? galaxyChartRoute(currentSystem, selected, systems) : null),
    [currentSystem, selected, systems],
  );
  const distance = selected && currentSystem ? travelDistance(currentSystem, selected) : 0;
  const seconds =
    HYPERSPACE_TIMING.ALIGNMENT +
    HYPERSPACE_TIMING.ACCELERATING +
    hyperspaceDuration(distance) +
    HYPERSPACE_TIMING.EXITING;
  const unavailable = !selected
    ? 'Select a system on the galaxy chart to plot a jump.'
    : selected.id === current
      ? 'You are already in this system.'
      : contactId && !target
        ? 'Select a planet, moon or station, or clear the preview for a system jump.'
        : phase !== 'IDLE'
          ? 'Hyperdrive cooling down. Flight remains available.'
          : !ready
            ? 'Preparing the flight deck…'
            : null;
  const exploration = session.exploration;
  return (
    <section
      aria-label="Galaxy chart"
      className="row-span-4 grid min-w-0 grid-rows-subgrid border-r border-line px-3 xl:px-5"
    >
      <MapHeading
        label="Galaxy"
        name="Outer Reaches"
        detail={`Sector 07 / ${systems.length} systems`}
      />
      <div
        data-map-view="galaxy"
        className="relative overflow-hidden border border-line crt-grid bg-[#030905]"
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
                stroke="#73f59b"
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
            stroke="#73f59b"
            strokeOpacity="0.22"
            strokeDasharray="3 10"
          />
          {chartStars.map((star) => (
            <circle key={star.x} cx={star.x} cy={star.y} r={star.r} fill="#73f59b" opacity="0.45" />
          ))}
          <path
            d={`M${systems.map((system) => `${system.chartPosition[0] * 10} ${system.chartPosition[1] * 6}`).join('L')}`}
            fill="none"
            stroke="#73f59b"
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
            aria-pressed={selectedId === system.id}
            onClick={() => onSelect(system.id)}
            style={{
              left: `${system.chartPosition[0]}%`,
              top: `${system.chartPosition[1]}%`,
            }}
            aria-current={current === system.id ? 'location' : undefined}
            className="absolute grid size-7 -translate-1/2 cursor-pointer place-items-center border border-phosphor/50 bg-console text-phosphor hover:z-10 hover:border-phosphor focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-[current=location]:bg-phosphor aria-[current=location]:text-console aria-pressed:border-instrument aria-pressed:bg-instrument aria-pressed:text-console xl:size-8"
          >
            <svg
              viewBox="0 0 40 40"
              className="size-6"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <circle cx="20" cy="20" r="10" />
              <ellipse cx="20" cy="20" rx="4" ry="10" />
              <path d="M10 20h20M20 2v5m0 26v5M2 20h5m26 0h5" />
            </svg>
            <span className="pointer-events-none absolute top-full mt-0.5 whitespace-nowrap bg-console/85 px-0.5 text-[10px] tracking-wide text-phosphor in-aria-pressed:text-instrument xl:text-[11px]">
              {system.name}
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 py-2">
        <p className="text-[11px] text-phosphor-dim">
          <span className="text-phosphor">■</span> Here / {currentSystem?.name}
        </p>
        <InstrumentButton variant="hud" aria-pressed={sound} onClick={exploration.toggleSound}>
          Jump audio {sound ? 'on' : 'off'}
        </InstrumentButton>
      </div>
      <aside className="flex min-h-0 flex-col" aria-label="Destination information">
        <h4 className="flex justify-between border-y border-line py-2 text-[11px] tracking-widest text-phosphor-dim">
          Flight plan
          <span aria-live="polite" className="text-instrument">
            {selected?.name ?? 'No course set'}
          </span>
        </h4>
        <div
          key={contactId ?? selectedId}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2 pr-1 text-xs"
        >
          {selected && (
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
          )}
          <p className="leading-relaxed normal-case text-phosphor-dim">
            {selected?.description ?? unavailable}
          </p>
          {selected && (
            <dl className="mt-2 grid gap-2 text-[11px]">
              <div>
                <dt className="text-[10px] text-phosphor-dim">CIVILIZATION / POINTS OF INTEREST</dt>
                <dd className="mt-1 text-xs leading-5">
                  {selected.civilization?.replaceAll('_', ' ')} ·{' '}
                  {selected.bodies.flatMap((b) => b.settlements ?? []).length} settlements
                </dd>
                <dd className="mt-1 text-xs leading-5 normal-case text-phosphor-dim">
                  {selected.bodies
                    .flatMap((b) =>
                      (b.settlements ?? []).filter((c) => c.kind === 'capital').map((c) => c.name),
                    )
                    .concat(
                      (selected.stations ?? [])
                        .filter((s) => s.type !== 'surface')
                        .map((s) => s.name),
                    )
                    .join(' / ') || 'Uninhabited survey worlds'}
                </dd>
              </div>
            </dl>
          )}
        </div>
        {selected && anchor && selectedId !== current && (
          <p aria-live="polite" className="pt-1 text-xs text-instrument">
            {target ? `${approach} ${target.contact.name}` : `${anchor.name} approach`}
          </p>
        )}
        {error ? (
          <p role="alert" className="py-1 text-xs text-instrument">
            {error}
          </p>
        ) : (
          selected && (
            <p className="py-1 text-[11px] normal-case text-phosphor-dim">
              {unavailable ??
                (target
                  ? `Exit near ${target.body.name} and continue in Sublight.`
                  : 'Select a local contact to continue on autopilot after the jump.')}
            </p>
          )
        )}
        <InstrumentButton
          primary={!unavailable}
          disabled={Boolean(unavailable)}
          onClick={() => {
            if (!selected || exploration.awaitingJumpClearance) return;
            exploration.selectDestination(selected.id);
            session.startAutomaticJump(target?.contact.id);
          }}
          className="mt-1 w-full"
        >
          {target ? 'Engage autopilot' : 'Engage hyperdrive'} <span aria-hidden="true">↗</span>
        </InstrumentButton>
      </aside>
    </section>
  );
}
