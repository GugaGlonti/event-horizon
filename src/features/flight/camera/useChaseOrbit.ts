import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import type { ChaseOrbit } from './ChaseOrbit';

export function useChaseOrbit(session: FlightSession, orbit: ChaseOrbit) {
  const canvas = useThree((state) => state.gl.domElement);
  const enabled = useFlightStore(
    (state) => state.phase === 'flying' && state.cameraMode === 'chase',
  );
  const mapOpen = useExplorationStore((state) => !!state.overlay);

  useEffect(() => {
    if (!enabled || mapOpen) return;
    let pointer: number | null = null;
    let x = 0;
    let y = 0;

    function start(event: PointerEvent) {
      if (
        pointer !== null ||
        event.pointerType !== 'mouse' ||
        event.button !== 0 ||
        !session.canOrbitCamera
      )
        return;
      canvas.setPointerCapture(event.pointerId);
      pointer = event.pointerId;
      x = event.clientX;
      y = event.clientY;
      canvas.style.cursor = 'grabbing';
      orbit.begin();
    }

    function move(event: PointerEvent) {
      if (event.pointerId !== pointer) return;
      if (!(event.buttons & 1)) return finish();
      const offset = session.currentModel?.chase ?? GAME_CONFIG.camera.chaseOffset;
      orbit.drag(event.clientX - x, event.clientY - y, offset);
      x = event.clientX;
      y = event.clientY;
    }

    function finish(event?: PointerEvent) {
      if (pointer === null || (event && event.pointerId !== pointer)) return;
      if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      pointer = null;
      canvas.style.cursor = '';
      orbit.release();
    }

    function cancel() {
      finish();
      orbit.reset();
    }

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    canvas.addEventListener('pointerdown', start, options);
    canvas.addEventListener('pointermove', move, options);
    canvas.addEventListener('pointerup', finish, options);
    canvas.addEventListener('pointercancel', finish, options);
    canvas.addEventListener('lostpointercapture', finish, options);
    window.addEventListener('blur', cancel, options);
    document.addEventListener('visibilitychange', cancel, options);
    return () => {
      listeners.abort();
      cancel();
    };
  }, [canvas, enabled, mapOpen, orbit, session]);
}
