import { useEffect } from 'react';

/** Covers the desktop launcher, canvases and overlays, including native dialogs. */
export function useGameGestures() {
  useEffect(() => {
    const listeners = new AbortController();
    const options = { capture: true, passive: false, signal: listeners.signal };
    const prevent = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };
    // Trackpad pinch arrives as Ctrl+wheel or a WebKit gesture. Leave normal wheel events
    // and propagation to in-game camera controls intact.
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) prevent(event);
    };
    const onMouse = (event: MouseEvent) => {
      if (event.type === 'mousedown' && event.button !== 1) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      // Preserve text editing, copying reports and chat, and native link actions.
      if (
        target.closest(
          'input, textarea, select, [contenteditable], [role="log"], .select-text, a[href]',
        )
      )
        return;
      prevent(event);
    };
    window.addEventListener('wheel', onWheel, options);
    window.addEventListener('gesturestart', prevent, options);
    window.addEventListener('gesturechange', prevent, options);
    window.addEventListener('contextmenu', onMouse, options);
    window.addEventListener('mousedown', onMouse, options);
    return () => listeners.abort();
  }, []);
}
