import { Icon } from '@/components/ui/Icon';
import { localSeason } from '@/engine/planetary/seasons';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { type SurveyLayer, seasonColors } from '../surveyLayers';
import { weatherColor, weatherLegend } from '../surveyWeather';

const gradients = {
  Wind: ['0', '50', '100+ km/h', '#1a528c,#2eebc7,#ff7d2e'],
  Temperature: ['−100', '0', '+100 °C', '#305cf2,#70f5ff 50%,#ffc742 65%,#fa2e1f'],
  Visibility: ['100 m', '1 km', '10+ km', '#ff2e29,#ffae38,#2bf2ba'],
  'Day / night': ['Night', 'Horizon', 'Day', '#0a1738,#ff902b,#ffdb85'],
} as const;

export function SurveyLegend({
  body,
  layer,
  time,
}: {
  body: CelestialDefinition;
  layer: SurveyLayer;
  time: number;
}) {
  if (layer === 'Weather')
    return (
      <>
        {weatherLegend(body).map((kind) => (
          <span key={kind} className="capitalize" style={{ color: weatherColor(kind) }}>
            <Icon name={kind} className="inline-block size-3.5 align-[-.2em] stroke-2" /> {kind}
          </span>
        ))}
        <span className="text-copy">◯ Severe</span>
      </>
    );
  if (layer === 'Seasons')
    return [1, -1].map((pole) => {
      const season = localSeason(body, time, pole);
      return (
        season && (
          <span key={pole} style={{ color: `rgb(${seasonColors[season].join(' ')})` }}>
            {pole > 0 ? 'N' : 'S'} · {season}
          </span>
        )
      );
    });
  const [low, mid, high, colors] = gradients[layer];
  return (
    <span className="flex w-full max-w-64 flex-col gap-1">
      <span className="h-1" style={{ background: `linear-gradient(to right,${colors})` }} />
      <span className="flex justify-between gap-1">
        <span>{low}</span>
        <span>{mid}</span>
        <span>{high}</span>
      </span>
    </span>
  );
}
