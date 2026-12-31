import { useDeferredValue, useState, useSyncExternalStore } from 'react';
import { GalaxyMap } from '@/features/exploration/components/GalaxyMap';
import { LocalSystemMap } from '@/features/exploration/components/LocalSystemMap';
import { MapCourse } from '@/features/exploration/components/MapCourse';
import { MapDialog } from '@/features/exploration/components/MapDialog';
import { PlanetaryMap } from '@/features/exploration/components/PlanetaryMap';
import type { FlightSession } from '@/features/flight/FlightSession';
import { ContactStrip, MapLeads } from '@/features/story/MissionContacts';
import { type MapView, useExplorationStore } from '@/stores/explorationStore';
import { useStationStore } from '@/stores/stationStore';
import type { MapDestination } from '../mapContacts';

export function ExplorationOverlay({ session }: { session: FlightSession }) {
  const overlay = useExplorationStore((state) => state.overlay);
  if (!overlay) return null;
  return <MapCharts session={session} view={overlay} />;
}

function MapCharts({ session, view }: { session: FlightSession; view: MapView }) {
  // Focus the search field and install the dialog controls immediately. Build
  // the chart grid (including the second WebGL canvas) at interruptible priority,
  // outside the key event's synchronous focus/layout pass. Only defer mounting,
  // never a target, a course selection or a subsequent chart update.
  const chartsReady = useDeferredValue(true, false);
  const { exploration } = session;
  useSyncExternalStore(session.fleet.subscribe, session.fleet.getSnapshot);
  useStationStore((s) => s.readout?.phase);
  const leads = session.storyContacts();
  const galaxy = exploration.canOpenMap('galaxy');
  const current = exploration.world.definition;
  const activeTarget = useExplorationStore((state) => state.navigation.targetId);
  // Browsing is scoped to this dialog. Only starting a route replaces an active departure.
  const [selection, setSelection] = useState<{
    systemId: string | null;
    contactId: string | null;
  } | null>(() => {
    const { destinationId } = useExplorationStore.getState();
    return view === 'galaxy' && destinationId ? { systemId: destinationId, contactId: null } : null;
  });
  const selected = exploration.systems.find((system) => system.id === selection?.systemId);
  const system = selected ?? current;
  const preview = system.id !== current.id;
  function selectDestination({ systemId, contactId }: MapDestination) {
    if (systemId === current.id && contactId) exploration.selectTarget(contactId);
    setSelection({ systemId, contactId });
  }
  const chart = {
    system,
    preview,
    targetId: selection ? selection.contactId : activeTarget,
    onSelect: (id: string | null) => {
      if (!preview) exploration.selectTarget(id);
      setSelection({ systemId: system.id, contactId: id });
    },
  };
  return (
    <MapDialog session={session} onSelect={selectDestination}>
      <MapLeads.Provider value={leads}>
        <ContactStrip session={session} />
        <div className="min-h-0 flex-1 overflow-auto overscroll-contain [contain:layout]">
          {chartsReady && (
            <div
              className={`grid h-full min-h-[490px] grid-rows-[auto_minmax(200px,1fr)_auto_clamp(156px,25svh,248px)] py-3 ${galaxy ? 'min-w-[900px] grid-cols-[1fr_1fr_1.12fr]' : 'grid-cols-2'}`}
            >
              {galaxy && (
                <GalaxyMap
                  session={session}
                  selected={selected}
                  onSelect={(systemId) => selectDestination({ systemId, contactId: null })}
                />
              )}
              <LocalSystemMap key={system.id} {...chart} />
              <PlanetaryMap session={session} {...chart} followShip={!selection} />
            </div>
          )}
        </div>
      </MapLeads.Provider>
      <MapCourse session={session} system={system} preview={preview} targetId={chart.targetId} />
    </MapDialog>
  );
}
