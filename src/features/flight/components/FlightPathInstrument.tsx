import { memo, useLayoutEffect, useRef } from 'react';
import { instrumentHeight } from '@/features/planets/descentTape';
import { useFlightStore } from '@/stores/flightStore';
import { warningSeverity } from '../collisionCue';
import { formatBrakeTime } from '../flightInstruments';
import { distance, type FlightProfile, flightProfile, paintTrace } from '../flightProfile';

function Trace({ profile, compact }: { profile: FlightProfile; compact: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const c = canvas?.getContext('2d');
    if (!canvas || !c) return;
    const style = getComputedStyle(canvas);
    const color = (key: string) => style.getPropertyValue(`--color-${key}`).trim();
    c.setTransform(3, 0, 0, 3, 0, 0);
    c.clearRect(0, 0, 256, 72);
    paintTrace(
      c,
      profile,
      style.color,
      color('copy'),
      color('instrument'),
      color('combat'),
      color('traffic'),
    );
  }, [profile]);
  return (
    <canvas
      ref={ref}
      width={768}
      height={216}
      className={
        compact
          ? 'block h-[clamp(30px,5vh,48px)] w-full drop-shadow-[0_1px_1px_#01060e]'
          : 'my-0.5 h-[clamp(54px,8vh,84px)] w-full'
      }
    />
  );
}

/** One along-track ruler. The aircraft, clearance trace and stop bar all start at zero. */
export const FlightPathInstrument = memo(function FlightPathInstrument({
  recessed,
  expanded,
  orbital,
}: {
  recessed: boolean;
  expanded: boolean;
  orbital: boolean;
}) {
  const scan = useFlightStore((state) => state.terrainProfile);
  const planet = useFlightStore((state) => state.planetBraking);
  const severity = useFlightStore((s) => warningSeverity(s.collisionWarning, s.planetBraking));
  const panel = useFlightStore((state) => state.panelProfile);
  const profile = flightProfile(scan, planet, severity, { recessed, expanded, orbital });
  if (!profile) return null;
  const {
    cue,
    closest,
    extent,
    impact,
    stop,
    braking,
    axis,
    late,
    tone,
    plot,
    unscanned,
    pass,
    scaleTime,
    brakeIn,
  } = profile;
  const fitted = recessed && panel;
  const compact = recessed && !fitted;
  return (
    <section
      aria-label="Flight path"
      data-profile={fitted ? 'panel' : compact ? 'glass' : 'chase'}
      className={
        fitted
          ? 'sr-only'
          : compact
            ? `flight-projection glass-profile fixed font-mono text-xs leading-tight uppercase tabular-nums ${tone}`
            : `mt-2 shrink-0 border-y border-current/45 bg-space/85 px-2 py-1 font-mono text-xs leading-4 uppercase tabular-nums ${tone}`
      }
    >
      <div className="flex items-center justify-between gap-1">
        <strong
          className="truncate tracking-widest"
          title={scan ? 'Velocity relative to the moving surface' : 'Inertial velocity'}
        >
          {profile.reference}
        </strong>
        <span className="shrink-0 text-copy">
          {plot ? (
            <>
              0 – {distance(axis.range)}
              {!compact && scaleTime !== null && (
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
      {plot && !fitted && <Trace profile={profile} compact={compact} />}
      {plot && (
        <div className="flex flex-wrap justify-between gap-x-1">
          {closest ? (
            <span>
              Min {instrumentHeight(closest.clearance)} m{' '}
              {!compact && <span className="text-copy">@ {distance(closest.distance)}</span>}
            </span>
          ) : (
            cue &&
            brakeIn != null &&
            brakeIn > 0 &&
            !braking && <span data-brake-countdown="">Brake in {formatBrakeTime(brakeIn)}</span>
          )}
          {impact !== null ? (
            <strong className="ml-auto">
              × {scan?.impact?.water ? 'Water' : compact ? '' : 'Impact'} {distance(impact)}
            </strong>
          ) : (
            pass && <span>{pass}</span>
          )}
        </div>
      )}
      {(plot || (expanded && stop !== null)) && (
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
              {late ? 'Short by' : compact ? '▼' : '▼ Brake point'}{' '}
              {distance(Math.abs(axis.margin))}
            </span>
          )}
        </div>
      )}
      {scan && (unscanned || scan.coverage === 'limited') && (
        <p className="text-instrument">
          {compact ? 'Unknown >' : 'Terrain unknown beyond'} {distance(extent)}
        </p>
      )}
    </section>
  );
});
