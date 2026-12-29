import { type RefObject, useEffect } from 'react';

// Let the browser move between controls, wrapping only at the edges of the active panel.
export function useFlightFocus(viewport: RefObject<HTMLElement | null>) {
  useEffect(() => {
    function wrapTab(event: KeyboardEvent) {
      if (
        event.key !== 'Tab' ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      )
        return;
      const root = viewport.current;
      if (!root) return;
      const current = document.activeElement;
      // A local mission briefing opens inside the actor's interaction dialog.
      const dialog =
        (root.contains(current) && current?.closest<HTMLElement>('[aria-modal="true"]')) ||
        root.querySelector<HTMLElement>('[aria-modal="true"]');
      // FlightSession owns Tab when piloting, including after a click on the canvas.
      if (!dialog && (current === root || !root.contains(current))) return;
      const panel = dialog ?? root;
      const controls = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, textarea, summary, [tabindex]',
        ),
      ).filter(
        (item) =>
          item.tabIndex >= 0 &&
          !item.matches(':disabled') &&
          !item.closest('[inert]') &&
          item.getClientRects().length > 0,
      );
      const first = controls[0];
      const last = controls.at(-1);
      if (
        current === panel ||
        !panel.contains(current) ||
        current === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener('keydown', wrapTab);
    return () => document.removeEventListener('keydown', wrapTab);
  }, [viewport]);
}
