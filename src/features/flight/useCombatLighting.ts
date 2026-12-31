import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function useCombatLighting() {
  const combat = useFlightStore(
    (state) => state.phase === 'flying' && state.telemetry.combatActive,
  );
  const engaged = useCombatStore(
    ({ readout }) =>
      !readout.dead && (readout.hostiles > 0 || !!readout.target || readout.damage > 0),
  );
  const local = useExplorationStore(
    (state) => combat && (state.jump.phase === 'IDLE' || state.jump.phase === 'COOLDOWN'),
  );
  return combat && engaged && local;
}
