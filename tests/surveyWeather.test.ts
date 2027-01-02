import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { bodyRotation, surfaceArc, surfaceDirection } from '@/engine/planetary/coordinates';
import { daylightAt, weatherAt } from '@/engine/planetary/environment';
import { localSeason } from '@/engine/planetary/seasons';
import { stormCellsAt, stormWeight } from '@/engine/planetary/stormCells';
import { surfaceConditions } from '@/engine/planetary/surfaceConditions';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';
import {
  alternateSite,
  approachRisk,
  forecastStep,
  stormAhead,
  trackForecast,
  weatherWindows,
} from '@/features/exploration/approachWeather';
import { radarCells } from '@/features/exploration/stormRadar';
import {
  availableLayers,
  paintSurveyLayer,
  seasonColors,
  siteClimate,
  surveySun,
} from '@/features/exploration/surveyLayers';
import {
  chartCondition,
  siteForecast,
  weatherColors,
  weatherHeight,
  weatherLegend,
  weatherRisk,
  weatherWidth,
  windHeading,
} from '@/features/exploration/surveyWeather';

function planet(id: string) {
  const body = SYSTEMS.flatMap((system) => system.bodies).find((body) => body.id === id);
  if (!body) throw new Error(`Missing ${id}`);
  return body;
}

describe('planet survey weather', () => {
  it('distinguishes simultaneous conditions and predicts the passing Rime snow front', () => {
    const body = planet('rime');
    const [survey, reach] = body.settlements ?? [];
    if (!survey || !reach) throw new Error('Missing Rime sites');
    const time = 985650;
    const reports = siteForecast(body, survey, time);
    expect(reports.map((r) => r.minutes)).toEqual([0, 1, 3]);
    expect(reports[0]?.condition).toBe('blizzard');
    expect(reports[0]?.visibility).toBeLessThan(50);
    expect(siteForecast(body, reach, time)[0]?.condition).toBe('clear');
    expect(reports[2]?.condition).toBe('clear');
    for (const { minutes, ...future } of reports.slice(1)) {
      expect(siteForecast(body, survey, time + minutes * 60)[0]).toEqual({
        ...future,
        minutes: 0,
      });
    }
  });

  it('samples each charted landing site directly, including sites near the edge of a cell', () => {
    for (const body of SYSTEMS.flatMap((system) => system.bodies)) {
      for (const site of [...(body.settlements ?? []), ...(body.landingZones ?? [])]) {
        const direction = surfaceDirection(site.latitude, site.longitude);
        for (const report of siteForecast(body, site, 321)) {
          const weather = weatherAt(body, 321 + report.minutes * 60, direction);
          expect(report.visibility).toBe(weather.visibility);
          expect(report.windKph).toBe(
            Math.round(Math.hypot(weather.windEast, weather.windNorth) * 3.6),
          );
          expect(report.condition).toBe(weather.intensity > 0.15 ? weather.kind : 'clear');
        }
      }
    }
  });

  it.each([weatherWidth, weatherWidth / 2])(
    'aligns the %i-wide raster at the poles and longitude seam',
    (width) => {
      const height = width / 2;
      const body = planet('pelagos');
      expect(weatherLegend(body)).toEqual(expect.arrayContaining(['snow', 'rain']));
      const pixels = new Uint8Array(width * height * 4);
      paintSurveyLayer(body, 0, pixels, 'Weather', surveySun(systemFor(body.id), body, 0), width);
      const previous = pixels.slice();
      paintSurveyLayer(
        body,
        120,
        pixels,
        'Weather',
        surveySun(systemFor(body.id), body, 120),
        width,
      );
      expect(pixels.some((v, i) => v !== previous[i])).toBe(true);
      for (const latitude of [-1.57, -0.75, 0, 0.5, 1.57]) {
        for (const longitude of [-3.14, -1.5, 0, 1.3, 3.14]) {
          const x = Math.floor((longitude / (2 * Math.PI) + 0.5) * width);
          const y = Math.floor((latitude / Math.PI + 0.5) * height);
          const offset = (y * width + x) * 4;
          const direction = surfaceDirection(
            ((y + 0.5) / height - 0.5) * Math.PI,
            ((x + 0.5) / width - 0.5) * 2 * Math.PI,
          );
          const sample = weatherAt(body, 120, direction);
          expect([...pixels.subarray(offset, offset + 4)]).toEqual([
            ...weatherColors[sample.kind],
            Math.round(sample.intensity * 255),
          ]);
        }
      }
    },
  );
});

