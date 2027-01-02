import type { Vector3 } from '@/engine/math/linear';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import type { CelestialDefinition, StarSystemDefinition } from '@/engine/world/worldTypes';
import type { GlobeCenter } from './globeProjection';
import { siteClimate } from './surveyLayers';
import { chartCondition, weatherRisk } from './surveyWeather';

export function weatherAddress(system: StarSystemDefinition, id: string | null) {
  if (!id) return null;
  const station = system.stations?.find((s) => s.id === id && s.surfaceAnchor);
  for (const body of system.bodies) {
    if (!body.atmosphere || body.kind === 'gas-giant' || body.kind === 'star') continue;
    if (id === body.id) return { body, site: null };
    const site =
      body.settlements?.find(
        (s) => s.id === id || (station && station.id === `${s.id}-spaceport`),
      ) ??
      body.landingZones?.find((s) => s.id === id) ??
      body.pointsOfInterest?.find((s) => s.id === id);
    if (site) return { body, site };
    if (station?.surfaceAnchor && station.parentId === body.id)
      return { body, site: { id, name: station.name, ...station.surfaceAnchor } };
  }
  return null;
}

export function siteReading(
  body: CelestialDefinition,
  site: GlobeCenter,
  time: number,
  sun: Vector3,
  sample = weatherAt(body, time, surfaceDirection(site.latitude, site.longitude)),
) {
  const climate = siteClimate(body, site, time, sun, sample);
  const condition = chartCondition(sample);
  const icon = condition === 'clear' && climate.sunlight === 'Night' ? 'night' : condition;
  const risk = weatherRisk(sample);
  return { ...climate, condition, icon, risk, visibility: sample.visibility } as const;
}
export type SiteReading = ReturnType<typeof siteReading>;

export function severeRisk(risk: SiteReading['risk']) {
  return risk === 'Whiteout' || risk === 'Severe';
}

// Count each charted landing destination once. Its port and crew are aliases.
export function planetWeather(body: CelestialDefinition, time: number) {
  if (!body.landable || !body.atmosphere) return null;
  const sites = [...(body.settlements ?? []), ...(body.landingZones ?? [])];
  if (!sites.length) return null;
  let affected = 0,
    severe = 0;
  let risk: SiteReading['risk'] = 'Favorable';
  for (const site of sites) {
    const sample = weatherAt(body, time, surfaceDirection(site.latitude, site.longitude));
    if (chartCondition(sample) === 'clear') continue;
    affected++;
    const local = weatherRisk(sample);
    if (severeRisk(local)) severe++;
    if (local === 'Whiteout' || (local === 'Severe' && risk !== 'Whiteout') || risk === 'Favorable')
      risk = local;
  }
  const counts =
    sites.length === 1
      ? affected
        ? '1 site affected'
        : '1 site clear'
      : `${affected} of ${sites.length} sites affected`;
  const label = severe ? `${counts} · ${severe} severe` : counts;
  return { affected, total: sites.length, severe, risk, label };
}
