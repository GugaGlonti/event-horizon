import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { combatContact } from './displayPriorities';

export function useCombatLighting() {
  const combat = useFlightStore(
    (state) => state.phase === 'flying' && state.telemetry.combatActive,
  );
  const engaged = useCombatStore(({ readout }) => combatContact(readout));
  const local = useExplorationStore(
    (state) => combat && (state.jump.phase === 'IDLE' || state.jump.phase === 'COOLDOWN'),
  );
  return combat && engaged && local;
}
