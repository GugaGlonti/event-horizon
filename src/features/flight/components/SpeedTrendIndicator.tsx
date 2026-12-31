import type { AutomaticThrottle } from '@/engine/input/FlightInputManager';
import type { SpeedTrend } from '@/features/flight/flightInstruments';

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
  const accelerating = automatic ? automatic === 'accelerate' : trend === 'accelerating';
  const changing = active && (automatic !== null || trend !== 'steady');
  const label = !active
    ? 'Standby'
    : changing
      ? `${automatic ? 'Auto ' : ''}${accelerating ? 'Accel' : 'Brake'}`
      : 'Steady';
  const faster = changing && fast;
  return (
    <div
      role="img"
      aria-label={`${label}${faster ? ' ×1.5' : ''}`}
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
      {faster && <span className="text-instrument">×1.5</span>}
    </div>
  );
}
