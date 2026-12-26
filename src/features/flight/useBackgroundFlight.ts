import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PerspectiveCamera } from 'three';
import type { FlightCamera } from '@/features/flight/camera/FlightCamera';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useFlightStore } from '@/stores/flightStore';

/** Drive the same bounded session while the browser withholds animation frames. */
export function useBackgroundFlight(
  session: FlightSession,
  rig: FlightCamera,
  reducedMotion: boolean,
) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    let worker: Worker | null = null;
    function stop() {
      worker?.terminate();
      worker = null;
    }
    function visibility() {
      stop();
      if (!document.hidden) {
        // Discard the renderer's stale delta. Hidden time has already been simulated.
        get().clock.getDelta();
        return;
      }
      const state = useFlightStore.getState();
      if (
        !state.rendererReady ||
        (!session.multiplayer.enabled && (state.pauseWhenUnfocused || state.pauseMenuOpen))
      )
        return;

      let previous = performance.now();
      const timer = new Worker(new URL('./backgroundWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker = timer;
      timer.onmessage = () => {
        if (worker !== timer || !document.hidden) return;
        const flight = useFlightStore.getState();
        if (!flight.rendererReady || (!session.multiplayer.enabled && session.destruction))
          return stop();
        const now = performance.now();
        const dt = Math.min((now - previous) / 1000, GAME_CONFIG.maxFrameTime);
        previous = now;
        session.advance(dt, reducedMotion);
        const { jump } = session.exploration;
        const { camera, advance } = get();
        if (jump.phase === 'EXITING' && !jump.arrivalReady) {
          // The destination still needs a real frame behind the tunnel mask.
          advance(now, false);
        } else if (
          camera instanceof PerspectiveCamera &&
          !session.inspection &&
          !session.visit?.access.away
        ) {
          // Keep the follow pose and cinematic shot clock current without drawing.
          rig.update(camera, session, flight.cameraMode, dt, reducedMotion);
        }
        timer.postMessage(null);
      };
    }
    document.addEventListener('visibilitychange', visibility);
    if (document.hidden) visibility();
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      stop();
    };
  }, [get, session, rig, reducedMotion]);
}
