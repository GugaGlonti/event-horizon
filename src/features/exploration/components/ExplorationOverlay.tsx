import { GalaxyMap } from '@/features/exploration/components/GalaxyMap';
import { LocalSystemMap } from '@/features/exploration/components/LocalSystemMap';
import { MapDialog } from '@/features/exploration/components/MapDialog';
import { PlanetaryMap } from '@/features/exploration/components/PlanetaryMap';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';

export function ExplorationOverlay({ session }: { session: FlightSession }) {
  const overlay = useExplorationStore((state) => state.overlay);
  if (!overlay) return null;
  return (
    <MapDialog view={overlay} exploration={session.exploration}>
      {overlay === 'galaxy' ? (
        <GalaxyMap session={session} />
      ) : (
        <div className="grid h-full min-h-[536px] grid-cols-2 grid-rows-[auto_minmax(0,1fr)_auto_clamp(154px,24svh,214px)] py-4">
          <LocalSystemMap session={session} />
          <PlanetaryMap session={session} />
        </div>
      )}
    </MapDialog>
  );
}
