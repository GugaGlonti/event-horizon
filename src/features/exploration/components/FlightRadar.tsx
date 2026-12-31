import { memo } from 'react';
import { useCombatStore } from '@/stores/combatStore';
import { formatDistance } from './LocalSystemMap';

const ticks = Array.from({ length: 36 }, (_, index) => index).map((index) => (
  <path key={index} transform={`rotate(${index * 10})`} d={index % 3 ? 'M0 -98v3' : 'M0 -98v7'} />
));

/** Ship-space plan view with elevation stems. The bracket is the existing
 * two-axis steering cue, distinct from range-scaled traffic. */
export const FlightRadar = memo(function FlightRadar({
  bearing,
  auto,
  compact,
}: {
  bearing: { bearingX: number; bearingY: number; behind: boolean } | null;
  auto: boolean;
  compact: boolean;
}) {
  const radar = useCombatStore((state) => state.readout.radar);
  const selected = useCombatStore((state) => state.readout.target?.id);
  return (
    <figure
      className="self-end justify-self-center text-center text-phosphor"
      aria-label="Flight radar"
    >
      <svg
        aria-hidden="true"
        viewBox="-110 -64 220 128"
        fill="none"
        stroke="currentColor"
        className={`drop-shadow-[0_1px_2px_#000] ${compact ? 'w-20' : 'w-[clamp(148px,min(21vw,29vh),270px)]'}`}
      >
        <g transform="scale(1 .55)">
          <circle r="100" className="fill-space/85 stroke-phosphor/60" strokeWidth="1.5" />
          <path
            d="M0 0 -52 -85A100 100 0 0 1 52 -85Z"
            className="fill-phosphor/10 stroke-phosphor/45"
          />
          <g opacity=".32">
            <circle r="34" />
            <circle r="67" />
            <path d="M-100 0H100M0 -100V100" />
          </g>
          <g opacity=".75">{ticks}</g>
        </g>
        {radar.contacts.map((contact) => {
          const x = contact.right * 95,
            y = contact.aft * 52,
            elevation = -contact.elevation * 29;
          return (
            <g
              key={contact.id}
              transform={`translate(${x} ${y})`}
              className={contact.hostile ? 'text-marker-combat-locked' : 'text-traffic'}
            >
              <path d={`M0 0v${elevation}`} />
              <g transform={`translate(0 ${elevation})`}>
                {contact.hostile ? (
                  <path d="M0 -4 4 3H-4Z" fill="currentColor" />
                ) : (
                  <circle r="2.6" fill="currentColor" />
                )}
                {contact.id === selected && <circle r="7" strokeWidth="1.5" />}
              </g>
            </g>
          );
        })}
        <path
          d="M-94 -24h188M-94 24h188M-45 -49v98M45 -49v98"
          strokeWidth=".65"
          strokeDasharray="2 4"
          opacity=".45"
        />
        <path d="M-104 -11V11M104 -11V11M-15 -57H15M-15 57H15" strokeWidth="2" />
        <path d="M0 -7 6 6 0 3 -6 6Z" fill="var(--color-copy)" stroke="var(--color-space)" />
        {bearing && (
          <g
            transform={`translate(${bearing.bearingX * 76} ${bearing.bearingY * 40})`}
            className={auto ? 'text-marker-autopilot' : 'text-instrument'}
            strokeWidth="1.7"
          >
            <path d="M-10 -4v-5h5m10 0h5v5M10 4v5H5m-10 0h-5V4" />
            {bearing.behind ? (
              <path d="m-4 -1 4 4 4 -4" />
            ) : auto ? (
              <path d="M0-4 4 0 0 4-4 0Z" fill="currentColor" />
            ) : (
              <circle r="1.6" fill="currentColor" />
            )}
          </g>
        )}
      </svg>
      <figcaption className={compact ? 'sr-only' : 'font-mono text-xs uppercase tracking-[.14em]'}>
        Radar {radar.range > 0 && `/ ${formatDistance(radar.range)}`}
      </figcaption>
    </figure>
  );
});
