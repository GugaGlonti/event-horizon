import { COLLISION_IMMINENT_SECONDS } from '@/engine/simulation/collisionForecast';
import { useFlightStore } from '@/stores/flightStore';

const lampClass = 'hud-signal shrink-0 border border-current px-1.5 text-lg leading-6';

export function CollisionAlert({ active }: { active: boolean }) {
  const warning = useFlightStore((state) => (active ? state.collisionWarning : null));
  const imminent = warning && warning.seconds <= COLLISION_IMMINENT_SECONDS;
  const label = imminent ? 'Collision imminent' : 'Collision warning';
  return (
    <>
      <span role="alert" className="sr-only">
        {warning && `${label}. ${warning.name}.`}
      </span>
      {warning && (
        <div
          aria-hidden="true"
          className={`flex w-max max-w-full items-center gap-3 border-2 border-current bg-console/95 px-3 py-1.5 text-center shadow-[0_0_16px_color-mix(in_srgb,currentColor_30%,transparent)] ${imminent ? 'text-combat' : 'text-instrument'}`}
        >
          <span className={lampClass}>!</span>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-widest">{label}</p>
            <p className="truncate text-xs tracking-wide tabular-nums">
              {warning.name} / {Math.max(0.1, warning.seconds).toFixed(1)} s
            </p>
          </div>
          <span className={lampClass}>!</span>
        </div>
      )}
    </>
  );
}
