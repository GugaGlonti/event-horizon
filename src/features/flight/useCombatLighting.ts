import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function useCombatLighting() {
  const combat = useFlightStore(
    (state) =>
      state.phase === 'flying' && state.flightMode === 'combat' && state.telemetry.combatActive,
  );
  const dead = useCombatStore((state) => state.readout.dead);
  const jump = useExplorationStore((state) => state.jump.phase);
  return combat && !dead && (jump === 'IDLE' || jump === 'COOLDOWN');
}
