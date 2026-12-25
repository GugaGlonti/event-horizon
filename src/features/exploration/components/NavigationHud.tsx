import { InstrumentHeading } from '@/components/ui/InstrumentHeading';
import { navigationContacts } from '@/engine/navigation/contacts';
import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import {
  bodyLabel,
  formatBearing,
  formatDistance,
} from '@/features/exploration/components/LocalSystemMap';
import { isNavigationContextAction } from '@/features/flight/contextAction';
import type { FlightSession } from '@/features/flight/FlightSession';
import { getAutopilotEta } from '@/features/flight/flightInstruments';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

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
  const departure = useExplorationStore((state) => state.departure);
  const ship = useExplorationStore((state) => state.chart.ship);
  const contextAction = useFlightStore((state) => state.contextAction);
  const contextFeedback = useFlightStore((state) => state.contextFeedback);
  const cruiseSpeed = useFlightStore(({ telemetry }) =>
    telemetry.fuel > 0
      ? Math.min(telemetry.selectedThrottle * SUBLIGHT_CONFIG.maxSpeed, telemetry.sublightLimit)
      : 0,
  );
  const action = controls && isNavigationContextAction(contextAction) ? contextAction : null;
  const feedback = controls && contextFeedback?.navigation ? contextFeedback : null;
  const waypoint = action && action.kind !== 'target' && departure?.waypoint ? departure : null;
  const destination =
    waypoint &&
    session.exploration.systems.find((candidate) => candidate.id === waypoint.destinationId);
  const system = session.exploration.systems.find((candidate) => candidate.id === systemId);
  const target = (system ? navigationContacts(system) : []).find(
    (body) => body.id === navigation.targetId,
  );
  const nearest = (system ? navigationContacts(system) : []).find(
    (body) => body.id === navigation.nearestId,
  );
  const ground = waypoint ? null : navigation.groundTrack;
  const bearing = waypoint ?? navigation;
  const name = waypoint ? 'Launch waypoint' : (target?.name ?? 'No target');
  const range = waypoint
    ? formatDistance(waypoint.distance)
    : ground
      ? `${formatDistance(ground.range)} GND / ${formatBearing(ground.bearing)}`
      : target
        ? `${formatDistance(navigation.surfaceDistance)} / ${target.kind === 'station' ? 'RANGE' : 'SURFACE'}`
        : 'L / SELECT CONTACT';
  const contactClass = waypoint
    ? [destination?.name, waypoint.behind ? 'ASTERN' : null].filter(Boolean).join(' / ')
    : target
      ? `${bodyLabel(target)} / ${navigation.behind ? 'ASTERN' : navigation.aligned ? 'ALIGNED' : 'OFF AXIS'}`
      : nearest
        ? `NEAR ${nearest.name}`
        : 'AIM / TAB TO LOCK';
  const status = controls ? session.autopilotRoute : null;
  const showEta = status?.phase === 'flying' || (!status && action?.kind === 'release-autopilot');
  const eta = status?.phase === 'flying' ? getAutopilotEta(ship, status.path, cruiseSpeed) : null;
  const detail =
    (action?.kind === 'release-autopilot' ? action.detail : null) ??
    (feedback?.message === action?.label ? null : feedback?.message);
  return (
    <section aria-label="Navigation target" className="w-full min-w-0 max-w-88">
      <InstrumentHeading>
        <span>Navigation</span>
        <span className="ml-auto text-phosphor/60">
          {status || action?.kind === 'release-autopilot'
            ? 'AUTO'
            : target || waypoint
              ? 'TRACK'
              : 'FREE'}
        </span>
      </InstrumentHeading>
      <div className="flex items-center gap-3">
        <svg
          viewBox="0 0 100 100"
          className={`aspect-square max-w-1/2 shrink-0 text-phosphor/80 [@media(max-height:650px)]:w-30 ${compact ? 'w-35' : 'w-36'}`}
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
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() =>
              session.exploration.openMap(
                waypoint ? 'galaxy' : target?.surface ? 'planetary' : 'local',
              )
            }
            aria-label="Choose navigation target"
            className="pointer-events-auto block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="block truncate text-base tracking-wider text-phosphor">{name}</span>
            <span className="mt-1 block text-xs text-instrument">{range}</span>
            {ground && (
              <span className="mt-1 block text-[10px] text-phosphor-dim">
                {formatDistance(ground.elevation)} TARGET ELEV
              </span>
            )}
          </button>
          <p className="mt-2 text-[10px] leading-4 text-phosphor-dim">{contactClass}</p>
          {action && (
            <div className="mt-1.5 flex items-center gap-1">
              <button
                type="button"
                aria-keyshortcuts="Tab"
                aria-label={
                  action.kind === 'release-autopilot' ? 'Release autopilot' : action.label
                }
                title={action.detail ?? action.label}
                onClick={session.contextAction}
                className="pointer-events-auto flex min-h-7 min-w-0 cursor-pointer items-center gap-1.5 text-left text-[10px] text-phosphor hover:text-focus focus-visible:outline-2 focus-visible:outline-focus"
              >
                <kbd className="shrink-0 rounded-xs border border-current/50 px-1 text-[9px] leading-4 text-instrument">
                  TAB
                </kbd>
                <span className="truncate">{action.label}</span>
              </button>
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
          {showEta && (
            <p className="text-[10px] leading-4 text-instrument tabular-nums">
              <span className="text-phosphor-dim">ETA</span> {eta ?? '—'}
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
