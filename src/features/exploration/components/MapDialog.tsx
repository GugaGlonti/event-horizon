import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { CollisionReadout } from '@/features/flight/components/CollisionReadout';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';
import type { MapDestination } from '../mapContacts';
import { MapSearch } from './MapSearch';

function MapFlightStatus({ session }: { session: FlightSession }) {
  const phase = useFlightStore((state) => state.phase);
  const mode = useFlightStore((state) => state.flightMode);
  const { speed, distance } = useFlightStore((state) => state.telemetry);
  const [startDistance] = useState(distance);
  const flown = Math.max(0, Math.round(distance - startDistance));
  const guided = session.autopilotActive;
  if (phase === 'paused' && !session.multiplayer.enabled)
    return <span className="ml-auto text-sm tracking-wider text-instrument">Flight paused</span>;

  return (
    <section
      aria-label="Flight status"
      className="ml-auto flex items-baseline gap-3 whitespace-nowrap text-sm tracking-wider"
    >
      <span className={guided ? 'text-phosphor' : 'text-phosphor-dim'}>
        {guided ? 'Autopilot' : mode === 'combat' ? 'Combat' : 'Sublight'}
      </span>
      <span className="min-w-[9ch] text-right text-instrument">{Math.round(speed)} m/s</span>
      <span
        className="min-w-[15ch] text-right text-phosphor-dim"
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
  children,
  onSelect,
}: {
  session: FlightSession;
  children: ReactNode;
  onSelect: (destination: MapDestination) => void;
}) {
  const { exploration } = session;
  const panel = useRef<HTMLElement>(null);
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
    <div className="phosphor-glow pointer-events-auto absolute inset-0 z-40 grid place-items-center bg-[#020603]/25 p-3 xl:p-6 font-mono uppercase text-phosphor">
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-title"
        className="flex outline-none h-full max-h-[920px] w-full max-w-[1560px] flex-col overflow-hidden border border-phosphor/60 bg-console shadow-[0_0_60px_#0009]"
      >
        <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-phosphor/60 bg-phosphor/5 px-4 py-2 xl:py-3">
          <h2 id="map-title" className="mr-3 text-xl font-bold tracking-widest max-[980px]:sr-only">
            Navigation map
          </h2>
          <div className="flex min-w-0 flex-1 justify-center">
            <CollisionReadout active inMap />
          </div>
          <MapFlightStatus session={session} />
          <InstrumentButton
            aria-label="Close map"
            aria-keyshortcuts="M Escape"
            onClick={exploration.closeMap}
          >
            Close <kbd className="text-phosphor-dim">M / ESC</kbd>
          </InstrumentButton>
          <MapSearch
            exploration={exploration}
            onSelect={onSelect}
            returnFocus={() => panel.current?.focus({ preventScroll: true })}
          />
        </header>
        {children}
      </section>
    </div>
  );
}
