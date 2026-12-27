import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { radioContacts } from '@/engine/characters/crewDialogue';
import type { RadioView } from '@/engine/characters/crewRadio';
import { roster } from '@/engine/fleet/career';
import { Portrait } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SpokenCaption } from './SpokenCaption';

const subject = 'text-[11px] tracking-[0.18em] text-instrument';
const keycap =
  'inline-grid min-w-5 place-items-center border border-instrument/60 px-1 text-[11px] leading-4 text-instrument';
const keepControls = (event: React.MouseEvent) => event.preventDefault();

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
          <SpokenCaption
            key={session.speech.current?.serial ?? call.playback}
            radio
            face={call.contact.speaker}
            line={call.line}
            cue={session.speech.current}
            revealed={!!call.revealed}
            onReveal={() => session.revealRadio(view)}
          />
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
