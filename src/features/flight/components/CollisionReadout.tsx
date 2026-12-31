import type { ReactNode } from 'react';
import { collisionSeverity } from '@/engine/simulation/collisionForecast';
import { MAX_MANEUVER_CLEARANCE } from '@/engine/simulation/maneuverClearance';
import { GAME_CONFIG } from '@/features/flight/config';
import { BRAKE_NOW_SECONDS, formatBrakeTime } from '@/features/flight/flightInstruments';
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
  children,
}: {
  active: boolean;
  inMap?: boolean;
  children?: ReactNode;
}) {
  const warning = useFlightStore((state) => (active ? state.collisionWarning : null));
  const advisory = useFlightStore((state) => (active ? state.collisionAdvisory : null));
  const planet = useFlightStore((state) => (active ? state.planetBraking : null));
  const forward = useFlightStore((state) => state.cameraMode !== 'rear');
  const severity = warning ? collisionSeverity(warning) : 'caution';
  const critical = severity === 'critical';
  const hazard = warning?.name ?? advisory?.closePass;
  const details = forward && !critical ? advisory?.maneuver : null;
  const selectedHazard = planet && warning?.bodyId === planet.bodyId;
  const brakeIn = planet && (!hazard || selectedHazard) && !critical ? planet.brakeIn : null;
  const showBrake = brakeIn !== null && brakeIn <= 5;
  const suggestBrake = details?.brake && !selectedHazard;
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
    suggestBrake && (inMap ? 'Close the map with M, then hold S to brake.' : 'Hold S to brake.'),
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
      {showBrake && (
        <section
          aria-label="Braking warning"
          className={`border-x-2 bg-space/85 px-4 py-1 text-sm font-bold tracking-wider tabular-nums ${brakeIn <= BRAKE_NOW_SECONDS ? 'border-combat text-combat' : 'border-instrument text-instrument'}`}
        >
          <span role="alert">
            {inMap && 'M · Close map / '}
            {brakeIn <= 0
              ? 'Turn away · Too late to stop'
              : planet?.braking
                ? 'Braking'
                : brakeIn <= BRAKE_NOW_SECONDS
                  ? 'S · Brake now'
                  : 'Prepare to brake'}
          </span>
          {' / '}
          {planet?.name}
          {brakeIn > 0 && ` · ${formatBrakeTime(brakeIn)} left`}
        </section>
      )}
      {hazard && (
        <section
          aria-label="Collision guidance"
          data-severity={severity}
          className={`flex min-h-9 w-full max-w-92 flex-col items-center justify-center gap-0.5 ${colors[severity]}`}
        >
          <div className="flex w-full min-w-0 items-center justify-center gap-2 whitespace-nowrap">
            <span aria-hidden="true" className="h-px max-w-9 flex-1 bg-current/55" />
            {critical && (
              <span className="shrink-0 text-xs font-bold tracking-widest">Brace for impact</span>
            )}
            {countdown ? (
              <span className="shrink-0 text-lg/5 tabular-nums">
                {countdown}
                <span className={selectedHazard && showBrake ? 'text-[11px]' : 'sr-only'}>
                  {' '}
                  to impact
                </span>
              </span>
            ) : (
              <span className="shrink-0 text-xs tracking-wide">Close pass</span>
            )}
            <span className="min-w-0 truncate text-[11px] tracking-wide" title={hazard}>
              {hazard}
            </span>
            <span aria-hidden="true" className="h-px max-w-9 flex-1 bg-current/55" />
          </div>
          {details && (
            <dl className="flex w-full flex-wrap justify-center gap-x-3 gap-y-0.5 text-[10px]/3 whitespace-nowrap text-traffic tabular-nums">
              <div
                className="flex items-baseline gap-1"
                title="Measured course change / best tested rate"
              >
                <dt className="text-traffic/70">Turn</dt>
                <dd>
                  {Math.round(details.turnRate)} / {Math.round(details.availableTurnRate)}°/s
                </dd>
              </div>
              <div
                className="flex items-baseline gap-1"
                title="Held path / best tested hull clearance"
              >
                <dt className="text-traffic/70">Clear</dt>
                <dd>
                  {formatClearance(details.clearance)}
                  {details.clearance !== details.bestClearance &&
                    ` / ${formatClearance(details.bestClearance)}`}{' '}
                  m
                </dd>
              </div>
              {suggestBrake && (
                <div className="flex items-baseline gap-1 text-instrument">
                  <dt>
                    {inMap && (
                      <>
                        <kbd>M</kbd> →{' '}
                      </>
                    )}
                    <kbd>S</kbd>
                  </dt>
                  <dd>Brake</dd>
                </div>
              )}
            </dl>
          )}
        </section>
      )}
      {children && (
        <div hidden={Boolean(hazard) || showBrake} className="contents">
          {children}
        </div>
      )}
    </>
  );
}
