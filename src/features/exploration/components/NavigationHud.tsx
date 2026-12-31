import { InstrumentHeading } from '@/components/ui/InstrumentHeading';
import { navigationContacts } from '@/engine/navigation/contacts';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { isNavigationContextAction } from '@/features/flight/contextAction';
import type { FlightSession } from '@/features/flight/FlightSession';
import {
  BRAKE_NOW_SECONDS,
  formatBrakeTime,
  formatRouteTime,
} from '@/features/flight/flightInstruments';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { bodyLabel } from '../mapContacts';

export function NavigationHud({
  session,
  compact,
  controls,
}: {
  session: FlightSession;
  compact: boolean;
  controls: boolean;
}) {
  const systemId = useExplorationStore((state) => state.systemId);
  const navigation = useExplorationStore((state) => state.navigation);
  const ship = useExplorationStore((state) => state.chart.ship);
  const departure = useExplorationStore((state) => state.departure);

  const braking = useFlightStore((state) => state.planetBraking);
  const approach =
    braking && braking.bodyId === navigation.targetId && !departure && !session.shipLock
      ? braking
      : null;
  const contextAction = useFlightStore((state) => state.contextAction);
  const contextFeedback = useFlightStore((state) => state.contextFeedback);
  const cruiseSpeed = session.autopilotCruiseSpeed ?? 0;
  const action = controls && isNavigationContextAction(contextAction) ? contextAction : null;
  const resume = action?.kind === 'resume-autopilot';
  const feedback = controls && contextFeedback?.navigation ? contextFeedback : null;
  const waypoint = action && action.kind !== 'target' && departure?.waypoint ? departure : null;
  const destination =
    departure &&
    session.exploration.systems.find((candidate) => candidate.id === departure.destinationId);
  const system = session.exploration.systems.find((candidate) => candidate.id === systemId);
  const target = (system ? navigationContacts(system) : []).find(
    (body) => body.id === navigation.targetId,
  );
  const nearest = (system ? navigationContacts(system) : []).find(
    (body) => body.id === navigation.nearestId,
  );
  const ground = departure ? null : navigation.groundTrack;
  const bearing = waypoint ?? navigation;
  const followed = session.shipLock;
  const name =
    (departure?.contactName && destination
      ? `${departure.contactName} / ${destination.name}`
      : destination?.name) ??
    (followed
      ? (session.combat.targetNames?.get(followed.id) ?? followed.config.name)
      : (target?.name ?? 'No target'));
  const status = controls ? session.autopilotRoute : null;
  const end = status?.path.at(-1);
  const arrival = session.autopilotDepartureId
    ? 'Jump'
    : session.autopilotStation || target?.landable
      ? 'Land'
      : followed
        ? 'Follow'
        : 'Hold';
  const berth =
    status?.stage === 'Landing' && session.autopilotStation ? session.stationReadout : null;
  const directRange =
    end && !waypoint && status?.path.length === 1
      ? Math.hypot(end[0] - ship[0], end[1] - ship[1], end[2] - ship[2])
      : null;
  const range =
    destination && !waypoint && !end
      ? 'LAUNCH CLEARANCE'
      : berth
        ? `${formatDistance(berth.captureDistance)} / ${berth.speed.toFixed(1)} m/s REL`
        : followed
          ? `${formatDistance(followed.position.distanceTo(session.position))} / RANGE`
          : status?.stage === 'Landing'
            ? `${formatDistance(session.planetaryReadout?.clearance ?? 0)} / AGL`
            : directRange !== null
              ? `${formatDistance(directRange)} / ${arrival === 'Hold' ? 'TO HOLD' : 'APPROACH'}`
              : waypoint
                ? formatDistance(waypoint.distance)
                : approach
                  ? `${formatDistance(approach.surfaceDistance)} / SURFACE`
                  : ground
                    ? `${formatDistance(ground.range)} GND / ${formatBearing(ground.bearing)}`
                    : target
                      ? `${formatDistance(navigation.surfaceDistance)} / ${target.kind === 'station' ? 'RANGE' : 'SURFACE'}`
                      : 'M / SELECT CONTACT';
  const contactClass = followed
    ? 'SHIP / FOLLOW'
    : waypoint
      ? [destination?.name, waypoint.behind ? 'ASTERN' : null].filter(Boolean).join(' / ')
      : target
        ? `${bodyLabel(target)} / ${navigation.behind ? 'ASTERN' : navigation.aligned ? 'ALIGNED' : 'OFF AXIS'}`
        : nearest
          ? `NEAR ${nearest.name}`
          : 'AIM / TAB TO LOCK';
  const showEta = status?.phase === 'flying' && status.seconds != null;
  const eta = status?.phase === 'flying' ? formatRouteTime(status.seconds) : null;
  const detail = status
    ? status.reason
    : ((action?.kind === 'release-autopilot' ? action.detail : null) ??
      (feedback?.message === action?.label ? null : feedback?.message));
  if (session.combat.plan || session.combat.manualEncounters)
    return (
      <section aria-label="Arena mode" className="col-end-[-1] self-end text-right text-copy">
        <h2 className="font-mono text-xs uppercase tracking-widest text-phosphor">
          Combat &amp; Debris
        </h2>
        <p className="text-xl font-semibold">{session.scenario?.name}</p>
        <p className="text-xs text-phosphor-dim">Test controls to change mode</p>
      </section>
    );
  return (
    <section aria-label="Navigation target" className="w-full min-w-0 max-w-88">
      <InstrumentHeading>
        <span>Navigation</span>
        <span className="ml-auto text-phosphor/60">
          {status || resume || action?.kind === 'release-autopilot'
            ? 'AUTO'
            : target || waypoint || followed
              ? 'TRACK'
              : 'FREE'}
        </span>
      </InstrumentHeading>
      <div className="flex items-center gap-3">
        <svg
          viewBox="0 0 100 100"
          className={`aspect-square max-w-1/2 max-[1150px]:max-w-[38%] shrink-0 text-phosphor/80 [@media(max-height:650px)]:w-30 ${compact ? 'w-35' : 'w-36'}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="0.7"
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r="44" />
          <circle cx="50" cy="50" r="30" opacity="0.3" />
          <circle cx="50" cy="50" r="14" opacity="0.3" />
          <path d="M50 0v100M0 50h100M19 19l62 62M19 81l62-62" opacity="0.25" />
          <path d="m45 54 5-11 5 11-5-3Z" fill="currentColor" />
          {(target || waypoint) && (
            <g
              transform={`translate(${50 + bearing.bearingX * 36} ${50 + bearing.bearingY * 36})`}
              className={status ? 'text-phosphor' : 'text-instrument'}
            >
              <path d="M-5-3v-2h3m4 0h3v2M5 3v2H2m-4 0h-3V3" strokeWidth="1.5" />
              {status ? (
                <path d="M0-3 3 0 0 3-3 0Z" fill="currentColor" />
              ) : (
                <circle r="1.5" fill="currentColor" />
              )}
            </g>
          )}
        </svg>
        <div
          className={`min-w-0 flex-1 ${approach ? 'bg-space/70 shadow-[0_0_12px_7px] shadow-space/70' : ''}`}
        >
          <button
            type="button"
            onClick={() => session.exploration.openMap(waypoint ? 'galaxy' : 'local')}
            aria-label="Choose navigation target"
            className="pointer-events-auto block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="block truncate text-base tracking-wider text-phosphor max-[1150px]:text-sm">
              {name}
            </span>
            <span className="mt-1 block text-xs text-instrument">{range}</span>
            {ground && (
              <span className="mt-1 block text-[10px] text-phosphor-dim">
                {formatDistance(ground.elevation)} TARGET ELEV
              </span>
            )}
          </button>
          {approach ? (
            <section
              aria-label="Planet braking"
              className="mt-1 text-[11px] leading-4 tabular-nums"
            >
              <p className="text-phosphor-dim">Stop ≈ {formatDistance(approach.stopDistance)}</p>
              <p
                className={
                  approach.brakeIn !== null && approach.brakeIn <= BRAKE_NOW_SECONDS
                    ? 'text-combat'
                    : 'text-phosphor'
                }
              >
                {approach.brakeIn !== null
                  ? approach.brakeIn <= 0
                    ? 'Past brake point'
                    : `Brake in ${formatBrakeTime(approach.brakeIn)}`
                  : approach.path === 'flyby'
                    ? 'Clear flyby'
                    : approach.path === 'receding'
                      ? 'Range opening'
                      : contactClass}
              </p>
            </section>
          ) : (
            (!status || waypoint) && (
              <p className="mt-2 text-[10px] leading-4 text-phosphor-dim">{contactClass}</p>
            )
          )}
          {action && (
            <div className="mt-1.5 flex items-center gap-1">
              <button
                type="button"
                aria-keyshortcuts={resume ? 'Tab W' : 'Tab'}
                aria-label={
                  resume
                    ? 'Resume autopilot'
                    : action.kind === 'release-autopilot'
                      ? 'Release autopilot'
                      : action.label
                }
                title={action.detail ?? action.label}
                onClick={session.contextAction}
                className="pointer-events-auto flex min-h-7 min-w-0 cursor-pointer items-center gap-1.5 text-left text-[10px] text-phosphor hover:text-focus focus-visible:outline-2 focus-visible:outline-focus"
              >
                <kbd className="shrink-0 rounded-xs border border-current/50 px-1 text-[9px] leading-4 text-instrument">
                  {resume ? 'TAB / W' : 'TAB'}
                </kbd>
                <span className="truncate">{action.label}</span>
              </button>
              {status && !resume && session.canHold && (
                <button
                  type="button"
                  aria-label="Hold position"
                  title="Double-tap S to hold position"
                  onClick={() => session.setAutopilotHold(true)}
                  className="pointer-events-auto shrink-0 cursor-pointer text-[10px] text-phosphor hover:text-focus focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <kbd className="rounded-xs border border-current/50 px-1 text-[9px] text-instrument">
                    S S
                  </kbd>{' '}
                  Hold
                </button>
              )}
              {waypoint && (
                <button
                  type="button"
                  aria-label="Cancel departure guidance"
                  title="Cancel departure"
                  onClick={() => session.exploration.cancelJump('Departure cancelled.')}
                  className="pointer-events-auto grid size-6 shrink-0 cursor-pointer place-items-center text-phosphor-dim hover:text-instrument focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          )}
          {status && (
            <p className="text-[10px] leading-4 text-instrument" role="status">
              {status.stage === 'Set throttle' ? 'W / Set throttle' : status.stage}
              <span className="block truncate text-phosphor-dim">
                {berth ? 'Berth' : `Arrival / ${arrival}`}
                {status.port && ` / ${status.port}`}
              </span>
            </p>
          )}
          {showEta && status?.stage !== 'Holding' && (
            <p className="text-[10px] leading-4 text-instrument tabular-nums">
              <span className="text-phosphor-dim">ETA</span> {eta ?? '—'}
              {cruiseSpeed > 0 && (
                <span className="ml-2 text-phosphor-dim">{Math.round(cruiseSpeed)} m/s max</span>
              )}
              {status?.brakeIn != null && status.brakeIn > 0 && status.stage === 'Cruising' && (
                <span className="block">Brake in {formatDistance(status.brakeIn)}</span>
              )}
            </p>
          )}
          {detail && (
            <p
              role="status"
              className={`text-[10px] leading-3 ${feedback?.status === 'blocked' ? 'text-instrument' : 'text-phosphor-dim'}`}
            >
              {detail}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
