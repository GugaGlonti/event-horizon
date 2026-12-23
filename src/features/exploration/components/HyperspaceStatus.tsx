import { HYPERSPACE_TIMING } from '@/engine/navigation/HyperspaceController';
import { DepartureGuidance } from '@/features/exploration/components/DepartureGuidance';
import { HyperspaceLaneMap } from '@/features/exploration/components/HyperspaceLaneMap';
import { SYSTEMS } from '@/features/exploration/data/systems';
import type { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';

export function HyperspaceStatus({ session }: { session: FlightSession }) {
  const jump = useExplorationStore((state) => state.jump);
  const arrival = useExplorationStore((state) => state.arrival);
  const destination = SYSTEMS.find((system) => system.id === jump.destinationId);
  const busy = jump.phase !== 'IDLE' && jump.phase !== 'COOLDOWN';
  return (
    <>
      <DepartureGuidance />
      {busy && (
        <p role="status" className="sr-only">
          {jump.suspended
            ? 'Journey on hold.'
            : jump.phase === 'ALIGNMENT'
              ? `Aligning for ${destination?.name}.`
              : jump.phase === 'EXITING'
                ? `Arriving in ${destination?.name}.`
                : jump.phase === 'ACCELERATING'
                  ? `Entering hyperspace for ${destination?.name}.`
                  : `Travelling to ${destination?.name} through hyperspace.`}
        </p>
      )}
      {busy && <HyperspaceLaneMap onAbort={() => session.exploration.cancelJump()} />}
      {arrival && (
        <p
          role="status"
          className="absolute bottom-64 left-1/2 w-max max-w-[90%] -translate-x-1/2 border border-phosphor/60 bg-console/95 px-3 py-2 text-center font-mono text-[11px] text-phosphor"
        >
          {arrival}
        </p>
      )}
      {jump.phase === 'COOLDOWN' && !arrival && (
        <p className="absolute bottom-64 left-1/2 -translate-x-1/2 bg-console/85 px-3 py-2 font-mono text-[11px] text-phosphor-dim">
          HYPERDRIVE / {Math.ceil((1 - jump.progress) * HYPERSPACE_TIMING.COOLDOWN)}s
        </p>
      )}
    </>
  );
}
