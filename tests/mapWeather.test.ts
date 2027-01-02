import { describe, expect, it } from 'vitest';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { SYSTEMS } from '@/engine/world/systems';
import { planetWeather, siteReading, weatherAddress } from '@/features/exploration/mapWeather';
import { surveySun } from '@/features/exploration/surveyLayers';
import { siteForecast } from '@/features/exploration/surveyWeather';

function systemFor(id: string) {
  const match = SYSTEMS.find((s) => s.bodies.some((b) => b.id === id));
  if (!match) throw new Error('Missing world');
  return match;
}

describe('destination weather indicators', () => {
  it('counts unique landing sites, including the far side, without adding ports or landmarks', () => {
    for (const system of SYSTEMS)
      for (const body of system.bodies) {
        const sites = [...(body.settlements ?? []), ...(body.landingZones ?? [])];
        const time = 985650;
        const summary = planetWeather(body, time);
        if (!body.landable || !body.atmosphere || !sites.length) {
          expect(summary).toBeNull();
          continue;
        }
        const reports = sites.map((site) => siteForecast(body, site, time)[0]);
        expect(summary?.total).toBe(sites.length);
        expect(summary?.affected).toBe(reports.filter((r) => r?.condition !== 'clear').length);
        expect(summary?.severe).toBe(
          reports.filter((r) => r?.risk === 'Severe' || r?.risk === 'Whiteout').length,
        );
      }
  });

  it('resolves a surface station and its city to the same site, and omits airless and orbital targets', () => {
    const system = systemFor('pelagos');
    const capital = weatherAddress(system, 'pelagos-capital-0');
    expect(capital?.site?.name).toBe('Port Helios');
    expect(weatherAddress(system, 'pelagos-capital-0-spaceport')).toEqual(capital);
    expect(weatherAddress(system, 'pelagos')?.site).toBeNull();
    const orbital = system.stations?.find((station) => !station.surfaceAnchor);
    if (!orbital) throw new Error('Missing orbital facility');
    expect(weatherAddress(system, orbital.id)).toBeNull();
    expect(weatherAddress(system, 'lyra')).toBeNull();
    expect(weatherAddress(system, 'rime')).toBeNull();
    expect(weatherAddress(system, null)).toBeNull();
  });

  it('matches each Rime icon and its severity to the selected forecast time', () => {
    const system = systemFor('rime');
    const body = weatherAddress(system, 'rime')?.body;
    const site = body?.settlements?.[0];
    if (!body || !site) throw new Error('Missing Rime');
    const time = 985650;
    const summary = planetWeather(body, time);
    expect(summary?.risk).toBe('Whiteout');
    expect(summary?.affected).toBeLessThan(summary?.total ?? 0);
    const now = siteReading(body, site, time, surveySun(system, body, time));
    expect(now).toMatchObject({ condition: 'blizzard', icon: 'blizzard', risk: 'Whiteout' });
    const later = siteReading(body, site, time + 180, surveySun(system, body, time + 180));
    expect(later.condition).toBe('clear');
    expect(later.risk).toBe('Favorable');
    const local = surfaceDirection(site.latitude, site.longitude);
    const sample = weatherAt(body, time + 180, local);
    expect(siteReading(body, site, time + 180, local, sample).icon).toBe('clear');
    expect(siteReading(body, site, time + 180, local.clone().negate(), sample).icon).toBe('night');
  });
});
