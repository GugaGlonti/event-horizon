import type { AutomaticThrottle } from '@/engine/input/FlightInputManager';
import {
  driveIndication,
  SHIFT_RATE_LABEL,
  type SpeedTrend,
} from '@/features/flight/flightInstruments';

export function SpeedTrendIndicator({
  trend,
  active,
  automatic,
  fast,
}: {
  trend: SpeedTrend;
  active: boolean;
  automatic: AutomaticThrottle | null;
  fast: boolean;
}) {
  const { accelerating, changing, label, faster } = driveIndication(trend, active, automatic, fast);
  return (
    <div
      role="img"
      aria-label={`${label}${faster ? ` ${SHIFT_RATE_LABEL}` : ''}`}
      className={`mt-[2cqw] flex items-center justify-center gap-[1.4cqw] whitespace-nowrap text-[max(11px,6cqw)]/none ${changing && !accelerating ? 'text-instrument' : 'text-phosphor-dim'}`}
    >
      {changing && (
        <svg
          aria-hidden="true"
          viewBox="0 0 20 16"
          className={`w-[6cqw] shrink-0 ${accelerating ? '' : 'rotate-180'}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              d="m5 5 5-4 5 4"
              transform={`translate(0 ${i * 4})`}
              className="hud-chevron"
              style={{ animationDelay: `${(2 - i) * 160}ms` }}
            />
          ))}
        </svg>
      )}
      {label}
      {faster && <span className="text-instrument">{SHIFT_RATE_LABEL}</span>}
    </div>
  );
}
