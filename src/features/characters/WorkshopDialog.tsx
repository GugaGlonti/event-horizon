import { useEffect, useRef } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import type { MaintenanceQuote } from '@/engine/characters/maintenance';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { WorkshopFocus } from './hangarVisit';
import { PortDirectory } from './PortDirectory';

const lines = {
  pip: {
    name: 'Pip',
    role: 'Courier',
    greeting: 'Can you hear that ticking? This crate was quiet all the way from Pelagos.',
    ask: 'What’s inside?',
    reply: 'A box of station clocks. Socket says it’s only a problem if they all stop at once.',
  },
  socket: {
    name: 'Socket',
    role: 'Mechanic',
    greeting:
      'See the green screen beside my bench? It reads your ship through the berth connection.',
    ask: 'How do I use it?',
    reply:
      'Check the price, then confirm hull repairs or fuel. Repairs cover worn fittings too. The amber ring takes you back aboard.',
  },
};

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
  const speaker =
    id !== 'pip' && id !== 'socket'
      ? null
      : id === 'pip' && session.visit?.station?.surface
        ? {
            name: 'Pip',
            role: 'Courier',
            greeting:
              'You made it down to Helios! Watch for the amber lines. It gets dark out on that apron.',
            ask: 'How do I get back?',
            reply:
              'Take the ramp up here, then open the pressure door and follow the lights to your ship. Press B if you lose the trail.',
          }
        : id === 'socket' && session.visit?.station?.site === 'rime'
          ? {
              name: 'Socket',
              role: 'Relay mechanic',
              greeting:
                'That blue coil catches the signal from the dishes up on the ridge. The ice keeps pulling it out of tune.',
              ask: 'Where is the receiver?',
              reply:
                'Look for the amber scope on the back wall. The relay desk faces the apron doors.',
            }
          : lines[id];
  const directory = id === 'directory';
  const terminal = focus.target.verb === 'read' ? focus.target : null;
  const site = session.visit?.station;
  return (
    <dialog
      ref={dialog}
      aria-modal="true"
      aria-labelledby="workshop-title"
      onCancel={(event) => {
        event.preventDefault();
        session.dismissInteraction();
      }}
      className={`pointer-events-auto fixed max-h-[94vh] overflow-y-auto border border-phosphor/60 bg-console/95 p-5 font-mono text-phosphor shadow-xl backdrop:bg-space/10 ${speaker ? 'inset-x-0 top-auto bottom-6 mx-auto w-[min(42rem,90vw)]' : 'inset-y-0 right-[5%] left-auto my-auto w-[min(32rem,50vw)]'}`}
    >
      <header className="mb-3 flex items-baseline justify-between gap-5 border-b border-line pb-2 uppercase tracking-[0.16em]">
        <h2 id="workshop-title" className="text-xl">
          {terminal?.label ?? speaker?.name ?? (directory ? 'Port directory' : 'Maintenance')}
        </h2>
        <span className="text-sm text-instrument">
          {directory || terminal
            ? site?.surface
              ? `${site.port.name} / 0${site.pad.at(-1)}`
              : 'Solara / 01'
            : (speaker?.role ?? `${focus.quote?.credits.toLocaleString('en-US')} CR`)}
        </span>
      </header>
      {terminal && site?.wing ? (
        <div className="space-y-4 text-base leading-6 text-copy">
          <p className="text-sm tracking-wider text-instrument uppercase">
            {site.wing.name} / {site.wing.emergency() ? 'Reserve lights' : 'Normal lights'}
          </p>
          <p>
            {
              {
                clinic:
                  site.site === 'haven'
                    ? 'Leave sealed deliveries at the supply counter next to reception. Follow the amber aisle to return to your pad.'
                    : 'Intake stays open on reserve power. The emergency lighting panel is beside the entrance aisle.',
                supply:
                  'Haven dispatch receives sealed medical cases and grid components. The central desk handles clinic intake.',
                relay:
                  'Rime Survey · Vesper system. The receiver is maintained here in the workshop. Ask Socket beside the service stand about the ridge antenna.',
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
      ) : speaker ? (
        <p className="min-h-12 text-base leading-6 text-copy" aria-live="polite">
          {focus.reply ? speaker.reply : speaker.greeting}
        </p>
      ) : (
        focus.quote && <Services session={session} quote={focus.quote} feedback={focus.feedback} />
      )}
      <div className="mt-4 flex items-center justify-end gap-3">
        {speaker && !focus.reply && (
          <InstrumentButton
            primary
            onClick={() => {
              focus.reply = true;
              close.current?.focus();
            }}
          >
            {speaker.ask}
          </InstrumentButton>
        )}
        <button
          ref={close}
          type="button"
          onClick={session.dismissInteraction}
          className="cursor-pointer px-3 py-2 text-sm uppercase tracking-wider hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
        >
          Esc · {speaker ? 'Leave' : 'Close'}
        </button>
      </div>
    </dialog>
  );
}
