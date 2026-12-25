import { useEffect } from 'react';
import { InstrumentButton } from '@/components/ui/InstrumentButton';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import {
  type FlightPromptAction,
  isNavigationContextAction,
} from '@/features/flight/contextAction';
import type { FlightSession } from '@/features/flight/FlightSession';
import { type DepartureGuidance, useExplorationStore } from '@/stores/explorationStore';
import { type ContextFeedback, useFlightStore } from '@/stores/flightStore';

const glyphs = {
  ship: 'relative h-3 w-3.5 border-x-2 border-current before:absolute before:inset-x-0.5 before:bottom-0 before:h-0.5 before:bg-current',
  target: 'size-2.5 rotate-45 border border-current bg-current/20',
  'combat-target':
    'size-3 rounded-full border border-current before:absolute before:inset-x-1 before:top-1/2 before:h-px before:bg-current after:absolute after:inset-y-1 after:left-1/2 after:w-px after:bg-current',
  guidance: 'size-2.5 rotate-45 border border-dashed border-current',
  jump: 'h-3 w-4 bg-current [clip-path:polygon(0_36%,50%_0,100%_36%,100%_60%,50%_24%,0_60%,0_100%,50%_64%,100%_100%,100%_76%,50%_40%,0_76%)]',
};

export function ContextActionControl({ session }: { session: FlightSession }) {
  const action = useFlightStore((state) => state.contextAction);
  const feedback = useFlightStore((state) => state.contextFeedback);
  const departure = useExplorationStore((state) => state.departure);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => {
      if (useFlightStore.getState().contextFeedback === feedback)
        useFlightStore.setState({ contextFeedback: null });
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  const navigationAction = isNavigationContextAction(action);
  const awaitingJumpClearance = session.exploration.awaitingJumpClearance;
  return (
    <ContextActionPrompt
      action={navigationAction ? null : action}
      departure={navigationAction && !awaitingJumpClearance ? null : departure}
      destinationName={
        session.exploration.systems.find((system) => system.id === departure?.destinationId)?.name
      }
      feedback={feedback?.navigation ? null : feedback}
      awaitingJumpClearance={awaitingJumpClearance}
      onConfirm={session.contextAction}
      onCancel={() => session.exploration.cancelJump('Departure cancelled.')}
    />
  );
}

export function ContextActionPrompt({
  action,
  departure,
  destinationName,
  feedback,
  awaitingJumpClearance,
  onConfirm,
  onCancel,
}: {
  action: FlightPromptAction | null;
  departure: DepartureGuidance | null;
  destinationName?: string | undefined;
  feedback: ContextFeedback | null;
  awaitingJumpClearance: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!departure && !action && !feedback) return null;

  const waitingForLane = departure !== null && !departure.ready && !awaitingJumpClearance;
  const followingWaypoint = waitingForLane && departure.waypoint && departure.distance > 0;
  const available = departure
    ? departure.ready && !awaitingJumpClearance
    : !!action && action.kind !== 'guidance';
  const glyph = departure ? 'jump' : (action?.kind ?? 'guidance');
  let label = action?.label;
  let detail =
    action?.kind === 'guidance'
      ? action.notice
      : action && 'detail' in action
        ? action.detail
        : null;
  if (departure) {
    label = awaitingJumpClearance
      ? 'Awaiting jump clearance'
      : departure.ready
        ? 'Engage hyperdrive'
        : !followingWaypoint
          ? 'Launch lane blocked'
          : departure.behind
            ? 'Turn toward launch lane'
            : 'Follow launch waypoint';
    const lane = awaitingJumpClearance
      ? null
      : departure.ready
        ? 'Lane clear'
        : followingWaypoint
          ? `${formatDistance(departure.distance)} to waypoint`
          : null;
    detail = [destinationName, lane, waitingForLane && departure.blockedBy]
      .filter(Boolean)
      .join(' / ');
  }
  const bearing =
    departure && Math.abs(departure.bearingX) + Math.abs(departure.bearingY) >= 0.02
      ? (Math.atan2(departure.bearingX, -departure.bearingY) * 180) / Math.PI
      : 0;
  const showFeedback = feedback && feedback.message !== label && feedback.message !== detail;
  const border = departure
    ? 'border-instrument/50 border-l-instrument'
    : available
      ? 'border-phosphor/40 border-l-phosphor'
      : 'border-line';

  const content = (
    <>
      <span
        aria-hidden="true"
        className={`relative grid size-6 shrink-0 place-items-center border border-current/35 bg-current/10 ${departure ? 'text-instrument' : ''}`}
      >
        {followingWaypoint ? (
          departure.behind ? (
            <span className="text-base leading-none">↶</span>
          ) : (
            <span
              className="size-3 bg-current [clip-path:polygon(50%_0,100%_100%,50%_74%,0_100%)]"
              style={{ rotate: `${bearing}deg` }}
            />
          )
        ) : (
          <span className={glyphs[glyph]} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate leading-4 ${departure ? 'text-instrument' : ''}`}>
          {label}
        </span>
        {detail && (
          <span className="block truncate text-[10px]/3 font-normal text-phosphor-dim">
            {detail}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div className="flex w-full max-w-88 flex-col items-center gap-1">
      {label && (
        <div
          className={`flex w-full items-center border border-l-2 bg-linear-to-r from-console via-console/95 to-console/85 ${border}`}
        >
          {available ? (
            <InstrumentButton
              variant="hud"
              aria-keyshortcuts="Tab"
              title={detail ? `${label} · ${detail}` : label}
              onClick={onConfirm}
              className="pointer-events-auto min-h-9 min-w-0 flex-1 justify-start gap-2 px-2 py-1 text-left active:bg-phosphor/15"
            >
              {content}
              <kbd className="flex shrink-0 items-center gap-1 border border-b-2 border-current/55 bg-current/10 px-1.5 py-0.5 text-[10px] leading-none text-instrument">
                TAB <span className="text-xs">⇥</span>
              </kbd>
            </InstrumentButton>
          ) : (
            <div className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-xs tracking-wide text-phosphor-dim">
              {content}
            </div>
          )}
          {departure && (
            <InstrumentButton
              variant="hud"
              aria-label="Cancel departure guidance"
              title="Cancel departure"
              onClick={onCancel}
              className="pointer-events-auto mr-1 min-h-7 shrink-0 border-l border-line px-2 py-0 text-base leading-none"
            >
              <span aria-hidden="true">×</span>
            </InstrumentButton>
          )}
        </div>
      )}
      {showFeedback && (
        <p
          role="status"
          className={`max-w-full bg-console/90 px-2 py-1 text-center text-[11px]/4 ${feedback.status === 'blocked' ? 'text-instrument' : feedback.status === 'confirmed' ? 'text-phosphor' : 'text-phosphor-dim'}`}
        >
          {feedback.status === 'confirmed' && <span aria-hidden="true">✓ </span>}
          {feedback.message}
        </p>
      )}
    </div>
  );
}
