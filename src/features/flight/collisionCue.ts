import { collisionSeverity } from '@/engine/simulation/collisionForecast';
import type { useFlightStore } from '@/stores/flightStore';
import { BRAKE_NOW_SECONDS, PREPARE_BRAKE_SECONDS } from './flightInstruments';
import { impactCall } from './proximity';

type Flight = Pick<
  ReturnType<typeof useFlightStore.getState>,
  'collisionWarning' | 'collisionHazard' | 'collisionAdvisory' | 'planetBraking' | 'terrainProfile'
>;

export function warningSeverity(
  warning: Flight['collisionWarning'],
  planet: Flight['planetBraking'],
): ReturnType<typeof collisionSeverity> | null {
  if (warning) return collisionSeverity(warning);
  const remaining = planet?.brakeIn;
  if (remaining == null || remaining > PREPARE_BRAKE_SECONDS) return null;
  return remaining <= BRAKE_NOW_SECONDS ? 'imminent' : 'caution';
}

/** The local sweep owns the action. The distant coast deadline only applies on a clear path. */
export function collisionCue({
  collisionWarning: warning,
  collisionHazard: hazard,
  collisionAdvisory: advisory,
  planetBraking: planet,
  terrainProfile: scan,
}: Flight) {
  if (!warning && advisory?.closePass)
    return {
      severity: 'caution',
      title: 'Close pass',
      target: advisory.closePass,
      key: null,
      seconds: null,
      distance: null,
      approach: false,
    } as const;

  const severity = warningSeverity(warning, planet);
  if (!severity) return null;
  const recovery = warning?.recovery;
  const remaining = recovery ? recovery.brakeIn : planet?.brakeIn;
  const late = remaining != null && remaining <= 0;
  const urgent = remaining != null && remaining <= BRAKE_NOW_SECONDS;
  const braking = recovery ? scan?.braking : planet?.braking;
  const action = advisory?.maneuver?.action;
  const target = warning?.name ?? planet?.name;
  if (!target) return null;
  const base = {
    severity,
    target,
    approach: !warning,
    seconds:
      warning?.seconds ?? (remaining != null && remaining > 0 && !braking ? remaining : null),
    distance: recovery?.distance ?? (scan ? null : (planet?.contactDistance ?? null)),
  } as const;
  if (warning?.critical) return { ...base, title: 'Brace for impact', key: null };
  if (warning && action === 'climb') {
    const pullUp = impactCall(warning, hazard, true) === 'pullUp';
    return { ...base, title: pullUp ? 'Pull up' : 'Climb', key: 'R' };
  }
  if (late) return { ...base, title: 'Too late to stop', key: null };
  if (!warning || (action === 'brake' && (!recovery || remaining != null))) {
    if (braking) return { ...base, title: 'Braking', key: null };
    if (!warning && !urgent) return { ...base, title: 'Prepare to brake', key: null };
    return { ...base, title: urgent ? 'Brake now' : 'Brake', key: 'S' };
  }
  return { ...base, title: severity === 'imminent' ? 'Collision' : 'Impact ahead', key: null };
}
