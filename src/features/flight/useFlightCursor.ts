import { type RefObject, useEffect } from 'react';

/** Only the scene inherits the hidden cursor. HUD controls and the chase drag keep their own. */
export function useFlightCursor(view: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const scene = view.current;
    if (!scene || !enabled) return;
    const listeners = new AbortController();
    const options = { signal: listeners.signal, passive: true };
    let timer: number | undefined;
    const show = () => {
      window.clearTimeout(timer);
      scene.classList.remove('cursor-none');
    };
    const restart = () => {
      show();
      if (!document.hidden && document.hasFocus()) {
        timer = window.setTimeout(() => scene.classList.add('cursor-none'), 2000);
      }
    };

    scene.addEventListener('pointerenter', restart, options);
    scene.addEventListener('pointermove', restart, options);
    scene.addEventListener('pointerdown', show, options);
    scene.addEventListener('pointerup', restart, options);
    scene.addEventListener('pointerleave', show, options);
    scene.addEventListener('wheel', restart, options);
    window.addEventListener('blur', show, options);
    window.addEventListener('focus', restart, options);
    document.addEventListener('visibilitychange', restart, options);
    restart();
    return () => {
      listeners.abort();
      show();
    };
  }, [view, enabled]);
}
