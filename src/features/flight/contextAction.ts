import type { AutopilotRequest } from '@/engine/navigation/Autopilot';
import type { LandingPhase } from '@/engine/planetary/planetTypes';
import type { FlightMode } from '@/engine/simulation/flightTypes';
import type { GameplayAction } from '@/engine/simulation/shipActions';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import { freeBerthApproach, type StationReadout } from '@/engine/stations/telemetry';

export type NavigationContextAction =
  | { kind: 'target'; label: string; targetId: string; detail?: string }
  | {
      kind: 'engage-autopilot';
      label: string;
      target: Pick<AutopilotRequest, 'id' | 'kind'>;
      detail: string;
    }
  | { kind: 'release-autopilot'; label: string; detail?: string | undefined }
  | { kind: 'select-waypoint'; label: string; detail: string };

export type ContextAction =
  | NavigationContextAction
  | { kind: 'ship'; label: string; action: GameplayAction }
  | { kind: 'combat-target'; label: string; targetId: string }
  | { kind: 'guidance'; label: string; notice: string };

export type FlightPromptAction = Exclude<
  ContextAction,
  { kind: 'select-waypoint' | 'engage-autopilot' | 'release-autopilot' }
>;

export function isNavigationContextAction(
  action: ContextAction | null,
): action is NavigationContextAction {
  return (
    action?.kind === 'target' ||
    action?.kind === 'select-waypoint' ||
    action?.kind === 'engage-autopilot' ||
    action?.kind === 'release-autopilot'
  );
}

interface DockingContext {
  surfacePhase: LandingPhase;
  docking: StationReadout;
}

/** G confirms one validated procedure; a second press cancels an unfinished approach. */
export function suggestDockingAction(
  { surfacePhase, docking }: DockingContext,
  { requireRequestSpeed = false } = {},
): Extract<FlightPromptAction, { kind: 'ship' | 'guidance' }> {
  if (docking.phase === 'docked')
    return { kind: 'ship', label: 'Undock', action: { kind: 'undock' } };
  if (surfacePhase === 'landed')
    return { kind: 'ship', label: 'Take off', action: { kind: 'takeoff' } };
  if (surfacePhase === 'landing')
    return { kind: 'guidance', label: 'Touchdown', notice: 'Wait for the ship to settle.' };
  if (surfacePhase === 'taking-off' || docking.phase === 'undocking')
    return {
      kind: 'guidance',
      label: surfacePhase === 'taking-off' ? 'Taking off' : 'Undocking',
      notice: 'Flight controls return when clear.',
    };
  if (docking.phase !== 'undocked')
    return { kind: 'ship', label: 'Cancel docking', action: { kind: 'cancel-docking' } };
  const approach = freeBerthApproach(docking.ports);
  const inRange = approach.distance <= DOCKING_CONFIG.requestRange;
  if (docking.stationId && (requireRequestSpeed ? approach.ready : inRange))
    return {
      kind: 'ship',
      label: `Dock / ${docking.stationName}`,
      action: { kind: 'dock', stationId: docking.stationId },
    };
  return {
    kind: 'guidance',
    label: 'Dock',
    notice: `Engage autopilot on a station to dock. For manual docking, approach within ${DOCKING_CONFIG.requestRange / 1000} km of a free berth below ${DOCKING_CONFIG.requestMaxSpeed} m/s.`,
  };
}

/** Tab handles targets and can confirm docking or takeoff in Sublight. */
export function suggestContextAction(
  context: DockingContext & {
    mode: FlightMode;
    contact: { id: string; name: string } | null;
    combatTarget: { id: string; name: string } | null;
  },
): FlightPromptAction | null {
  const docking = suggestDockingAction(context, { requireRequestSpeed: true });
  if (context.surfacePhase !== 'flying' || context.docking.phase !== 'undocked') return docking;
  if (context.mode === 'combat') {
    const target = context.combatTarget;
    return target
      ? {
          kind: 'combat-target',
          label: `Lock ${target.name}`,
          targetId: target.id,
        }
      : null;
  }
  const approach = freeBerthApproach(context.docking.ports);
  const slowForBerth = approach.distance <= DOCKING_CONFIG.requestRange && !approach.ready;
  const speedNotice = `Dock below ${DOCKING_CONFIG.requestMaxSpeed} m/s relative to the berth.`;
  if (context.contact)
    return {
      kind: 'target',
      label: `Lock ${context.contact.name}`,
      targetId: context.contact.id,
      ...(slowForBerth ? { detail: speedNotice } : {}),
    };
  if (docking.kind === 'ship') return docking;
  return slowForBerth
    ? { kind: 'guidance', label: 'Docking speed high', notice: speedNotice }
    : null;
}
