import { memo } from 'react';
import { formatBearing } from '@/features/exploration/components/LocalSystemMap';
import { courseIndex } from '../flightScales';

const offsets = Array.from({ length: 51 }, (_, i) => i - 25);

export const HeadingTape = memo(function HeadingTape({
  heading,
  surface,
  bearing,
}: {
  heading: number;
  surface: boolean;
  bearing?: number | null;
}) {
  const index = bearing == null ? null : courseIndex(heading, bearing);
  return (
    <section
      aria-label={surface ? 'Surface heading' : 'Orientation'}
      className="relative h-10 w-full max-w-[22rem] text-center font-mono text-xs"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 300 12"
        preserveAspectRatio="none"
        className="absolute top-5 h-3 w-full stroke-current drop-shadow-[0_1px_1px_#01060e]"
      >
        {offsets.map((offset) => {
          const value = heading + offset;
          const x = 150 + (surface ? -offset : offset) * 6;
          return (
            <path key={offset} d={`M${x} 0v${value % 10 === 0 ? 11 : value % 5 === 0 ? 7 : 4}`} />
          );
        })}
        <path d="M146 0h8l-4 5Z" fill="currentColor" />
      </svg>
      {offsets.map(
        (offset) =>
          (heading + offset) % 10 === 0 &&
          Math.abs(offset) >= 7 &&
          Math.abs(offset) <= 23 && (
            <span
              key={offset}
              aria-hidden="true"
              className="absolute -translate-x-1/2"
              style={{ left: `${50 + (surface ? -offset : offset) * 2}%` }}
            >
              {String((heading + offset + 360) % 360).padStart(3, '0')}
            </span>
          ),
      )}
      <output
        aria-label="Heading"
        aria-live="off"
        className="text-lg font-bold leading-none text-copy"
      >
        {formatBearing(heading)}
      </output>
      {index && bearing != null && (
        <span
          role="img"
          aria-label={`Course ${formatBearing(bearing)}, ${index.turn === 0 ? 'on course' : `${index.turn < 0 ? 'left' : 'right'} ${Math.abs(index.turn)}°`}`}
          className="absolute top-[26px] -translate-x-1/2 whitespace-nowrap font-bold text-instrument"
          style={{ left: `${index.percent}%` }}
        >
          {index.outside ? (index.turn < 0 ? '◀' : '▶') : '◆'}
          <span className={index.turn > 0 ? 'absolute right-full pr-1' : 'pl-1 absolute left-full'}>
            {formatBearing(bearing)}
          </span>
        </span>
      )}
    </section>
  );
});
