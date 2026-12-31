import type { StationDefinition } from '@/engine/stations/stationTypes';

export interface StationResidency {
  station: StationDefinition;
  fixtures: boolean;
  ahead: boolean;
}

/** Polls run at 4 Hz. Keep the existing exterior thresholds and hysteresis.
 * An arrival prediction may prepare an orbital hull, never show it early.
 * Walking galleries resolve at a few kilometres. Start well before that,
 * even at 100 km/s, then retain them for the entire visit. */
export function stationResidency(
  station: StationDefinition,
  distance: number,
  arrivalDistance: number,
  previous?: StationResidency,
): StationResidency | undefined {
  const surface = station.type === 'surface';
  const range = surface ? 210_000 : 1_600_000;
  const ahead = distance >= range * (previous && !previous.ahead ? 1.18 : 1);
  if (ahead && (surface || !(arrivalDistance < range))) return;
  const fixtures = Boolean(station.walkways && (previous?.fixtures || distance < 140_000));
  if (previous && previous.ahead === ahead && previous.fixtures === fixtures) return previous;
  return { station, fixtures, ahead };
}
