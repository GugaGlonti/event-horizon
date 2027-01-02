import { memo, useMemo } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';
import { useExplorationStore } from '@/stores/explorationStore';
import {
  planetWeather,
  type SiteReading,
  severeRisk,
  siteReading,
  weatherAddress,
} from '../mapWeather';
import { surveySun } from '../surveyLayers';
import { riskColors } from '../surveyWeather';

export function WarningIcon() {
  return (
    <Icon
      name="warning"
      className="inline-block size-4 shrink-0 align-[-.25em] stroke-2 motion-safe:animate-pulse"
    />
  );
}

export function WeatherIcon({ reading }: { reading: SiteReading }) {
  return (
    <Icon
      name={reading.icon}
      className="inline-block size-4 shrink-0 align-[-.25em] stroke-[1.9]"
    />
  );
}

export function weatherDescription(reading: SiteReading) {
  return `${reading.icon === 'night' ? 'Clear night' : reading.condition} · ${reading.celsius}°C · ${reading.risk}`;
}

export function SiteIndicator({
  reading,
  compact = false,
}: {
  reading: SiteReading;
  compact?: boolean;
}) {
  const severe = severeRisk(reading.risk);
  return (
    <span
      className="inline-flex max-w-full flex-wrap items-center gap-x-1 align-middle text-[11px] leading-4 normal-case tabular-nums"
      title={weatherDescription(reading)}
      style={{ color: riskColors[reading.risk] }}
    >
      <WeatherIcon reading={reading} />
      <span className="capitalize">
        {reading.icon === 'night' ? 'Clear night' : reading.condition}
      </span>
      {!compact && <span className="text-copy">{reading.celsius}°C</span>}
      {severe && <WarningIcon />}
      <span className={compact || !severe ? 'sr-only' : 'uppercase'}>{reading.risk}</span>
    </span>
  );
}

export function RegionIndicator({
  summary,
  marker = false,
}: {
  summary: ReturnType<typeof planetWeather>;
  marker?: boolean;
}) {
  if (!summary || (marker && !summary.severe)) return null;
  return (
    <span
      title={summary.label}
      className={`inline-flex items-center gap-1 text-[11px] align-middle normal-case ${marker ? 'absolute left-full top-1/2 -translate-y-1/2 bg-space/80' : ''}`}
      style={{ color: riskColors[summary.risk] }}
    >
      {summary.severe ? <WarningIcon /> : <Icon name="regions" className="size-3.5" />}
      <span className={marker ? 'sr-only' : ''}>{summary.label}</span>
    </span>
  );
}

// Only subscribe while the destination can have weather. The chart clock also
// covers remote search results before the system is selected.
export const DestinationWeather = memo(function DestinationWeather({
  system,
  id,
}: {
  system: StarSystemDefinition;
  id: string;
}) {
  const address = useMemo(() => weatherAddress(system, id), [system, id]);
  const time = useExplorationStore((s) => (address ? Math.floor(s.chart.time) : null));
  if (!address || time === null) return null;
  const { body, site } = address;
  if (!site) return <RegionIndicator summary={planetWeather(body, time)} />;
  return <SiteIndicator reading={siteReading(body, site, time, surveySun(system, body, time))} />;
});
