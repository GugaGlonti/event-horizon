import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { SceneErrorBoundary } from '@/app/SceneErrorBoundary';
import { SceneMessage } from '@/components/ui/SceneMessage';
import { ExplorationOverlay } from '@/features/exploration/components/ExplorationOverlay';
import type { NavigationMarkerView } from '@/features/exploration/components/NavigationMarkers';
import type { CollisionGuidanceView } from '@/features/flight/components/CollisionGuidance';
import { FlightHud } from '@/features/flight/components/FlightHud';
import { FlightSession } from '@/features/flight/FlightSession';
import { MultiplayerHud } from '@/features/multiplayer/MultiplayerPanel';

import { useSceneStore } from '@/stores/sceneStore';

const SpaceScene = lazy(() => import('@/features/space/components/SpaceScene'));

export function App() {
  const scanlines = useSceneStore((state) => state.scanlines);
  const viewport = useRef<HTMLElement>(null);
  const markersRef = useRef<NavigationMarkerView>(null);
  const guidanceRef = useRef<CollisionGuidanceView>(null);
  const [session] = useState(() => new FlightSession());

  useEffect(() => {
    if (viewport.current) return session.attach(viewport.current);
  }, [session]);

  return (
    <main
      ref={viewport}
      tabIndex={-1}
      aria-label="Event Horizon flight simulator"
      className="relative isolate h-svh min-h-[560px] w-full overflow-hidden bg-space outline-none"
    >
      <SceneErrorBoundary onError={session.rendererFailed}>
        <div className="absolute inset-0 -z-2">
          <Suspense
            fallback={
              <SceneMessage title="Preparing the flight deck…">
                Plotting a course through Solara.
              </SceneMessage>
            }
          >
            <SpaceScene session={session} markersRef={markersRef} guidanceRef={guidanceRef} />
          </Suspense>
        </div>
        <div
          className="pointer-events-none absolute inset-0 -z-1 bg-vignette shadow-vignette"
          aria-hidden="true"
        />
        <FlightHud session={session} markersRef={markersRef} guidanceRef={guidanceRef} />
        <MultiplayerHud session={session} />
        <ExplorationOverlay session={session} />
        {scanlines && <div aria-hidden="true" className="crt-overlay absolute inset-0 z-50" />}
      </SceneErrorBoundary>
    </main>
  );
}
