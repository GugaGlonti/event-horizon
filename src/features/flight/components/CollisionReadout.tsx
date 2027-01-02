import type { ReactNode } from 'react';
import { collisionSeverity } from '@/engine/simulation/collisionForecast';
import { MAX_MANEUVER_CLEARANCE } from '@/engine/simulation/maneuverClearance';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { GAME_CONFIG } from '@/features/flight/config';
import {
  BRAKE_NOW_SECONDS,
  formatBrakeTime,
  PREPARE_BRAKE_SECONDS,
} from '@/features/flight/flightInstruments';
import { useFlightStore } from '@/stores/flightStore';

const colors = {
  caution: 'text-instrument',
  imminent: 'text-combat',
  critical: 'text-collision-critical',
};

function formatClearance(metres: number | null) {
  if (metres === null) return '—';
  return `${metres === MAX_MANEUVER_CLEARANCE ? '≥' : '+'}${metres}`;
}

/** The map shares the flight warning, but the pilot must close it before braking. */
export function CollisionReadout({
  active,
  inMap = false,
  pullUp = false,
  expanded = true,
  keepControlsVisible = false,
  children,
}: {
  active: boolean;
  inMap?: boolean;
  pullUp?: boolean;
  expanded?: boolean;
  keepControlsVisible?: boolean;
  children?: ReactNode;
}) {
  const warning = useFlightStore((state) => (active ? state.collisionWarning : null));
  const advisory = useFlightStore((state) => (active ? state.collisionAdvisory : null));
  const planet = useFlightStore((state) => (active ? state.planetBraking : null));
  const forward = useFlightStore((state) => state.cameraMode !== 'rear');
  const hazard = warning?.name ?? advisory?.closePass;
  const recovery = warning?.recovery;
  const brakeIn = recovery ? recovery.brakeIn : (planet?.brakeIn ?? null);
  const approach = !hazard && brakeIn !== null && brakeIn <= PREPARE_BRAKE_SECONDS;
  const urgent = brakeIn !== null && brakeIn <= BRAKE_NOW_SECONDS;
  const severity = warning
    ? collisionSeverity(warning)
    : approach && urgent
      ? 'imminent'
      : 'caution';
  const critical = severity === 'critical';
  const details = forward && !critical ? advisory?.maneuver : null;
  const action = warning ? details?.action : null;
  const braking = planet?.braking && brakeIn !== null && brakeIn > 0;
  const instruction =
    approach && brakeIn > 0 && !urgent && !braking
      ? 'Prepare to brake'
      : action === 'climb'
        ? pullUp
          ? 'R · Pull up!'
          : 'R · Climb'
        : action === 'brake' || (approach && brakeIn > 0)
          ? braking
            ? 'Braking'
            : urgent
              ? 'S · Brake now'
              : 'S · Brake'
          : null;
  const margin =
    brakeIn === null
      ? recovery
        ? 'No powered braking'
        : null
      : brakeIn <= 0
        ? 'Too late to stop'
        : action === 'climb'
          ? `Brake margin +${formatBrakeTime(brakeIn)}`
          : `${formatBrakeTime(brakeIn)} left to brake`;
  const target = hazard ?? (approach ? planet?.name : null);
  const distance = recovery?.distance ?? planet?.contactDistance;
  const countdown = warning
    ? `${Math.max(GAME_CONFIG.collisionForecastInterval, warning.seconds).toFixed(2)} s`
    : null;
  const alert = warning
    ? critical
      ? `Brace for impact. No clear path. ${warning.name}.`
      : `Collision ${severity === 'imminent' ? 'imminent' : 'warning'}. ${warning.name}.`
    : '';
  const status = [
    advisory?.closePass && `Close pass. ${advisory.closePass}.`,
    details?.crossing && `Held path crosses ${details.crossing}.`,
    approach && brakeIn <= 0 && 'Too late to stop.',
    instruction && (inMap ? `Close the map with M. ${instruction}` : instruction),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <span role="alert" className="sr-only">
        {alert}
      </span>
      <span role="status" className="sr-only">
        {status}
      </span>
      {target && (
        <section
          aria-label={approach ? 'Braking warning' : 'Collision guidance'}
          data-braking-warning={brakeIn !== null ? '' : undefined}
          data-severity={severity}
          className={`w-full max-w-92 border-x-2 border-current bg-linear-to-r from-space/80 via-space/95 to-space/80 px-3 py-1 font-mono uppercase tabular-nums ${colors[severity]}`}
        >
          <div className="flex items-center justify-between gap-2 whitespace-nowrap">
            <span className="min-w-0 truncate text-base/5 font-bold tracking-wider" title={target}>
              {warning && <span aria-hidden="true">▲ </span>}
              {target}
            </span>
            {countdown ? (
              <span className="shrink-0 text-lg/5 font-semibold">
                {countdown}
                <span className="text-xs"> to impact</span>
              </span>
            ) : (
              <span className="text-xs tracking-widest">
                {approach ? 'Brake point' : 'Close pass'}
              </span>
            )}
          </div>
          {critical ? (
            <p className="text-center text-sm font-bold tracking-[0.18em]">Brace for impact</p>
          ) : (
            <>
              {(recovery || margin || instruction) && (
                <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 border-t border-current/40 pt-1 text-[13px]/4">
                  <span className="text-copy">
                    {distance != null && formatDistance(distance)}
                    {distance != null && margin && ' · '}
                    {margin}
                  </span>
                  {instruction && (
                    <strong className="whitespace-nowrap">
                      {inMap && 'M → '}
                      {instruction}
                    </strong>
                  )}
                </div>
              )}
              {details && expanded && (
                <div className="mt-1 flex justify-between text-xs/4 text-traffic">
                  <span title="Measured course change / best tested rate">
                    Turn {Math.round(details.turnRate)} / {Math.round(details.availableTurnRate)}°/s
                  </span>
                  <span title="Held path / best tested hull clearance">
                    Clear {formatClearance(details.clearance)}
                    {details.clearance !== details.bestClearance &&
                      ` / ${formatClearance(details.bestClearance)}`}{' '}
                    m
                  </span>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {children && (
        <div hidden={!keepControlsVisible && !!target} className="contents">
          {children}
        </div>
      )}
    </>
  );
}
