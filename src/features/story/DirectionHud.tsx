import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import type { CinematicSession } from './CinematicSession';

const Lab = import.meta.env.DEV ? lazy(() => import('./CinematicLab')) : null;
const none = () => () => {};
const idle = () => null;
export function useDirection(direction?: CinematicSession) {
  return useSyncExternalStore(direction?.subscribe ?? none, direction?.snapshot ?? idle);
}
export function DirectionHud({ direction }: { direction: CinematicSession }) {
  const { phase, title, caption, tenths, held } = useSyncExternalStore(
    direction.subscribe,
    direction.snapshot,
  );
  const prompt = phase === 'prompt';
  useEffect(() => {
    if (!prompt || held) return;
    const time = direction.time;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => direction.shown(time));
    });
    return () => cancelAnimationFrame(frame);
  }, [direction, prompt, held]);
  if (Lab && direction.studio && phase === 'ready')
    return (
      <Suspense fallback={<p>Opening Cinematic Laboratory…</p>}>
        <Lab direction={direction} />
      </Suspense>
    );
  const cover = phase === 'ready' || phase === 'loading' || phase === 'failed';
  return (
    <section
      aria-label={direction.name}
      className="pointer-events-none absolute inset-0 z-30 font-mono text-copy"
    >
      {cover ? (
        <div className="grid h-full place-content-center deck-backdrop text-center">
          <p className="text-sm tracking-[0.28em] text-phosphor">PELAGOS　/　PORT HELIOS</p>
          <h2 className="mt-4 font-sans text-4xl font-semibold tracking-[0.08em]">
            {direction.name.toUpperCase()}
          </h2>
          <p className="mt-9 text-sm tracking-wider" role="status">
            {phase === 'failed'
              ? title
              : phase === 'loading'
                ? 'Preparing Arrivals'
                : 'Enter · Begin scene'}
          </p>
          <p className="mt-3 text-xs text-phosphor-dim">
            {phase === 'failed' ? 'R · Retry    /    ' : ''}Esc · Menu
          </p>
        </div>
      ) : (
        <>
          <div className="absolute inset-x-0 top-0 h-[9%] bg-black" />
          <div className="absolute inset-x-0 bottom-0 flex h-[9%] items-center justify-end gap-6 bg-black px-[4vw] text-xs uppercase tracking-widest text-phosphor-dim">
            {!prompt && phase !== 'miss' && <span>Enter · Skip</span>}
            <span>Esc · Pause</span>
          </div>
          {title && (
            <div className="absolute bottom-[18%] left-[7%] border-l-2 border-instrument bg-black/70 px-6 py-3 text-xl tracking-[0.23em]">
              {title}
            </div>
          )}
          {caption && (
            <p className="absolute inset-x-0 bottom-[13%] mx-auto w-fit max-w-[72vw] bg-space/90 px-5 py-3 text-center font-sans text-lg">
              {caption}
            </p>
          )}
          {(prompt || phase === 'miss') && (
            <div className="absolute inset-x-0 bottom-[11%] mx-auto w-fit min-w-72 bg-black/90 px-6 py-4 text-center">
              <div role="status" className="text-lg tracking-wide">
                {prompt ? (
                  <>
                    <kbd className="mr-4 border border-instrument px-2 text-instrument">E</kbd>
                    {direction.scene.prompt.text}
                  </>
                ) : (
                  'Signal lost'
                )}
              </div>
              {prompt ? (
                <progress
                  className="mt-3 block h-1 w-full accent-instrument"
                  aria-label="Time remaining"
                  max={direction.scene.prompt.window}
                  value={tenths * 12}
                />
              ) : (
                <p className="mt-2 text-instrument">R · Retry</p>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
