import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { ExplorationSession } from '@/features/exploration/ExplorationSession';
import type { MapView } from '@/stores/explorationStore';

const views = [
  ['galaxy', 'Galaxy'],
  ['local', 'Local system'],
  ['planetary', 'Planet'],
] as const;

export function MapDialog({
  view,
  exploration,
  children,
}: {
  view: MapView;
  exploration: ExplorationSession;
  children: ReactNode;
}) {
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
  // A contact can switch views and remove the focused button along with the old chart.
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
          <h2 id="map-title" className="mr-3 text-xl font-bold tracking-widest">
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
          <InstrumentButton
            aria-label="Close map"
            aria-keyshortcuts="M Escape"
            onClick={exploration.closeMap}
            className="ml-auto"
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