function systemFor(id: string) {
  const system = SYSTEMS.find((s) => s.bodies.some((b) => b.id === id));
  if (!system) throw new Error('Missing system');
  return system;
}

describe('forecast layers and approach advisories', () => {
  it('uses the live temperature and sunlight model at future sites on planets and moons', () => {
    for (const id of ['rime', 'pelagos', 'lyra']) {
      const body = planet(id),
        system = systemFor(id);
      const site = { latitude: 0.41, longitude: -1.7 };
      const direction = surfaceDirection(site.latitude, site.longitude);
      const world = new SystemRuntime(system, 810);
      for (const minutes of [0, 1, 3, 5, 10]) {
        const time = 810 + minutes * 60;
        const sun = surveySun(system, body, time);
        expect(world.time).toBe(810);
        const future = new SystemRuntime(system, time);
        expect(sun.dot(direction)).toBeCloseTo(daylightAt(future, body, direction), 9);
        const climate = siteClimate(body, site, time, sun);
        expect(climate.celsius).toBe(
          Math.round(surfaceConditions(body, direction, future).celsius),
        );
        expect(
          siteForecast(body, site, 810, minutes).find((r) => r.minutes === minutes)?.visibility,
        ).toBe(weatherAt(body, time, direction).visibility);
      }
    }
    expect(availableLayers(planet('lyra'))).toEqual(['Temperature', 'Day / night']);
    expect(availableLayers(planet('pelagos'))).not.toContain('Seasons');
    expect(availableLayers(planet('rime'))).toContain('Seasons');
  });

  it('encodes wind, range, day and opposite seasons at the same texel centers', () => {
    const body = planet('rime'),
      time = 985650;
    const sun = surveySun(systemFor(body.id), body, time);
    const pixels = new Uint8Array(weatherHeight * weatherWidth * 4);
    const x = 18,
      y = 60,
      i = (y * weatherWidth + x) * 4;
    const p = surfaceDirection(
      ((y + 0.5) / weatherHeight - 0.5) * Math.PI,
      ((x + 0.5) / weatherWidth - 0.5) * 2 * Math.PI,
    );
    const sample = weatherAt(body, time, p);
    paintSurveyLayer(body, time, pixels, 'Wind', sun);
    expect(Math.abs(((pixels[i] ?? 0) / 255 - 0.5) * 80 - sample.windEast)).toBeLessThan(0.16);
    expect(Math.abs(((pixels[i + 1] ?? 0) / 255 - 0.5) * 80 - sample.windNorth)).toBeLessThan(0.16);
    expect(windHeading({ ...sample, windNorth: 0, windEast: 5 })).toBe('W');
    paintSurveyLayer(body, time, pixels, 'Visibility', sun);
    expect(pixels[i]).toBe(Math.round((255 * (Math.log10(sample.visibility) - 1)) / 4));
    paintSurveyLayer(body, time, pixels, 'Day / night', sun);
    expect(pixels[i]).toBe(Math.round(255 * (0.5 + 0.5 * sun.dot(p))));
    paintSurveyLayer(body, time, pixels, 'Seasons', sun);
    const north = localSeason(body, time, p.y),
      south = localSeason(body, time, -p.y);
    if (!north || !south) throw new Error('Expected seasons');
    expect(north).not.toEqual(south);
    const j = ((weatherHeight - y - 1) * weatherWidth + x) * 4;
    expect([...pixels.slice(i, i + 3)]).toEqual(seasonColors[north]);
    expect([...pixels.slice(j, j + 3)]).toEqual(seasonColors[south]);
  });

  it('pairs a future onset with the following clearing to within a forecast step', () => {
    const body = planet('rime');
    const site = body.settlements?.[0];
    if (!site) throw new Error('Missing survey site');
    const local = surfaceDirection(site.latitude, site.longitude);
    const start = 985500;
    const prediction = weatherWindows({ body, local }, start, 34);
    const observations = Array.from({ length: 300 }, (_, second) =>
      chartCondition(weatherAt(body, start + second, local)),
    );
    const onset = observations.findIndex((kind) => kind !== 'clear');
    const clears = observations.findIndex((kind, i) => i > onset && kind === 'clear');
    expect(observations[0]).toBe('clear');
    expect(observations).toContain('blizzard');
    expect(onset).toBeGreaterThan(0);
    expect(clears).toBeGreaterThan(onset);
    expect(prediction.onset).toBeGreaterThanOrEqual(onset);
    expect(prediction.onset).toBeLessThan(onset + forecastStep);
    expect(prediction.clears).toBeGreaterThanOrEqual(clears);
    expect(prediction.clears).toBeLessThan(clears + forecastStep);
    expect(weatherWindows({ body, local }, start + 110, 34).onset).toBe(0);
  });

  it('holds a favorable surface window when there is shear higher on final', () => {
    const body = planet('rime');
    const site = body.settlements?.[0];
    if (!site) throw new Error('Missing survey site');
    const local = surfaceDirection(site.latitude, site.longitude);
    expect(weatherRisk(weatherAt(body, 790, local))).toBe('Favorable');
    expect(approachRisk({ body, local }, 790).high).toBe(true);
    expect(weatherWindows({ body, local }, 790, 0).depart).toBe(10);
  });

  it('keeps radar geometry detached and points along the actual motion of the cell', () => {
    const body = planet('rime');
    const time = 985610;
    const cell = radarCells(body, time)[0];
    if (!cell) throw new Error('Expected a storm');
    const { latitude, longitude } = cell.location;
    const center = surfaceDirection(latitude, longitude);
    const live = stormCellsAt(body, time).find((s) => s.path.id === cell.id);
    if (!live) throw new Error('Expected a matching live cell');
    expect(stormWeight(live, center, cell.height)).toBe(0);
    expect(stormWeight(live, center, cell.height / 2)).toBeGreaterThan(0);
    for (const edge of cell.ring) expect(stormWeight(live, edge, 0)).toBeCloseTo(0);
    const next = stormCellsAt(body, time + 30).find((s) => s.path.id === cell.id);
    const tip = cell.arrow[1];
    if (!next || !tip) throw new Error('Expected a surviving storm and motion arrow');
    const moved = new Vector3().copy(next.center);
    expect(surfaceArc(center, moved) * body.radius).toBeCloseTo(cell.speed * 30);
    expect(surfaceArc(moved, tip)).toBeLessThan(surfaceArc(center, tip));
    expect(cell.heading).toBe('SW');
    radarCells(body, time + 600);
    expect(radarCells(body, time)[0]).toEqual(cell);
  });

  it('waits out a whiteout at either end of the route and only offers a favorable alternate', () => {
    const body = planet('rime'),
      time = 985650;
    const site = body.settlements?.[0];
    if (!site) throw new Error('Missing survey site');
    const local = surfaceDirection(site.latitude, site.longitude);
    const origin = { body, local };
    expect(weatherRisk(weatherAt(body, time, local))).toBe('Whiteout');
    const window = weatherWindows(origin, time, 0);
    expect(window.warning).toBe(0);
    expect(window.improves).toBeGreaterThan(0);
    expect(window.clears).toBeLessThanOrEqual(180);
    const other = alternateSite(body, site, () => time);
    if (!other || window.depart === null) throw new Error('Expected a window and alternate');
    expect(other.name).not.toBe(site.name);
    expect(weatherRisk(weatherAt(body, time, other.local))).toBe('Favorable');
    expect(weatherWindows({ body, local: other.local }, time, 0, origin).depart).toBeGreaterThan(0);
    for (const step of [0, 10, 20, 30]) {
      expect(weatherRisk(weatherAt(body, time + window.depart + step, local))).toBe('Favorable');
    }
    expect(trackForecast(body, [local, local], time, 180)).toEqual(
      [45, 90, 135].map((s) => chartCondition(weatherAt(body, time + s, local))),
    );
  });

  it('warns about a blizzard near the ground and suppresses warnings above the atmosphere', () => {
    const body = planet('boreal'),
      time = 3200;
    const world = new SystemRuntime(systemFor(body.id), time);
    const local = surfaceDirection(0.12, 2.46);
    const center = world.positions.get(body.id);
    if (!center) throw new Error('Missing Boreal');
    const radial = local.clone().applyQuaternion(bodyRotation(body, time));
    const position = center
      .clone()
      .addScaledVector(radial, body.radius + surfaceHeight(body, local) + 1250);
    expect(stormAhead(world, position, new Vector3())).toEqual({ kind: 'blizzard', seconds: 0 });
    expect(
      stormAhead(world, position.clone().addScaledVector(radial, 1e6), new Vector3()),
    ).toBeNull();
    const before = new SystemRuntime(world.definition, time - 5);
    const start = before
      .bodyPositionAt(body, before.time, new Vector3())
      .addScaledVector(radial, body.radius + (body.atmosphere?.height ?? 0) + 500);
    const velocity = position
      .clone()
      .sub(start)
      .multiplyScalar(1 / 5);
    expect(stormAhead(before, start, velocity)).toEqual({ kind: 'blizzard', seconds: 5 });
    expect(before.time).toBe(time - 5);
    expect(world.time).toBe(time);
  });
});
