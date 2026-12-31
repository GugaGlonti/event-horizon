import { useEffect, useRef, useState } from 'react';
import { type Face, roster } from '@/engine/fleet/career';
import { Portrait } from '@/features/fleet/Portrait';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { SpeechCue, SpokenLine } from './DialogueAudio';
import { captionTiming } from './speechTiming';

export interface CaptionOutput {
  portrait: HTMLImageElement | null;
  text: string;
}

interface Props {
  output?: { current: CaptionOutput } | undefined;
  face: Face;
  line: SpokenLine;
  cue: SpeechCue | null;
  radio?: boolean;
  passive?: boolean;
  revealed: boolean;
  onReveal: () => void;
}

export function SpokenCaption({
  face,
  line,
  cue,
  radio = false,
  passive = false,
  revealed,
  output,
  onReveal,
}: Props) {
  const person = roster[face];
  const reduced = useReducedMotion();
  const printed = useRef<HTMLSpanElement>(null);
  const playback = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const [finished, setFinished] = useState(false);
  const [talking, setTalking] = useState(false);
  const reveal = reduced || revealed;
  useEffect(() => {
    const node = printed.current;
    const container = playback.current;
    if (!node || !container) return;
    const chars = Array.from(line.text);
    const caption = captionTiming(line.text);
    const mounted = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    let previous = -1;
    let active: boolean | undefined;
    function tick() {
      if (!node || !container) return;
      const state = cue?.state ?? 'captions';
      const timing = cue?.timing;
      const elapsed = cue?.elapsed ?? 0;
      const frame = timing ? Math.floor(elapsed / timing.seconds) : 0;
      const fraction =
        state === 'playing' && timing
          ? (timing.progress[frame] ?? 1)
          : state === 'loading'
            ? 0
            : state === 'ended'
              ? 1
              : Math.min(
                  1,
                  (cue ? elapsed : (performance.now() - mounted) / 1000) / caption.duration,
                );
      const speaking =
        !cue?.interrupted &&
        !reduced &&
        (state === 'playing'
          ? !!timing?.talking[frame]
          : state === 'captions' && !reveal && fraction < 1);
      if (speaking !== active) {
        active = speaking;
        setTalking(active);
      }
      const stage = cue?.interrupted && state !== 'ended' ? 'interrupted' : state;
      if (container.dataset.playback !== stage) container.dataset.playback = stage;
      const count =
        reveal || state === 'ended'
          ? chars.length
          : state === 'loading'
            ? 0
            : state === 'playing' && cue?.characters
              ? (cue.characters[frame] ?? chars.length)
              : caption.lengthAt(fraction);
      if (previous !== count) {
        node.textContent = chars.slice(0, count).join('');
        if (output) output.current.text = node.textContent;
        previous = count;
        if (count === chars.length) setFinished(true);
      }
      if (!reduced && cursor.current) {
        cursor.current.style.transform = `scaleX(${fraction})`;
      }
      if (state === 'ended' || (state === 'captions' && (fraction === 1 || reveal))) {
        setTalking(false);
        return;
      }
      timer = setTimeout(tick, 32);
    }
    tick();
    return () => clearTimeout(timer);
  }, [cue, line, reveal, reduced, output]);

  return (
    <div
      ref={playback}
      data-speech-line={line.id}
      className="flex items-center gap-5 max-[1100px]:gap-3"
    >
      <div className="relative shrink-0 border border-phosphor/60 p-1 before:absolute before:-top-px before:-left-px before:size-4 before:border-t-2 before:border-l-2 before:border-phosphor after:absolute after:-right-px after:-bottom-px after:size-4 after:border-r-2 after:border-b-2 after:border-phosphor max-[1100px]:[&>img]:size-27">
        <Portrait
          image={
            output
              ? (image) => {
                  output.current.portrait = image;
                }
              : undefined
          }
          face={face}
          size={136}
          mode={talking ? (line.laugh ? 'laugh' : 'talk') : 'idle'}
          mood={line.mood}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 bg-[repeating-linear-gradient(transparent_0_3px,#0003_3px_4px)]"
        />
        {!reduced && (
          <span aria-hidden="true" className="absolute inset-x-1 bottom-1 h-0.5 bg-black/70">
            <span ref={cursor} className="block h-full origin-left scale-x-0 bg-phosphor" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
          <h3
            id={radio ? undefined : 'interaction-title'}
            className="font-sans text-2xl font-semibold tracking-tight text-copy normal-case"
          >
            {person.name}
          </h3>
          <span className="font-mono text-xs tracking-widest text-phosphor uppercase">
            {person.role}
          </span>
          {!passive && !finished && !reveal && (
            <button
              type="button"
              className="ml-auto cursor-pointer text-xs text-phosphor-dim uppercase hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
              aria-keyshortcuts="0"
              onMouseDown={(event) => event.preventDefault()}
              onClick={onReveal}
            >
              <kbd>0</kbd> Reveal
            </button>
          )}
        </div>
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {person.name} says {line.text}
        </p>
        <p
          aria-hidden="true"
          data-radio-caption={radio ? '' : undefined}
          data-speech-caption=""
          className="min-h-20 font-sans text-xl leading-[1.3] text-copy normal-case max-[1100px]:text-lg"
        >
          <span ref={printed} />
          {!finished && !reveal && (
            <span className="ml-0.5 inline-block h-[0.9em] w-2 translate-y-px bg-phosphor" />
          )}
        </p>
      </div>
    </div>
  );
}
