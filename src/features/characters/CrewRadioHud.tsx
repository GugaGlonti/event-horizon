import { useEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { radioContacts } from '@/engine/characters/crewDialogue';
import type { RadioCall, RadioView } from '@/engine/characters/crewRadio';
import { roster } from '@/engine/fleet/career';
import { Portrait } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const subject = 'text-[11px] tracking-[0.18em] text-instrument';
const keycap =
  'inline-grid min-w-5 place-items-center border border-instrument/60 px-1 text-[11px] leading-4 text-instrument';
const keepControls = (event: React.MouseEvent) => event.preventDefault();

function Transmission({ call, show }: { call: RadioCall; show: () => void }) {
  const { contact, line } = call;
  const speaker = roster[contact.speaker];
  const reduced = useReducedMotion();
  const printed = useRef<HTMLSpanElement>(null);
  const [finished, setFinished] = useState(false);
  const reveal = reduced || call.revealed;
  useEffect(() => {
    const node = printed.current;
    if (!node || reveal) return;
    let length = 0;
    let timer: ReturnType<typeof setTimeout>;
    // Keep a single text node for the visible type. Assistive technology
    // receives one complete, attributed caption instead of every character.
    function type() {
      if (!node) return;
      const char = line.text.charAt(length++);
      node.textContent = line.text.slice(0, length);
      if (length === line.text.length) {
        setFinished(true);
        return;
      }
      timer = setTimeout(type, /[.!?]/.test(char) ? 160 : char === ',' ? 85 : 31);
    }
    type();
    return () => clearTimeout(timer);
  }, [line, reveal]);
  const speaking = !reveal && !finished;
  return (
    <div className="flex items-center gap-5 max-[1100px]:gap-3">
      <div className="relative shrink-0 border border-instrument/60 p-1 before:absolute before:-top-px before:-left-px before:size-4 before:border-t-2 before:border-l-2 before:border-instrument after:absolute after:-right-px after:-bottom-px after:size-4 after:border-r-2 after:border-b-2 after:border-instrument max-[1100px]:[&>img]:size-27">
        <Portrait
          face={contact.speaker}
          size={136}
          mode={speaking ? 'talk' : 'idle'}
          mood={line.mood}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-1 bg-[repeating-linear-gradient(transparent_0_3px,#0003_3px_4px)]"
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-baseline gap-3">
          <h3 className="text-2xl tracking-[0.14em] text-instrument">{speaker.name}</h3>
          <span className="text-xs tracking-widest text-phosphor-dim">{speaker.role}</span>
          {speaking && (
            <button
              type="button"
              className="ml-auto cursor-pointer text-xs text-phosphor-dim uppercase hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
              aria-keyshortcuts="0"
              onMouseDown={keepControls}
              onClick={show}
            >
              <kbd>0</kbd> Reveal
            </button>
          )}
        </div>
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {speaker.name} says {line.text}
        </p>
        <p
          aria-hidden="true"
          data-radio-caption=""
          className="min-h-20 text-xl leading-[1.3] text-[#fff1ce] normal-case max-[1100px]:text-lg"
        >
          {reveal ? line.text : <span ref={printed} />}
          {speaking && (
            <span className="ml-0.5 inline-block h-[0.9em] w-2 translate-y-px bg-instrument" />
          )}
        </p>
      </div>
    </div>
  );
}

export function CrewRadioHud({ session, view }: { session: FlightSession; view: RadioView }) {
  const { call } = view;
  function option(slot: number, label: string) {
    return (
      <InstrumentButton
        key={slot}
        variant="hud"
        aria-keyshortcuts={String(slot + 5)}
        onMouseDown={keepControls}
        onClick={() => session.radioOption(view, slot)}
        className="gap-2! px-1! text-left normal-case! tracking-normal!"
      >
        <kbd className={keycap}>{slot + 5}</kbd>
        {label}
      </InstrumentButton>
    );
  }
  return (
    <aside
      aria-label="Crew radio"
      className="pointer-events-auto relative z-10 border-y border-instrument/70 bg-linear-to-r from-[#070b0b] via-[#0b1210]/98 to-[#090e0d]/95 px-5 pb-1 font-mono text-phosphor uppercase shadow-[0_0_36px_#000b] max-[1100px]:px-3"
    >
      <header className="flex items-center gap-3 py-1">
        <span className="instrument-hatch h-2 w-8 bg-instrument/80" aria-hidden="true" />
        <h2 className={subject}>Crew radio</h2>
        <span className="text-[11px] tracking-[0.18em] text-phosphor-dim">
          / {session.exploration.world.definition.name}
        </span>
        <span className="h-px flex-1 bg-instrument/30" />
        <InstrumentButton
          variant="hud"
          aria-keyshortcuts="Y"
          onClick={session.toggleRadio}
          onMouseDown={keepControls}
          className="min-h-6! px-1! py-0!"
        >
          <kbd className="text-instrument">Y</kbd> Close
        </InstrumentButton>
      </header>
      {call ? (
        <>
          <Transmission key={call.playback} call={call} show={() => session.revealRadio(view)} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-1 border-t border-instrument/25">
            {call.contact.replies.map((reply, index) => option(index, reply.question))}
            {option(2, 'Replay line')}
            {option(3, 'End call')}
          </div>
        </>
      ) : (
        <>
          <p className="mb-2 text-lg normal-case text-[#fff1ce]">Who do you want to call?</p>
          <div className="grid grid-cols-4 gap-3 pb-3">
            {radioContacts.map(({ speaker }, index) => {
              const person = roster[speaker];
              return (
                <InstrumentButton
                  key={speaker}
                  aria-keyshortcuts={String(index + 5)}
                  onMouseDown={keepControls}
                  onClick={() => session.radioOption(view, index)}
                  className="relative flex-col gap-1! border-instrument/30! bg-space/60! px-1! hover:border-instrument! hover:bg-instrument/10!"
                >
                  <kbd className={`absolute top-2 left-2 ${keycap}`}>{index + 5}</kbd>
                  <Portrait face={speaker} size={70} />
                  <span className="text-base tracking-widest text-instrument">
                    <span className="sr-only">Call </span>
                    {person.name}
                  </span>
                  <span className="text-[11px] font-normal text-phosphor-dim normal-case tracking-normal">
                    {person.role}
                  </span>
                </InstrumentButton>
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
}
