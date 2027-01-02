import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { CollisionReadout } from '@/features/flight/components/CollisionReadout';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import type { MapDestination } from '../mapContacts';
import { MapSearch } from './MapSearch';

function MapFlightStatus({ session }: { session: FlightSession }) {
  const phase = useFlightStore((state) => state.phase);
  const { speed, distance } = useFlightStore((state) => state.telemetry);
  const [startDistance] = useState(distance);
  const flown = Math.max(0, Math.round(distance - startDistance));
  const guided = session.autopilotActive;
  if (phase === 'paused' && !session.multiplayer.enabled)
    return <span className="ml-auto text-sm tracking-wider text-instrument">Flight paused</span>;

  return (
    <section
      aria-label="Flight status"
      className="ml-auto flex items-center gap-3 whitespace-nowrap text-sm tracking-wide"
    >
      <span className={guided ? 'text-phosphor' : 'text-phosphor-dim'}>
        {guided ? 'Autopilot' : 'Manual'}
      </span>
      <span className="min-w-[9ch] text-right text-copy">{Math.round(speed)} m/s</span>
      <span
        className="min-w-[13ch] text-right text-phosphor-dim"
        title="Distance since opening the map"
      >
        {/* Whole metres always use comma grouping. Avoid loading locale data on the first chart. */}
        {String(flown).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} m flown
      </span>
    </section>
  );
}

export function MapDialog({
  session,
  embedded,
  children,
  onSelect,
}: {
  session: FlightSession;
  embedded: boolean;
  children: ReactNode;
  onSelect: (destination: MapDestination) => void;
}) {
  const { exploration } = session;
  const error = useExplorationStore((state) => state.error);
  const panel = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const element = panel.current;
    element?.querySelector('input')?.focus({ preventScroll: true });
    return () => {
      if (document.activeElement !== document.body && !element?.contains(document.activeElement))
        return;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      className={`pointer-events-auto font-mono normal-case text-copy [text-shadow:none] ${embedded ? 'min-h-0 flex-1' : 'absolute inset-0 z-40 bg-space'}`}
    >
      <section
        ref={panel}
        tabIndex={-1}
        {...(embedded ? {} : { role: 'dialog', 'aria-modal': true })}
        aria-labelledby="map-title"
        className="deck-backdrop mx-auto flex h-full w-full max-w-[1920px] flex-col overflow-hidden outline-none"
      >
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-3 bg-space has-[section]:border-b has-[section]:border-instrument/50 has-[section]:py-1">
          <CollisionReadout active mapEscapes={query ? 2 : 1} />
        </div>
        <header className="relative z-30 flex shrink-0 flex-wrap items-center gap-x-[2vw] gap-y-2 border-b border-line/75 bg-space/60 px-[2vw] py-[clamp(8px,1.4vh,16px)]">
          <h2
            id="map-title"
            className="flex items-center gap-3 font-sans text-xl font-semibold tracking-tight"
          >
            <Icon name="orbit" className="size-7 text-phosphor" />
            <span className="max-[930px]:sr-only">Navigation map</span>
          </h2>
          <div className="min-w-52 flex-1">
            <MapSearch
              query={query}
              setQuery={setQuery}
              exploration={exploration}
              onSelect={onSelect}
              returnFocus={() => panel.current?.focus({ preventScroll: true })}
            />
          </div>
          {(!embedded || session.multiplayer.enabled) && <MapFlightStatus session={session} />}
          <InstrumentButton
            variant="quiet"
            aria-label="Close map"
            aria-keyshortcuts="M Escape"
            onClick={exploration.closeMap}
          >
            Close{' '}
            <kbd className="rounded-sm border border-line px-1.5 py-0.5 font-mono text-xs text-copy">
              M / ESC
            </kbd>
          </InstrumentButton>
        </header>
        {error && (
          <p role="alert" className="px-[2vw] py-1 text-xs text-instrument">
            {error}
          </p>
        )}
        {children}
      </section>
    </div>
  );
}
