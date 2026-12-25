import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { PerspectiveCamera } from 'three';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function CollisionGuidanceProjection({
  session,
  guidanceRef,
}: {
  session: FlightSession;
  guidanceRef: RefObject<CollisionGuidanceView | null>;
}) {
  // Sample after FlightWorld (-2) and before navigation markers (-1).
  useFrame(({ camera, size }) => {
    const view = guidanceRef.current;
    if (!view) return;
    const flight = useFlightStore.getState();
    const exploration = useExplorationStore.getState();
    const player = session.combat.simulation.player;
    if (
      !session.collisionForecast ||
      flight.phase !== 'flying' ||
      exploration.overlay ||
      exploration.departure ||
      session.exploration.jump.busy ||
      player.health.destroyed ||
      player.transferring ||
      session.controller.flightLocked ||
      session.controller.surface.phase !== 'flying' ||
      !(camera instanceof PerspectiveCamera)
    ) {
      view.hide();
      return;
    }
    view.present(session, camera, size, flight.cameraMode);
  }, -1.5);
  return null;
}
