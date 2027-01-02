import { memo } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';
import type { GlobeCenter } from '../globeProjection';
import { type SiteReading, severeRisk } from '../mapWeather';
import { siteClimate, surveySun } from '../surveyLayers';
import { riskColors, siteForecast, weatherColor } from '../surveyWeather';
import { formatDistance } from './LocalSystemMap';
import { WarningIcon, WeatherIcon } from './WeatherIndicators';

export const SiteForecast = memo(function SiteForecast({
  body,
  system,
  location,
  time,
  minutes: offset,
  reading,
  sun,
}: {
  body: CelestialDefinition;
  system: StarSystemDefinition;
  location: GlobeCenter;
  reading: SiteReading | undefined;
  time: number;
  minutes: number;
  sun: Vector3;
}) {
  const climate = reading ?? siteClimate(body, location, time + offset * 60, sun);
  const local = (
    <span className="block text-xs text-phosphor-dim">
      {reading && (
        <span style={{ color: riskColors[reading.risk] }}>
          <WeatherIcon reading={reading} />{' '}
        </span>
      )}
      {offset ? `+${offset} min` : 'Live'} · {climate.celsius}°C · {climate.sunlight}
      {climate.season && ` · ${climate.season}`}
    </span>
  );
  if (!body.atmosphere)
    return <span className="block text-xs text-phosphor-dim">Airless · No weather{local}</span>;
  const reports = siteForecast(body, location, time, offset);
  const direction = surfaceDirection(location.latitude, location.longitude);
  const current = reports.find((row) => row.minutes === offset);
  return (
    <>
      {local}
      {current && (
        <span className="block text-xs">
          <span className="font-bold uppercase" style={{ color: riskColors[current.risk] }}>
            {severeRisk(current.risk) && <WarningIcon />} {current.risk}
          </span>
          <span className="text-phosphor-dim">
            {' '}
            · {current.heading === 'Calm' ? 'Calm' : `Wind toward ${current.heading}`}
          </span>
          {current.cell && <span className="block text-phosphor-dim">Cell {current.cell}</span>}
        </span>
      )}
      <span className="mt-1.5 grid grid-cols-[auto_1fr_auto_auto] items-baseline gap-x-2 gap-y-0.5 border-t border-line/60 pt-1 text-xs tabular-nums max-lg:text-[11px]">
        <span className="col-span-2 text-[10px] uppercase tracking-wider text-phosphor-dim">
          Forecast
        </span>
        <span className="text-right text-[10px] uppercase tracking-wider text-phosphor-dim">
          Wind
        </span>
        <span className="text-right text-[10px] uppercase tracking-wider text-phosphor-dim">
          Visibility
        </span>
        {reports.map(({ minutes, condition, windKph, visibility, risk }) => {
          const night =
            condition === 'clear' &&
            direction.dot(
              minutes === offset ? sun : surveySun(system, body, time + minutes * 60),
            ) <= 0;
          return (
            <span
              key={minutes}
              className={`contents ${minutes === offset ? 'font-bold text-phosphor' : 'text-phosphor-dim'}`}
            >
              <span>{minutes ? `+${minutes} min` : 'Now'}</span>
              <span className="capitalize" style={{ color: weatherColor(condition) }}>
                <span style={{ color: riskColors[risk] }}>
                  <Icon
                    name={night ? 'night' : condition}
                    className="inline-block size-3.5 stroke-2 align-[-.22em]"
                  />
                </span>{' '}
                {condition}
              </span>
              <span className="text-right">
                <span className="sr-only">Wind </span>
                {windKph} km/h
              </span>
              <span className={`text-right ${visibility < 1000 ? 'text-instrument' : ''}`}>
                <span className="sr-only">Visibility </span>
                {formatDistance(visibility)}
              </span>
            </span>
          );
        })}
      </span>
    </>
  );
});
