import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { radioContacts } from '@/engine/characters/crewDialogue';
import type { RadioView } from '@/engine/characters/crewRadio';
import { roster } from '@/engine/fleet/career';
import { Portrait } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { SpokenCaption } from './SpokenCaption';

const subject = 'text-[11px] tracking-[0.18em] text-phosphor';
const keycap =
  'inline-grid min-w-5 place-items-center border border-phosphor/60 px-1 text-[11px] leading-4 text-phosphor';
const keepControls = (event: React.MouseEvent) => event.preventDefault();

export function CrewRadioHud({
  session,
  view,
  compact,
}: {
  session: FlightSession;
  view: RadioView;
  compact: boolean;
}) {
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
      className="pointer-events-auto relative z-10 border-t border-phosphor/70 bg-linear-to-r from-space via-console/98 to-space/95 px-5 pb-1 font-mono text-phosphor uppercase shadow-[0_0_36px_#000b] max-[1100px]:px-3"
    >
      <header className="flex items-center gap-3 py-1">
        <span className="instrument-hatch h-2 w-8 bg-phosphor/80" aria-hidden="true" />
        <h2 className={subject}>Crew radio</h2>
        <span className="text-[11px] tracking-[0.18em] text-phosphor-dim">
          / {session.exploration.world.definition.name}
        </span>
        <span className="h-px flex-1 bg-phosphor/30" />
        <InstrumentButton
          variant="hud"
          aria-keyshortcuts="Y"
          onClick={session.toggleRadio}
          onMouseDown={keepControls}
          className="min-h-6! px-1! py-0!"
        >
          <kbd className="text-phosphor">Y</kbd> Close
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
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-1 border-t border-phosphor/25">
            {call.contact.replies.map((reply, index) => option(index, reply.question))}
            {option(2, 'Replay line')}
            {option(3, 'End call')}
          </div>
        </>
      ) : (
        <>
          <p className="mb-2 font-sans text-lg font-semibold normal-case text-copy">
            Who do you want to call?
          </p>
          <div className={compact ? 'grid grid-cols-2 gap-1 pb-1' : 'grid grid-cols-4 gap-3 pb-3'}>
            {radioContacts.map(({ speaker }, index) => {
              const person = roster[speaker];
              return (
                <InstrumentButton
                  key={speaker}
                  aria-keyshortcuts={String(index + 5)}
                  onMouseDown={keepControls}
                  onClick={() => session.radioOption(view, index)}
                  className={`relative gap-1! border-phosphor/30! bg-space/60! px-1! hover:border-phosphor! hover:bg-phosphor/10! ${compact ? 'justify-start! py-1!' : 'flex-col'}`}
                >
                  <kbd className={compact ? keycap : `absolute top-2 left-2 ${keycap}`}>
                    {index + 5}
                  </kbd>
                  <Portrait face={speaker} size={compact ? 36 : 70} />
                  <span className="font-sans text-base font-semibold normal-case tracking-normal text-copy">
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
