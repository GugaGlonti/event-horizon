import { navigationContacts } from '@/engine/navigation/contacts';
import { formatBearing, formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { isNavigationContextAction } from '@/features/flight/contextAction';
import type { FlightSession } from '@/features/flight/FlightSession';
import { formatRouteTime } from '@/features/flight/flightInstruments';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { bodyLabel } from '../mapContacts';
import { LandingWeather, StormWarning } from './ApproachForecast';
import { FlightRadar } from './FlightRadar';

export function NavigationHud({
  session,
  radio,
  parked,
  recessed,
  routeLabel,
  controls,
  dockSwitch,
  routeOpen,
}: {
  session: FlightSession;
  radio: boolean;
  parked: boolean;
  recessed: boolean;
  routeLabel: 'glass' | 'navigation' | 'standard';
  controls: boolean;
  dockSwitch?: boolean;
  routeOpen: boolean;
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
  const planRoute =
    parked &&
    !destination &&
    !followed &&
    (!target ||
      target.id === session.planetaryReadout?.zoneId ||
      target.id === session.stationReadout?.stationId);
  const name =
    (departure?.contactName && destination
      ? `${departure.contactName} / ${destination.name}`
      : destination?.name) ??
    (followed
      ? (session.combat.targetNames?.get(followed.id) ?? followed.config.name)
      : (target?.name ?? ''));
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
                : ground
                  ? `${formatDistance(ground.range)} GND / ${formatBearing(ground.bearing)}`
                  : target
                    ? `${formatDistance(navigation.surfaceDistance)} / ${target.kind === 'station' ? 'RANGE' : 'SURFACE'}`
                    : '';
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
  const showCourse =
    (!recessed && routeLabel !== 'glass' && (name || planRoute)) || waypoint || followed;
  const radar = !parked && (
    <FlightRadar bearing={target || waypoint ? bearing : null} auto={!!status} compact={radio} />
  );
  if (session.combat.plan || session.combat.manualEncounters)
    return (
      <>
        {recessed ? <div className="sr-only">{radar}</div> : radar}
        <section aria-label="Arena mode" className="col-end-[-1] self-end text-right text-copy">
          <h2 className="font-mono text-xs uppercase tracking-widest text-phosphor">
            {session.realm.metadata.name}
          </h2>
          <p className="text-xl font-semibold">{session.scenario?.name}</p>
          <p className="text-xs text-phosphor-dim">Test controls to change mode</p>
        </section>
      </>
    );
  if (
    !parked &&
    !target &&
    !destination &&
    !followed &&
    !status &&
    (!action || action.kind === 'target') &&
    !detail
  ) {
    return (
      <>
        {recessed ? <div className="sr-only">{radar}</div> : !radio && radar}
        <div className="flight-projection col-end-[-1] text-right">
          {radio && !recessed && radar}
          {action && (
            <button
              type="button"
              className="pointer-events-auto cursor-pointer py-2 text-sm hover:text-focus focus-visible:outline-2 focus-visible:outline-focus"
              aria-keyshortcuts="Tab"
              title={`${action.label} (Tab)`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={session.contextAction}
            >
              {action.label}
            </button>
          )}
          {controls && !recessed && <StormWarning session={session} />}
        </div>
      </>
    );
  }
  return (
    <>
      {recessed ? <div className="sr-only">{radar}</div> : !radio && radar}
      <section
        aria-label="Navigation target"
        className={`col-end-[-1] min-w-0 w-full self-end justify-self-end text-right text-copy tabular-nums ${recessed ? '' : 'flight-bank'}`}
      >
        <div className={recessed ? 'sr-only' : 'flex items-center justify-between gap-1'}>
          {radio && !recessed && radar}
          <h2 className="min-w-0 flex-1 truncate font-mono text-xs font-semibold uppercase tracking-[.12em] text-phosphor">
            <span>
              <span className="sr-only">Local space : </span>
              {system?.name}
            </span>{' '}
            / {parked || target || waypoint || followed ? 'Navigation' : 'Free flight'}
          </h2>
        </div>
        {showCourse && (
          <button
            type="button"
            onClick={() => session.exploration.openMap(waypoint ? 'galaxy' : 'local')}
            aria-label="Choose navigation target"
            title={planRoute ? 'Plan a route' : name}
            className="pointer-events-auto block w-full cursor-pointer text-right focus-visible:outline-2 focus-visible:outline-focus"
          >
            {planRoute ? (
              <span className="text-sm text-copy">
                Plan a route{' '}
                <kbd className="rounded bg-phosphor/15 px-1.5 font-mono text-phosphor">M</kbd>
              </span>
            ) : (
              <>
                <span
                  className={
                    recessed
                      ? 'block truncate text-sm font-semibold'
                      : 'block truncate text-[clamp(22px,2.6vw,34px)] font-semibold tracking-tight'
                  }
                >
                  {name}
                </span>
                {approach ? (
                  <span className="flex justify-between gap-2 text-sm">
                    <span className="text-phosphor-dim">Surface</span>
                    <strong>{formatDistance(approach.surfaceDistance)}</strong>
                  </span>
                ) : (
                  <span className="block text-sm text-copy">{range}</span>
                )}
              </>
            )}
            {!planRoute && ground && (
              <span className="mt-1 block text-xs text-phosphor-dim">
                {formatDistance(ground.elevation)} TARGET ELEV
              </span>
            )}
          </button>
        )}
        {!planRoute && !followed && !departure && system && target?.surface && (
          <LandingWeather
            compact={routeLabel !== 'standard' && !routeOpen}
            recessed={recessed}
            session={session}
            system={system}
            id={target.id}
          />
        )}
        {!planRoute &&
          !approach &&
          (!status || waypoint) &&
          (navigation.behind || !!waypoint || !!followed) && (
            <p className="mt-2 text-xs leading-4 text-phosphor-dim">{contactClass}</p>
          )}
        {action && (
          <div
            className={
              dockSwitch
                ? 'sr-only focus-within:not-sr-only [&_*]:pointer-events-none!'
                : 'mt-1 flex items-center justify-end gap-3'
            }
          >
            <button
              data-cockpit-tools={action.kind === 'target' && !waypoint ? '' : undefined}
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
              className="pointer-events-auto flex min-h-7 min-w-0 cursor-pointer items-center gap-2 text-left text-[13px] text-phosphor hover:text-focus focus-visible:outline-2 focus-visible:outline-focus"
            >
              <kbd className="order-last shrink-0 rounded bg-phosphor/15 px-1.5 font-mono text-[11px] leading-5 text-phosphor">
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
                className="pointer-events-auto shrink-0 cursor-pointer text-xs text-phosphor hover:text-focus focus-visible:outline-2 focus-visible:outline-focus"
              >
                <kbd className="rounded bg-phosphor/15 px-1.5 text-[9px] text-instrument">S S</kbd>{' '}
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
        {status && (!recessed || status.stage === 'Set throttle') && (
          <p className="text-[13px] leading-5 text-phosphor" role="status">
            {resume
              ? 'Holding'
              : status.stage === 'Set throttle'
                ? 'W / Set throttle'
                : status.stage}
            <span className={recessed ? 'sr-only' : 'block truncate text-phosphor-dim'}>
              {berth ? 'Berth' : `Arrival / ${arrival}`}
              {status.port && ` / ${status.port}`}
            </span>
          </p>
        )}
        {!recessed && showEta && !resume && status?.stage !== 'Holding' && (
          <p className="text-[13px] leading-5 text-copy tabular-nums">
            <span className="text-phosphor-dim">ETA</span> {eta ?? '—'}
            {status?.brakeIn != null && status.brakeIn > 0 && status.stage === 'Cruising' && (
              <span className="block">Brake in {formatDistance(status.brakeIn)}</span>
            )}
          </p>
        )}
        {controls && !parked && !recessed && <StormWarning session={session} />}
        {detail && !(parked && detail === 'Landed') && (
          <p
            role="status"
            className={`text-xs leading-3 ${feedback?.status === 'blocked' ? 'text-instrument' : 'text-phosphor-dim'}`}
          >
            {detail}
          </p>
        )}
      </section>
    </>
  );
}
