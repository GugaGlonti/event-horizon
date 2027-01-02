import type { CelestialDefinition } from '@/engine/world/worldTypes';

const turn = Math.PI * 2;

/** Fraction of a climate year from northern spring. A moon's orbit is not a stellar year. */
export function yearPhase(body: CelestialDefinition, time: number) {
  if (!body.atmosphere || body.kind !== 'rocky' || !body.climate?.year) return null;
  const year = body.orbit?.period ?? body.climate.year;
  // At orbital angle zero the star lies along -X, towards the tilted north pole.
  const start = body.orbit
    ? body.orbit.phase / turn + 0.25
    : ((body.terrain?.seed ?? body.surface.seed) % 360) / 360;
  const phase = start + (time % year) / year;
  return phase - Math.floor(phase);
}

/** Multiply by body-local y (sin latitude) for the local summer (+) or winter (-) signal. */
export function seasonalStrength(body: CelestialDefinition, time: number) {
  const phase = yearPhase(body, time);
  if (phase === null) return 0;
  return Math.sin(phase * turn) * Math.min(1, Math.abs(Math.sin(body.rotation.tilt)) * 3);
}

export function seasonalWarming(body: CelestialDefinition, localStrength: number) {
  // Moist climates store more heat and have a smaller seasonal temperature swing.
  return localStrength * (32 - 14 * (body.climate?.moisture ?? 0));
}

/** Positive slopes shorten northern storm windows. Dry worlds raise dust in summer. */
export function stormThresholdSlope(body: CelestialDefinition, strength: number) {
  return strength * (body.archetype === 'desert' ? -0.65 : 0.65);
}

const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export function localSeason(body: CelestialDefinition, time: number, latitudeY: number) {
  const phase = yearPhase(body, time);
  if (phase === null || !body.rotation.tilt || Math.abs(latitudeY) < 0.01) return null;
  return seasons[(Math.floor(phase * 4 + 0.5) + (latitudeY < 0 ? 2 : 0)) % 4] ?? null;
}
