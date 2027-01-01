import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import type { AutopilotRequest } from '@/engine/navigation/Autopilot';
import { canStartLocalDescent, LandingApproach } from '@/engine/navigation/autopilotArrival';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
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
  | { kind: 'land-here'; label: string; bodyId: string }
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

interface LandingContext {
  surfacePhase: LandingPhase;
  pad: StationReadout;
}

export function suggestLandingAction({
  surfacePhase,
  pad,
}: LandingContext): Extract<FlightPromptAction, { kind: 'ship' | 'guidance' }> | null {
  if (surfacePhase === 'landed')
    return { kind: 'ship', label: 'Take off', action: { kind: 'takeoff' } };
  if (surfacePhase === 'landing')
    return { kind: 'guidance', label: 'Touchdown', notice: 'Wait for the ship to settle.' };
  if (surfacePhase === 'taking-off')
    return {
      kind: 'guidance',
      label: 'Taking off',
      notice: 'Flight controls return when clear.',
    };
  if (pad.phase !== 'none')
    return { kind: 'ship', label: 'Cancel landing', action: { kind: 'cancel-landing' } };
  return null;
}

/** Local assistance uses the same pad request and rotating ground approach as a plotted route. */
export function nearbyLanding(
  simulation: CombatSimulation,
  pad: StationReadout,
  sample?: SurfaceSample,
): FlightPromptAction | null {
  const { player, stations, environment } = simulation;
  const ship = player.controller;
  if (
    player.health.destroyed ||
    player.transferring ||
    ship.flightLocked ||
    ship.surface.phase !== 'flying' ||
    pad.phase !== 'none'
  )
    return null;
  if (
    pad.stationId &&
    pad.ports.some((p) => !p.occupant && p.approachDistance <= DOCKING_CONFIG.requestRange)
  ) {
    const spot = stations?.nearbySpot(player.id, pad.stationId);
    if (spot)
      return {
        kind: 'ship',
        label: `Land at ${spot.name}`,
        action: { kind: 'request-pad', stationId: pad.stationId, portId: spot.id },
      };
  }
  if (!environment || !ship.fuelFraction || ship.flightMode !== 'travel') return null;
  sample ??= environment.sample(player.position, new SurfaceSample());
  if (!sample.body?.landable || !canStartLocalDescent(sample, ship, player.velocity)) return null;
  const traffic = [...simulation.ships.values()].filter(
    (other) => other !== player && !other.health.destroyed && !other.transferring,
  );
  const height = new LandingApproach().clearance(
    environment.world,
    sample,
    ship,
    player.position,
    traffic,
    player.radius,
  );
  return typeof height === 'number'
    ? { kind: 'land-here', label: 'Land here', bodyId: sample.body.id }
    : null;
}

// A spot can be claimed or a ship can leave the safe envelope between the HUD tick and Tab.
export function landingOfferChanged(shown: ContextAction | null, current: ContextAction | null) {
  if (shown?.kind === 'land-here')
    return current?.kind !== 'land-here' || current.bodyId !== shown.bodyId;
  if (shown?.kind !== 'ship' || shown.action.kind !== 'request-pad') return false;
  return (
    current?.kind !== 'ship' ||
    current.action.kind !== 'request-pad' ||
    current.action.stationId !== shown.action.stationId ||
    current.action.portId !== shown.action.portId
  );
}

export function suggestContextAction(
  context: LandingContext & {
    mode: FlightMode;
    contact: { id: string; name: string } | null;
    combatTarget: { id: string; name: string } | null;
  },
): FlightPromptAction | null {
  const procedure = suggestLandingAction(context);
  if (procedure) return procedure;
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
  const { stationId, stationName, ports } = context.pad;
  if (stationId && ports.some((port) => port.approachDistance <= DOCKING_CONFIG.requestRange))
    return { kind: 'target', label: `Lock ${stationName}`, targetId: stationId };
  return null;
}
