import { memo, useId } from 'react';
import { collisionSeverity } from '@/engine/simulation/collisionForecast';
import { formatDistance } from '@/features/exploration/components/LocalSystemMap';
import { instrumentHeight } from '@/features/planets/descentTape';
import { useFlightStore } from '@/stores/flightStore';
import { cockpitBrakePlot, flightPathScale, formatBrakeTime } from '../flightInstruments';

function distance(metres: number) {
  return metres > 0 && metres < 10 ? `${instrumentHeight(metres)} m` : formatDistance(metres);
}

/** One along-track ruler. The aircraft, clearance trace and stop bar all start at zero. */
export const FlightPathInstrument = memo(function FlightPathInstrument({
  recessed,
  details,
}: {
  recessed: boolean;
  details: boolean;
}) {
  const hatch = useId();
  const scan = useFlightStore((state) => state.terrainProfile);
  const planet = useFlightStore((state) => state.planetBraking);
  const severity = useFlightStore(
    ({ collisionWarning }) => collisionWarning && collisionSeverity(collisionWarning),
  );
  // A selected world across the system must never extend the current body's profile.
  const cue = scan && scan.bodyId !== planet?.bodyId ? null : planet;
  if (
    !scan &&
    (!cue || (recessed && !cockpitBrakePlot(cue)) || (!details && cue.path === 'stationary'))
  )
    return null;

  const closest = scan?.closest;
  const last = scan?.returns.at(-1);
  const extent = last?.distance ?? 0;
  // Keep the readable local window until the long-range brake point becomes relevant.
  // Planetary and inertial distance differ on rotating bodies. Contact time is shared.
  const projected =
    cue?.contactSeconds != null && cockpitBrakePlot(cue) && scan && scan.speed > 0
      ? cue.contactSeconds * scan.speed
      : null;
  const impact = scan ? (scan.impact?.distance ?? projected) : (cue?.contactDistance ?? null);
  const stop = scan ? scan.stopDistance : (cue?.stopDistance ?? null);
  const braking = scan?.braking ?? cue?.braking;
  const axis = flightPathScale(extent, impact, stop);
  const late = axis.margin !== null && axis.margin <= 0;
  const danger = impact !== null && (severity === 'imminent' || severity === 'critical' || late);
  const tone = danger ? 'text-combat' : impact !== null ? 'text-instrument' : 'text-phosphor';
  const plot = extent > 0 || impact !== null;
  const unscanned = scan && axis.range > extent;
  const pass =
    cue?.path === 'flyby' ? 'Clear flyby' : cue?.path === 'receding' ? 'Range opening' : null;
  const scaleTime = scan && scan.speed > 0 && !unscanned ? extent / scan.speed : null;
  const brakeIn = cue?.brakeIn;
  let bottom = 10;
  for (const point of scan?.returns ?? []) bottom = Math.max(bottom, point.clearance);
  const top = Math.min(-bottom * 0.2, closest?.clearance ?? 0);
  const y = (gap: number) => 12 + (44 * (gap - top)) / (bottom - top);
  const path = closest ? y(0) : 29;
  const line = scan?.returns
    .map((point) => `${axis.x(point.distance).toFixed(2)},${y(point.clearance).toFixed(2)}`)
    .join(' ');

  return (
    <section
      aria-label="Flight path"
      className={`mt-2 shrink-0 border-y border-current/45 bg-space/85 px-2 py-1 font-mono text-xs leading-4 uppercase tabular-nums ${tone}`}
    >
      <div className="flex items-center justify-between gap-1">
        <strong className="truncate tracking-widest">{scan ? 'Terrain' : cue?.name}</strong>
        <span className="shrink-0 text-copy">
          {plot ? (
            <>
              0 – {distance(axis.range)}
              {scaleTime !== null && (
                <span className="text-phosphor-dim"> / {scaleTime.toFixed(1)} s</span>
              )}
            </>
          ) : scan?.coverage === 'unknown' ? (
            'Coverage unknown'
          ) : (
            (pass ?? 'No motion')
          )}
        </span>
      </div>
      {plot && (
        <svg
          className="my-0.5 h-[clamp(54px,8vh,84px)] w-full"
          aria-hidden="true"
          viewBox="0 0 256 72"
          preserveAspectRatio="none"
        >
          <path
            d="M12 5V66H244M70 5V66M128 5V66M186 5V66M244 5V66M12 35H244"
            stroke="currentColor"
            opacity=".23"
            fill="none"
          />
          {unscanned && (
            <>
              <defs>
                <pattern id={hatch} width="8" height="8" patternUnits="userSpaceOnUse">
                  <path d="M0 8L8 0" stroke="currentColor" opacity=".35" />
                </pattern>
              </defs>
              <rect
                x={axis.scanEnd}
                y="5"
                width={244 - axis.scanEnd}
                height="61"
                fill={`url(#${hatch})`}
              />
            </>
          )}
          {closest && line && (
            <>
              <polygon
                points={`12,66 ${line} ${axis.scanEnd},66`}
                fill="currentColor"
                opacity=".16"
              />
              <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.8" />
              <circle
                cx={axis.x(closest.distance)}
                cy={y(closest.clearance)}
                r="3"
                fill="currentColor"
              />
            </>
          )}
          <path
            d={`M12 ${path}H244`}
            className="stroke-copy"
            strokeDasharray="5 4"
            strokeWidth="1.4"
          />
          <path d={`M0 ${path - 5}l9 5-9 5Z`} className="fill-copy" />
          {axis.stop !== null && (
            <g fill="none" className="stroke-traffic" strokeWidth="2">
              <path d={`M12 ${path + 10}H${axis.stop}`} />
              <path transform={`translate(${axis.stop} ${path + 10})`} d="M-2 -5v10M2 -5v10" />
            </g>
          )}
          {axis.brakePoint !== null && !braking && (
            <path
              transform={`translate(${axis.brakePoint} ${path})`}
              d="M-4 -10H4L0 -4Z"
              className="fill-instrument"
            />
          )}
          {axis.impact !== null && (
            <g transform={`translate(${axis.impact} ${path})`} fill="none" strokeWidth="2.6">
              <path d="M-5 -5L5 5M-5 5L5 -5" className="stroke-space" strokeWidth="5" />
              <path d="M-5 -5L5 5M-5 5L5 -5" className="stroke-combat" />
            </g>
          )}
        </svg>
      )}
      {plot && (
        <div className="flex flex-wrap justify-between gap-x-1">
          {closest ? (
            <span>
              Min {instrumentHeight(closest.clearance)} m{' '}
              <span className="text-copy">@ {distance(closest.distance)}</span>
            </span>
          ) : (
            cue &&
            brakeIn != null &&
            brakeIn > 0 &&
            !braking && <span data-brake-countdown="">Brake in {formatBrakeTime(brakeIn)}</span>
          )}
          {impact !== null ? (
            <strong className="ml-auto">
              × {scan?.impact?.water ? 'Water' : 'Impact'} {distance(impact)}
            </strong>
          ) : (
            pass && <span>{pass}</span>
          )}
        </div>
      )}
      {(plot || (details && stop !== null)) && (
        <div className="flex flex-wrap justify-between gap-x-1">
          <span className="text-traffic">
            {stop === null ? (
              scan?.coverage === 'unknown' ? (
                'Stop unknown'
              ) : (
                'No powered braking'
              )
            ) : (
              <>Ⅱ Stop ≈ {distance(stop)}</>
            )}
          </span>
          {axis.margin !== null && (
            <span className={late ? 'font-bold text-combat' : 'text-copy'}>
              {late ? 'Short by' : braking ? 'Clear by' : '▼ Brake point'}{' '}
              {distance(Math.abs(axis.margin))}
            </span>
          )}
        </div>
      )}
      {scan && (unscanned || scan.coverage === 'limited') && (
        <p className="text-instrument">Terrain unknown beyond {distance(extent)}</p>
      )}
    </section>
  );
});
