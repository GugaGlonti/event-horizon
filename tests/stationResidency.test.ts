import { expect, it } from 'vitest';
import { VESPER_STATION } from '@/engine/stations/stations';
import { stationResidency } from '@/features/stations/stationResidency';

it('warms a destination exterior without extending its display range or opening the walkways', () => {
  const station = VESPER_STATION;
  const ahead = stationResidency(station, 1e12, 300_000);
  expect(ahead).toEqual({ station, ahead: true, fixtures: false });
  expect(stationResidency(station, 1_700_000, 300_000, ahead)).toBe(ahead);
  expect(stationResidency(station, 1_700_000, Infinity, ahead)).toBeUndefined();
  const exterior = stationResidency(station, 1_550_000, Infinity, ahead);
  expect(exterior).toEqual({ station, ahead: false, fixtures: false });
  expect(stationResidency(station, 1_700_000, Infinity, exterior)).toBe(exterior);
  expect(stationResidency(station, 1_900_000, Infinity, exterior)).toBeUndefined();
  const approach = stationResidency(station, 115_000, Infinity, exterior);
  expect(approach?.fixtures).toBe(true);
  expect(stationResidency(station, 400_000, Infinity, approach)).toBe(approach);
});

it('keeps local visits ready and excludes unrelated stations and surface predictions', () => {
  const { walkways, ...uncrewed } = VESPER_STATION;
  expect(walkways).toBeDefined();
  expect(stationResidency(VESPER_STATION, 1, Infinity)?.fixtures).toBe(true);
  expect(stationResidency(VESPER_STATION, 1e10, 2e6)).toBeUndefined();
  expect(stationResidency({ ...VESPER_STATION, type: 'surface' }, 1e10, 35)).toBeUndefined();
  expect(stationResidency(uncrewed, 5, Infinity)?.fixtures).toBe(false);
});
