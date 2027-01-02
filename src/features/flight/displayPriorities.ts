import type { StationReadout } from '@/engine/stations/telemetry';
import type { CombatReadout } from '@/stores/combatStore';
import type { InstrumentDisplay } from './instrumentModes';

export function combatContact({ dead, hostiles, target, damage }: CombatReadout) {
  return !dead && (hostiles > 0 || target !== null || damage > 0);
}

type Station = Pick<StationReadout, 'phase'> & {
  approach: Pick<NonNullable<StationReadout['approach']>, 'cleared'> | null;
};

/** Re-evaluate the live task after an interruption. Neither the camera nor the
 * pilot's instrument pin changes command ownership, the lock or the clearance. */
export function displayPriorities(
  display: InstrumentDisplay,
  station: Station | null,
  engaged: boolean,
  impact: boolean,
) {
  const director = station?.approach;
  const final = station?.phase === 'final' || station?.phase === 'landing';
  // A missed approach still owns the escape route, even with no active lease.
  const priority = impact
    ? 'danger'
    : director && !director.cleared
      ? 'approach'
      : final || display.landing
        ? 'landing'
        : director
          ? 'approach'
          : engaged
            ? 'combat'
            : display.approach
              ? 'approach'
              : 'cruise';

  return {
    priority,
    course:
      priority === 'approach' && display.approach && director?.cleared !== false
        ? display.course
        : null,
    // Keep an active lock on radar even while the nav screen returns to flight data.
    targetScreen: priority === 'combat',
    // Project the wind correction during recovery as well as normal final.
    wind:
      display.approach ||
      display.landing ||
      !!director ||
      display.manual ||
      display.lowVisibility ||
      display.dark,
  } as const;
}

export type DisplayPriorities = ReturnType<typeof displayPriorities>;
