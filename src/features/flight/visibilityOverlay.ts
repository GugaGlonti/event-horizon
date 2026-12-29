import type { ViewCulling } from '@/engine/rendering/viewCulling';

// Development Test Realms only. Read one frame at 5 Hz. The explanatory
// list and DOM updates are intentionally absent from profiling and scoring.
export function visibilityOverlay(view: ViewCulling) {
  const panel = document.createElement('aside');
  panel.className =
    'fixed bottom-4 right-4 z-[200] max-h-64 w-96 overflow-auto border border-amber-400 bg-black/90 p-3 font-mono text-xs text-amber-200';
  panel.setAttribute('aria-label', 'Architecture visibility');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'cursor-pointer underline focus-visible:outline';
  toggle.textContent = 'Show reference';
  let reference = false;
  toggle.onclick = () => {
    reference = !reference;
    toggle.textContent = reference ? 'Enable rejection' : 'Show reference';
    toggle.blur();
  };
  const log = document.createElement('pre');
  log.className = 'mt-2 whitespace-pre-wrap break-all';
  panel.append(toggle, log);
  document.body.append(panel);
  const items: string[] = [];
  let next = 0;
  const note: NonNullable<ViewCulling['explain']> = (label, id, reason) =>
    items.push(`${label} #${id} · ${reason}`);
  return {
    active() {
      if (reference) {
        log.textContent = 'Reference · full batches';
        return false;
      }
      if (performance.now() >= next) {
        next = performance.now() + 200;
        items.length = 0;
        view.explain = note;
      }
      return true;
    },
    publish() {
      if (!view.explain) return;
      view.explain = undefined;
      const s = view.stats;
      log.textContent = [
        `${items.length}/${s.tested} rejected · ${s.triangles} triangles saved`,
        `Coarse shell ${s.coarseShell}/${s.fullShell + s.coarseShell} · drums ${s.coarseDrum}/${s.fullDrum + s.coarseDrum}`,
        ...items,
      ].join('\n');
    },
    dispose() {
      panel.remove();
      view.explain = undefined;
    },
  };
}
