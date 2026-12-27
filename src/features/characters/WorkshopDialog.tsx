import { useEffect, useRef, useState } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { localDialogue } from '@/engine/characters/crewDialogue';
import type { MaintenanceQuote } from '@/engine/characters/maintenance';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { WorkshopFocus } from './hangarVisit';
import { PortDirectory } from './PortDirectory';
import { residentDialogue } from './residentDialogue';
import { SpokenCaption } from './SpokenCaption';

function Services({
  session,
  quote,
  feedback,
}: {
  session: FlightSession;
  quote: MaintenanceQuote;
  feedback: string;
}) {
  return (
    <>
      <p className="mb-3 text-xs tracking-widest text-instrument">
        {session.visit?.access.layout.name} · BERTH 01
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3">
        {(['repair', 'fuel'] as const).map((service) => {
          const repair = service === 'repair';
          const price = repair ? quote.repair : quote.fuelPrice;
          return (
            <div key={service} className="border border-line p-3">
              <div className="flex items-center justify-between text-copy">
                {repair ? 'Hull' : 'Fuel'}{' '}
                <span className="text-xl">
                  {Math.round(100 * (repair ? quote.hull : quote.fuel))}%
                </span>
              </div>
              <div className="mt-1 mb-3 h-1 bg-line">
                <div
                  className="h-full bg-phosphor"
                  style={{ width: `${(repair ? quote.hull : quote.fuel) * 100}%` }}
                />
              </div>
              <InstrumentButton
                className="w-full"
                disabled={!price || price > quote.credits}
                onClick={() => session.confirmMaintenance(quote, service)}
              >
                {price === null
                  ? 'Unavailable'
                  : !price
                    ? 'No service needed'
                    : `Confirm ${repair ? 'repair' : 'refuel'} · ${price} CR`}
              </InstrumentButton>
              {!!price && price > quote.credits && (
                <p className="mt-1 text-xs text-instrument">Insufficient credits</p>
              )}
            </div>
          );
        })}
      </div>
      <p aria-live="polite" className="text-sm text-instrument">
        {feedback || 'Repair includes all worn fittings. Confirm a price to pay.'}
      </p>
    </>
  );
}

export function WorkshopDialog({
  session,
  focus,
}: {
  session: FlightSession;
  focus: WorkshopFocus;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    close.current?.focus();
    return () => node?.close();
  }, []);
  const id = focus.target.id;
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
  const directory = id === 'directory';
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
      aria-labelledby="workshop-title"
      onCancel={(event) => {
        event.preventDefault();
        session.dismissInteraction(focus);
      }}
      className={`pointer-events-auto fixed max-h-[94vh] overflow-y-auto border border-phosphor/60 bg-console/95 p-5 font-mono text-phosphor shadow-xl backdrop:bg-space/10 ${dialogue || resident ? 'inset-x-0 top-auto bottom-6 mx-auto w-[min(42rem,90vw)]' : 'inset-y-0 right-[5%] left-auto my-auto w-[min(32rem,50vw)]'}`}
    >
      <header className="mb-3 flex items-baseline justify-between gap-5 border-b border-line pb-2 uppercase tracking-[0.16em]">
        <h2
          id={dialogue ? undefined : 'workshop-title'}
          className={dialogue ? 'text-xs text-instrument' : 'text-xl'}
        >
          {item?.title ??
            terminal?.label ??
            resident?.name ??
            (dialogue ? 'In person' : null) ??
            (directory ? 'Port directory' : 'Maintenance')}
        </h2>
        <span className="text-sm text-instrument">
          {directory || terminal || item || dialogue
            ? site?.surface
              ? `${site.port.name} / 0${site.pad.at(-1)}`
              : 'Solara / 01'
            : (resident?.role ?? `${focus.quote?.credits.toLocaleString('en-US')} CR`)}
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
                clinic:
                  site.site === 'haven'
                    ? 'Leave sealed deliveries at the supply counter across the garden. Follow the amber aisle to return to your pad.'
                    : 'Intake stays open on reserve power. The emergency lighting panel is at the east end of Arrivals.',
                'night-shift':
                  'The night counter is open. Coffee, hot chocolate and spiced buns are on the menu. Take the illuminated stairs beyond the counter for the listening post.',
                log: 'Eighteen years of timestamps, one entry for every night watch. A note in the margin reads “Check the time twice. Leave their channel open.”',
                receiver:
                  'The green trace trembles in the static. Juniper has left one channel tuned to the last frequency of a missing survey crew.',
                supply:
                  'Haven dispatch receives sealed medical cases and grid components. The west pavilion handles clinic intake.',
                relay:
                  'Rime Survey · Vesper system. Follow the blue floor strips through Arrivals to the stairs beside Night Shift Café. Juniper keeps watch beneath the dish. Ask Socket beside the service stand about the ridge antenna.',
                power:
                  'Test the local reserve circuit for the public apron and clinic. The marked exit and automatic doors stay powered. City power is independent.',
              }[terminal.id]
            }
          </p>
          {terminal.id === 'power' &&
            (focus.feedback ? (
              <p role="status">{focus.feedback}</p>
            ) : (
              <InstrumentButton onClick={() => session.switchApronLights(focus)}>
                {site.wing.emergency() ? 'Restore normal lights' : 'Test reserve lights'}
              </InstrumentButton>
            ))}
          <p className="border-t border-line pt-3 text-sm">
            {site.layout.code} · Pad 0{site.pad.at(-1)} · B for directions after closing
          </p>
        </div>
      ) : directory ? (
        <PortDirectory session={session} focus={focus} />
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
      ) : (
        focus.quote && <Services session={session} quote={focus.quote} feedback={focus.feedback} />
      )}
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
