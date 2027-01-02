import { useEffect, useEffectEvent, useMemo } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { arrivalTarget, navigationContacts } from '@/engine/navigation/contacts';
import { stationForTarget } from '@/engine/stations/stationTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { formatRouteTime } from '@/features/flight/flightInstruments';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useStationStore } from '@/stores/stationStore';
import type { CourseWeather } from './ApproachForecast';
import type { SystemChartProps } from './LocalSystemMap';
import { DestinationWeather, SiteIndicator } from './WeatherIndicators';

export function MapCourse({
  session,
  courseWeather,
  system,
  preview,
  targetId,
}: Omit<SystemChartProps, 'onSelect'> & { session: FlightSession; courseWeather: CourseWeather }) {
  const phase = useExplorationStore((state) => state.jump.phase);
  const ready = useFlightStore((state) => state.rendererReady);
  const empty = useFlightStore((state) => state.telemetry.fuel <= 0);
  const connection = useMultiplayerStore((state) => state.status);
  const docked = useStationStore((state) =>
    state.readout?.phase === 'landed' ? state.readout.stationId : null,
  );
  const contact = useMemo(() => {
    if (!targetId) return null;
    return preview
      ? arrivalTarget(system, targetId)?.contact
      : navigationContacts(system).find((entry) => entry.id === targetId);
  }, [system, preview, targetId]);
  const station = stationForTarget(system.stations, targetId);
  const parent =
    contact?.surface || contact?.kind === 'station'
      ? system.bodies.find((body) => body.id === contact.parentId)
      : null;
  const path = [system.name, parent?.name, contact?.name].filter(Boolean).join(' → ');
  const action = station || contact?.landable ? 'Land' : 'Hold position';
  const plan = preview
    ? contact
      ? `Hyperspace → ${action}`
      : 'Hyperspace → Manual flight'
    : `Autopilot → ${action}`;
  function unavailable() {
    if (session.visit?.access.away) return 'Return to the pilot seat to engage autopilot';
    if (!ready) return 'Preparing the flight deck…';
    if (session.multiplayer.enabled && connection !== 'online') return 'Waiting for connection';
    if (empty) return 'Fuel depleted';
    if (preview && phase !== 'IDLE') return 'Hyperdrive cooling down';
    if (targetId && !contact) return 'Choose a world or station, or clear the preview';
    if (!preview && !contact) return 'Select a destination';
    if (!preview && station?.id === docked) return 'Already landed here';
    return null;
  }
  const reason = unavailable();
  const go = () => {
    if (!reason) session.goToMapDestination(system.id, targetId);
  };
  const confirmCourse = useEffectEvent(go);

  useEffect(() => {
    // A pointer selection can leave focus on the document or a chart marker.
    // Keep native Enter behavior on search, menu actions and chart controls.
    function confirm(event: KeyboardEvent) {
      if (
        event.key !== 'Enter' ||
        (event.target instanceof Element &&
          event.target.closest('button:not([data-map-choice]), input, textarea, select')) ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      event.preventDefault();
      if (!event.repeat) confirmCourse();
    }
    window.addEventListener('keydown', confirm);
    return () => window.removeEventListener('keydown', confirm);
  }, []);

  return (
    <footer className="grid shrink-0 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_auto] items-center gap-5 border-t border-line bg-space/85 px-[2vw] py-[clamp(8px,1.4vh,16px)] xl:gap-8">
      <div>
        <p className="mb-1 text-xs uppercase tracking-[.16em] text-phosphor-dim">Destination</p>
        <p
          id="map-destination"
          aria-live="polite"
          className="font-sans text-base font-semibold text-copy"
        >
          {path}
        </p>
        {courseWeather ? (
          <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-phosphor-dim">
            Now <SiteIndicator reading={courseWeather.now} compact />
            {courseWeather.arrival && courseWeather.report && (
              <>
                <span>→ ETA {formatRouteTime(courseWeather.report.eta)}</span>
                <SiteIndicator reading={courseWeather.arrival} compact />
                {courseWeather.report.risk.high && (
                  <strong className="text-instrument">SHEAR</strong>
                )}
              </>
            )}
          </span>
        ) : (
          contact && <DestinationWeather system={system} id={contact.id} />
        )}
      </div>
      <InstrumentButton
        aria-label="GO"
        aria-keyshortcuts="Enter"
        aria-describedby="map-destination map-plan"
        primary={!reason}
        disabled={!!reason}
        onClick={go}
        className="col-start-3 row-start-1 min-h-11 w-36 gap-4 xl:w-48"
      >
        <span className="text-xl tracking-widest">GO</span>
        <kbd className="border border-current/50 px-1.5 py-0.5 text-[11px]">Enter ↵</kbd>
      </InstrumentButton>
      <div>
        <p className="mb-1 text-xs uppercase tracking-[.16em] text-phosphor-dim">Flight plan</p>
        <p
          id="map-plan"
          aria-live="polite"
          className={`text-sm ${reason ? 'text-instrument' : 'text-phosphor'}`}
        >
          {reason ?? plan}
        </p>
      </div>
    </footer>
  );
}
