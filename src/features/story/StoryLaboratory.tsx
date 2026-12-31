import { useState, useSyncExternalStore } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { roster } from '@/engine/fleet/career';
import { dialogue } from '@/engine/fleet/story/dialogue';
import { type Action, objectiveAt } from '@/engine/fleet/story/progress';
import type { ScenarioProps } from '@/features/realms/ScenarioControls';
import { useExplorationStore } from '@/stores/explorationStore';
import { useStationStore } from '@/stores/stationStore';
import { ConversationButton } from './MissionConversation';

export function StoryLaboratory({ session, onScenario }: ScenarioProps) {
  const { fleet } = session;
  const { profile, message } = useSyncExternalStore(fleet.subscribe, fleet.getSnapshot);
  const [confirm, setConfirm] = useState<'fresh' | 'abandon' | null>(null);
  const progress = fleet.story;
  useStationStore((s) => s.readout?.phase);
  useExplorationStore((s) => s.navigation.targetId);
  const signal = useSyncExternalStore(session.activities.subscribe, session.activities.snapshot);
  const incoming = signal?.open && !progress?.active && !confirm ? signal.mission : null;
  const mission =
    incoming ??
    (!progress?.active && progress
      ? (session.storyMissions.find(
          (m) =>
            m.entry?.kind === 'chapter' &&
            !progress.receipts.some((r) => r.beat === m.beat) &&
            session.atStorySite(m.site),
        ) ?? session.storyMission)
      : session.storyMission);
  if (!session.developerTools || !mission || !profile || !progress) return null;
  if (session.visit?.access.away) return null;
  const { card, beat } = mission;
  const { active, receipts, attempts } = progress;
  const step = objectiveAt(mission, progress, active?.step);
  const receipt = receipts.find((r) => r.beat === beat);
  const chapter = mission.entry?.kind === 'chapter' ? mission.entry : null;
  const blocked = session.chapterBlocker(mission, !!active);
  const pin = session.storyPin;
  const browsing = !incoming && !active && (!!pin || (!receipt && !!blocked));
  const away = active && active.system !== mission.site.system;
  const send = (action: Exclude<Action, { kind: 'drive' }>) => {
    setConfirm(null);
    session.storyAction({
      action,
      beat,
      attempt: attempts,
      revision: profile.revision,
      step: active?.step ?? null,
    });
  };
  return (
    <section
      aria-label={session.realm.metadata.name}
      className="pointer-events-auto absolute left-[2.4vw] top-[17%] z-30 w-[min(21rem,29vw)] normal-case max-h-[50svh] overflow-y-auto border border-line bg-console/95 px-4 py-3 font-mono text-xs leading-5 text-phosphor shadow-lg"
      onClickCapture={(event) => {
        if (event.detail && event.target instanceof HTMLElement && !event.target.closest('dialog'))
          event.target.closest('button')?.blur();
      }}
    >
      <header className="flex items-center justify-between uppercase tracking-widest">
        <h2 className="font-bold text-instrument">
          {browsing ? (pin?.name ?? 'Mission contacts') : card.title}
        </h2>
        <span className="text-phosphor-dim">
          {incoming
            ? 'Optional'
            : browsing
              ? 'Guidance'
              : receipt
                ? 'Complete'
                : (step?.id ?? 'Briefing')}
        </span>
      </header>
      <div aria-live="polite">
        {incoming && incoming.entry?.kind === 'activity' ? (
          <div className="my-2 space-y-1">
            <p className="text-sky-300">
              ▲ {roster[dialogue.radio(incoming.entry.hail).speaker].name} · Local signal
            </p>
            <p className="text-copy">{card.pitch}</p>
            <p>
              One-time · {card.credits} CR · about {card.minutes} min
            </p>
            <div className="flex flex-wrap gap-2">
              <InstrumentButton primary onClick={() => send({ kind: 'accept' })}>
                Accept activity
              </InstrumentButton>
              <InstrumentButton onClick={() => session.activities.setOpen(incoming, false)}>
                Decline
              </InstrumentButton>
            </div>
            <p className="text-phosphor-dim">Review later while in range.</p>
          </div>
        ) : browsing ? (
          <p>
            {pin
              ? session.atStorySite(pin.site)
                ? 'F · Exit ship and follow the walking guide to Arrivals.'
                : `${pin.location} · X clears guidance.`
              : blocked}
          </p>
        ) : (
          <>
            <p className="my-1">
              {away
                ? `Return to the ${mission.site.system} system to continue.`
                : (receipt?.debrief ?? step?.instruction ?? card.pitch)}
            </p>
            {!active && !receipt && chapter && (
              <p>
                {chapter.vessel} · {chapter.cast.map((id) => roster[id].name).join(' / ')}
              </p>
            )}
            <p className="text-phosphor-dim">
              {receipt
                ? `+${receipt.credits} CR · ${receipt.outcome}`
                : `${card.tonnes} t cargo · ${card.credits} CR`}{' '}
              · Balance {profile.credits} CR
            </p>
          </>
        )}
        {active && blocked && <p className="text-instrument">{blocked}</p>}
        {message && message !== receipt?.debrief && <p className="text-instrument">{message}</p>}
        {!fleet.storageAvailable && (
          <p className="text-instrument">Session only · Checkpoint storage unavailable</p>
        )}
      </div>
      {confirm ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span>{confirm === 'fresh' ? 'Replace this test fleet?' : 'Discard this attempt?'}</span>
          <InstrumentButton onClick={() => setConfirm(null)}>Cancel</InstrumentButton>
          <InstrumentButton
            onClick={() => (confirm === 'fresh' ? onScenario('fresh') : send({ kind: 'abandon' }))}
          >
            Confirm
          </InstrumentButton>
        </div>
      ) : (
        <>
          {signal && !signal.open && !active && (
            <InstrumentButton
              className="my-2 w-full"
              onClick={() => session.activities.setOpen(signal.mission, true)}
            >
              Review signal · {signal.mission.card.title}
            </InstrumentButton>
          )}
          {browsing && !pin && (
            <InstrumentButton onClick={() => session.openStoryMap()}>Open chart</InstrumentButton>
          )}
          {!incoming && !active && !receipt && !browsing && (
            <InstrumentButton
              className="mt-2 w-full"
              primary
              onClick={() => send({ kind: 'accept' })}
            >
              Start chapter
            </InstrumentButton>
          )}
          {!away && step?.kind === 'choose' && (
            <ConversationButton session={session} mission={mission} />
          )}
          <p className="mt-2 text-phosphor-dim">M · Contacts / Esc · Operations → Story</p>
          <div className="mt-2 flex flex-wrap justify-between gap-1 border-t border-line [&>button]:px-1 [&>button]:tracking-normal">
            <InstrumentButton variant="hud" onClick={() => setConfirm('fresh')}>
              Fresh run
            </InstrumentButton>
            {active && (
              <InstrumentButton
                variant="hud"
                disabled={!fleet.storageAvailable || !!blocked}
                onClick={() => {
                  if (session.continueStory()) onScenario('resume');
                }}
              >
                Continue
              </InstrumentButton>
            )}
            {active && (
              <InstrumentButton variant="hud" onClick={() => setConfirm('abandon')}>
                Abandon
              </InstrumentButton>
            )}
          </div>
        </>
      )}
    </section>
  );
}
