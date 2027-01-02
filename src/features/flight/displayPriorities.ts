import type { StationReadout } from '@/engine/stations/telemetry';
import type { CombatReadout } from '@/stores/combatStore';
import { type InstrumentDisplay, instrumentEmphasis } from './instrumentModes';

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
  function focus() {
    if (impact) return 'danger';
    // A missed approach still owns the escape route, even with no active lease.
    if (director && !director.cleared) return 'approach';
    if (station?.phase === 'final' || station?.phase === 'landing' || display.landing)
      return 'landing';
    if (director) return 'approach';
    if (engaged) return 'combat';
    return display.approach ? 'approach' : 'cruise';
  }
  const priority = focus();

  return {
    priority,
    destination:
      !director && (priority === 'approach' || priority === 'cruise') ? display.course : null,
    course:
      priority === 'approach' && display.approach && director?.cleared !== false
        ? display.course
        : null,
    // Keep an active lock on radar even while the nav screen returns to flight data.
    targetScreen: priority === 'combat',
    // Unrelated destinations stay on the radar and in navigation during a clearance.
    routeMarkers: !impact && !director,
    weaponSight: !impact && (engaged || priority === 'cruise'),
    // Project the wind correction during recovery as well as normal final.
    wind: display.approach || display.landing || !!director || instrumentEmphasis(display),
  } as const;
}

export type DisplayPriorities = ReturnType<typeof displayPriorities>;
