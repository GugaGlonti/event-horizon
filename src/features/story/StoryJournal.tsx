import { useState } from 'react';
import { InstrumentButton as Button } from '@/components/ui/InstrumentButton';
import { transcript } from '@/engine/fleet/story/dialogue';
import { consequences } from '@/engine/fleet/story/discovery';
import { currentNode, objectiveAt, responses } from '@/engine/fleet/story/progress';
import { heliosCrew } from '@/engine/stations/helios';
import { PortraitName } from '@/features/fleet/Portrait';
import type { FlightSession } from '@/features/flight/FlightSession';
import { ContactDetails } from './MissionContacts';

export function StoryJournal({ session }: { session: FlightSession }) {
  const [confirm, setConfirm] = useState<number | null>(null);
  const progress = session.fleet.story;
  const profile = session.fleet.getSnapshot().profile;
  if (!progress || !profile) return null;
  const { receipts, active } = progress;
  const mission = session.storyMission;
  const objective = mission && objectiveAt(mission, progress, active?.step);
  const notes = consequences(session.storyMissions, progress);
  const entries = session.storyContacts();
  const signals = session.storyMissions.filter(
    ({ beat, entry }) =>
      entry?.kind === 'activity' &&
      progress.met?.includes(beat) &&
      !receipts.some((r) => r.beat === beat) &&
      active?.beat !== beat,
  );
  const pending = progress.pending;
  const conversation = pending
    ? session.storyMissions.find((m) => m.beat === pending.beat)
    : objective?.kind === 'choose'
      ? mission
      : undefined;
  const line = conversation && currentNode(conversation, progress);
  return (
    <section aria-label="Story journal" className="grid grid-cols-2 gap-6">
      <div className="space-y-3">
        <h3 className="text-instrument uppercase tracking-widest">Active objective</h3>
        {active ? (
          <>
            <p>
              {mission?.card.title} / Attempt {active.attempt} · Checkpoint {active.step}
            </p>
            <p className="text-sm text-copy">{objective?.instruction}</p>
            {active.transcript && <Transcript lines={active.transcript} />}
            {confirm === active.attempt ? (
              <div className="flex flex-wrap items-center gap-2">
                {active.tonnes
                  ? 'Discard progress and unload mission cargo?'
                  : 'Discard this attempt?'}
                <Button onClick={() => setConfirm(null)}>Cancel</Button>
                <Button
                  onClick={() =>
                    session.storyAction({
                      action: { kind: 'abandon' },
                      beat: active.beat,
                      step: active.step,
                      attempt: active.attempt,
                      revision: profile.revision,
                    })
                  }
                >
                  Confirm abandon
                </Button>
              </div>
            ) : (
              <Button onClick={() => setConfirm(active.attempt)}>Abandon</Button>
            )}
          </>
        ) : (
          <p>No active mission.</p>
        )}
        {line && conversation && (
          <article className="space-y-2 border-t border-line pt-2">
            <h3 className="uppercase text-instrument">
              Awaiting reply · {conversation.card.title}
            </h3>
            {pending && <Transcript lines={pending.history} />}
            <p className="text-copy">{transcript(line, profile.career.name)}</p>
            {responses(conversation, progress).map((c) => (
              <p key={c.id}>· {c.label}</p>
            ))}
          </article>
        )}
        <h3 className="border-t border-line pt-3 uppercase tracking-widest text-instrument">
          Decisions and receipts
        </h3>
        {!receipts.length && <p>No completed missions.</p>}
        {receipts
          .slice()
          .reverse()
          .map((r) => (
            <article key={r.attempt} className="border-l border-line pl-3">
              <h4>
                {r.title} · +{r.credits} CR
              </h4>
              <p className="text-copy">
                {r.outcome} · {r.debrief}
              </p>
              {r.entitlements.map((id) => (
                <p key={id} className="text-instrument">
                  Access granted · {id.replaceAll('-', ' ')}
                </p>
              ))}
              {notes.get(r.attempt)?.map((note) => (
                <p key={note} className="my-1 text-sm">
                  {note}
                </p>
              ))}
              {r.transcript && <Transcript lines={r.transcript} />}
            </article>
          ))}
      </div>
      <div className="space-y-4">
        <h3 className="text-instrument uppercase tracking-widest">Known people and signals</h3>
        {signals.map(({ beat, entry, site, card }) =>
          entry?.kind === 'activity' ? (
            <article key={beat} className="text-xs leading-5">
              <h4 className="text-sky-300">
                ▲ {card.title} · Optional · {card.credits} CR
              </h4>
              <p>{card.pitch}</p>
              <p className="text-copy">
                Review the signal in manual flight within {entry.range / 1000} km of{' '}
                {
                  session.realm.systems
                    .find((s) => s.id === site.system)
                    ?.stations?.find((s) => s.id === site.station)?.name
                }
                . Finish any current job first.
              </p>
            </article>
          ) : null,
        )}
        {entries.map((c) => (
          <ContactDetails key={c.beat} lead={c} />
        ))}
        {session.storyMissions.map(({ beat, entry }) =>
          entry?.kind === 'contact' && receipts.some((r) => r.beat === beat) ? (
            <PortraitName key={beat} face={entry.actor}>
              {`${heliosCrew[entry.actor].name} · Port Helios / Arrivals · Complete`}
            </PortraitName>
          ) : null,
        )}
        {!entries.length && !signals.length && <p>No open leads.</p>}
        {entries.length > 0 && (
          <p>
            Meet contacts in person. F exits your ship. Follow the walking guide and press E to
            talk.
          </p>
        )}
        {!session.visit?.access.away && (
          <Button onClick={() => session.openStoryMap()}>Open chart</Button>
        )}
      </div>
    </section>
  );
}
function Transcript({ lines }: { lines: string[] }) {
  return (
    <details>
      <summary className="cursor-pointer text-phosphor-dim focus-visible:outline-focus">
        Replay transcript
      </summary>
      <ol className="my-2 list-decimal space-y-1 pl-5 text-copy">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </details>
  );
}
