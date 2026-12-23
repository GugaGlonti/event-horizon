import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

export function DepartureGuidance() {
  const departure = useExplorationStore((state) => state.departure);
  const overlay = useExplorationStore((state) => state.overlay);
  const flying = useFlightStore((state) => state.phase === 'flying');
  if (!departure?.waypoint || departure.ready || overlay || !flying) return null;
  const x = 50 + departure.bearingX * 16;
  const y = 43 + departure.bearingY * 12;

  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 hidden size-full text-instrument/50 min-[1100px]:block"
        aria-hidden="true"
      >
        <path
          d={`M50 43 L${x} ${y}`}
          stroke="currentColor"
          strokeWidth="0.12"
          strokeDasharray="0.5 1.2"
        />
      </svg>
      <div
        aria-hidden="true"
        style={{ left: `${x}%`, top: `${y}%` }}
        className="pointer-events-none absolute hidden -translate-1/2 text-center text-instrument min-[1100px]:block"
      >
        <span className="text-3xl">{departure.behind ? '↶' : '◇'}</span>
        <span className="block bg-console/80 px-1 text-[10px]">Launch waypoint</span>
        <span className="block text-[10px]">{formatDistance(departure.distance)}</span>
      </div>
    </>
  );
}
