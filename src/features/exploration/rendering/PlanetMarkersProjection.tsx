import { useFrame } from '@react-three/fiber';
import { type RefObject, useState } from 'react';
import { PerspectiveCamera } from 'three';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import { PlanetMarkerProjector } from '@/features/exploration/planetMarkers';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function PlanetMarkersProjection({
  session,
  markersRef,
  getImpactPoint,
}: {
  session: FlightSession;
  markersRef: RefObject<NavigationMarkerView | null>;
  getImpactPoint: () => Readonly<{ x: number; y: number }> | null;
}) {
  const [projector] = useState(() => new PlanetMarkerProjector(GAME_CONFIG.planetMarkers));
  useFrame(({ camera, size }) => {
    const view = markersRef.current;
    if (!view) return;
    const exploration = useExplorationStore.getState();
    if (
      exploration.overlay ||
      exploration.departure ||
      session.exploration.jump.busy ||
      !(camera instanceof PerspectiveCamera)
    ) {
      view.hide();
      return;
    }
    const { world, navigation } = session.exploration;
    const flight = useFlightStore.getState();
    const flying = flight.phase === 'flying';
    const action = flight.contextAction;
    // FlightWorld has already updated the rendered camera and origin for this frame.
    const markers = projector.sample(
      world,
      session.position,
      camera,
      session.origin.position,
      size,
      {
        selectedId: navigation.targetId,
        suggestedId: flying && action?.kind === 'target' ? action.targetId : null,
        showNearby: flying,
        impactPoint: getImpactPoint(),
        instrumentInset: view.getInstrumentInset(),
      },
    );
    view.present(markers, exploration.chart.bodies, size);
  }, -1);
  return null;
}
