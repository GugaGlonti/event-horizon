import { useEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { localDialogue } from '@/engine/characters/crewDialogue';
import type { FlightSession } from '@/features/flight/FlightSession';
import { ContactOffer } from '@/features/story/MissionContacts';
import type { InteractionFocus } from './hangarVisit';
import { residentDialogue } from './residentDialogue';
import { SpokenCaption } from './SpokenCaption';

export function InteractionDialog({
  session,
  focus,
}: {
  session: FlightSession;
  focus: InteractionFocus;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    close.current?.focus();
    return () => node?.close();
  }, []);
  const resident =
    focus.target.verb === 'chat' && session.visit
      ? residentDialogue(focus.target, session.visit)
      : null;
  const dialogue =
    focus.target.verb === 'talk'
      ? localDialogue(focus.target.id, session.visit?.station?.site)
      : null;
  const [revealed, setRevealed] = useState<number | null>(null);
  const cue = session.speech.current;
  const reveal = () => setRevealed(cue?.serial ?? null);
  const item = focus.target.verb === 'examine' ? focus.target : null;
  const terminal = focus.target.verb === 'read' ? focus.target : null;
  const site = session.visit?.station;
  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      onKeyDown={(event) => {
        if (!dialogue || event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.code === 'Digit0' || event.code === 'Digit7') {
          event.preventDefault();
          if (event.repeat) return;
          if (event.code === 'Digit0') reveal();
          else session.replayCrew(focus);
        }
      }}
      aria-labelledby="interaction-title"
      onCancel={(event) => {
        event.preventDefault();
        session.dismissInteraction(focus);
      }}
      className={`pointer-events-auto fixed has-[dialog]:invisible max-h-[94vh] overflow-y-auto border border-line border-t-2 border-t-phosphor bg-console/98 p-5 font-sans text-copy shadow-xl backdrop:bg-space/10 ${dialogue || resident ? 'inset-x-0 top-auto bottom-6 mx-auto w-[min(42rem,90vw)]' : 'inset-0 m-auto w-[min(32rem,50vw)]'}`}
    >
      <header className="mb-3 flex items-baseline justify-between gap-5 border-b border-line pb-2 font-mono uppercase tracking-[0.16em]">
        <h2
          id={dialogue ? undefined : 'interaction-title'}
          className={
            dialogue
              ? 'text-xs text-phosphor'
              : 'font-sans text-xl font-semibold normal-case tracking-tight'
          }
        >
          {item?.title ?? terminal?.label ?? resident?.name ?? 'In person'}
        </h2>
        <span className="text-sm text-instrument">
          {dialogue && site?.site === 'helios'
            ? 'Port Helios / Arrivals'
            : (resident?.role ?? site?.berthLabel)}
        </span>
      </header>
      {item ? (
        <p className="text-base leading-6 text-copy">{item.description}</p>
      ) : terminal && site?.wing ? (
        <div className="space-y-4 text-base leading-6 text-copy">
          <p className="text-sm tracking-wider text-instrument uppercase">
            {terminal.id === 'log' || terminal.id === 'receiver'
              ? 'Night relay'
              : terminal.id === 'night-shift'
                ? 'Arrivals'
                : terminal.id === 'gun-shop'
                  ? 'Gun shop'
                  : terminal.id === 'supply'
                    ? 'Supply depot'
                    : terminal.id === 'power'
                      ? 'East utilities'
                      : site.wing.name}{' '}
            / {site.wing.emergency() ? 'Reserve lights' : 'Normal lights'}
          </p>
          <p>
            {
              {
                'gun-shop':
                  'Hold Tab and point left for sidearms or right for longarms. Scroll through your collection and release Tab to equip a weapon or leave the slot empty. Change your loadout here or beside your parked ship. Walk up to the side displays and press E to restock throwables.',
                clinic:
                  site.site === 'haven'
                    ? 'Leave sealed deliveries at the supply counter across the garden. Follow the amber aisle to return to your pad.'
                    : 'Intake stays open on reserve power. The emergency lighting panel is at the east end of Arrivals.',
                'night-shift':
                  'The night counter is open. Coffee, hot chocolate and spiced buns are on the menu. Take the illuminated stairs beyond the counter for the listening post.',
                log: 'Eighteen years of timestamps, one entry for every night watch. A note in the margin reads “Check the time twice. Leave their channel open.”',
                receiver:
                  'The green trace trembles in the static. One channel is still tuned to the last frequency of a missing survey crew.',
                supply:
                  'Haven dispatch receives sealed medical cases and grid components. The west pavilion handles clinic intake.',
                relay:
                  'Rime Survey · Vesper system. Follow the blue floor strips through Arrivals to the stairs beside Night Shift Café for the night relay. The field workshop has service notes for the ridge antenna.',
                antenna:
                  'The blue coil catches the signal from the dishes on the ridge. Check the amber scope on the back wall if the ice pulls it out of tune.',
                power:
                  'Test the local reserve circuit for the public apron and clinic. The marked exit and automatic doors stay powered. City power is independent.',
              }[terminal.id]
            }
          </p>
          {terminal.id === 'clinic' && (
            <p role="status">
              Injector refill · MedShot {session.visit?.access.arsenal.bag.medshot.doses}/3 ·
              Adrenaline {session.visit?.access.arsenal.bag.adrenaline.doses}/3
            </p>
          )}
          {terminal.id === 'power' &&
            (focus.feedback ? (
              <p role="status">{focus.feedback}</p>
            ) : (
              <InstrumentButton onClick={() => session.switchApronLights(focus)}>
                {site.wing.emergency() ? 'Restore normal lights' : 'Test reserve lights'}
              </InstrumentButton>
            ))}
          <p className="border-t border-line pt-3 text-sm">
            {site.layout.code} · Pad 0{site.pad.at(-1)}
          </p>
        </div>
      ) : resident ? (
        <p className="min-h-12 text-base leading-6 text-copy" aria-live="polite">
          {resident[focus.question ?? 'greeting']}
        </p>
      ) : dialogue ? (
        <SpokenCaption
          key={cue?.serial}
          face={dialogue.speaker}
          line={focus.reply ? dialogue.replies[0] : dialogue.greeting}
          cue={cue}
          revealed={!!cue && revealed === cue.serial}
          onReveal={reveal}
        />
      ) : null}
      {dialogue && session.storyMission && <ContactOffer session={session} focus={focus} />}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        {resident &&
          (['work', 'shift', 'local'] as const).map((question) => (
            <InstrumentButton
              key={question}
              primary={focus.question === question}
              onClick={() => session.askResident(focus, question)}
            >
              {{ work: 'What do you do?', shift: 'Your schedule?', local: 'Directions?' }[question]}
            </InstrumentButton>
          ))}
        {dialogue && !focus.reply && (
          <InstrumentButton
            primary
            onClick={() => {
              if (session.askCrew(focus)) close.current?.focus();
            }}
          >
            {dialogue.replies[0].question}
          </InstrumentButton>
        )}
        {dialogue && (
          <InstrumentButton
            variant="hud"
            aria-keyshortcuts="7"
            onClick={() => session.replayCrew(focus)}
          >
            <kbd className="text-instrument">7</kbd> Replay line
          </InstrumentButton>
        )}
        <button
          ref={close}
          type="button"
          onClick={() => session.dismissInteraction(focus)}
          className="cursor-pointer px-3 py-2 text-sm uppercase tracking-wider hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
        >
          Esc · {dialogue || resident ? 'Leave' : 'Close'}
        </button>
      </div>
    </dialog>
  );
}
