import { memo, useMemo } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Vector3 } from '@/engine/math/linear';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { formatRouteTime } from '@/features/flight/flightInstruments';
import { useExplorationStore } from '@/stores/explorationStore';
import { approachForecast, forecastHorizon, forecastStep, stormAhead } from '../approachWeather';
import { siteReading, weatherAddress } from '../mapWeather';
import { surveySun } from '../surveyLayers';
import { chartCondition, riskColors, weatherRisk, windHeading } from '../surveyWeather';
import { formatDistance } from './LocalSystemMap';
import { SiteIndicator, WarningIcon } from './WeatherIndicators';

const horizon = `${forecastHorizon / 60} min`;
const delay = (s: number | null) =>
  s === null ? `>${horizon}` : s === 0 ? 'now' : `+${formatRouteTime(s)}`;

// The footer and the expanded site report share a single live route estimate.
export function useCourseWeather(
  session: FlightSession,
  system: StarSystemDefinition,
  targetId: string | null,
) {
  const address = useMemo(() => weatherAddress(system, targetId), [system, targetId]);
  const source = useExplorationStore((s) => s.systemId);
  const time = useExplorationStore((s) => (address?.site ? Math.floor(s.chart.time) : null));
  return useMemo(() => {
    if (!address?.site || time === null || source !== session.exploration.world.definition.id)
      return null;
    const { site, body } = address;
    const now = siteReading(body, site, time, surveySun(system, body, time));
    const report = approachForecast(session, system, body, site, time);
    const arrival =
      report &&
      siteReading(
        body,
        site,
        time + report.eta,
        surveySun(system, body, time + report.eta),
        report.arrival,
      );
    return { now, arrival, report, site };
  }, [address, session, system, time, source]);
}
export type CourseWeather = ReturnType<typeof useCourseWeather>;

export const ApproachForecast = memo(function ApproachForecast({
  report,
}: {
  report: ReturnType<typeof approachForecast>;
}) {
  if (!report)
    return <span className="block text-xs text-instrument">Arrival estimate unavailable</span>;
  const { arrival, eta, windows, track, active, risk } = report;
  const wind = Math.round(Math.hypot(arrival.windEast, arrival.windNorth) * 3.6);
  return (
    <span className="mt-1.5 grid gap-0.5 border-t border-line/60 pt-1 text-xs tabular-nums text-phosphor-dim">
      <span className="uppercase text-phosphor">
        {active ? 'Autopilot' : 'Est. approach'} · ETA {formatRouteTime(eta)}
      </span>
      <span style={{ color: riskColors[weatherRisk(arrival)] }}>
        Arrival · {chartCondition(arrival)} / {formatDistance(arrival.visibility)} vis
      </span>
      <span>
        Wind {wind} km/h {windHeading(arrival)} ·{' '}
        <span className={risk.high ? 'font-bold text-instrument' : ''}>
          Shear {risk.high ? 'HIGH' : 'low'} {risk.shear.toFixed(1)} m/s
        </span>
      </span>
      <span>Ground track · {track.join(' → ')}</span>
      <span className="mt-1 border-t border-line/60 pt-1 uppercase text-phosphor">
        From now · {horizon} / {forecastStep} s steps
      </span>
      <span>
        {windows.onset === null ? (
          'No weather onset expected'
        ) : (
          <>
            {windows.onset === 0 ? 'Active now' : `Onset ${delay(windows.onset)}`} · Clear{' '}
            {delay(windows.clears)}
          </>
        )}
      </span>
      {windows.warning !== null && (
        <span className="text-instrument">
          <WarningIcon /> Severe weather {delay(windows.warning)} at site
        </span>
      )}
      {windows.onset === 0 && windows.improves !== windows.clears && (
        <span>Improves {delay(windows.improves)}</span>
      )}
      <span>
        {windows.depart === null ? (
          'No favorable window in 10 min'
        ) : active ? (
          <>Landing window {delay(windows.depart + eta)}</>
        ) : (
          <>
            Depart {delay(windows.depart)} → land {delay(windows.depart + eta)}
          </>
        )}
      </span>
    </span>
  );
});

export const LandingWeather = memo(function LandingWeather({
  session,
  system,
  id,
  recessed,
  compact,
}: {
  session: FlightSession;
  system: StarSystemDefinition;
  id: string;
  recessed: boolean;
  compact: boolean;
}) {
  const course = useCourseWeather(session, system, id);
  if (!course) return null;
  const { now, site, report } = course;
  if (
    compact &&
    !report?.risk.high &&
    now.condition === 'clear' &&
    (!report || report.arrival.intensity <= 0.15)
  ) {
    const warning = report?.windows.warning;
    if (!report || warning == null || warning > report.eta) return null;
    return (
      <p className="flight-projection relative text-xs text-instrument">
        <WarningIcon /> Severe weather at site {delay(warning)}
      </p>
    );
  }
  return (
    <section
      aria-label="Landing weather"
      className={`text-xs leading-4 text-copy tabular-nums ${recessed ? 'flight-projection relative ml-auto w-fit px-2 py-1' : ''}`}
    >
      <p className="flex items-center justify-end gap-1">
        <span className="truncate">{compact ? 'At site' : recessed ? site.name : 'Now'}</span>
        <span className="shrink-0">
          · <SiteIndicator reading={now} compact={recessed} />
        </span>
      </p>
      {report && (
        <>
          <p>
            ETA {formatRouteTime(report.eta)} · {chartCondition(report.arrival)} ·{' '}
            {formatDistance(report.arrival.visibility)} vis
          </p>
          <p>
            {report.risk.high && <strong className="text-instrument">SHEAR · </strong>}
            {report.windows.onset === 0
              ? `Clear ${delay(report.windows.clears)}`
              : `Onset ${delay(report.windows.onset)}`}
          </p>
        </>
      )}
    </section>
  );
});

export const StormWarning = memo(function StormWarning({ session }: { session: FlightSession }) {
  useExplorationStore((s) => Math.floor(s.chart.time));
  const world = session.exploration.world;
  const alert = stormAhead(world, session.position, session.controller.copyVelocity(new Vector3()));
  if (!alert) return null;
  return (
    <p
      role="status"
      className="flex items-center justify-end gap-1 text-xs uppercase text-instrument"
    >
      <WarningIcon /> <Icon name={alert.kind} className="stroke-2" />
      Severe {alert.kind} {alert.seconds ? `ahead / ~${alert.seconds} s` : 'here'}
    </p>
  );
});
