import type { RefObject } from 'react';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import { PlanetMarkersProjection } from '@/features/exploration/rendering/PlanetMarkersProjection';
import { CollisionGuidanceProjection } from '@/features/flight/camera/CollisionGuidanceProjection';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import { FlightWorld } from '@/features/flight/components/FlightWorld';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { RemotePilotProjection } from '@/features/multiplayer/RemotePilotProjection';

export default function SpaceScene({
  session,
  markersRef,
  guidanceRef,
}: {
  session: FlightSession;
  markersRef: RefObject<NavigationMarkerView | null>;
  guidanceRef: RefObject<CollisionGuidanceView | null>;
}) {
  return (
    <SceneCanvas
      shadows="soft"
      onReady={session.markReady}
      label="Interactive galaxy exploration environment"
      cameraSettings={{
        position: [...GAME_CONFIG.camera.chaseOffset],
        fov: GAME_CONFIG.camera.chaseFov,
        near: GAME_CONFIG.camera.near,
        far: GAME_CONFIG.camera.far,
      }}
    >
      <FlightWorld session={session} />
      <CollisionGuidanceProjection session={session} guidanceRef={guidanceRef} />
      <PlanetMarkersProjection
        session={session}
        markersRef={markersRef}
        getImpactPoint={() => guidanceRef.current?.impactPoint ?? null}
      />
      <RemotePilotProjection session={session} />
    </SceneCanvas>
  );
}
