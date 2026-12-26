import { useMemo } from 'react';
import { instrumentButtonClassName } from '@/components/ui/InstrumentButton';
import { type NavigationContact, navigationContacts } from '@/engine/navigation/contacts';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { Position3, StarSystemDefinition } from '@/engine/world/worldTypes';
import { MapHeading } from '@/features/exploration/components/MapHeading';
import { useExplorationStore } from '@/stores/explorationStore';

export function formatDistance(metres: number) {
  return metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;
}
export function formatBearing(bearing: number | null) {
  return bearing === null ? '—' : `${String(Math.round(bearing) % 360).padStart(3, '0')}°`;
}
export function bodyLabel(body: Pick<NavigationContact, 'kind' | 'stationType'>) {
  if (body.kind === 'capital') return 'Capital';
  if (body.kind === 'city') return 'Regional city';
  if (body.kind === 'outpost') return 'Outpost';
  if (body.kind === 'station') {
    if (!body.stationType) return 'Station';
    return {
      orbital: 'Orbital gateway',
      industrial: 'Industrial station',
      research: 'Research station',
      trading: 'Trading outpost',
      surface: 'Spaceport',
    }[body.stationType];
  }
  if (body.kind === 'landing-zone') return 'Landing zone';
  if (body.kind === 'surface-poi') return 'Surface landmark';
  return body.kind === 'gas-giant'
    ? 'Gas giant'
    : body.kind === 'rocky'
      ? 'Planet'
      : body.kind === 'star'
        ? 'Star'
        : 'Moon';
}

export interface SystemChartProps {
  system: StarSystemDefinition;
  preview: boolean;
  targetId: string | null;
  onSelect: (id: string | null) => void;
}

export function LocalSystemMap({ system, preview, targetId, onSelect }: SystemChartProps) {
  const contacts = useMemo(
    () => navigationContacts(system).filter((contact) => !contact.surface),
    [system],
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
  const range =
    Math.max(1, ...bodies.map((body) => Math.hypot(body.position[0], body.position[2]))) * 1.2;
  const project = (position: Position3) =>
    [50 + (position[0] / range) * 42, 50 + (position[2] / range) * 42] as const;
  const marker = (body: NavigationContact) => {
    const position = bodies.find((candidate) => candidate.id === body.id)?.position ?? [0, 0, 0];
    const direct = project(position);
    if (body.kind === 'station') {
      const parent = bodies.find((p) => p.id === body.parentId);
      const base = project(parent?.position ?? position);
      return [base[0] + 8, base[1] + 7] as const;
    }
    if (body.kind !== 'moon') return direct;
    const parent = bodies.find((candidate) => candidate.id === body.parentId)?.position ?? [
      0, 0, 0,
    ];
    const base = project(parent);
    const dx = position[0] - parent[0],
      dz = position[2] - parent[2];
    const length = Math.max(1, Math.hypot(dx, dz));
    return [base[0] + (dx / length) * 7, base[1] + (dz / length) * 7] as const;
  };
  const player = live && project(live.ship);
  return (
    <section
      aria-label="Local system chart"
      className="row-span-4 grid min-w-0 grid-rows-subgrid border-r border-line px-3 xl:px-5"
    >
      <MapHeading
        label="Local"
        name={system.name}
        detail={`${preview ? 'Preview / ' : ''}${contacts.length} contacts`}
      />
      <div
        data-map-view="local"
        className="grid [container-type:size] place-items-center overflow-hidden border border-line crt-grid bg-[#030905]"
      >
        <div className="relative aspect-square w-[min(100cqh,100cqw)]">
          <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" aria-hidden="true">
            {[12, 24, 36, 46].map((radius) => (
              <circle
                key={radius}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="#73f59b"
                strokeOpacity="0.28"
                strokeWidth="0.2"
              />
            ))}
            <path d="M50 0V100M0 50H100" stroke="#73f59b" strokeOpacity="0.3" strokeWidth="0.2" />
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
                    stroke="#73f59b"
                    strokeOpacity="0.13"
                    strokeWidth="0.15"
                    strokeDasharray="0.5 1"
                  />
                );
              })}
          </svg>
          {contacts.map((body) => {
            const location = marker(body);
            return (
              <button
                key={body.id}
                type="button"
                aria-label={`Chart ${preview ? 'preview' : 'target'} ${body.name}`}
                aria-pressed={targetId === body.id}
                onClick={() => onSelect(body.id)}
                style={{
                  left: `${location[0]}%`,
                  top: `${location[1]}%`,
                }}
                className={`group absolute grid size-6 -translate-1/2 cursor-pointer place-items-center border border-transparent hover:z-10 hover:border-current focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-pressed:border-current aria-pressed:bg-current/10 ${body.kind === 'star' || body.kind === 'station' ? 'text-instrument' : 'text-phosphor'}`}
              >
                <span
                  className={`rounded-full border border-current ${body.kind === 'star' ? 'size-3 bg-current/30' : body.kind === 'moon' ? 'size-1 bg-current' : 'size-2'}`}
                />
                <span
                  className={`pointer-events-none absolute ${body.kind === 'star' || location[1] < 14 ? 'top-full' : 'bottom-full'} whitespace-nowrap bg-console/85 px-1 text-[11px] text-phosphor-dim group-hover:block group-hover:text-white group-focus-visible:block ${body.kind === 'moon' || body.kind === 'station' ? 'hidden' : ''}`}
                >
                  {body.name}
                </span>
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
      <div className="flex items-center justify-between gap-3 py-2">
        <p className="text-[11px] leading-relaxed text-phosphor-dim">
          {!preview && <span className="text-instrument">▲ Ship · </span>}Select a planet or moon
        </p>
        <button
          type="button"
          onClick={() => onSelect(null)}
          disabled={!targetId}
          className={`${instrumentButtonClassName} shrink-0`}
        >
          {preview ? 'Clear preview' : 'Clear target'}
        </button>
      </div>
      <aside className="flex min-h-0 flex-col" aria-label="Local celestial bodies">
        <h4 className="flex justify-between border-y border-line py-2 text-[11px] tracking-widest text-phosphor-dim">
          <span>Contact / class</span>
          {live && <span>Surface range</span>}
        </h4>
        <div className="grid min-h-0 gap-1 overflow-y-auto overscroll-contain py-2 pr-1">
          {contacts.map((body) => (
            <button
              key={body.id}
              type="button"
              aria-label={`${preview ? 'Preview' : 'Target'} ${body.name}`}
              aria-pressed={targetId === body.id}
              onClick={() => onSelect(body.id)}
              className="flex cursor-pointer items-center justify-between gap-3 border border-line px-3 py-2 text-left hover:border-phosphor/60 focus-visible:outline-2 focus-visible:outline-focus aria-pressed:border-phosphor aria-pressed:bg-phosphor/10"
            >
              <span className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-xs text-phosphor">{body.name}</span>
                <span className="font-mono text-[11px] uppercase tracking-wider text-phosphor-dim">
                  {bodyLabel(body)}
                  {body.parentId && body.kind === 'moon'
                    ? ` / ${system.bodies.find((parent) => parent.id === body.parentId)?.name}`
                    : ''}
                </span>
              </span>
              {live && (
                <span className="whitespace-nowrap font-mono text-[12px] text-instrument">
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
    </section>
  );
}
