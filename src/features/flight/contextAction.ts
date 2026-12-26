import { carrier } from '@/engine/combat/capital';
import type { AutopilotRequest } from '@/engine/navigation/Autopilot';
import type { LandingPhase } from '@/engine/planetary/planetTypes';
import type { FlightMode } from '@/engine/simulation/flightTypes';
import type { GameplayAction } from '@/engine/simulation/shipActions';
import { DOCKING_CONFIG } from '@/engine/stations/config';
import type { StationReadout } from '@/engine/stations/telemetry';

export type NavigationContextAction =
  | { kind: 'target'; label: string; targetId: string; detail?: string }
  | {
      kind: 'engage-autopilot';
      label: string;
      target: Pick<AutopilotRequest, 'id' | 'kind'>;
      detail: string;
    }
  | { kind: 'resume-autopilot'; label: string; detail?: string }
  | { kind: 'release-autopilot'; label: string; detail?: string | undefined }
  | { kind: 'select-waypoint'; label: string; detail: string };

export type ContextAction =
  | NavigationContextAction
  | { kind: 'ship'; label: string; action: GameplayAction }
  | { kind: 'combat-target'; label: string; targetId: string }
  | { kind: 'guidance'; label: string; notice: string };

export type FlightPromptAction = Exclude<
  ContextAction,
  { kind: 'select-waypoint' | 'engage-autopilot' | 'resume-autopilot' | 'release-autopilot' }
>;

export function isNavigationContextAction(
  action: ContextAction | null,
): action is NavigationContextAction {
  return (
    action?.kind === 'target' ||
    action?.kind === 'select-waypoint' ||
    action?.kind === 'engage-autopilot' ||
    action?.kind === 'resume-autopilot' ||
    action?.kind === 'release-autopilot'
  );
}

interface DockingContext {
  surfacePhase: LandingPhase;
  docking: StationReadout;
}

export function suggestDockingAction({
  surfacePhase,
  docking,
}: DockingContext): Extract<FlightPromptAction, { kind: 'ship' | 'guidance' }> | null {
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
  return null;
}

export function suggestContextAction(
  context: DockingContext & {
    mode: FlightMode;
    contact: { id: string; name: string } | null;
    combatTarget: { id: string; name: string } | null;
  },
): FlightPromptAction | null {
  const procedure = suggestDockingAction(context);
  if (procedure) return procedure;
  if (
    context.docking.stationId === carrier &&
    context.docking.ports.some(
      (p) => !p.occupant && p.approachDistance < DOCKING_CONFIG.requestRange,
    )
  )
    return { kind: 'ship', label: 'Dock Daybreak', action: { kind: 'dock', stationId: carrier } };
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
  if (context.contact)
    return { kind: 'target', label: `Lock ${context.contact.name}`, targetId: context.contact.id };
  const { stationId, stationName, ports } = context.docking;
  if (stationId && ports.some((port) => port.approachDistance <= DOCKING_CONFIG.requestRange))
    return { kind: 'target', label: `Lock ${stationName}`, targetId: stationId };
  return null;
}
