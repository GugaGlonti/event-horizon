import { Profiler, type ReactNode, type RefObject, useMemo } from 'react';
import {
  createFlightLighting,
  type FlightLighting,
  FlightLightingContext,
} from '@/engine/rendering/flightLighting';
import { renderDiagnostics } from '@/engine/rendering/renderDiagnostics';
import { SceneCanvas } from '@/engine/rendering/SceneCanvas';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import { PlanetMarkersProjection } from '@/features/exploration/rendering/PlanetMarkersProjection';
import { CollisionGuidanceProjection } from '@/features/flight/camera/CollisionGuidanceProjection';
import { AutopilotPath } from '@/features/flight/components/AutopilotPath';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import type { FlightPathView } from '@/features/flight/components/FlightPath';
import { FlightWorld } from '@/features/flight/components/FlightWorld';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { RemotePilotProjection } from '@/features/multiplayer/RemotePilotProjection';

import { useSceneStore } from '@/stores/sceneStore';

export default function SpaceScene({
  session,
  children,
  study,
  pathRef,
  markersRef,
  guidanceRef,
  onReady,
  onContextLost,
}: {
  children?: ReactNode;
  study?: FlightLighting;
  session: FlightSession;
  pathRef?: RefObject<FlightPathView | null>;
  markersRef: RefObject<NavigationMarkerView | null>;
  guidanceRef: RefObject<CollisionGuidanceView | null>;
  onReady: () => void;
  onContextLost: () => void;
}) {
  const lighting = useMemo(
    () =>
      import.meta.env.DEV && session.realm.metadata.id === 'structure-lab' && study
        ? study
        : createFlightLighting(),
    [session, study],
  );
  const profiling =
    import.meta.env.DEV &&
    session.developerTools &&
    new URLSearchParams(location.search).has('renderProfile');
  const world = <FlightWorld pathRef={pathRef} session={session} onReady={onReady} />;
  const pixelRatio = useSceneStore((state) => state.graphics.dpr);
  return (
    <SceneCanvas
      pixelRatio={pixelRatio}
      onContextLost={onContextLost}
      shadows="soft"
      stencil
      label="Interactive galaxy exploration environment"
      cameraSettings={{
        position: [...GAME_CONFIG.camera.chaseOffset],
        fov: GAME_CONFIG.camera.chaseFov,
        near: GAME_CONFIG.camera.near,
        far: GAME_CONFIG.camera.far,
      }}
    >
      <FlightLightingContext.Provider value={lighting}>
        {profiling ? (
          <Profiler
            id="flight"
            onRender={(_, phase, duration) => {
              renderDiagnostics.profile?.time('react', duration);
              renderDiagnostics.profile?.event(`react:${phase}`);
            }}
          >
            {world}
          </Profiler>
        ) : (
          world
        )}
      </FlightLightingContext.Provider>
      {children}
      <AutopilotPath session={session} />
      <CollisionGuidanceProjection session={session} guidanceRef={guidanceRef} />
      <PlanetMarkersProjection session={session} markersRef={markersRef} />
      <RemotePilotProjection session={session} />
    </SceneCanvas>
  );
}
