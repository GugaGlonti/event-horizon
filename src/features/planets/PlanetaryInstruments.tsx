import type { PlanetaryReadout } from '@/engine/planetary/telemetry';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import type { DisplayPriorities } from '@/features/flight/displayPriorities';
import {
  descentTape,
  formatVerticalSpeed,
  landingAttitudeCue,
  weatherLabel,
} from '@/features/planets/descentTape';

const labelClassName = 'text-[11px] leading-4 text-phosphor-dim';

export function PlanetaryInstruments({
  planet,
  priority,
  passing,
  recessed,
  primary,
  details,
  nearSurface,
}: {
  planet: PlanetaryReadout;
  priority: DisplayPriorities['priority'];
  passing: boolean;
  recessed: boolean;
  primary: boolean;
  details: boolean;
  nearSurface: boolean;
}) {
  const impact = priority === 'danger';
  const combatPriority = priority === 'combat';
  const approach = planet.phase === 'flying';
  const finalApproach = planet.phase !== 'taking-off' && planet.approachStage === 'FINAL APPROACH';
  const brake = approach && !passing && planet.brakeNow;
  const showDescent = !recessed || finalApproach || (approach && planet.altitude < 250);
  const coasting = approach && planet.travelMode === 'surface';
  const verticalSpeed = planet.verticalSpeed;
  const tape = descentTape(verticalSpeed, planet.descentLimit);
  const reference = planet.referenceAltitude;
  const heading = Math.round(planet.heading) % 360;
  const priorityCell = finalApproach || (!details && !nearSurface) ? 'col-span-3' : 'col-span-2';
  const priorityValue = finalApproach ? 'text-xl leading-6' : 'text-base leading-5';
  const correction =
    planet.guidance === 'Level with horizon' && planet.landingCorrection
      ? landingAttitudeCue(planet.landingCorrection)
      : null;

  return (
    <section
      aria-label="Planetary flight instruments"
      className={
        recessed
          ? 'text-right tabular-nums'
          : 'mt-1 border-t border-phosphor/25 pt-1 text-right tabular-nums'
      }
    >
      <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-1 text-xs">
        {(!primary || details) &&
          planet.weather &&
          (!recessed || planet.density > 0.001) &&
          (details || planet.weather.intensity > 0.15) && (
            <p
              className={`mr-auto text-left ${combatPriority && planet.weather.intensity <= 0.15 ? 'text-phosphor-dim/65' : 'text-phosphor-dim'}`}
            >
              {details && planet.season && `${planet.season} · `}
              {weatherLabel(planet.weather)} / Vis {formatDistance(planet.weather.visibility)}
              {details && planet.freshSnowCm != null && planet.freshSnowCm >= 0.05 && (
                <span className="block">
                  Fresh snow on terrain {planet.freshSnowCm.toFixed(1)} cm
                </span>
              )}
              {details && planet.weather.stormId && planet.weather.intensity > 0.15 && (
                <span className="block">
                  Cell {planet.weather.stormId} · {planet.weather.stormStage}
                </span>
              )}
            </p>
          )}
        {details && !finalApproach && (
          <p>
            <span className="sr-only">Flight phase </span>
            {planet.phase.replace('-', ' ')}
          </p>
        )}
        {(coasting || (finalApproach && !approach)) && (
          <p className="border-l border-line pl-2">
            {approach && <span className="sr-only">Handling </span>}
            {coasting ? 'Coast' : planet.phase === 'landing' ? 'Touchdown' : 'Landed'}
          </p>
        )}
      </div>

      <dl
        className={
          primary && !details
            ? 'hidden'
            : !showDescent
              ? 'sr-only'
              : 'mt-1 grid grid-cols-6 items-start gap-x-2 gap-y-1 text-xs leading-4 min-[1100px]:gap-x-3'
        }
      >
        {!primary && (
          <>
            <div className={priorityCell}>
              <dt className={labelClassName}>{finalApproach ? 'Ground clearance' : 'AGL'}</dt>
              <dd className={`${priorityValue} ${brake ? 'text-instrument' : 'text-copy'}`}>
                {formatDistance(finalApproach ? planet.clearance : Math.max(0, planet.altitude))}
              </dd>
            </div>
            <div className={priorityCell}>
              <dt className={labelClassName}>{finalApproach ? 'Vertical speed' : 'Vert'}</dt>
              <dd
                className={`flex items-center justify-end gap-1 ${brake ? 'text-instrument' : ''}`}
              >
                <span className={`whitespace-nowrap ${priorityValue}`}>
                  {formatVerticalSpeed(verticalSpeed)} <span className="text-xs">m/s</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative shrink-0 border-r border-phosphor/35 ${finalApproach ? 'h-8 w-3' : 'h-5 w-2'}`}
                >
                  <span className="absolute top-1/2 right-0 h-px w-1/2 bg-phosphor/50" />
                  <span
                    className="absolute inset-x-0 bottom-0 border-t border-instrument bg-instrument/20"
                    style={{ top: `${tape.limit}%` }}
                  />
                  <span
                    className="absolute -right-0.5 h-0.5 w-full -translate-y-1/2 bg-current"
                    style={{ top: `${tape.needle}%` }}
                  />
                </span>
              </dd>
            </div>
          </>
        )}
        {details && (
          <div className="col-span-2">
            <dt className={labelClassName}>Reference alt.</dt>
            <dd>
              {reference < 0 ? '−' : ''}
              {formatDistance(Math.abs(reference))}
            </dd>
          </div>
        )}
        {!primary && (details || nearSurface) && (
          <div className={!details && finalApproach ? 'col-span-3' : 'col-span-2'}>
            <dt className={labelClassName}>Ground</dt>
            <dd>{planet.groundSpeed.toFixed(1)} m/s</dd>
          </div>
        )}
        {details && (
          <div className={`col-span-2 ${combatPriority ? 'text-phosphor/65' : ''}`}>
            <dt className={labelClassName}>Gravity</dt>
            <dd>{planet.gravity.toFixed(1)} m/s²</dd>
          </div>
        )}
        {!primary && (details || (!recessed && nearSurface && finalApproach)) && (
          <div className={details ? 'col-span-2' : 'col-span-3'}>
            <dt className={labelClassName}>Surface HDG</dt>
            <dd className="flex items-center justify-end gap-1">
              <span
                aria-hidden="true"
                className="inline-grid size-4 shrink-0 place-items-center rounded-full border border-line"
              >
                <span
                  className="text-[10px] leading-none"
                  style={{ rotate: `${planet.heading}deg` }}
                >
                  ↑
                </span>
              </span>
              {heading.toString().padStart(3, '0')}°
            </dd>
          </div>
        )}
        {details && planet.density > 0.001 && (
          <div className="col-span-2">
            <dt className={labelClassName}>Air density</dt>
            <dd>{Math.round(planet.density * 100)}%</dd>
          </div>
        )}
      </dl>

      {!impact &&
        (showDescent || brake) &&
        !passing &&
        (approach || (planet.descentEta !== null && planet.phase !== 'landed')) && (
          <div className="mt-1 border-t border-phosphor/20 pt-1 text-xs">
            <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-0.5">
              {approach && (
                <p
                  role={brake ? 'alert' : undefined}
                  className={`mr-auto flex items-center gap-1.5 text-left text-instrument ${brake ? 'font-bold' : ''}`}
                >
                  <span aria-hidden="true" className="size-1.5 shrink-0 bg-current" />
                  {brake ? 'Descent too fast' : planet.approachStage}
                </p>
              )}
              {planet.descentEta !== null && planet.phase !== 'landed' && (
                <p className="text-phosphor-dim">Descent ETA ~{Math.ceil(planet.descentEta)} s</p>
              )}
            </div>
            {approach &&
              (!primary || details) &&
              (finalApproach || ((details || nearSurface) && planet.verticalSpeed < -3)) && (
                <p className="mt-0.5 text-phosphor-dim">
                  {details && planet.verticalSpeed < -3 && (
                    <>Vertical stop {formatDistance(planet.brakingDistance)} / </>
                  )}
                  <span className="text-instrument">
                    Descent limit {planet.descentLimit.toFixed(planet.descentLimit < 3 ? 1 : 0)} m/s
                  </span>
                </p>
              )}
          </div>
        )}
      {!impact && planet.phase === 'flying' && planet.altitude < 250 && (
        <p className={`mt-1 text-[10px] ${planet.safe ? 'text-phosphor' : 'text-instrument'}`}>
          {correction ? (
            <>
              <kbd className="mr-1 rounded border border-current px-1 font-mono">
                {correction.key}
              </kbd>
              {correction.text}
            </>
          ) : (
            planet.guidance
          )}
        </p>
      )}
    </section>
  );
}
