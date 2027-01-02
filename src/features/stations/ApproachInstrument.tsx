import type { StationReadout } from '@/engine/stations/telemetry';

function rate(metres: number) {
  return Math.abs(metres) < 0.05 ? '0.0' : metres.toFixed(1);
}

function deviation(value: number, labels: [string, string]) {
  return Math.abs(value) < 0.1 ? 'CTR' : `${labels[Number(value > 0)]} ${rate(Math.abs(value))}`;
}

/** Raw deviation is ship relative to centre. The steering cross points toward the active fix. */
export function ApproachInstrument({
  station,
  gear,
  primary,
  warning,
  projected = false,
}: {
  station: StationReadout;
  gear: boolean;
  primary: boolean;
  warning: boolean;
  projected?: boolean;
}) {
  const cue = station.approach;
  if (!cue) return null;
  const final = station.phase === 'final';
  const padFinal = primary && cue.surface && final;
  const [x, y, z] = cue.translation ?? [0, 0, 0];
  const scale = 23 / Math.max(4, Math.abs(x), Math.abs(y));
  const tolerance = final ? 0.3 : 0.5;
  const keys = [
    x < -tolerance ? 'A' : x > tolerance ? 'D' : '',
    y < (final ? 0 : -0.5) ? 'V' : y > 0.5 ? 'R' : '',
    z < -tolerance ? 'W' : z > tolerance ? 'S' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <section
      aria-label="Instrument approach"
      className={`flight-projection font-mono text-xs uppercase text-phosphor tabular-nums ${projected ? 'glass-director fixed leading-[13px]' : 'relative mt-2 py-1 leading-tight'}`}
    >
      <div className="flex justify-between gap-1 font-semibold">
        <span className="truncate">{station.portName}</span>
        <span className={cue.cleared ? 'text-copy' : 'text-amber'}>
          {cue.manual ? 'MAN' : 'AUTO'} · {cue.leg}
        </span>
      </div>
      {warning || !cue.translation ? (
        <p className="text-amber">
          {!warning && 'No clear escape / '}
          {cue.cleared ? 'Cleared' : 'Revoked'}
        </p>
      ) : (
        <>
          <div className={projected ? 'flex items-center gap-1' : 'flex items-center gap-2'}>
            <svg
              aria-hidden="true"
              viewBox="-30 -30 60 60"
              className={`shrink-0 drop-shadow-[0_1px_1px_#01060e] ${projected ? 'size-9' : 'size-14'}`}
            >
              <path
                d="M-26 0H26M0 -26V26M-14 -3v6M14 -3v6M-3 -14h6M-3 14h6"
                stroke="currentColor"
                opacity=".85"
              />
              <circle r="5" stroke="currentColor" fill="none" />
              <path
                d="M-7 0H7M0 -7V7"
                transform={`translate(${x * scale} ${-y * scale})`}
                stroke="#ffcd73"
                strokeWidth="2"
              />
            </svg>
            <div className="min-w-0 grow">
              <div className="flex justify-between gap-1 text-copy">
                <span>{cue.cleared ? 'Cleared' : 'Revoked'}</span>
                <span>
                  {Math.round(cue.distance)} m{!projected && ' to fix'}
                </span>
              </div>
              {cue.cleared && (
                <div className="flex flex-wrap justify-between">
                  <span>
                    {cue.surface ? 'LOC' : 'LAT'} {deviation(cue.lateral, ['L', 'R'])} m
                  </span>
                  <span>
                    {padFinal
                      ? null
                      : final
                        ? `H ${rate(cue.height)}`
                        : `${cue.surface ? 'GS' : 'VERT'} ${deviation(cue.vertical, ['LO', 'HI'])}`}
                    {!padFinal && ' m'}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap justify-between">
                <span>REL {rate(cue.speed)}</span>
                <span className={cue.speed > cue.recommended + 2 ? 'text-amber' : 'text-copy'}>
                  TGT {rate(cue.recommended)} m/s
                </span>
              </div>
            </div>
          </div>
          <div
            className={projected ? 'glass-attitude flex justify-between' : 'flex justify-between'}
          >
            <span>
              P {Math.round(cue.pitch)}° Y {Math.round(cue.yaw)}° R {Math.round(cue.roll)}°
            </span>
            {cue.cleared && !final && (
              <span>
                {cue.surface ? 'Pad' : 'Bay'} {rate(station.captureDistance)} m
              </span>
            )}
          </div>
          {!padFinal && (
            <div className="flex justify-between">
              <span>Drift {rate(cue.drift)}</span>
              <span>Close {rate(cue.closing)} m/s</span>
            </div>
          )}
          <div className={projected ? 'flex justify-between gap-1 text-copy' : 'contents'}>
            <div className="flex justify-between gap-1 text-copy">
              {final && !padFinal && <span>{gear ? 'Gear DN' : 'Gear UP'}</span>}
              <span className="text-instrument font-bold tracking-widest">
                {cue.manual ? keys || 'Hold' : !cue.cleared ? 'Retry armed' : ''}
              </span>
            </div>
            {cue.cleared && (
              <div className={cue.ready && gear ? 'text-phosphor' : 'text-amber'}>
                {cue.ready && gear
                  ? projected
                    ? 'Ready'
                    : cue.surface
                      ? 'Touchdown ready'
                      : 'Docking ready'
                  : station.alignment > 6
                    ? 'Match attitude'
                    : final
                      ? 'Stabilize'
                      : 'Await final'}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
