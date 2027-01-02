import type { ReactNode } from 'react';
import { useFlightStore } from '@/stores/flightStore';
import { collisionCue } from '../collisionCue';
import { formatBrakeTime } from '../flightInstruments';
import { distance } from '../flightProfile';

const colors = {
  caution: 'text-instrument',
  imminent: 'text-combat',
  critical: 'text-collision-critical',
};

/** Only changes of hazard, urgency or action go to the live region, never the ticking clock. */
export function CollisionReadout({
  active,
  mapEscapes,
  keepControlsVisible = false,
  children,
}: {
  active: boolean;
  mapEscapes?: 1 | 2;
  keepControlsVisible?: boolean;
  children?: ReactNode;
}) {
  const collisionWarning = useFlightStore((s) => (active ? s.collisionWarning : null));
  const collisionHazard = useFlightStore((s) => (active ? s.collisionHazard : null));
  const collisionAdvisory = useFlightStore((s) => (active ? s.collisionAdvisory : null));
  const planetBraking = useFlightStore((s) => (active ? s.planetBraking : null));
  const terrainProfile = useFlightStore((s) =>
    active && (s.collisionWarning?.recovery || s.planetBraking) ? s.terrainProfile : null,
  );
  const cue = collisionCue({
    collisionWarning,
    collisionHazard,
    collisionAdvisory,
    planetBraking,
    terrainProfile,
  });
  const crossing = collisionAdvisory?.maneuver?.crossing;
  const spoken = cue
    ? [
        cue.severity === 'critical'
          ? 'No clear path.'
          : collisionWarning
            ? cue.severity === 'imminent'
              ? 'Collision imminent.'
              : 'Collision warning.'
            : '',
        `${cue.target}.`,
        mapEscapes &&
          cue.key &&
          (mapEscapes === 2
            ? 'Press Escape twice to close the map.'
            : 'Press Escape to close the map.'),
        cue.title !== 'Collision' && `${cue.title}.`,
        cue.key && `Press ${cue.key}.`,
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  return (
    <>
      <span role="alert" className="sr-only">
        {collisionWarning ? spoken : ''}
      </span>
      <span role="status" className="sr-only">
        {!collisionWarning && spoken}
        {crossing && ` Held path crosses ${crossing}.`}
      </span>
      {cue && (
        <section
          aria-label={cue.approach ? 'Braking warning' : 'Collision guidance'}
          data-braking-warning={cue.approach ? '' : undefined}
          data-severity={cue.severity}
          className={`flight-projection max-w-full bg-linear-to-r from-transparent via-space/85 to-transparent px-3 py-0.5 text-center font-mono uppercase tabular-nums ${colors[cue.severity]}`}
        >
          <div className="flex items-center justify-center gap-2 whitespace-nowrap text-[clamp(16px,2.4vh,24px)] leading-tight font-bold tracking-wider">
            {cue.seconds !== null && (
              <span aria-hidden="true" className="text-sm">
                ▲
              </span>
            )}
            {cue.key && (
              <span className="flex items-center gap-1 text-sm">
                {mapEscapes && (mapEscapes === 2 ? 'Esc ×2 → ' : 'Esc → ')}
                <kbd className="border border-current px-1 leading-4">{cue.key}</kbd>
              </span>
            )}
            <strong>{cue.title}</strong>
            {cue.seconds !== null && (
              <span>
                <span className="sr-only">{cue.approach ? 'Brake point in ' : 'Impact in '}</span>·{' '}
                {formatBrakeTime(cue.seconds)}
              </span>
            )}
          </div>
          <div className="flex justify-center gap-2 text-sm leading-4 tracking-widest text-copy">
            <span className="truncate">{cue.target}</span>
            {cue.distance !== null && <span className="shrink-0">{distance(cue.distance)}</span>}
          </div>
        </section>
      )}
      {children && (
        <div className={keepControlsVisible || !cue ? 'contents' : 'hidden'}>{children}</div>
      )}
    </>
  );
}
