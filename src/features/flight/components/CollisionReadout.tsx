import type { ReactNode } from 'react';
import { collisionSeverity } from '@/engine/simulation/collisionForecast';
import { MAX_MANEUVER_CLEARANCE } from '@/engine/simulation/maneuverClearance';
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
  expanded = true,
  keepControlsVisible = false,
  children,
}: {
  active: boolean;
  inMap?: boolean;
  expanded?: boolean;
  keepControlsVisible?: boolean;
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
  const showBrake = brakeIn !== null && brakeIn <= PREPARE_BRAKE_SECONDS;
  const combined = showBrake && selectedHazard;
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
          data-braking-warning=""
          className={`flex flex-col items-center text-center font-semibold tabular-nums ${planet?.braking && brakeIn > 0 ? 'text-phosphor' : brakeIn <= BRAKE_NOW_SECONDS ? 'text-combat' : 'text-instrument'}`}
        >
          <span
            role="alert"
            className="slipstream-alert border-x-2 border-current bg-space/85 px-5 py-1 text-lg font-bold in-[.slipstream]:text-[clamp(20px,2vw,26px)] uppercase tracking-wider"
          >
            {inMap && 'M · Close map / '}
            {brakeIn <= 0 ? (
              'Turn away'
            ) : planet?.braking ? (
              'Braking'
            ) : brakeIn <= BRAKE_NOW_SECONDS ? (
              <>
                <kbd className="inline-block rounded bg-combat px-1.5 text-[.85em] text-space [text-shadow:none]">
                  S
                </kbd>{' '}
                · Brake now
              </>
            ) : (
              'Prepare to brake'
            )}
          </span>
          <span className="mt-1 rounded-sm bg-space/60 px-2 py-0.5 text-sm text-copy">
            {brakeIn <= 0
              ? 'Too late to stop'
              : planet?.braking
                ? planet.name
                : `${formatBrakeTime(brakeIn)} left to brake`}
            {combined && countdown
              ? ` · Impact in ${countdown}`
              : !planet?.braking || brakeIn <= 0
                ? ` · ${planet?.name}`
                : null}
          </span>
        </section>
      )}
      {hazard && (
        <section
          aria-label="Collision guidance"
          data-severity={severity}
          className={
            combined && !expanded
              ? 'sr-only'
              : `flex w-full max-w-92 bg-linear-to-r from-transparent via-space/85 to-transparent flex-col items-center justify-center gap-1 ${colors[severity]}`
          }
        >
          {!combined && (
            <div className="flex w-full min-w-0 items-center justify-center gap-2 whitespace-nowrap">
              <span aria-hidden="true" className="h-px max-w-9 flex-1 bg-current/55" />
              {critical && (
                <span className="shrink-0 text-xs font-bold tracking-widest">Brace for impact</span>
              )}
              {countdown ? (
                <span className="shrink-0 text-lg/5 tabular-nums">
                  {countdown}
                  <span className="text-[11px]"> to impact</span>
                </span>
              ) : (
                <span className="shrink-0 text-xs tracking-wide">Close pass</span>
              )}
              <span className="min-w-0 truncate text-sm font-semibold" title={hazard}>
                {hazard}
              </span>
              <span aria-hidden="true" className="h-px max-w-9 flex-1 bg-current/55" />
            </div>
          )}
          {details && (expanded || suggestBrake) && (
            <dl className="flex w-full flex-wrap justify-center gap-x-3 gap-y-0.5 text-[11px]/3 whitespace-nowrap text-traffic tabular-nums">
              {expanded && (
                <>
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
                </>
              )}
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
        <div hidden={!keepControlsVisible && (Boolean(hazard) || showBrake)} className="contents">
          {children}
        </div>
      )}
    </>
  );
}
