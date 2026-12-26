import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { MapView } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const views = [
  ['galaxy', 'Galaxy'],
  ['local', 'Local system'],
] as const;

// This stays mounted across chart changes. Only the readout needs the 10 Hz flight updates.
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
        {flown.toLocaleString('en-US')} m flown
      </span>
    </section>
  );
}

export function MapDialog({
  view,
  session,
  children,
}: {
  view: MapView;
  session: FlightSession;
  children: ReactNode;
}) {
  const { exploration } = session;
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const element = panel.current;
    return () => {
      if (document.activeElement !== document.body && !element?.contains(document.activeElement))
        return;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    panel.current
      ?.querySelector<HTMLButtonElement>(`[data-map-view="${view}"]`)
      ?.focus({ preventScroll: true });
  }, [view]);

  return (
    <div className="phosphor-glow pointer-events-auto absolute inset-0 z-40 grid place-items-center bg-[#020603e8] px-8 py-4 font-mono uppercase text-phosphor">
      <section
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-title"
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const elements =
            panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
          const first = elements?.[0],
            last = elements?.[elements.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        className="flex h-[min(810px,calc(100svh-32px))] w-full max-w-6xl flex-col overflow-hidden border border-phosphor/60 bg-console shadow-[0_0_60px_#0009]"
      >
        <header className="flex shrink-0 flex-wrap items-center gap-4 border-b border-phosphor/60 bg-phosphor/5 px-8 py-4">
          <h2 id="map-title" className="mr-3 text-xl font-bold tracking-widest max-[960px]:sr-only">
            Navigation map
          </h2>
          <fieldset className="flex min-w-0 gap-2" aria-label="Map view">
            {views.map(([id, label]) => (
              <InstrumentButton
                key={id}
                data-map-view={id}
                aria-pressed={id === view}
                disabled={!exploration.canOpenMap(id)}
                onClick={() => exploration.openMap(id)}
              >
                {label}
              </InstrumentButton>
            ))}
          </fieldset>
          <MapFlightStatus session={session} />
          <InstrumentButton
            aria-label="Close map"
            aria-keyshortcuts="M Escape"
            onClick={exploration.closeMap}
          >
            Close <kbd className="text-phosphor-dim">M / ESC</kbd>
          </InstrumentButton>
        </header>
        <div
          key={view}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
        >
          {children}
        </div>
      </section>
    </div>
  );
}
