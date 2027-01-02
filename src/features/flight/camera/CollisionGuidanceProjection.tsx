import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { PerspectiveCamera } from 'three';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import type { FlightPathView } from '@/features/flight/components/FlightPath';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function CollisionGuidanceProjection({
  session,
  guidanceRef,
  pathRef,
}: {
  session: FlightSession;
  pathRef: RefObject<FlightPathView | null> | undefined;
  guidanceRef: RefObject<CollisionGuidanceView | null>;
}) {
  // Sample after FlightWorld (-2) and before navigation markers (-1).
  useFrame(({ camera, size }) => {
    const view = guidanceRef.current;
    if (!(camera instanceof PerspectiveCamera)) return;
    const path = pathRef?.current;
    if (!view) {
      path?.project(camera, size, null);
      return;
    }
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
      (session.controller.flightLocked && !session.stationReadout.approach) ||
      session.controller.surface.phase !== 'flying' ||
      flight.cameraMode === 'rear' ||
      flight.cameraMode === 'cinematic'
    ) {
      view.hide(path?.project(camera, size, null) ?? null);
      return;
    }
    view.present(session, camera, size, flight.cameraMode, path);
  }, -1.5);
  return null;
}
