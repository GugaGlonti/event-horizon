import { useDeferredValue, useMemo, useState, useSyncExternalStore } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { navigationContacts } from '@/engine/navigation/contacts';
import type { FlightSession } from '@/features/flight/FlightSession';
import { ContactStrip, MapLeads } from '@/features/story/MissionContacts';
import { type MapView, useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { usePlanetaryStore } from '@/stores/planetaryStore';
import { useStationStore } from '@/stores/stationStore';
import { surveyBody } from '../globeProjection';
import type { MapDestination } from '../mapContacts';
import { useCourseWeather } from './ApproachForecast';
import { GalaxyMap } from './GalaxyMap';
import { LocalSystemMap } from './LocalSystemMap';
import { MapCourse } from './MapCourse';
import { MapDialog } from './MapDialog';
import type { Chart, ChartLayout } from './MapPanel';
import { PlanetaryMap } from './PlanetaryMap';

export function ExplorationOverlay({ session }: { session: FlightSession }) {
  const view = useExplorationStore((state) => state.overlay);
  const menu = useFlightStore((state) => state.pauseMenuOpen);
  if (!view || menu) return null;
  return <MapCharts session={session} view={view} />;
}

export function MapCharts({
  session,
  view,
  embedded = false,
}: {
  session: FlightSession;
  view: MapView;
  embedded?: boolean;
}) {
  // Focus the search field immediately. Defer only the initial chart mount.
  const chartsReady = useDeferredValue(true, false);
  const { exploration } = session;
  useSyncExternalStore(session.fleet.subscribe, session.fleet.getSnapshot);
  useStationStore((s) => s.readout?.phase);
  const leads = session.storyContacts();
  const galaxy = exploration.canOpenMap('galaxy');
  const current = exploration.world.definition;
  const activeTarget = useExplorationStore((state) => state.navigation.targetId);
  // Changing the chart never changes the navigation lock or the plotted course.
  const [expanded, setExpanded] = useState<Chart | null>(null);
  const layout: ChartLayout = { expanded, show: setExpanded };
  const [selection, setSelection] = useState<MapDestination | null>(() => {
    const { destinationId } = useExplorationStore.getState();
    return view === 'galaxy' && destinationId ? { systemId: destinationId, contactId: null } : null;
  });
  const system = exploration.systems.find((entry) => entry.id === selection?.systemId) ?? current;
  const preview = system.id !== current.id;
  const targetId = selection ? selection.contactId : activeTarget;
  const courseWeather = useCourseWeather(session, system, targetId);
  const nearbyId = usePlanetaryStore((state) => (selection ? undefined : state.readout?.bodyId));
  const body = useMemo(() => surveyBody(system, targetId, nearbyId), [system, targetId, nearbyId]);
  function chooseSearchResult(destination: MapDestination) {
    const { systemId, contactId } = destination;
    if (systemId === current.id && contactId) exploration.selectTarget(contactId);
    setSelection(destination);
    if (!expanded) return;
    const result = exploration.systems.find((entry) => entry.id === systemId);
    const surface =
      result && contactId && navigationContacts(result).find((c) => c.id === contactId)?.surface;
    setExpanded(!contactId ? 'galaxy' : surface ? 'planet' : 'local');
  }
  const contacts = {
    system,
    preview,
    targetId,
    onSelect: (id: string | null) => {
      if (!preview) exploration.selectTarget(id);
      setSelection({ systemId: system.id, contactId: id });
    },
  };
  return (
    <MapDialog session={session} onSelect={chooseSearchResult} embedded={embedded}>
      <MapLeads.Provider value={leads}>
        <ContactStrip session={session} />
        <nav
          aria-label="Map views"
          className="mx-[2vw] flex shrink-0 items-center gap-5 border-b border-line/60"
        >
          <InstrumentButton
            variant="section"
            aria-pressed={!expanded}
            onClick={() => setExpanded(null)}
          >
            Overview
          </InstrumentButton>
          {galaxy && (
            <InstrumentButton
              variant="section"
              aria-pressed={expanded === 'galaxy'}
              onClick={() => setExpanded('galaxy')}
            >
              Galaxy
            </InstrumentButton>
          )}
          <InstrumentButton
            variant="section"
            aria-pressed={expanded === 'local'}
            onClick={() => setExpanded('local')}
          >
            Local system
          </InstrumentButton>
          <InstrumentButton
            variant="section"
            aria-pressed={expanded === 'planet'}
            disabled={!body}
            title={body?.name ?? 'Select a planet or moon first'}
            onClick={() => setExpanded('planet')}
          >
            Planet
          </InstrumentButton>
          {preview && (
            <InstrumentButton
              variant="quiet"
              className="ml-auto"
              onClick={() => {
                setSelection(null);
                if (expanded) setExpanded('local');
              }}
            >
              ← Return to {current.name}
            </InstrumentButton>
          )}
        </nav>
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain [contain:layout]">
          {chartsReady && (
            // Keep each chart mounted so expansion preserves globe rotation, focus and selection.
            <div
              className={
                expanded
                  ? 'h-full'
                  : `grid h-full min-h-[370px] grid-rows-[auto_minmax(155px,1.2fr)_auto_minmax(115px,1fr)] px-[.55vw] py-[clamp(8px,1.5vh,22px)] ${galaxy ? 'min-w-[760px] grid-cols-[1fr_1fr_1.12fr]' : 'min-w-[560px] grid-cols-2'}`
              }
            >
              {galaxy && (
                <GalaxyMap
                  session={session}
                  selected={system}
                  layout={layout}
                  onSelect={(systemId) => setSelection({ systemId, contactId: null })}
                />
              )}
              <LocalSystemMap key={system.id} {...contacts} layout={layout} survey={body} />
              <PlanetaryMap
                session={session}
                courseWeather={courseWeather}
                {...contacts}
                body={body}
                layout={layout}
              />
            </div>
          )}
        </div>
      </MapLeads.Provider>
      <MapCourse
        session={session}
        courseWeather={courseWeather}
        system={system}
        preview={preview}
        targetId={targetId}
      />
    </MapDialog>
  );
}
