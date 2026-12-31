import type { PlanetBraking } from '@/engine/simulation/planetBraking';
import {
  BRAKE_NOW_SECONDS,
  brakePlot,
  formatBrakeTime,
  PREPARE_BRAKE_SECONDS,
} from '@/features/flight/flightInstruments';
import { formatDistance } from './LocalSystemMap';

type Forecast = PlanetBraking & { readonly braking: boolean };

function Trajectory({ cue }: { cue: Forecast }) {
  const { path, contactDistance, braking, stopDistance, brakeIn } = cue;
  const plot = contactDistance === null ? null : brakePlot(contactDistance, stopDistance, braking);
  const hit = plot !== null;
  const late = plot?.phase === 'late';
  const stopping = plot?.phase === 'stopping';
  const mark = plot?.fraction != null ? 10 + 220 * plot.fraction : null;
  const y = path === 'flyby' ? 10 : 22;
  const color = late
    ? 'text-combat'
    : stopping
      ? 'text-phosphor'
      : brakeIn !== null && brakeIn <= BRAKE_NOW_SECONDS
        ? 'text-combat'
        : brakeIn !== null && brakeIn <= PREPARE_BRAKE_SECONDS
          ? 'text-instrument'
          : 'text-phosphor';
  const caption = plot
    ? late
      ? `Short by ${formatDistance(-plot.margin)}`
      : stopping
        ? `Stop ≈ ${formatDistance(plot.margin)} clear`
        : `Brake in ${formatBrakeTime(brakeIn ?? 0)}`
    : path === 'flyby'
      ? 'Clear flyby'
      : 'Range opening';
  return (
    <figure className="mt-1" aria-label="Projected flight path">
      <svg
        aria-hidden="true"
        viewBox="0 0 252 44"
        className="w-full drop-shadow-[0_1px_2px_#000]"
        stroke="currentColor"
        fill="none"
      >
        <path d="M0 1H252M0 43H252" strokeDasharray="3 4" opacity=".3" />
        {path === 'flyby' ? (
          <>
            <path d="M55 43Q145 5 234 43" className="fill-traffic/20" />
            <path d="M11 10H252" strokeDasharray="6 4" strokeWidth="2" />
          </>
        ) : (
          <>
            <path d="M237 1Q223 22 237 43H252V1Z" className="fill-traffic/20" />
            <path
              d="M10 22H230"
              strokeDasharray="5 4"
              strokeWidth="1.6"
              className={late ? 'text-combat' : 'text-phosphor-dim'}
            />
            {mark !== null && (
              <>
                <path d={`M10 22H${mark}`} className="text-phosphor" strokeWidth="2.5" />
                <path
                  d="M-2 -10V10M2 -10V10"
                  transform={`translate(${mark} 22)`}
                  strokeWidth="2.2"
                  className={color}
                />
              </>
            )}
            {hit && !stopping && (
              <path d="M225 17l10 10m0 -10-10 10" className={color} strokeWidth="2.5" />
            )}
          </>
        )}
        <path
          d="M-8 -7 9 0 -8 7 -4 0Z"
          transform={`translate(10 ${y}) rotate(${path === 'receding' ? 180 : 0})`}
          stroke="var(--color-space)"
          fill="var(--color-copy)"
        />
      </svg>
      <figcaption
        data-brake-countdown={(hit && !late && !stopping) || undefined}
        className={`flex justify-between gap-2 text-xs font-semibold ${color}`}
      >
        <span>{caption}</span>
        {hit && (
          <span className="text-phosphor-dim">
            {late ? 'Past brake point' : stopping ? 'Surface' : 'Impact'}
          </span>
        )}
      </figcaption>
    </figure>
  );
}

export function BrakingTrajectory({
  cue,
  contactClass,
  details,
}: {
  cue: Forecast;
  contactClass: string;
  details: boolean;
}) {
  if (!details && cue.path === 'stationary') return null;
  return (
    <section aria-label="Planet braking" className="text-right text-sm tabular-nums">
      {(details || cue.path === 'approach') && (
        <p className="flex justify-between gap-2 text-copy">
          <span className="text-phosphor-dim">Stop ≈ </span>
          <strong>{formatDistance(cue.stopDistance)}</strong>
        </p>
      )}
      {cue.path === 'stationary' ? (
        <p className="text-xs text-phosphor-dim">{contactClass}</p>
      ) : (
        <Trajectory cue={cue} />
      )}
    </section>
  );
}
