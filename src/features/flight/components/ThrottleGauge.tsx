import { memo } from 'react';
import { SegmentReadout } from '@/components/ui/SegmentReadout';
import type { AutomaticThrottle } from '@/engine/input/FlightInputManager';
import { useFlightStore } from '@/stores/flightStore';
import { throttleFraction, throttleLabel } from '../flightInstruments';
import { SpeedTrendIndicator } from './SpeedTrendIndicator';

const arc = 'M-70.711 70.711A100 100 0 1 1 70.711 70.711';
const tickMarks = Array.from({ length: 61 }, (_, i) => i).map((i) => (
  <path
    key={i}
    d={i % 6 ? 'M0 -96v7' : 'M0 -96v14'}
    strokeWidth={i % 6 ? 1.8 : 3.2}
    transform={`rotate(${i * 4.5 - 135})`}
  />
));

const Dial = memo(function Dial({
  fraction,
  speed,
  maximum,
}: {
  fraction: number;
  speed: number;
  maximum: number;
}) {
  // Keep the original logarithmic velocity scale on the inner ring for docking.
  const scale = (value: number) => Math.log10(1 + value / 10) / Math.log10(1 + maximum / 10);
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full drop-shadow-[0_1px_2px_#000]"
      viewBox="-110 -110 220 220"
      fill="none"
      stroke="currentColor"
    >
      <circle r="99" fill="var(--color-console)" fillOpacity=".56" stroke="none" />
      <path d={arc} opacity=".55" />
      <path d={arc} transform="scale(1.055)" strokeDasharray="1 4" opacity=".65" />
      <path d="M-50 77h100M-35 -49h70" opacity=".45" />
      <g className="stroke-phosphor-dim/55">{tickMarks}</g>
      <g>{tickMarks.slice(0, fraction > 0 ? Math.floor(fraction * 60) + 1 : 0)}</g>
      <g transform="scale(.77)">
        <path d={arc} opacity=".2" strokeWidth="2" />
        <path
          d={arc}
          pathLength="1"
          strokeDasharray={`${Math.min(1, scale(speed))} 1`}
          strokeWidth="2.5"
        />
        {[100, 1000, 10000].map(
          (value) =>
            value < maximum / 3 && (
              <path
                key={value}
                transform={`rotate(${scale(value) * 270 - 135})`}
                d="M0 -99v5"
                opacity=".8"
              />
            ),
        )}
      </g>
      <circle
        transform={`rotate(${fraction * 270 - 135})`}
        cy="-88"
        r="4.3"
        className="fill-copy stroke-space"
      />
      <g stroke="none" className="fill-phosphor-dim font-mono text-xs">
        <text x="-84" y="85">
          0
        </text>
        <text x="89" y="85" textAnchor="end">
          100
        </text>
      </g>
    </svg>
  );
});

export function ThrottleGauge({
  recessed,
  details,
  speed,
  maximum,
  reverse,
  speedMode,
  automatic,
  fast,
  stop,
  limit,
  active,
}: {
  speed: number;
  maximum: number;
  reverse: number;
  speedMode: string;
  automatic: AutomaticThrottle | null;
  fast: boolean;
  stop: string;
  limit: string | null;
  recessed: boolean;
  active: boolean;
  details: boolean;
}) {
  const {
    throttle,
    selectedThrottle,
    continuousDrive: drive,
  } = useFlightStore((state) => state.telemetry);
  const trend = useFlightStore((state) => state.speedTrend);
  const fraction = throttleFraction(selectedThrottle, maximum, reverse);
  const reading = Math.round(speed).toString().padStart(3, '0');
  const acceleration = Math.round(drive?.acceleration ?? 0);
  return (
    <section
      aria-label="Flight telemetry"
      className={
        recessed
          ? 'sr-only'
          : 'flex flex-col items-center justify-self-start text-center text-copy tabular-nums'
      }
    >
      <div className="relative grid size-[clamp(150px,min(23vw,35vh),300px)] place-items-center text-phosphor [container-type:inline-size]">
        <Dial fraction={fraction} speed={speed} maximum={maximum} />
        <div className="absolute inset-x-0 top-[29%]">
          <h2 className="font-mono text-[max(11px,5.6cqw)]/none uppercase tracking-[.14em] text-phosphor-dim">
            Velocity
          </h2>
          <output aria-label="Speed" aria-live="off" className="sr-only">
            {Math.round(speed)}
          </output>
          <SegmentReadout
            label="Velocity in metres per second"
            value={reading}
            className="mx-auto my-[1.5cqw] flex h-[17cqw] w-[61cqw] justify-center text-phosphor"
          />
          <p className="text-[max(11px,6cqw)]/none text-copy">m/s</p>
          <p className="mt-[3.5cqw] font-semibold font-mono text-[max(12px,8cqw)]/none">
            {throttleLabel(selectedThrottle, fraction)}
          </p>
          <meter aria-label="Throttle" className="sr-only" min={0} max={1} value={fraction} />
          <SpeedTrendIndicator trend={trend} active={active} automatic={automatic} fast={fast} />
        </div>
      </div>
      <div className="-mt-1 space-y-0.5 font-mono text-[clamp(11px,1vw,14px)]/tight text-phosphor-dim">
        <p className="text-xs font-semibold tracking-widest uppercase">{speedMode}</p>
        {details && (
          <p>
            Engine power {Math.round(throttle * 100)}% · {acceleration > 0 ? '+' : ''}
            {acceleration} m/s²
          </p>
        )}
        {details && limit && (
          <p>
            Limit {limit} · Stop {stop}
          </p>
        )}
      </div>
    </section>
  );
}
